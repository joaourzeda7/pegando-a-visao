import type { LeadStatus } from "./constants";
import type { AgentRuleRow, LeadRow, WhatsappMessageRow } from "./db/schema";
import type { AgentConfig } from "./settings-server";

export interface AgentReplyOutput {
  reply: string;
  matchedRuleId: string | null;
  matchedRuleTitle: string | null;
  suggestedStatus: LeadStatus | null;
  shouldPauseAgent: boolean;
  engine: "gemini" | "rules_fallback";
  fallbackReason?: string;
}

function matchRuleByKeywords(
  messageText: string,
  rules: AgentRuleRow[]
): AgentRuleRow | null {
  const normalized = messageText.toLowerCase();
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const keywords = rule.triggerIntent
      .split(",")
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);
    if (keywords.some((kw) => normalized.includes(kw))) {
      return rule;
    }
  }
  return null;
}

function buildFallbackReply(
  agentConfig: AgentConfig,
  lead: Partial<LeadRow>,
  matched: AgentRuleRow | null,
  fallbackReason?: string
): AgentReplyOutput {
  if (matched) {
    let reply = matched.responseGuide;
    if (agentConfig.portfolioUrl && reply.toLowerCase().includes("portf")) {
      reply += `\n\nLink do portfólio: ${agentConfig.portfolioUrl}`;
    }
    return {
      reply: reply.slice(0, agentConfig.maxReplyChars),
      matchedRuleId: matched.id,
      matchedRuleTitle: matched.title,
      suggestedStatus: (matched.nextStatus as LeadStatus | null) || null,
      shouldPauseAgent: Boolean(matched.pauseAfterReply),
      engine: "rules_fallback",
      fallbackReason,
    };
  }

  const business = lead.name || "sua empresa";
  const intro =
    agentConfig.businessName.trim() &&
    agentConfig.businessName.trim().toLowerCase() !== agentConfig.agentName.trim().toLowerCase()
      ? `${agentConfig.agentName} da ${agentConfig.businessName}`
      : agentConfig.agentName;
  return {
    reply: `Oi! Aqui é ${intro}. Recebi sua mensagem sobre a ${business}! ${agentConfig.offerSummary} Quer que eu te mande um exemplo rápido de como ficaria?`.slice(
      0,
      agentConfig.maxReplyChars
    ),
    matchedRuleId: null,
    matchedRuleTitle: null,
    suggestedStatus: "respondeu",
    shouldPauseAgent: false,
    engine: "rules_fallback",
    fallbackReason,
  };
}

