import { randomUUID } from "crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { runSalesAgent } from "@/lib/ai-agent";
import { ensureDbInitialized } from "@/lib/db";
import {
  agentRules,
  leadHistory,
  leads,
  outreachQueue,
  whatsappMessages,
} from "@/lib/db/schema";
import { ensureDefaultAgentRules, getAppSettings } from "@/lib/settings-server";
import {
  parseWhatsappWebhook,
  phoneMatchSuffix,
  sendWhatsappText,
} from "@/lib/whatsapp-gateway";

export async function POST(request: NextRequest) {
  const settings = await getAppSettings();

  // Optional webhook secret check
  const configuredSecret = settings.whatsapp.webhookSecret.trim();
  if (configuredSecret) {
    const provided =
      request.nextUrl.searchParams.get("secret") ||
      request.headers.get("x-webhook-secret") ||
      "";
    if (provided !== configuredSecret) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: true, ignored: "invalid_json" });
  }

  const msg = parseWhatsappWebhook(settings.whatsapp.provider, payload);
  if (!msg) {
    return NextResponse.json({ ok: true, ignored: "non_message_event" });
  }

  // Ignore messages sent by ourselves to avoid loops
  if (msg.fromMe) {
    return NextResponse.json({ ok: true, ignored: "from_me" });
  }

  const db = await ensureDbInitialized();
  await ensureDefaultAgentRules();
  const now = Date.now();

  // Find lead by matching last 8 digits of phone
  const suffix = phoneMatchSuffix(msg.phone);
  const allLeads = await db.select().from(leads);
  let lead = allLeads.find(
    (l) => l.phone && phoneMatchSuffix(l.phone) === suffix
  );

  if (!lead) {
    // Auto-create inbound lead so every WhatsApp contact is tracked in CRM
    const newId = randomUUID();
    const newLeadRow = {
      id: newId,
      placeId: `wa_${msg.phone}`,
      name: msg.pushName?.trim() || `WhatsApp ${msg.phone}`,
      niche: "Contato WhatsApp",
      city: "Inbound",
      address: null,
      phone: msg.phone,
      website: null,
      webPresence: "no_site",
      webPresenceLabel: "Sem site",
      rating: null,
      userRatingCount: null,
      googleMapsUri: null,
      status: "respondeu",
      notes: "",
      aiPaused: 0,
      lastContactAt: now,
      followUpStep: 0,
      createdAt: now,
      updatedAt: now,
    };
    await db.insert(leads).values(newLeadRow).onConflictDoNothing();
    await db.insert(leadHistory).values({
      id: randomUUID(),
      leadId: newId,
      type: "created",
      content: "Lead criado automaticamente via mensagem recebida no WhatsApp.",
      createdAt: now,
    });
    lead = newLeadRow;
  }

  // Save inbound message
  await db.insert(whatsappMessages).values({
    id: randomUUID(),
    leadId: lead.id,
    remotePhone: msg.phone,
    direction: "inbound",
    sender: "lead",
    content: msg.text,
    status: "delivered",
    providerMessageId: msg.messageId || null,
    createdAt: now,
  });

  // Cancel any pending follow-ups since the lead replied
  await db
    .update(outreachQueue)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(outreachQueue.leadId, lead.id),
        eq(outreachQueue.status, "pending")
      )
    );

  // Move novo/abordado -> respondeu
  if (lead.status === "novo" || lead.status === "abordado") {
    await db
      .update(leads)
      .set({ status: "respondeu", lastContactAt: now, updatedAt: now })
      .where(eq(leads.id, lead.id));
    lead = { ...lead, status: "respondeu" };
  }

  await db.insert(leadHistory).values({
    id: randomUUID(),
    leadId: lead.id,
    type: "whatsapp",
    content: `Cliente respondeu: "${msg.text.slice(0, 180)}"`,
    createdAt: now,
  });

  // Trigger AI Agent if enabled globally and not paused for this lead
  if (!settings.agent.enabled || lead.aiPaused === 1) {
    return NextResponse.json({
      ok: true,
      leadId: lead.id,
      agentSkipped: !settings.agent.enabled ? "agent_disabled" : "lead_paused",
    });
  }

  const [rules, history] = await Promise.all([
    db.select().from(agentRules).orderBy(asc(agentRules.priority)),
    db
      .select()
      .from(whatsappMessages)
      .where(eq(whatsappMessages.leadId, lead.id))
      .orderBy(asc(whatsappMessages.createdAt)),
  ]);

  const agentResult = await runSalesAgent({
    agentConfig: settings.agent,
    rules,
    lead,
    history,
    incomingMessage: msg.text,
    isFirstLeadReply: history.filter((m) => m.direction === "inbound").length <= 1,
  });

  // Safety guard: never send a broken/empty/internal-prompt reply if Gemini is unavailable
  if (agentResult.engine === "unavailable" || !agentResult.reply.trim()) {
    await db.insert(leadHistory).values({
      id: randomUUID(),
      leadId: lead.id,
      type: "note",
      content: `Agente IA não enviou resposta automática (proteção anti-vazamento): ${
        agentResult.fallbackReason || "IA indisponível"
      }.`,
      createdAt: Date.now(),
    });
    return NextResponse.json({
      ok: true,
      leadId: lead.id,
      replied: false,
      agentUnavailable: agentResult.fallbackReason || "unavailable",
    });
  }

  const sendRes = await sendWhatsappText(
    settings.whatsapp,
    msg.phone,
    agentResult.reply
  );
  const replyNow = Date.now();

  await db.insert(whatsappMessages).values({
    id: randomUUID(),
    leadId: lead.id,
    remotePhone: msg.phone,
    direction: "outbound",
    sender: "agent",
    content: agentResult.reply,
    status: sendRes.ok ? "sent" : "failed",
    providerMessageId: sendRes.providerMessageId || null,
    createdAt: replyNow,
  });

  const leadPatch: Partial<typeof leads.$inferInsert> = {
    lastContactAt: replyNow,
    updatedAt: replyNow,
  };
  if (agentResult.suggestedStatus && agentResult.suggestedStatus !== lead.status) {
    leadPatch.status = agentResult.suggestedStatus;
  }
  if (agentResult.shouldPauseAgent) {
    leadPatch.aiPaused = 1;
  }

  await db.update(leads).set(leadPatch).where(eq(leads.id, lead.id));

  await db.insert(leadHistory).values({
    id: randomUUID(),
    leadId: lead.id,
    type: "whatsapp",
    content: `Agente IA respondeu (${agentResult.engine}${
      agentResult.matchedRuleTitle ? ` • Regra: ${agentResult.matchedRuleTitle}` : ""
    }): "${agentResult.reply.slice(0, 180)}"`,
    createdAt: replyNow,
  });

  return NextResponse.json({
    ok: true,
    leadId: lead.id,
    replied: sendRes.ok,
    matchedRule: agentResult.matchedRuleTitle,
  });
}
