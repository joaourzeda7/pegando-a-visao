import { randomUUID } from "crypto";
import { desc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import { CRM_STATUSES } from "@/lib/constants";
import { ensureDbInitialized } from "@/lib/db";
import { leadHistory, leads } from "@/lib/db/schema";
import { classifyWebPresence } from "@/lib/web-presence";

const patchLeadSchema = z.object({
  status: z
    .enum(["novo", "abordado", "respondeu", "proposta", "fechado", "perdido"])
    .optional(),
  notes: z.string().max(4000).optional(),
  website: z.string().max(400).nullable().optional(),
  addHistoryNote: z.string().trim().min(1).max(1000).optional(),
  logWhatsAppClick: z.boolean().optional(),
  aiPaused: z.boolean().optional(),
});

function getStatusLabel(status: string): string {
  return CRM_STATUSES.find((s) => s.id === status)?.label || status;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { id } = await context.params;
  const db = await ensureDbInitialized();

  const [lead] = await db.select().from(leads).where(eq(leads.id, id));
  if (!lead) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  const history = await db
    .select()
    .from(leadHistory)
    .where(eq(leadHistory.leadId, id))
    .orderBy(desc(leadHistory.createdAt));

  return NextResponse.json({ lead, history });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const db = await ensureDbInitialized();
  const [existing] = await db.select().from(leads).where(eq(leads.id, id));
  if (!existing) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  const now = Date.now();
  const updates: Partial<typeof leads.$inferInsert> = { updatedAt: now };

  if (parsed.data.status && parsed.data.status !== existing.status) {
    updates.status = parsed.data.status;
    await db.insert(leadHistory).values({
      id: randomUUID(),
      leadId: id,
      type: "status_change",
      content: `Status alterado de "${getStatusLabel(existing.status)}" para "${getStatusLabel(
        parsed.data.status
      )}".`,
      createdAt: now,
    });
  }

  if (typeof parsed.data.notes === "string") {
    updates.notes = parsed.data.notes;
  }

  if (typeof parsed.data.aiPaused === "boolean") {
    updates.aiPaused = parsed.data.aiPaused ? 1 : 0;
  }

  if (parsed.data.website !== undefined) {
    const classified = classifyWebPresence(parsed.data.website);
    updates.website = classified.cleanUrl;
    updates.webPresence = classified.webPresence;
    updates.webPresenceLabel = classified.webPresenceLabel;
  }

  if (parsed.data.addHistoryNote) {
    await db.insert(leadHistory).values({
      id: randomUUID(),
      leadId: id,
      type: "note",
      content: parsed.data.addHistoryNote,
      createdAt: now,
    });
  }

  if (parsed.data.logWhatsAppClick) {
    await db.insert(leadHistory).values({
      id: randomUUID(),
      leadId: id,
      type: "whatsapp",
      content: "Abriu conversa no WhatsApp com o template de abordagem.",
      createdAt: now,
    });
    if (existing.status === "novo" && !parsed.data.status) {
      updates.status = "abordado";
      await db.insert(leadHistory).values({
        id: randomUUID(),
        leadId: id,
        type: "status_change",
        content: 'Status atualizado automaticamente para "Abordado" após contato no WhatsApp.',
        createdAt: now + 1,
      });
    }
  }

  await db.update(leads).set(updates).where(eq(leads.id, id));

  const [updated] = await db.select().from(leads).where(eq(leads.id, id));
  const history = await db
    .select()
    .from(leadHistory)
    .where(eq(leadHistory.leadId, id))
    .orderBy(desc(leadHistory.createdAt));

  return NextResponse.json({ lead: updated, history });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const { id } = await context.params;
  const db = await ensureDbInitialized();
  await db.delete(leads).where(eq(leads.id, id));

  return NextResponse.json({ ok: true });
}
