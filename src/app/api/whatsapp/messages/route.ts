import { randomUUID } from "crypto";
import { asc, desc, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import { ensureDbInitialized } from "@/lib/db";
import { leadHistory, leads, whatsappMessages } from "@/lib/db/schema";
import { getAppSettings } from "@/lib/settings-server";
import { normalizeWhatsappPhone, sendWhatsappText } from "@/lib/whatsapp-gateway";

export async function GET(request: NextRequest) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const db = await ensureDbInitialized();
  const leadId = request.nextUrl.searchParams.get("leadId");

  if (leadId) {
    const messages = await db
      .select()
      .from(whatsappMessages)
      .where(eq(whatsappMessages.leadId, leadId))
      .orderBy(asc(whatsappMessages.createdAt));
    return NextResponse.json({ messages });
  }

  const messages = await db
    .select()
    .from(whatsappMessages)
    .orderBy(desc(whatsappMessages.createdAt))
    .limit(200);
  return NextResponse.json({ messages });
}

const sendSchema = z.object({
  leadId: z.string().min(1),
  text: z.string().trim().min(1).max(2000),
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

  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const db = await ensureDbInitialized();
  const [lead] = await db
    .select()
    .from(leads)
    .where(eq(leads.id, parsed.data.leadId))
    .limit(1);

  if (!lead || !lead.phone) {
    return NextResponse.json(
      { error: "Lead não encontrado ou sem telefone." },
      { status: 404 }
    );
  }

  const settings = await getAppSettings();
  const sendRes = await sendWhatsappText(settings.whatsapp, lead.phone, parsed.data.text);
  if (!sendRes.ok) {
    return NextResponse.json(
      { error: sendRes.error || "Erro ao enviar mensagem." },
      { status: 400 }
    );
  }

  const now = Date.now();
  const phone = normalizeWhatsappPhone(lead.phone) || lead.phone;
  const msgRow = {
    id: randomUUID(),
    leadId: lead.id,
    remotePhone: phone,
    direction: "outbound",
    sender: "human",
    content: parsed.data.text,
    status: "sent",
    providerMessageId: sendRes.providerMessageId || null,
    createdAt: now,
  };

  await db.insert(whatsappMessages).values(msgRow);
  await db
    .update(leads)
    .set({
      lastContactAt: now,
      status: lead.status === "novo" ? "abordado" : lead.status,
      updatedAt: now,
    })
    .where(eq(leads.id, lead.id));

  await db.insert(leadHistory).values({
    id: randomUUID(),
    leadId: lead.id,
    type: "whatsapp",
    content: `Mensagem manual enviada: "${parsed.data.text.slice(0, 180)}"`,
    createdAt: now,
  });

  return NextResponse.json({ message: msgRow });
}
