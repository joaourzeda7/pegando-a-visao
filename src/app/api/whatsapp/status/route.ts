import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import { getAppSettings } from "@/lib/settings-server";
import {
  fetchWhatsappQrCode,
  getWhatsappConnectionStatus,
  sendWhatsappText,
} from "@/lib/whatsapp-gateway";

export async function GET() {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }
  const settings = await getAppSettings();
  const status = await getWhatsappConnectionStatus(settings.whatsapp);
  return NextResponse.json({ status });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("qr") }),
  z.object({
    action: z.literal("test_send"),
    phone: z.string().trim().min(8).max(30),
    message: z.string().trim().min(1).max(1000),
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

  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Ação inválida." },
      { status: 400 }
    );
  }

  const settings = await getAppSettings();
  if (parsed.data.action === "qr") {
    const qr = await fetchWhatsappQrCode(settings.whatsapp);
    return NextResponse.json(qr, { status: qr.ok ? 200 : 400 });
  }

  const sent = await sendWhatsappText(
    settings.whatsapp,
    parsed.data.phone,
    parsed.data.message
  );
  return NextResponse.json(sent, { status: sent.ok ? 200 : 400 });
}
