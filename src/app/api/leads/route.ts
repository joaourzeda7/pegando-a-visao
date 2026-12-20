import { randomUUID } from "crypto";
import { desc, inArray } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAuthenticatedServer } from "@/lib/auth";
import { ensureDbInitialized } from "@/lib/db";
import { leadHistory, leads } from "@/lib/db/schema";
import { classifyWebPresence, sanitizeExternalUrl } from "@/lib/web-presence";

const leadInputSchema = z.object({
  placeId: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(200),
  niche: z.string().trim().min(1).max(100),
  city: z.string().trim().min(1).max(120),
  address: z.string().trim().max(300).nullable().optional(),
  phone: z.string().trim().max(60).nullable().optional(),
  website: z.string().trim().max(400).nullable().optional(),
  rating: z.number().min(0).max(5).nullable().optional(),
  userRatingCount: z.number().int().min(0).nullable().optional(),
  googleMapsUri: z.string().trim().max(500).nullable().optional(),
});

const createLeadsSchema = z.union([
  leadInputSchema,
  z.object({ items: z.array(leadInputSchema).min(1).max(60) }),
]);

export async function GET() {
  if (!(await isAuthenticatedServer())) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const db = await ensureDbInitialized();
  const rows = await db.select().from(leads).orderBy(desc(leads.updatedAt));
  return NextResponse.json({ leads: rows });
}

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

  const parsed = createLeadsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados de lead inválidos." },
      { status: 400 }
    );
  }

  const items = "items" in parsed.data ? parsed.data.items : [parsed.data];
  const db = await ensureDbInitialized();

  const placeIds = items.map((i) => i.placeId);
  const existing = await db
    .select({ placeId: leads.placeId })
    .from(leads)
    .where(inArray(leads.placeId, placeIds));
  const existingSet = new Set(existing.map((e) => e.placeId));

  const now = Date.now();
  const toInsert = items.filter((item) => !existingSet.has(item.placeId));
  const createdLeads = [];

  for (const item of toInsert) {
    // Prevent duplicates inside the same batch
    if (existingSet.has(item.placeId)) continue;
    existingSet.add(item.placeId);

    const classified = classifyWebPresence(item.website);
    const id = randomUUID();
    const row = {
      id,
      placeId: item.placeId,
      name: item.name,
      niche: item.niche,
      city: item.city,
      address: item.address || null,
      phone: item.phone || null,
      website: classified.cleanUrl,
      webPresence: classified.webPresence,
      webPresenceLabel: classified.webPresenceLabel,
      rating: item.rating ?? null,
      userRatingCount: item.userRatingCount ?? null,
      googleMapsUri: sanitizeExternalUrl(item.googleMapsUri),
      status: "novo",
      notes: "",
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(leads).values(row).onConflictDoNothing();
    await db.insert(leadHistory).values({
      id: randomUUID(),
      leadId: id,
      type: "created",
      content: `Lead garimpado em ${item.city} (${item.niche}) — ${classified.webPresenceLabel}.`,
      createdAt: now,
    });
    createdLeads.push(row);
  }

  return NextResponse.json(
    {
      createdCount: createdLeads.length,
      skippedCount: items.length - createdLeads.length,
      leads: createdLeads,
    },
    { status: 201 }
  );
}
