import { randomUUID } from "crypto";
import { inArray } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import { ESTIMATED_COST_PER_REQUEST_USD } from "@/lib/constants";
import { ensureDbInitialized } from "@/lib/db";
import { apiUsage, leads } from "@/lib/db/schema";
import { generateDemoPlaces, type GarimpoPlace } from "@/lib/demo-places";
import { getCurrentMonthKey, getQuotaSummary } from "@/lib/settings-server";
import { classifyWebPresence, sanitizeExternalUrl } from "@/lib/web-presence";

const searchSchema = z.object({
  niche: z.string().trim().min(2, "Informe o nicho.").max(80),
  city: z.string().trim().min(2, "Informe a cidade ou bairro.").max(100),
  pageToken: z.string().trim().optional(),
  demo: z.boolean().optional(),
});

interface GooglePlaceResult {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
}

interface GoogleSearchTextResponse {
  places?: GooglePlaceResult[];
  nextPageToken?: string;
  error?: { message?: string; status?: string };
}

export async function POST(request: NextRequest) {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const parsed = searchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados de busca inválidos." },
      { status: 400 }
    );
  }

  const { niche, city, pageToken, demo } = parsed.data;
  const db = await ensureDbInitialized();

  // Demo mode (explicit user choice, zero API cost)
  if (demo) {
    const demoItems = generateDemoPlaces(niche, city);
    const placeIds = demoItems.map((i) => i.placeId);
    const existing =
      placeIds.length > 0
        ? await db
            .select({ placeId: leads.placeId })
            .from(leads)
            .where(inArray(leads.placeId, placeIds))
        : [];
    const existingSet = new Set(existing.map((e) => e.placeId));

    const results: GarimpoPlace[] = demoItems.map((item) => ({
      ...item,
      alreadyInCrm: existingSet.has(item.placeId),
    }));

    const quota = await getQuotaSummary();
    return NextResponse.json({
      places: results,
      nextPageToken: null,
      isDemo: true,
      quota,
    });
  }

  const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GOOGLE_PLACES_API_KEY não configurada. Adicione a chave no arquivo .env.local (ou nas variáveis da Vercel) ou use o Modo Demo.",
        code: "MISSING_API_KEY",
      },
      { status: 400 }
    );
  }

  // Enforce monthly safe limit to protect user's Google Cloud free tier
  const quotaBefore = await getQuotaSummary();
  if (quotaBefore.requestsThisMonth >= quotaBefore.safeLimit) {
    return NextResponse.json(
      {
        error: `Trava de segurança atingida (${quotaBefore.requestsThisMonth}/${quotaBefore.safeLimit} chamadas neste mês). Aumente o limite em Configurações se quiser continuar.`,
        code: "SAFE_LIMIT_REACHED",
        quota: quotaBefore,
      },
      { status: 429 }
    );
  }

  const textQuery = `${niche} em ${city}`;
  const payload: Record<string, unknown> = {
    textQuery,
    languageCode: "pt-BR",
    regionCode: "BR",
    pageSize: 20,
  };
  if (pageToken) {
    payload.pageToken = pageToken;
  }

  // Request only the exact fields we use to stay lean
  const fieldMask = [
    "places.id",
    "places.displayName",
    "places.formattedAddress",
    "places.nationalPhoneNumber",
    "places.internationalPhoneNumber",
    "places.websiteUri",
    "places.rating",
    "places.userRatingCount",
    "places.googleMapsUri",
    "nextPageToken",
  ].join(",");

  let googleRes: Response;
  try {
    googleRes = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": fieldMask,
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  } catch (err) {
    console.error("Google Places network error:", err);
    return NextResponse.json(
      { error: "Falha de rede ao consultar a Google Places API." },
      { status: 502 }
    );
  }

  const data = (await googleRes.json().catch(() => ({}))) as GoogleSearchTextResponse;
  if (!googleRes.ok) {
    console.error("Google Places API error:", googleRes.status, data);
    return NextResponse.json(
      {
        error:
          data.error?.message ||
          `Google Places API retornou erro ${googleRes.status}. Verifique se a Places API (New) está ativada e com faturamento habilitado.`,
      },
      { status: 502 }
    );
  }

  const rawPlaces = Array.isArray(data.places) ? data.places : [];

  // Record usage right after a successful Google API response
  const isOverFreeTier = quotaBefore.requestsThisMonth >= quotaBefore.freeQuota;
  await db.insert(apiUsage).values({
    id: randomUUID(),
    month: getCurrentMonthKey(),
    endpoint: "places_text_search",
    query: textQuery,
    resultsCount: rawPlaces.length,
    estimatedCostUsd: isOverFreeTier ? ESTIMATED_COST_PER_REQUEST_USD : 0,
    createdAt: Date.now(),
  });

  const mapped = rawPlaces
    .filter((p) => Boolean(p.id && p.displayName?.text))
    .map((p) => {
      const classified = classifyWebPresence(p.websiteUri);
      return {
        placeId: p.id!,
        name: p.displayName!.text!.trim(),
        niche,
        city,
        address: p.formattedAddress || null,
        phone: p.nationalPhoneNumber || p.internationalPhoneNumber || null,
        website: classified.cleanUrl,
        webPresence: classified.webPresence,
        webPresenceLabel: classified.webPresenceLabel,
        rating: typeof p.rating === "number" ? p.rating : null,
        userRatingCount:
          typeof p.userRatingCount === "number" ? p.userRatingCount : null,
        googleMapsUri: sanitizeExternalUrl(p.googleMapsUri),
      };
    });

  const placeIds = mapped.map((m) => m.placeId);
  const existing =
    placeIds.length > 0
      ? await db
          .select({ placeId: leads.placeId })
          .from(leads)
          .where(inArray(leads.placeId, placeIds))
      : [];
  const existingSet = new Set(existing.map((e) => e.placeId));

  const results: GarimpoPlace[] = mapped.map((item) => ({
    ...item,
    alreadyInCrm: existingSet.has(item.placeId),
  }));

  const quota = await getQuotaSummary();

  return NextResponse.json({
    places: results,
    nextPageToken: data.nextPageToken || null,
    isDemo: false,
    quota,
  });
}
