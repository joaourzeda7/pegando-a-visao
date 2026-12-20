import { eq } from "drizzle-orm";
import {
  DEFAULT_MONTHLY_FREE_QUOTA,
  DEFAULT_MONTHLY_SAFE_LIMIT,
  DEFAULT_NICHE_PRESETS,
  DEFAULT_WHATSAPP_TEMPLATE,
  ESTIMATED_COST_PER_REQUEST_USD,
} from "./constants";
import { ensureDbInitialized } from "./db";
import { apiUsage, appSettings } from "./db/schema";

export interface AppSettingsData {
  whatsappTemplate: string;
  nichePresets: string[];
  monthlySafeLimit: number;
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

  return {
    whatsappTemplate: map.get("whatsapp_template") || DEFAULT_WHATSAPP_TEMPLATE,
    nichePresets,
    monthlySafeLimit,
  };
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
    hasGoogleApiKey: Boolean(process.env.GOOGLE_PLACES_API_KEY?.trim()),
  };
}
