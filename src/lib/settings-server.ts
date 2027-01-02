import { eq } from "drizzle-orm";
import {
  DEFAULT_AGENT_RULES,
  DEFAULT_FOLLOWUP_TEMPLATES,
  DEFAULT_MONTHLY_FREE_QUOTA,
  DEFAULT_MONTHLY_SAFE_LIMIT,
  DEFAULT_NICHE_PRESETS,
  DEFAULT_TEMPLATE_VARIATIONS,
  DEFAULT_WHATSAPP_TEMPLATE,
  ESTIMATED_COST_PER_REQUEST_USD,
  type WhatsappProvider,
} from "./constants";
import { ensureDbInitialized } from "./db";
import { agentRules, apiUsage, appSettings } from "./db/schema";
import { randomUUID } from "crypto";

export interface WhatsappGatewayConfig {
  provider: WhatsappProvider;
  baseUrl: string;
  apiKey: string;
  instanceName: string;
  webhookSecret: string;
}

export interface AgentConfig {
  enabled: boolean;
  agentName: string;
  businessName: string;
  offerSummary: string;
  priceRange: string;
  portfolioUrl: string;
  tone: string;
  systemInstructions: string;
  maxReplyChars: number;
}

export interface OutreachConfig {
  delaySecondsMin: number;
  delaySecondsMax: number;
  dailyLimit: number;
  templateVariations: string[];
  followUpD1: string;
  followUpD3: string;
  followUpD7: string;
}

export interface AppSettingsData {
  whatsappTemplate: string;
  nichePresets: string[];
  monthlySafeLimit: number;
  whatsapp: WhatsappGatewayConfig;
  agent: AgentConfig;
  outreach: OutreachConfig;
  hasGeminiKey: boolean;
}