export async function runSalesAgent(params: {
  agentConfig: AgentConfig;
  rules: AgentRuleRow[];
  lead: Partial<LeadRow>;
  history: Array<Pick<WhatsappMessageRow, "direction" | "sender" | "content">>;
  incomingMessage: string;
  isFirstLeadReply?: boolean;
}): Promise<AgentReplyOutput> {
  const { agentConfig, rules, lead, history, incomingMessage } = params;
  const isFirstLeadReply =
    params.isFirstLeadReply !== undefined
      ? params.isFirstLeadReply
      : history.filter((m) => m.direction === "inbound").length === 0;

  const activeRules = rules
    .filter((r) => r.enabled === 1)
    .filter((r) => (r.firstReplyOnly === 1 ? isFirstLeadReply : true))
    .sort((a, b) => a.priority - b.priority);
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  if (!geminiKey) {
    const matched = matchRuleByKeywords(incomingMessage, activeRules);
    return buildFallbackReply(agentConfig, lead, matched, "GEMINI_API_KEY não configurada");
  }

  const rulesPrompt = activeRules
    .map(
      (r, idx) =>
        `[${idx + 1}] ID="${r.id}" | Cenário: "${r.title}" | Quando o cliente disser/indicar: "${r.triggerIntent}" | Como responder: "${r.responseGuide}" | Status sugerido: ${
          r.nextStatus || "manter"
        } | Pausar IA depois: ${r.pauseAfterReply ? "sim" : "não"}`
    )
    .join("\n");

  const historyText = history
    .slice(-8)
    .map((m) => `${m.direction === "inbound" ? "Cliente" : "Você"}: ${m.content}`)
    .join("\n");

  const hasDistinctBusiness =
    agentConfig.businessName.trim().length > 0 &&
    agentConfig.businessName.trim().toLowerCase() !==
      agentConfig.agentName.trim().toLowerCase();

  const identityLine = hasDistinctBusiness
    ? `Você é ${agentConfig.agentName}, da ${agentConfig.businessName}.`
    : `Você é ${agentConfig.agentName}, profissional autônomo. Apresente-se APENAS pelo seu nome (ex: "Sou o ${agentConfig.agentName}") — NUNCA diga "${agentConfig.agentName} da ..." nem mencione agência.`;

  const systemPrompt = `${identityLine}
REGRA ABSOLUTA: Você É a própria pessoa conversando no WhatsApp. NUNCA revele nem dê a entender que é um bot, robô, IA ou assistente automático, e NUNCA diga frases como "vou assumir a partir daqui" ou "vou transferir o atendimento".
Oferta: ${agentConfig.offerSummary}
Faixa de preço: ${agentConfig.priceRange || "Sob consulta"}
Portfólio: ${agentConfig.portfolioUrl || "Não informado"}
Tom de voz: ${agentConfig.tone}
Regras gerais: ${agentConfig.systemInstructions}
Limite máximo de caracteres na resposta: ${agentConfig.maxReplyChars}

Dados do Lead atual:
- Nome da empresa: ${lead.name || "Comércio local"}
- Nicho: ${lead.niche || "Negócio local"}
- Cidade: ${lead.city || "Região"}
- Presença Web: ${lead.webPresenceLabel || "Sem site"}
- Status atual no CRM: ${lead.status || "novo"}

Playbook de Respostas Treinadas (em ORDEM DE PRIORIDADE — [1] tem a maior prioridade. Se o cliente misturar recusa/desinteresse/objeção com outra pergunta, ex: "não quero agora, mas quanto custa?", PRIORIZE SEMPRE a regra de recusa/objeção/opt-out de maior prioridade. Respeite rigorosamente as regras de tom de voz, incluindo não usar emojis quando solicitado):
${rulesPrompt || "Nenhuma regra específica cadastrada."}

Turno atual da conversa: ${isFirstLeadReply ? "1ª resposta do lead" : "Continuação da conversa (2ª resposta ou mais)"}

Histórico recente da conversa:
${historyText || "(Início de conversa)"}

Responda APENAS com um JSON válido no seguinte formato (sem markdown):
{
  "reply": "texto curto e natural para enviar no WhatsApp",
  "matchedRuleId": "ID da regra usada ou null",
  "suggestedStatus": "novo | abordado | respondeu | proposta | fechado | perdido | null",
  "shouldPauseAgent": false
}`;

  const modelsToTry = ["gemini-3.5-flash-lite", "gemini-flash-latest"];
  let lastReason = "Erro desconhecido";

  for (const modelName of modelsToTry) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
          geminiKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${systemPrompt}\n\nNova mensagem recebida do cliente:\n"${incomingMessage}"`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.4,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (!res.ok) {
        lastReason = `${modelName} HTTP ${res.status}`;
        continue;
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const rawText = (json.candidates?.[0]?.content?.parts?.[0]?.text || "")
        .replace(/^```json\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();

      if (!rawText) {
        lastReason = `${modelName} resposta vazia`;
        continue;
      }

      const parsed = JSON.parse(rawText) as {
        reply?: string;
        matchedRuleId?: string | null;
        suggestedStatus?: string | null;
        shouldPauseAgent?: boolean;
      };

      const matchedRule = parsed.matchedRuleId
        ? activeRules.find((r) => r.id === parsed.matchedRuleId) || null
        : null;

      const validStatuses = new Set([
        "novo",
        "abordado",
        "respondeu",
        "proposta",
        "fechado",
        "perdido",
      ]);
      const suggestedStatus =
        parsed.suggestedStatus && validStatuses.has(parsed.suggestedStatus)
          ? (parsed.suggestedStatus as LeadStatus)
          : (matchedRule?.nextStatus as LeadStatus | null) || null;

      return {
        reply:
          (parsed.reply || "").trim().slice(0, agentConfig.maxReplyChars) ||
          buildFallbackReply(agentConfig, lead, matchedRule).reply,
        matchedRuleId: matchedRule?.id || null,
        matchedRuleTitle: matchedRule?.title || null,
        suggestedStatus,
        shouldPauseAgent:
          Boolean(parsed.shouldPauseAgent) || Boolean(matchedRule?.pauseAfterReply),
        engine: "gemini",
      };
    } catch (err) {
      lastReason = err instanceof Error ? `${modelName}: ${err.message}` : `${modelName} erro`;
    }
  }

  const matched = matchRuleByKeywords(incomingMessage, activeRules);
  return buildFallbackReply(agentConfig, lead, matched, lastReason);
}
