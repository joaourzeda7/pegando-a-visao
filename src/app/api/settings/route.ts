import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import {
  getAppSettings,
  getQuotaSummary,
  upsertSetting,
} from "@/lib/settings-server";

const updateSettingsSchema = z.object({
  whatsappTemplate: z.string().trim().min(5).max(1500).optional(),
  nichePresets: z.array(z.string().trim().min(2).max(50)).min(1).max(30).optional(),
  monthlySafeLimit: z.number().int().min(10).max(10000).optional(),
});

export async function GET() {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const [settings, quota] = await Promise.all([
    getAppSettings(),
    getQuotaSummary(),
  ]);

  return NextResponse.json({ settings, quota });
}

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

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Configurações inválidas." },
      { status: 400 }
    );
  }

  if (parsed.data.whatsappTemplate !== undefined) {
    await upsertSetting("whatsapp_template", parsed.data.whatsappTemplate);
  }
  if (parsed.data.nichePresets !== undefined) {
    await upsertSetting("niche_presets", JSON.stringify(parsed.data.nichePresets));
  }
  if (parsed.data.monthlySafeLimit !== undefined) {
    await upsertSetting("monthly_safe_limit", String(parsed.data.monthlySafeLimit));
  }

  const [settings, quota] = await Promise.all([
    getAppSettings(),
    getQuotaSummary(),
  ]);

  return NextResponse.json({ settings, quota });
}
