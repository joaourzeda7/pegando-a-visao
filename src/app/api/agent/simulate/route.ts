import { asc } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { runSalesAgent } from "@/lib/ai-agent";
import { isAuthenticatedServer } from "@/lib/auth";
import { ensureDbInitialized } from "@/lib/db";
import { agentRules } from "@/lib/db/schema";
import { ensureDefaultAgentRules, getAppSettings } from "@/lib/settings-server";

const simulateSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  leadName: z.string().trim().max(120).optional(),
  leadNiche: z.string().trim().max(100).optional(),
  leadCity: z.string().trim().max(100).optional(),
  history: z
    .array(
      z.object({
        direction: z.enum(["inbound", "outbound"]),
        sender: z.enum(["lead", "agent", "human"]),
        content: z.string(),
      })
    )
    .optional(),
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

  const parsed = simulateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Mensagem inválida." },
      { status: 400 }
    );
  }

  const db = await ensureDbInitialized();
  await ensureDefaultAgentRules();
  const [settings, rules] = await Promise.all([
    getAppSettings(),
    db.select().from(agentRules).orderBy(asc(agentRules.priority)),
  ]);

  const result = await runSalesAgent({
    agentConfig: settings.agent,
    rules,
    lead: {
      name: parsed.data.leadName || "Barbearia do Zé",
      niche: parsed.data.leadNiche || "Barbearia",
      city: parsed.data.leadCity || "Goiânia",
      webPresenceLabel: "Sem site",
      status: "abordado",
    },
    history: parsed.data.history || [],
    incomingMessage: parsed.data.message,
  });

  return NextResponse.json({ result });
}
