import { createHash, randomUUID } from "crypto";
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
  page: z.number().int().min(1).max(20).optional(),
  ll: z.string().trim().max(80).optional(),
  demo: z.boolean().optional(),
});

interface SerperPlaceResult {
  position?: number;
  title?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  phoneNumber?: string;
  website?: string;
  url?: string;
  domain?: string;
  bookingLinks?: Array<string | { url?: string; link?: string }>;
  menuLink?: string;
  orderLinks?: Array<string | { url?: string; link?: string }>;
  rating?: number;
  ratingCount?: number;
  category?: string;
  cid?: string;
  placeId?: string;
}

function extractCandidateWebsite(p: SerperPlaceResult): string | null {
  if (p.website?.trim()) return p.website.trim();
  if (p.url?.trim()) return p.url.trim();
  if (p.domain?.trim()) return p.domain.trim();
  if (p.menuLink?.trim()) return p.menuLink.trim();

  const listSources = [p.bookingLinks, p.orderLinks];
  for (const list of listSources) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      if (typeof item === "string" && item.trim()) return item.trim();
      if (item && typeof item === "object") {
        const link = item.url || item.link;
        if (typeof link === "string" && link.trim()) return link.trim();
      }
    }
  }
  return null;
}

interface SerperPlacesResponse {
  places?: SerperPlaceResult[];
  searchParameters?: { ll?: string };
  ll?: string;
  message?: string;
  statusCode?: number;
}

function resolveMapsLl(
  rawPlaces: SerperPlaceResult[],
  fallbackLl?: string | null
): string | null {
  if (fallbackLl && fallbackLl.startsWith("@")) return fallbackLl;
  const coords = rawPlaces.filter(
    (p) =>
      typeof p.latitude === "number" &&
      Number.isFinite(p.latitude) &&
      typeof p.longitude === "number" &&
      Number.isFinite(p.longitude)
  );
  if (coords.length === 0) return null;
  const avgLat =
    coords.reduce((sum, p) => sum + (p.latitude as number), 0) / coords.length;
  const avgLng =
    coords.reduce((sum, p) => sum + (p.longitude as number), 0) / coords.length;
  return `@${avgLat.toFixed(6)},${avgLng.toFixed(6)},13z`;
}

function buildPlaceId(p: SerperPlaceResult, city: string): string {
  if (p.cid) return `cid:${p.cid}`;
  if (p.placeId) return `pid:${p.placeId}`;
  const hash = createHash("sha1")
    .update(`${p.title || ""}|${p.address || ""}|${city}`.toLowerCase())
    .digest("hex")
    .slice(0, 16);
  return `serper:${hash}`;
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

  const { niche, city, demo, ll } = parsed.data;
  const page = parsed.data.page ?? 1;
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
      nextPage: null,
      isDemo: true,
      quota,
    });
  }

  const apiKey = process.env.SERPER_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "SERPER_API_KEY não configurada. Crie sua chave grátis (sem cartão) em serper.dev e adicione no .env.local ou na Vercel — ou clique em Demo.",
        code: "MISSING_API_KEY",
      },
      { status: 400 }
    );
  }

  // Enforce safe limit to protect free credits
  const quotaBefore = await getQuotaSummary();
  if (quotaBefore.requestsThisMonth >= quotaBefore.safeLimit) {
    return NextResponse.json(
      {
        error: `Trava de segurança atingida (${quotaBefore.requestsThisMonth}/${quotaBefore.safeLimit} buscas neste mês). Aumente o limite em Configurações se quiser continuar.`,
        code: "SAFE_LIMIT_REACHED",
        quota: quotaBefore,
      },
      { status: 429 }
    );
  }

  const query = `${niche} em ${city}`;
  const serperPayload: Record<string, unknown> = {
    q: query,
    gl: "br",
    hl: "pt-br",
    page,
  };
  if (ll && ll.startsWith("@")) {
    serperPayload.ll = ll;
  }

  let serperRes: Response;
  try {
    serperRes = await fetch("https://google.serper.dev/maps", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify(serperPayload),
      cache: "no-store",
    });
  } catch (err) {
    console.error("Serper network error:", err);
    return NextResponse.json(
      { error: "Falha de rede ao consultar o Serper.dev." },
      { status: 502 }
    );
  }

  const data = (await serperRes.json().catch(() => ({}))) as SerperPlacesResponse;
  if (!serperRes.ok) {
    console.error("Serper API error:", serperRes.status, data);
    return NextResponse.json(
      {
        error:
          data.message ||
          `Serper.dev retornou erro ${serperRes.status}. Verifique sua SERPER_API_KEY.`,
      },
      { status: 502 }
    );
  }

  const rawPlaces = Array.isArray(data.places) ? data.places : [];

  // Record usage right after a successful Serper response
  const isOverFreeTier = quotaBefore.requestsThisMonth >= quotaBefore.freeQuota;
  await db.insert(apiUsage).values({
    id: randomUUID(),
    month: getCurrentMonthKey(),
    endpoint: "serper_maps",
    query: `${query} (p.${page})`,
    resultsCount: rawPlaces.length,
    estimatedCostUsd: isOverFreeTier ? ESTIMATED_COST_PER_REQUEST_USD : 0,
    createdAt: Date.now(),
  });

  const mapped = rawPlaces
    .filter((p) => Boolean(p.title?.trim()))
    .map((p) => {
      const classified = classifyWebPresence(extractCandidateWebsite(p));
      const mapsUrl = p.cid
        ? `https://www.google.com/maps?cid=${encodeURIComponent(p.cid)}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${p.title} ${p.address || city}`
          )}`;

      return {
        placeId: buildPlaceId(p, city),
        name: p.title!.trim(),
        niche,
        city,
        address: p.address || null,
        phone: p.phoneNumber || null,
        website: classified.cleanUrl,
        webPresence: classified.webPresence,
        webPresenceLabel: classified.webPresenceLabel,
        rating: typeof p.rating === "number" ? p.rating : null,
        userRatingCount:
          typeof p.ratingCount === "number" ? p.ratingCount : null,
        googleMapsUri: sanitizeExternalUrl(mapsUrl),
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
  const resolvedLl = resolveMapsLl(
    rawPlaces,
    ll || data.searchParameters?.ll || data.ll
  );

  return NextResponse.json({
    places: results,
    nextPage: rawPlaces.length >= 10 && page < 10 && resolvedLl ? page + 1 : null,
    ll: resolvedLl,
    isDemo: false,
    quota,
  });
}