export interface QuotaSummary {
  month: string;
  requestsThisMonth: number;
  freeQuota: number;
  safeLimit: number;
  remainingFree: number;
  remainingSafe: number;
  billableRequests: number;
  estimatedCostUsd: number;
  hasGoogleApiKey: boolean;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export async function getAppSettings(): Promise<AppSettingsData> {
  const db = await ensureDbInitialized();
  const rows = await db.select().from(appSettings);
  const map = new Map(rows.map((r) => [r.key, r.value]));

  let nichePresets = DEFAULT_NICHE_PRESETS;
  const rawPresets = map.get("niche_presets");
  if (rawPresets) {
    try {
      const parsed = JSON.parse(rawPresets);
      if (Array.isArray(parsed) && parsed.length > 0) {
        nichePresets = parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
      }
    } catch {
      nichePresets = DEFAULT_NICHE_PRESETS;
    }
  }

  const parsedLimit = Number(map.get("monthly_safe_limit"));
  const monthlySafeLimit =
    Number.isFinite(parsedLimit) && parsedLimit >= 10 && parsedLimit <= 10000
      ? Math.floor(parsedLimit)
      : DEFAULT_MONTHLY_SAFE_LIMIT;

  const rawProvider = map.get("wa_provider") || process.env.WHATSAPP_PROVIDER || "evolution";
  const provider: WhatsappProvider =
    rawProvider === "zapi" || rawProvider === "uazapi" ? rawProvider : "evolution";

  const whatsapp: WhatsappGatewayConfig = {
    provider,
    baseUrl: map.get("wa_base_url") || process.env.WHATSAPP_BASE_URL || "",
    apiKey: map.get("wa_api_key") || process.env.WHATSAPP_API_KEY || "",
    instanceName: map.get("wa_instance_name") || process.env.WHATSAPP_INSTANCE_NAME || "pegando-a-visao",
    webhookSecret: map.get("wa_webhook_secret") || process.env.WHATSAPP_WEBHOOK_SECRET || "",
  };

  let agent: AgentConfig = {
    enabled: false,
    agentName: "Assistente Comercial",
    businessName: "Pegando a Visão Digital",
    offerSummary:
      "Landing pages rápidas e focadas em conversão para comércios locais receberem mais clientes pelo Google e Instagram direto no WhatsApp.",
    priceRange: "A partir de R$ 497 (entrega em até 5 dias)",
    portfolioUrl: "",
    tone: "Amigável, direto, consultivo e sem parecer robô",
    systemInstructions:
      "Responda sempre em português brasileiro, mensagens curtas (máximo 3 frases), faça no máximo 1 pergunta por vez para avançar a conversa.",
    maxReplyChars: 420,
  };
  const rawAgent = map.get("agent_config");
  if (rawAgent) {
    try {
      agent = { ...agent, ...JSON.parse(rawAgent) };
    } catch {
      // keep default
    }
  }

  let outreach: OutreachConfig = {
    delaySecondsMin: 35,
    delaySecondsMax: 65,
    dailyLimit: 40,
    templateVariations: DEFAULT_TEMPLATE_VARIATIONS,
    followUpD1: DEFAULT_FOLLOWUP_TEMPLATES[1],
    followUpD3: DEFAULT_FOLLOWUP_TEMPLATES[2],
    followUpD7: DEFAULT_FOLLOWUP_TEMPLATES[3],
  };
  const rawOutreach = map.get("outreach_config");
  if (rawOutreach) {
    try {
      const parsed = JSON.parse(rawOutreach);
      outreach = {
        ...outreach,
        ...parsed,
        templateVariations:
          Array.isArray(parsed.templateVariations) && parsed.templateVariations.length > 0
            ? parsed.templateVariations
            : DEFAULT_TEMPLATE_VARIATIONS,
      };
    } catch {
      // keep default
    }
  }

  return {
    whatsappTemplate: map.get("whatsapp_template") || DEFAULT_WHATSAPP_TEMPLATE,
    nichePresets,
    monthlySafeLimit,
    whatsapp,
    agent,
    outreach,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}

export async function ensureDefaultAgentRules(): Promise<void> {
  const db = await ensureDbInitialized();
  const existing = await db.select({ id: agentRules.id }).from(agentRules);
  if (existing.length > 0) return;

  const now = Date.now();
  for (let i = 0; i < DEFAULT_AGENT_RULES.length; i++) {
    const seed = DEFAULT_AGENT_RULES[i];
    await db.insert(agentRules).values({
      id: randomUUID(),
      title: seed.title,
      triggerIntent: seed.triggerIntent,
      responseGuide: seed.responseGuide,
      nextStatus: seed.nextStatus,
      pauseAfterReply: seed.pauseAfterReply ? 1 : 0,
      priority: i + 1,
      enabled: 1,
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function upsertSetting(key: string, value: string): Promise<void> {
  const db = await ensureDbInitialized();
  const now = Date.now();
  await db
    .insert(appSettings)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { value, updatedAt: now },
    });
}

export async function getQuotaSummary(): Promise<QuotaSummary> {
  const db = await ensureDbInitialized();
  const settings = await getAppSettings();
  const month = getCurrentMonthKey();

  const rows = await db
    .select()
    .from(apiUsage)
    .where(eq(apiUsage.month, month));

  const requestsThisMonth = rows.length;
  const freeQuota = DEFAULT_MONTHLY_FREE_QUOTA;
  const safeLimit = settings.monthlySafeLimit;
  const remainingFree = Math.max(0, freeQuota - requestsThisMonth);
  const remainingSafe = Math.max(0, safeLimit - requestsThisMonth);
  const billableRequests = Math.max(0, requestsThisMonth - freeQuota);
  const estimatedCostUsd = Number(
    (billableRequests * ESTIMATED_COST_PER_REQUEST_USD).toFixed(2)
  );

  return {
    month,
    requestsThisMonth,
    freeQuota,
    safeLimit,
    remainingFree,
    remainingSafe,
    billableRequests,
    estimatedCostUsd,
    hasGoogleApiKey: Boolean(process.env.SERPER_API_KEY?.trim()),
  };
}
