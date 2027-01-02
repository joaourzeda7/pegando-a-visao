import { randomUUID } from "crypto";
import { asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import { ensureDbInitialized } from "@/lib/db";
import { agentRules } from "@/lib/db/schema";
import { ensureDefaultAgentRules } from "@/lib/settings-server";

export async function GET() {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const db = await ensureDbInitialized();
  await ensureDefaultAgentRules();
  const rules = await db.select().from(agentRules).orderBy(asc(agentRules.priority));
  return NextResponse.json({ rules });
}

const createRuleSchema = z.object({
  title: z.string().trim().min(2).max(120),
  triggerIntent: z.string().trim().min(2).max(400),
  responseGuide: z.string().trim().min(3).max(1500),
  nextStatus: z
    .enum(["novo", "abordado", "respondeu", "proposta", "fechado", "perdido"])
    .nullable()
    .optional(),
  pauseAfterReply: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Regra inválida." },
      { status: 400 }
    );
  }

  const db = await ensureDbInitialized();
  const now = Date.now();
  const existing = await db.select({ id: agentRules.id }).from(agentRules);

  const row = {
    id: randomUUID(),
    title: parsed.data.title,
    triggerIntent: parsed.data.triggerIntent,
    responseGuide: parsed.data.responseGuide,
    nextStatus: parsed.data.nextStatus ?? null,
    pauseAfterReply: parsed.data.pauseAfterReply ? 1 : 0,
    priority: existing.length + 1,
    enabled: 1,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(agentRules).values(row);
  return NextResponse.json({ rule: row }, { status: 201 });
}

const patchRuleSchema = z.object({
  id: z.string().min(1),
  title: z.string().trim().min(2).max(120).optional(),
  triggerIntent: z.string().trim().min(2).max(400).optional(),
  responseGuide: z.string().trim().min(3).max(1500).optional(),
  nextStatus: z
    .enum(["novo", "abordado", "respondeu", "proposta", "fechado", "perdido"])
    .nullable()
    .optional(),
  pauseAfterReply: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

export async function PATCH(request: NextRequest) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = patchRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const db = await ensureDbInitialized();
  const updates: Partial<typeof agentRules.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.triggerIntent !== undefined)
    updates.triggerIntent = parsed.data.triggerIntent;
  if (parsed.data.responseGuide !== undefined)
    updates.responseGuide = parsed.data.responseGuide;
  if (parsed.data.nextStatus !== undefined)
    updates.nextStatus = parsed.data.nextStatus;
  if (parsed.data.pauseAfterReply !== undefined)
    updates.pauseAfterReply = parsed.data.pauseAfterReply ? 1 : 0;
  if (parsed.data.enabled !== undefined)
    updates.enabled = parsed.data.enabled ? 1 : 0;

  await db.update(agentRules).set(updates).where(eq(agentRules.id, parsed.data.id));
  const [updated] = await db
    .select()
    .from(agentRules)
    .where(eq(agentRules.id, parsed.data.id));

  return NextResponse.json({ rule: updated });
}

export async function DELETE(request: NextRequest) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }
  const db = await ensureDbInitialized();
  await db.delete(agentRules).where(eq(agentRules.id, id));
  return NextResponse.json({ ok: true });
}
