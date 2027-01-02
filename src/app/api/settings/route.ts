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
  whatsapp: z
    .object({
      provider: z.enum(["evolution", "zapi", "uazapi"]),
      baseUrl: z.string().trim().max(400),
      apiKey: z.string().trim().max(300),
      instanceName: z.string().trim().max(120),
      webhookSecret: z.string().trim().max(120),
    })
    .optional(),
  agent: z
    .object({
      enabled: z.boolean(),
      agentName: z.string().trim().min(1).max(80),
      businessName: z.string().trim().min(1).max(120),
      offerSummary: z.string().trim().min(5).max(1000),
      priceRange: z.string().trim().max(200),
      portfolioUrl: z.string().trim().max(300),
      tone: z.string().trim().max(200),
      systemInstructions: z.string().trim().max(2000),
      maxReplyChars: z.number().int().min(80).max(1500),
    })
    .optional(),
  outreach: z
    .object({
      delaySecondsMin: z.number().int().min(5).max(300),
      delaySecondsMax: z.number().int().min(5).max(600),
      dailyLimit: z.number().int().min(1).max(500),
      templateVariations: z.array(z.string().trim().min(5).max(1500)).min(1).max(10),
      followUpD1: z.string().trim().max(1500),
      followUpD3: z.string().trim().max(1500),
      followUpD7: z.string().trim().max(1500),
    })
    .optional(),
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
  if (parsed.data.whatsapp !== undefined) {
    await upsertSetting("wa_provider", parsed.data.whatsapp.provider);
    await upsertSetting("wa_base_url", parsed.data.whatsapp.baseUrl);
    await upsertSetting("wa_api_key", parsed.data.whatsapp.apiKey);
    await upsertSetting("wa_instance_name", parsed.data.whatsapp.instanceName);
    await upsertSetting("wa_webhook_secret", parsed.data.whatsapp.webhookSecret);
  }
  if (parsed.data.agent !== undefined) {
    await upsertSetting("agent_config", JSON.stringify(parsed.data.agent));
  }
  if (parsed.data.outreach !== undefined) {
    await upsertSetting("outreach_config", JSON.stringify(parsed.data.outreach));
  }

  const [settings, quota] = await Promise.all([
    getAppSettings(),
    getQuotaSummary(),
  ]);

  return NextResponse.json({ settings, quota });
}
