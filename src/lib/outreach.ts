import { randomUUID } from "crypto";
import { and, asc, eq, lte } from "drizzle-orm";
import { ensureDbInitialized } from "./db";
import { leadHistory, leads, outreachQueue, whatsappMessages } from "./db/schema";
import { getAppSettings } from "./settings-server";
import { renderWhatsAppMessage } from "./web-presence";
import { normalizeWhatsappPhone, sendWhatsappText } from "./whatsapp-gateway";

export async function enqueueLeadsForOutreach(params: {
  leadIds: string[];
  scheduleFollowUps: boolean;
}): Promise<{ enqueued: number; skippedNoPhone: number }> {
  const db = await ensureDbInitialized();
  const settings = await getAppSettings();
  const variations = settings.outreach.templateVariations;
  const now = Date.now();

  let enqueued = 0;
  let skippedNoPhone = 0;

  for (let i = 0; i < params.leadIds.length; i++) {
    const leadId = params.leadIds[i];
    const [lead] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1);
    if (!lead) continue;

    const normalizedPhone = normalizeWhatsappPhone(lead.phone);
    if (!normalizedPhone) {
      skippedNoPhone++;
      continue;
    }

    const template = variations[i % variations.length] || settings.whatsappTemplate;
    const vars = { nome: lead.name, nicho: lead.niche, cidade: lead.city };
    const initialMsg = renderWhatsAppMessage(template, vars);

    // Space initial items slightly in scheduledFor
    await db.insert(outreachQueue).values({
      id: randomUUID(),
      leadId: lead.id,
      step: 0,
      message: initialMsg,
      status: "pending",
      scheduledFor: now,
      createdAt: now,
    });

    if (params.scheduleFollowUps) {
      const dayMs = 24 * 60 * 60 * 1000;
      const followUps: Array<{ step: 1 | 2 | 3; days: number; tpl: string }> = [
        { step: 1, days: 1, tpl: settings.outreach.followUpD1 },
        { step: 2, days: 3, tpl: settings.outreach.followUpD3 },
        { step: 3, days: 7, tpl: settings.outreach.followUpD7 },
      ];
      for (const fu of followUps) {
        if (!fu.tpl.trim()) continue;
        await db.insert(outreachQueue).values({
          id: randomUUID(),
          leadId: lead.id,
          step: fu.step,
          message: renderWhatsAppMessage(fu.tpl, vars),
          status: "pending",
          scheduledFor: now + fu.days * dayMs,
          createdAt: now,
        });
      }
    }

    enqueued++;
  }

  return { enqueued, skippedNoPhone };
}

export async function processNextOutreachItem(): Promise<{
  processed: boolean;
  ok?: boolean;
  leadName?: string;
  step?: number;
  error?: string;
}> {
  const db = await ensureDbInitialized();
  const settings = await getAppSettings();
  const now = Date.now();

  const [item] = await db
    .select()
    .from(outreachQueue)
    .where(
      and(
        eq(outreachQueue.status, "pending"),
        lte(outreachQueue.scheduledFor, now)
      )
    )
    .orderBy(asc(outreachQueue.scheduledFor), asc(outreachQueue.step))
    .limit(1);

  if (!item) {
    return { processed: false };
  }

  const [lead] = await db.select().from(leads).where(eq(leads.id, item.leadId)).limit(1);
  if (!lead || !lead.phone) {
    await db
      .update(outreachQueue)
      .set({ status: "failed", error: "Lead sem telefone" })
      .where(eq(outreachQueue.id, item.id));
    return { processed: true, ok: false, error: "Lead sem telefone" };
  }

  // If lead already replied / closed / lost, cancel follow-up steps automatically
  if (
    item.step > 0 &&
    ["respondeu", "proposta", "fechado", "perdido"].includes(lead.status)
  ) {
    await db
      .update(outreachQueue)
      .set({ status: "cancelled" })
      .where(eq(outreachQueue.id, item.id));
    return { processed: true, ok: true, leadName: lead.name, step: item.step };
  }

  const sendRes = await sendWhatsappText(settings.whatsapp, lead.phone, item.message);
  const sentNow = Date.now();

  if (!sendRes.ok) {
    await db
      .update(outreachQueue)
      .set({ status: "failed", error: sendRes.error || "Falha no envio" })
      .where(eq(outreachQueue.id, item.id));
    return {
      processed: true,
      ok: false,
      leadName: lead.name,
      step: item.step,
      error: sendRes.error,
    };
  }

  await db
    .update(outreachQueue)
    .set({ status: "sent", sentAt: sentNow })
    .where(eq(outreachQueue.id, item.id));

  const phone = normalizeWhatsappPhone(lead.phone) || lead.phone;
  await db.insert(whatsappMessages).values({
    id: randomUUID(),
    leadId: lead.id,
    remotePhone: phone,
    direction: "outbound",
    sender: "human",
    content: item.message,
    status: "sent",
    providerMessageId: sendRes.providerMessageId || null,
    createdAt: sentNow,
  });

  const nextStatus = lead.status === "novo" ? "abordado" : lead.status;
  await db
    .update(leads)
    .set({
      status: nextStatus,
      lastContactAt: sentNow,
      followUpStep: item.step,
      updatedAt: sentNow,
    })
    .where(eq(leads.id, lead.id));

  await db.insert(leadHistory).values({
    id: randomUUID(),
    leadId: lead.id,
    type: "whatsapp",
    content:
      item.step === 0
        ? "Disparo em lote enviado via WhatsApp."
        : `Follow-up D+${item.step === 1 ? 1 : item.step === 2 ? 3 : 7} enviado via WhatsApp.`,
    createdAt: sentNow,
  });

  return {
    processed: true,
    ok: true,
    leadName: lead.name,
    step: item.step,
  };
}
