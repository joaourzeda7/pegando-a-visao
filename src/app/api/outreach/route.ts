import { asc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import { ensureDbInitialized } from "@/lib/db";
import { leads, outreachQueue } from "@/lib/db/schema";
import { enqueueLeadsForOutreach, processNextOutreachItem } from "@/lib/outreach";

export async function GET() {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const db = await ensureDbInitialized();
  const [items, allLeads] = await Promise.all([
    db.select().from(outreachQueue).orderBy(asc(outreachQueue.scheduledFor)),
    db.select().from(leads),
  ]);

  const leadMap = new Map(allLeads.map((l) => [l.id, l]));
  const enriched = items.map((item) => {
    const lead = leadMap.get(item.leadId);
    return {
      ...item,
      leadName: lead?.name || "Lead removido",
      leadPhone: lead?.phone || null,
      leadCity: lead?.city || "",
      leadStatus: lead?.status || "novo",
    };
  });

  return NextResponse.json({ queue: enriched });
}

const postSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("enqueue"),
    leadIds: z.array(z.string().min(1)).min(1).max(100),
    scheduleFollowUps: z.boolean().default(true),
  }),
  z.object({
    action: z.literal("process_next"),
  }),
]);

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

  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Requisição inválida." },
      { status: 400 }
    );
  }

  if (parsed.data.action === "enqueue") {
    const res = await enqueueLeadsForOutreach({
      leadIds: parsed.data.leadIds,
      scheduleFollowUps: parsed.data.scheduleFollowUps,
    });
    return NextResponse.json(res);
  }

  const result = await processNextOutreachItem();
  return NextResponse.json(result);
}

export async function DELETE(request: NextRequest) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id");
  const mode = request.nextUrl.searchParams.get("mode");
  const db = await ensureDbInitialized();

  if (mode === "clear_done") {
    await db.delete(outreachQueue).where(eq(outreachQueue.status, "sent"));
    await db.delete(outreachQueue).where(eq(outreachQueue.status, "cancelled"));
    return NextResponse.json({ ok: true });
  }

  if (!id) {
    return NextResponse.json({ error: "ID obrigatório." }, { status: 400 });
  }

  await db
    .update(outreachQueue)
    .set({ status: "cancelled" })
    .where(eq(outreachQueue.id, id));
  return NextResponse.json({ ok: true });
}
