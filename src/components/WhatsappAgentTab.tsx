"use client";

import {
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  Copy,
  MessageSquare,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CRM_STATUSES, type LeadStatus, type WhatsappProvider } from "@/lib/constants";
import type {
  AgentRuleRow,
  LeadRow,
  WhatsappMessageRow,
} from "@/lib/db/schema";
import type { AppSettingsData } from "@/lib/settings-server";

interface WhatsappAgentTabProps {
  settings: AppSettingsData;
  leads: LeadRow[];
  onSettingsUpdated: (next: AppSettingsData) => void;
  onLeadUpdated: (lead: LeadRow) => void;
  onNotify: (msg: string) => void;
}

type SubView = "inbox" | "agent" | "simulator" | "connection";

interface SimMessage {
  role: "lead" | "agent";
  text: string;
  meta?: string;
}

export function WhatsappAgentTab({
  settings,
  leads,
  onSettingsUpdated,
  onLeadUpdated,
  onNotify,
}: WhatsappAgentTabProps) {
  const [subView, setSubView] = useState<SubView>("agent");

  // Connection state
  const [waConfig, setWaConfig] = useState(settings.whatsapp);
  const [connStatus, setConnStatus] = useState<{
    configured: boolean;
    connected: boolean;
    state: string;
    phone?: string | null;
    error?: string;
  } | null>(null);
  const [checkingConn, setCheckingConn] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [testPhone, setTestPhone] = useState("");
  const [testText, setTestText] = useState("Teste de conexão do Pegando a visão!");
  const [sendingTest, setSendingTest] = useState(false);

  // Agent config & rules
  const [agentConfig, setAgentConfig] = useState(settings.agent);
  const [rules, setRules] = useState<AgentRuleRow[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  // New rule form
  const [newRuleTitle, setNewRuleTitle] = useState("");
  const [newRuleTrigger, setNewRuleTrigger] = useState("");
  const [newRuleGuide, setNewRuleGuide] = useState("");
  const [newRuleStatus, setNewRuleStatus] = useState<string>("respondeu");
  const [newRulePause, setNewRulePause] = useState(false);
  const [newRuleFirstOnly, setNewRuleFirstOnly] = useState(false);
  const [addingRule, setAddingRule] = useState(false);

  // Edit rule form
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [editRuleTitle, setEditRuleTitle] = useState("");
  const [editRuleTrigger, setEditRuleTrigger] = useState("");
  const [editRuleGuide, setEditRuleGuide] = useState("");
  const [editRuleStatus, setEditRuleStatus] = useState<string>("");
  const [editRulePause, setEditRulePause] = useState(false);
  const [editRuleFirstOnly, setEditRuleFirstOnly] = useState(false);
  const [savingRuleEdit, setSavingRuleEdit] = useState(false);

  // Simulator
  const [simInput, setSimInput] = useState("");
  const [simLoading, setSimLoading] = useState(false);
  const [simPaused, setSimPaused] = useState(false);
  const [simLeadName, setSimLeadName] = useState("Barbearia do Zé");
  const [simLeadNiche, setSimLeadNiche] = useState("Barbearia");
  const [simLeadCity, setSimLeadCity] = useState("Goiânia");
  const [simLeadPresence, setSimLeadPresence] = useState("Sem site");
  const simScrollRef = useRef<HTMLDivElement | null>(null);
  const initialSimGreeting: SimMessage = {
    role: "agent",
    text: "Simulador pronto! Digite abaixo como se fosse um cliente respondendo sua abordagem no WhatsApp.",
  };
  const [simMessages, setSimMessages] = useState<SimMessage[]>([initialSimGreeting]);

  // Inbox
  const [messages, setMessages] = useState<WhatsappMessageRow[]>([]);
  const [selectedInboxLeadId, setSelectedInboxLeadId] = useState<string | null>(null);
  const [manualReply, setManualReply] = useState("");
  const [sendingManual, setSendingManual] = useState(false);

  const webhookUrl = useMemo(() => {
    if (typeof window === "undefined") return "/api/whatsapp/webhook";
    const base = `${window.location.origin}/api/whatsapp/webhook`;
    return waConfig.webhookSecret.trim()
      ? `${base}?secret=${encodeURIComponent(waConfig.webhookSecret.trim())}`
      : base;
  }, [waConfig.webhookSecret]);

  useEffect(() => {
    fetch("/api/agent/rules")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { rules?: AgentRuleRow[] } | null) => {
        if (d?.rules) setRules(d.rules);
      })
      .catch(() => {});

    fetchConnectionStatus();
    fetchInboxMessages();
  }, []);

  async function fetchConnectionStatus() {
    setCheckingConn(true);
    try {
      const res = await fetch("/api/whatsapp/status");
      if (res.ok) {
        const data = await res.json();
        setConnStatus(data.status);
      }
    } finally {
      setCheckingConn(false);
    }
  }

  async function fetchInboxMessages() {
    const res = await fetch("/api/whatsapp/messages");
    if (res.ok) {
      const data = (await res.json()) as { messages: WhatsappMessageRow[] };
      setMessages(data.messages);
    }
  }

  async function handleSaveAll(
    nextAgent = agentConfig,
    nextWa = waConfig
  ) {
    setSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agent: nextAgent,
          whatsapp: nextWa,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { settings: AppSettingsData };
        onSettingsUpdated(data.settings);
        onNotify("Configurações do WhatsApp e Agente salvas!");
        fetchConnectionStatus();
      } else {
        onNotify("Erro ao salvar configurações.");
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleFetchQr() {
    setLoadingQr(true);
    setQrCode(null);
    try {
      const res = await fetch("/api/whatsapp/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "qr" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        qrCodeBase64?: string;
        error?: string;
      };
      if (data.ok && data.qrCodeBase64) {
        const src = data.qrCodeBase64.startsWith("data:")
          ? data.qrCodeBase64
          : `data:image/png;base64,${data.qrCodeBase64}`;
        setQrCode(src);
      } else {
        onNotify(data.error || "Não foi possível obter QR Code.");
      }
    } finally {
      setLoadingQr(false);
    }
  }

  async function handleSendTest() {
    if (!testPhone.trim()) return;
    setSendingTest(true);
    try {
      const res = await fetch("/api/whatsapp/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_send",
          phone: testPhone,
          message: testText,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (data.ok) {
        onNotify("Mensagem de teste enviada!");
      } else {
        onNotify(data.error || "Falha ao enviar teste.");
      }
    } finally {
      setSendingTest(false);
    }
  }

  useEffect(() => {
    if (simScrollRef.current) {
      simScrollRef.current.scrollTop = simScrollRef.current.scrollHeight;
    }
  }, [simMessages, simLoading]);

  async function handleAddRule() {
    if (!newRuleTitle.trim() || !newRuleTrigger.trim() || !newRuleGuide.trim()) {
      onNotify("Preencha título, gatilho e resposta da regra.");
      return;
    }
    setAddingRule(true);
    try {
      const res = await fetch("/api/agent/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newRuleTitle,
          triggerIntent: newRuleTrigger,
          responseGuide: newRuleGuide,
          nextStatus: newRuleStatus ? (newRuleStatus as LeadStatus) : null,
          pauseAfterReply: newRulePause,
          firstReplyOnly: newRuleFirstOnly,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { rule: AgentRuleRow };
        setRules((prev) => [...prev, data.rule]);
        setNewRuleTitle("");
        setNewRuleTrigger("");
        setNewRuleGuide("");
        setNewRulePause(false);
        setNewRuleFirstOnly(false);
        onNotify("Regra adicionada ao treinamento!");
      }
    } finally {
      setAddingRule(false);
    }
  }

  async function handleMoveRule(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= rules.length) return;
    const reordered = [...rules];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setRules(reordered);
    const res = await fetch("/api/agent/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorderIds: reordered.map((r) => r.id) }),
    });
    if (res.ok) {
      const data = (await res.json()) as { rules?: AgentRuleRow[] };
      if (data.rules) setRules(data.rules);
    }
  }

  async function handleToggleRule(rule: AgentRuleRow) {
    const res = await fetch("/api/agent/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, enabled: rule.enabled !== 1 }),
    });
    if (res.ok) {
      const data = (await res.json()) as { rule: AgentRuleRow };
      setRules((prev) => prev.map((r) => (r.id === rule.id ? data.rule : r)));
    }
  }

  async function handleDeleteRule(id: string) {
    const res = await fetch(`/api/agent/rules?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setRules((prev) => prev.filter((r) => r.id !== id));
      onNotify("Regra removida.");
    }
  }

  function handleResetSimulator() {
    setSimMessages([initialSimGreeting]);
    setSimPaused(false);
    setSimInput("");
  }

  async function handleSimulate() {
    const text = simInput.trim();
    if (!text) return;
    if (simPaused) {
      onNotify("IA pausada para este lead. Clique em Nova Conversa para testar novamente.");
      return;
    }
    setSimInput("");
    const priorHistory = simMessages.slice(1).map((m) => ({
      direction: m.role === "lead" ? ("inbound" as const) : ("outbound" as const),
      sender: m.role,
      content: m.text,
    }));
    const nextHistory: SimMessage[] = [...simMessages, { role: "lead", text }];
    setSimMessages(nextHistory);
    setSimLoading(true);
    try {
      const res = await fetch("/api/agent/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          leadName: simLeadName,
          leadNiche: simLeadNiche,
          leadCity: simLeadCity,
          webPresenceLabel: simLeadPresence,
          aiPaused: simPaused,
          history: priorHistory,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          paused?: boolean;
          result: {
            reply: string;
            matchedRuleTitle: string | null;
            suggestedStatus: string | null;
            shouldPauseAgent: boolean;
            engine: string;
            fallbackReason?: string;
          } | null;
        };
        if (data.paused || !data.result) {
          setSimPaused(true);
          return;
        }
        const r = data.result;
        if (r.engine === "unavailable" || !r.reply.trim()) {
          setSimMessages((prev) => [
            ...prev,
            {
              role: "agent",
              text: `[Proteção ativa] A API do Gemini retornou erro temporário (${
                r.fallbackReason || "indisponível"
              }). No WhatsApp real, NENHUMA mensagem seria enviada ao cliente para nunca vazar suas instruções. Tente novamente em alguns segundos.`,
              meta: `Erro temporário • ${r.fallbackReason || "Gemini indisponível"}`,
            },
          ]);
          return;
        }
        if (r.shouldPauseAgent) {
          setSimPaused(true);
        }
        const metaParts = [
          "Gemini IA",
          r.matchedRuleTitle ? `Regra: ${r.matchedRuleTitle}` : "Resposta geral",
          r.suggestedStatus ? `Status → ${r.suggestedStatus}` : null,
          r.shouldPauseAgent ? "Pausa IA" : null,
        ].filter(Boolean);
        setSimMessages((prev) => [
          ...prev,
          { role: "agent", text: r.reply, meta: metaParts.join(" • ") },
        ]);
      }
    } finally {
      setSimLoading(false);
    }
  }

  // Group inbox conversations by lead
  const inboxLeads = useMemo(() => {
    const msgCountByLead = new Map<string, { lastMsg: WhatsappMessageRow; count: number }>();
    for (const m of messages) {
      if (!m.leadId) continue;
      const existing = msgCountByLead.get(m.leadId);
      if (!existing) {
        msgCountByLead.set(m.leadId, { lastMsg: m, count: 1 });
      } else {
        existing.count++;
        if (m.createdAt > existing.lastMsg.createdAt) {
          existing.lastMsg = m;
        }
      }
    }
    return leads
      .filter((l) => msgCountByLead.has(l.id))
      .map((l) => ({
        lead: l,
        ...msgCountByLead.get(l.id)!,
      }))
      .sort((a, b) => b.lastMsg.createdAt - a.lastMsg.createdAt);
  }, [leads, messages]);

  const activeInboxLead = useMemo(
    () => leads.find((l) => l.id === selectedInboxLeadId) || inboxLeads[0]?.lead || null,
    [leads, selectedInboxLeadId, inboxLeads]
  );

  const activeLeadMessages = useMemo(() => {
    if (!activeInboxLead) return [];
    return messages
      .filter((m) => m.leadId === activeInboxLead.id)
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [messages, activeInboxLead]);

  async function handleToggleLeadAi(lead: LeadRow) {
    const nextPaused = lead.aiPaused !== 1;
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aiPaused: nextPaused }),
    });
    if (res.ok) {
      const data = (await res.json()) as { lead: LeadRow };
      onLeadUpdated(data.lead);
      onNotify(nextPaused ? "IA pausada para este contato." : "IA retomada para este contato.");
    }
  }

  async function handleSendManualReply() {
    if (!activeInboxLead || !manualReply.trim()) return;
    setSendingManual(true);
    try {
      const res = await fetch("/api/whatsapp/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: activeInboxLead.id,
          text: manualReply.trim(),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { message: WhatsappMessageRow };
        setMessages((prev) => [data.message, ...prev]);
        setManualReply("");
        onNotify("Mensagem enviada!");
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(err.error || "Erro ao enviar mensagem.");
      }
    } finally {
      setSendingManual(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Status & Sub-navigation */}
      <div className="sticker-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSubView("agent")}
            className={`sticker-btn px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              subView === "agent" ? "bg-[#FFB800]" : "bg-white"
            }`}
          >
            <Bot className="w-4 h-4" />
            Treinar Agente
          </button>
          <button
            onClick={() => setSubView("simulator")}
            className={`sticker-btn px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              subView === "simulator" ? "bg-[#FFB800]" : "bg-white"
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Simulador ao Vivo
          </button>
          <button
            onClick={() => {
              setSubView("inbox");
              fetchInboxMessages();
            }}
            className={`sticker-btn px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              subView === "inbox" ? "bg-[#FFB800]" : "bg-white"
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            Inbox ({inboxLeads.length})
          </button>
          <button
            onClick={() => setSubView("connection")}
            className={`sticker-btn px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              subView === "connection" ? "bg-[#FFB800]" : "bg-white"
            }`}
          >
            <QrCode className="w-4 h-4" />
            Conectar WhatsApp
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-full border-2 border-[#14181F] text-[11px] font-extrabold flex items-center gap-1.5 ${
              connStatus?.connected
                ? "bg-[#D6F8EA] text-[#14181F]"
                : "bg-[#FFE4DA] text-[#14181F]"
            }`}
          >
            {connStatus?.connected ? (
              <Wifi className="w-3.5 h-3.5 text-[#00C27A]" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-[#FF5A26]" />
            )}
            {connStatus?.connected ? "WhatsApp Conectado" : "WhatsApp Desconectado"}
          </span>

          <button
            onClick={() => {
              const next = { ...agentConfig, enabled: !agentConfig.enabled };
              setAgentConfig(next);
              handleSaveAll(next, waConfig);
            }}
            className={`sticker-btn px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              agentConfig.enabled ? "bg-[#00C27A] text-[#14181F]" : "bg-white text-[#4B5563]"
            }`}
          >
            {agentConfig.enabled ? (
              <>
                <PlayCircle className="w-3.5 h-3.5" /> Agente IA: ATIVO
              </>
            ) : (
              <>
                <PauseCircle className="w-3.5 h-3.5" /> Agente IA: PAUSADO
              </>
            )}
          </button>
        </div>
      </div>

      {/* SUBVIEW: AGENT TRAINING */}
      {subView === "agent" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Identity & Offer */}
          <div className="lg:col-span-5 sticker-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-lg font-extrabold"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Identidade & Oferta do Agente
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full border border-[#14181F] text-[10px] font-extrabold ${
                  settings.hasGeminiKey ? "bg-[#D6F8EA]" : "bg-[#FFF2CC]"
                }`}
              >
                {settings.hasGeminiKey ? "Gemini IA OK" : "Modo Regras (sem GEMINI_API_KEY)"}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  Nome do Agente
                </label>
                <input
                  value={agentConfig.agentName}
                  onChange={(e) =>
                    setAgentConfig((p) => ({ ...p, agentName: e.target.value }))
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  Marca / Agência (opcional)
                </label>
                <input
                  value={agentConfig.businessName}
                  onChange={(e) =>
                    setAgentConfig((p) => ({ ...p, businessName: e.target.value }))
                  }
                  placeholder="Deixe vazio se for só você"
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                O que você vende (resumo da oferta)
              </label>
              <textarea
                rows={3}
                value={agentConfig.offerSummary}
                onChange={(e) =>
                  setAgentConfig((p) => ({ ...p, offerSummary: e.target.value }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  Faixa de Preço
                </label>
                <input
                  value={agentConfig.priceRange}
                  onChange={(e) =>
                    setAgentConfig((p) => ({ ...p, priceRange: e.target.value }))
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  Link do Portfólio
                </label>
                <input
                  value={agentConfig.portfolioUrl}
                  onChange={(e) =>
                    setAgentConfig((p) => ({ ...p, portfolioUrl: e.target.value }))
                  }
                  placeholder="https://..."
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                Tom de Voz & Instruções Gerais
              </label>
              <textarea
                rows={3}
                value={agentConfig.systemInstructions}
                onChange={(e) =>
                  setAgentConfig((p) => ({ ...p, systemInstructions: e.target.value }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
              />
            </div>

            <button
              onClick={() => handleSaveAll()}
              disabled={savingSettings}
              className="sticker-btn w-full py-2.5 rounded-xl bg-[#FFB800] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? "Salvando..." : "Salvar Treinamento do Agente"}
            </button>
          </div>

          {/* Right: Playbook Rules */}
          <div className="lg:col-span-7 sticker-card p-5 space-y-4">
            <div>
              <h2
                className="text-lg font-extrabold"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Regras de Resposta (De acordo com a resposta → Mensagem)
              </h2>
              <p className="text-xs text-[#4B5563]">
                Treine o agente com cenários reais. Quando o cliente responder algo parecido, ele usa a diretriz abaixo e atualiza o CRM.
              </p>
            </div>

            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {rules.map((rule, ruleIdx) => {
                const isEditing = editingRuleId === rule.id;
                if (isEditing) {
                  return (
                    <div
                      key={rule.id}
                      className="sticker-card-sm p-3.5 bg-[#FFF2CC]/50 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          value={editRuleTitle}
                          onChange={(e) => setEditRuleTitle(e.target.value)}
                          placeholder="Nome do cenário"
                          className="px-2.5 py-1.5 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
                        />
                        <input
                          value={editRuleTrigger}
                          onChange={(e) => setEditRuleTrigger(e.target.value)}
                          placeholder="Gatilhos separados por vírgula"
                          className="px-2.5 py-1.5 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={editRuleGuide}
                        onChange={(e) => setEditRuleGuide(e.target.value)}
                        placeholder="Como o agente deve responder..."
                        className="w-full px-2.5 py-1.5 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3 flex-wrap">
                          <select
                            value={editRuleStatus}
                            onChange={(e) => setEditRuleStatus(e.target.value)}
                            className="px-2.5 py-1 rounded-xl border-2 border-[#14181F] bg-white text-xs font-bold"
                          >
                            <option value="">Manter status atual</option>
                            {CRM_STATUSES.map((s) => (
                              <option key={s.id} value={s.id}>
                                Mover para: {s.label}
                              </option>
                            ))}
                          </select>
                          <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editRulePause}
                              onChange={(e) => setEditRulePause(e.target.checked)}
                            />
                            Pausar IA após responder
                          </label>
                          <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editRuleFirstOnly}
                              onChange={(e) => setEditRuleFirstOnly(e.target.checked)}
                            />
                            Apenas na 1ª resposta do lead
                          </label>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setEditingRuleId(null)}
                            className="sticker-btn px-3 py-1 rounded-xl bg-white text-xs font-bold cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            disabled={savingRuleEdit}
                            onClick={async () => {
                              if (!editRuleTitle.trim() || !editRuleTrigger.trim() || !editRuleGuide.trim()) {
                                onNotify("Preencha título, gatilho e resposta.");
                                return;
                              }
                              setSavingRuleEdit(true);
                              try {
                                const res = await fetch("/api/agent/rules", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    id: rule.id,
                                    title: editRuleTitle.trim(),
                                    triggerIntent: editRuleTrigger.trim(),
                                    responseGuide: editRuleGuide.trim(),
                                    nextStatus: editRuleStatus ? (editRuleStatus as LeadStatus) : null,
                                    pauseAfterReply: editRulePause,
                                    firstReplyOnly: editRuleFirstOnly,
                                  }),
                                });
                                if (res.ok) {
                                  const data = (await res.json()) as { rule: AgentRuleRow };
                                  setRules((prev) =>
                                    prev.map((r) => (r.id === rule.id ? data.rule : r))
                                  );
                                  setEditingRuleId(null);
                                  onNotify("Regra atualizada!");
                                }
                              } finally {
                                setSavingRuleEdit(false);
                              }
                            }}
                            className="sticker-btn px-3 py-1 rounded-xl bg-[#00C27A] text-xs font-extrabold cursor-pointer"
                          >
                            {savingRuleEdit ? "Salvando..." : "Salvar"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                <div
                  key={rule.id}
                  className={`sticker-card-sm p-3.5 space-y-1.5 ${
                    rule.enabled === 1 ? "bg-white" : "bg-[#F3F4F6] opacity-70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-[#FAF6EE] border border-[#14181F] text-[10px] font-extrabold shrink-0">
                        #{ruleIdx + 1}
                      </span>
                      <span className="text-sm font-extrabold truncate">{rule.title}</span>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      {rule.firstReplyOnly === 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E0F2FE] border border-[#14181F] text-[10px] font-extrabold">
                          1ª resposta
                        </span>
                      )}
                      {rule.nextStatus && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFF2CC] border border-[#14181F] text-[10px] font-extrabold">
                          Status → {rule.nextStatus}
                        </span>
                      )}
                      {rule.pauseAfterReply === 1 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FFE4DA] border border-[#14181F] text-[10px] font-extrabold">
                          Pausa IA
                        </span>
                      )}
                      <button
                        onClick={() => handleMoveRule(ruleIdx, -1)}
                        disabled={ruleIdx === 0}
                        className="p-1 text-[#14181F] hover:bg-[#FAF6EE] rounded-lg cursor-pointer disabled:opacity-30"
                        title="Subir prioridade"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleMoveRule(ruleIdx, 1)}
                        disabled={ruleIdx === rules.length - 1}
                        className="p-1 text-[#14181F] hover:bg-[#FAF6EE] rounded-lg cursor-pointer disabled:opacity-30"
                        title="Descer prioridade"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleToggleRule(rule)}
                        className="px-2 py-0.5 rounded-lg border border-[#14181F] text-[10px] font-bold bg-[#FAF6EE] cursor-pointer"
                      >
                        {rule.enabled === 1 ? "Ativa" : "Desativada"}
                      </button>
                      <button
                        onClick={() => {
                          setEditingRuleId(rule.id);
                          setEditRuleTitle(rule.title);
                          setEditRuleTrigger(rule.triggerIntent);
                          setEditRuleGuide(rule.responseGuide);
                          setEditRuleStatus(rule.nextStatus || "");
                          setEditRulePause(rule.pauseAfterReply === 1);
                          setEditRuleFirstOnly(rule.firstReplyOnly === 1);
                        }}
                        className="p-1 text-[#14181F] hover:bg-[#FFF2CC] rounded-lg cursor-pointer"
                        title="Editar regra"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteRule(rule.id)}
                        className="p-1 text-[#FF5A26] hover:bg-[#FFE4DA] rounded-lg cursor-pointer"
                        title="Excluir regra"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#4B5563]">
                    <strong>Quando disser:</strong> {rule.triggerIntent}
                  </p>
                  <p className="text-xs text-[#14181F] bg-[#FAF6EE] p-2 rounded-lg border border-[#14181F]/20 whitespace-pre-wrap">
                    {rule.responseGuide}
                  </p>
                </div>
                );
              })}
            </div>

            {/* Add New Rule */}
            <div className="sticker-card-sm bg-[#FAF6EE] p-3.5 space-y-2.5">
              <p className="text-xs font-extrabold flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Adicionar Nova Regra de Resposta
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  value={newRuleTitle}
                  onChange={(e) => setNewRuleTitle(e.target.value)}
                  placeholder="Nome do cenário (ex: Pediu desconto)"
                  className="px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
                />
                <input
                  value={newRuleTrigger}
                  onChange={(e) => setNewRuleTrigger(e.target.value)}
                  placeholder="Gatilhos separados por vírgula (ex: desconto, caro, parcela)"
                  className="px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
                />
              </div>
              <textarea
                rows={2}
                value={newRuleGuide}
                onChange={(e) => setNewRuleGuide(e.target.value)}
                placeholder="Como o agente deve responder nesse caso..."
                className="w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 flex-wrap">
                  <select
                    value={newRuleStatus}
                    onChange={(e) => setNewRuleStatus(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl border-2 border-[#14181F] bg-white text-xs font-bold"
                  >
                    <option value="">Manter status atual</option>
                    {CRM_STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>
                        Mover para: {s.label}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRulePause}
                      onChange={(e) => setNewRulePause(e.target.checked)}
                    />
                    Pausar IA após responder
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRuleFirstOnly}
                      onChange={(e) => setNewRuleFirstOnly(e.target.checked)}
                    />
                    Aplicar apenas na 1ª resposta do lead
                  </label>
                </div>
                <button
                  onClick={handleAddRule}
                  disabled={addingRule}
                  className="sticker-btn px-4 py-1.5 rounded-xl bg-[#00C27A] text-xs font-extrabold cursor-pointer"
                >
                  {addingRule ? "Salvando..." : "+ Salvar Regra"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW: SIMULATOR */}
      {subView === "simulator" && (
        <div className="sticker-card p-5 max-w-3xl mx-auto space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <h2
                className="text-lg font-extrabold"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Simulador de Conversa do Agente
              </h2>
              <p className="text-xs text-[#4B5563]">
                Teste suas regras e prompts antes de ativar no WhatsApp real.
              </p>
            </div>
            <button
              onClick={handleResetSimulator}
              className="sticker-btn px-3 py-1.5 rounded-xl bg-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Nova Conversa / Resetar
            </button>
          </div>

          {/* Editable Mock Lead Context */}
          <div className="sticker-card-sm bg-[#FAF6EE] p-3 grid grid-cols-1 sm:grid-cols-4 gap-2">
            <div>
              <label className="text-[10px] font-extrabold uppercase text-[#4B5563]">
                Lead fictício
              </label>
              <input
                value={simLeadName}
                onChange={(e) => setSimLeadName(e.target.value)}
                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border-2 border-[#14181F] bg-white text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[10px] font-extrabold uppercase text-[#4B5563]">
                Nicho
              </label>
              <input
                value={simLeadNiche}
                onChange={(e) => setSimLeadNiche(e.target.value)}
                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border-2 border-[#14181F] bg-white text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[10px] font-extrabold uppercase text-[#4B5563]">
                Cidade
              </label>
              <input
                value={simLeadCity}
                onChange={(e) => setSimLeadCity(e.target.value)}
                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border-2 border-[#14181F] bg-white text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[10px] font-extrabold uppercase text-[#4B5563]">
                Presença Web
              </label>
              <select
                value={simLeadPresence}
                onChange={(e) => setSimLeadPresence(e.target.value)}
                className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border-2 border-[#14181F] bg-white text-xs font-bold"
              >
                <option value="Sem site">Sem site</option>
                <option value="Só rede/link-bio">Só rede/link-bio</option>
                <option value="Tem site">Tem site</option>
              </select>
            </div>
          </div>

          <div
            ref={simScrollRef}
            className="h-80 overflow-y-auto space-y-2.5 p-3 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE]"
          >
            {simMessages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === "lead" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl border-2 border-[#14181F] text-xs font-semibold whitespace-pre-wrap ${
                    m.role === "lead" ? "bg-[#FFB800]" : "bg-white"
                  }`}
                >
                  {m.text}
                </div>
                {m.meta && (
                  <span className="text-[10px] font-bold text-[#4B5563] mt-1 px-1">
                    {m.meta}
                  </span>
                )}
              </div>
            ))}
            {simLoading && (
              <div className="text-xs font-bold text-[#4B5563]">
                Agente pensando...
              </div>
            )}
          </div>

          {simPaused && (
            <div className="p-3 rounded-xl bg-[#FFE4DA] border-2 border-[#14181F] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs font-extrabold text-[#14181F]">
                <PauseCircle className="w-4 h-4 text-[#FF5A26] shrink-0" />
                IA pausada para este lead — nenhuma nova resposta automática será enviada.
              </div>
              <button
                onClick={handleResetSimulator}
                className="sticker-btn px-3 py-1 rounded-lg bg-white text-xs font-extrabold cursor-pointer"
              >
                Resetar conversa
              </button>
            </div>
          )}

          <div className="flex gap-2">
            <input
              value={simInput}
              disabled={simPaused}
              onChange={(e) => setSimInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSimulate()}
              placeholder={
                simPaused
                  ? "IA pausada — clique em Nova Conversa / Resetar para testar novamente"
                  : 'Ex: "Quanto custa uma página?" ou "Já tenho Instagram"'
              }
              className="flex-1 px-3.5 py-2.5 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold disabled:bg-[#F3F4F6] disabled:text-[#6B7280]"
            />
            <button
              onClick={handleSimulate}
              disabled={simLoading || simPaused}
              className="sticker-btn px-4 py-2.5 rounded-xl bg-[#00C27A] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" /> Testar
            </button>
          </div>
        </div>
      )}

      {/* SUBVIEW: INBOX */}
      {subView === "inbox" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 sticker-card p-3 space-y-2 max-h-[520px] overflow-y-auto">
            <div className="flex items-center justify-between px-1 pb-2 border-b border-[#14181F]/15">
              <span className="text-xs font-extrabold uppercase text-[#4B5563]">
                Conversas Recentes
              </span>
              <button
                onClick={fetchInboxMessages}
                className="p-1 rounded-lg hover:bg-[#FAF6EE] cursor-pointer"
                title="Atualizar"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
            {inboxLeads.length === 0 ? (
              <p className="text-xs text-[#4B5563] p-4 text-center">
                Nenhuma conversa registrada ainda. Dispare mensagens ou conecte o webhook!
              </p>
            ) : (
              inboxLeads.map(({ lead, lastMsg }) => (
                <button
                  key={lead.id}
                  onClick={() => setSelectedInboxLeadId(lead.id)}
                  className={`w-full text-left p-3 rounded-xl border-2 transition cursor-pointer ${
                    activeInboxLead?.id === lead.id
                      ? "border-[#14181F] bg-[#FFF2CC]"
                      : "border-transparent hover:bg-[#FAF6EE]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold truncate">{lead.name}</span>
                    {lead.aiPaused === 1 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#FFE4DA] text-[9px] font-extrabold">
                        IA Pausada
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#4B5563] truncate mt-0.5">
                    {lastMsg.content}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-8 sticker-card p-4 flex flex-col h-[520px]">
            {activeInboxLead ? (
              <>
                <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-[#14181F]/15">
                  <div>
                    <h3 className="text-sm font-extrabold">{activeInboxLead.name}</h3>
                    <p className="text-[11px] text-[#4B5563]">
                      {activeInboxLead.phone} • Status: {activeInboxLead.status}
                    </p>
                  </div>
                  <button
                    onClick={() => handleToggleLeadAi(activeInboxLead)}
                    className={`sticker-btn px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                      activeInboxLead.aiPaused === 1 ? "bg-[#00C27A]" : "bg-[#FFE4DA]"
                    }`}
                  >
                    {activeInboxLead.aiPaused === 1 ? (
                      <>
                        <PlayCircle className="w-3.5 h-3.5" /> Retomar IA
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" /> Pausar IA (Assumir)
                      </>
                    )}
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto py-3 space-y-2">
                  {activeLeadMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        m.direction === "outbound" ? "items-end" : "items-start"
                      }`}
                    >
                      <div
                        className={`max-w-[78%] px-3 py-2 rounded-2xl border-2 border-[#14181F] text-xs font-semibold whitespace-pre-wrap ${
                          m.direction === "outbound"
                            ? m.sender === "agent"
                              ? "bg-[#D6F8EA]"
                              : "bg-[#FFB800]"
                            : "bg-white"
                        }`}
                      >
                        {m.content}
                      </div>
                      <span className="text-[9px] font-bold text-[#4B5563] mt-0.5 px-1">
                        {m.sender === "agent"
                          ? "Agente IA"
                          : m.sender === "human"
                          ? "Você"
                          : "Cliente"}{" "}
                        • {new Date(m.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex gap-2">
                  <input
                    value={manualReply}
                    onChange={(e) => setManualReply(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSendManualReply()}
                    placeholder="Responder manualmente pelo WhatsApp conectado..."
                    className="flex-1 px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                  />
                  <button
                    onClick={handleSendManualReply}
                    disabled={sendingManual}
                    className="sticker-btn px-4 py-2 rounded-xl bg-[#FFB800] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Enviar
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-[#4B5563]">
                Selecione uma conversa à esquerda para visualizar.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW: CONNECTION */}
      {subView === "connection" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 sticker-card p-5 space-y-4">
            <h2
              className="text-lg font-extrabold"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Configuração da Instância WhatsApp
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  Provedor
                </label>
                <select
                  value={waConfig.provider}
                  onChange={(e) =>
                    setWaConfig((p) => ({
                      ...p,
                      provider: e.target.value as WhatsappProvider,
                    }))
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-bold"
                >
                  <option value="evolution">Evolution API (Grátis / Open-source)</option>
                  <option value="zapi">Z-API</option>
                  <option value="uazapi">Uazapi</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  Nome da Instância
                </label>
                <input
                  value={waConfig.instanceName}
                  onChange={(e) =>
                    setWaConfig((p) => ({ ...p, instanceName: e.target.value }))
                  }
                  placeholder="pegando-a-visao"
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                URL da API (Base URL)
              </label>
              <input
                value={waConfig.baseUrl}
                onChange={(e) =>
                  setWaConfig((p) => ({ ...p, baseUrl: e.target.value }))
                }
                placeholder="https://sua-evolution-api.com (ou http://localhost:8080)"
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  API Key / Token
                </label>
                <input
                  type="password"
                  value={waConfig.apiKey}
                  onChange={(e) =>
                    setWaConfig((p) => ({ ...p, apiKey: e.target.value }))
                  }
                  placeholder="Sua chave secreta"
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                  Segredo do Webhook (opcional)
                </label>
                <input
                  value={waConfig.webhookSecret}
                  onChange={(e) =>
                    setWaConfig((p) => ({ ...p, webhookSecret: e.target.value }))
                  }
                  placeholder="ex: minha-senha-webhook"
                  className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
                />
              </div>
            </div>

            <div className="sticker-card-sm bg-[#FAF6EE] p-3 space-y-1.5">
              <p className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                URL do Webhook (cole na sua Evolution / Z-API / Uazapi — evento MESSAGES_UPSERT)
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[11px] bg-white px-2.5 py-1.5 rounded-lg border border-[#14181F] truncate">
                  {webhookUrl}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(webhookUrl);
                    onNotify("URL do Webhook copiada!");
                  }}
                  className="sticker-btn px-2.5 py-1.5 rounded-lg bg-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar
                </button>
              </div>
            </div>

            <button
              onClick={() => handleSaveAll()}
              disabled={savingSettings}
              className="sticker-btn w-full py-2.5 rounded-xl bg-[#FFB800] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingSettings ? "Salvando..." : "Salvar Conexão WhatsApp"}
            </button>
          </div>

          <div className="lg:col-span-5 sticker-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3
                className="text-base font-extrabold"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Pareamento & Teste
              </h3>
              <button
                onClick={fetchConnectionStatus}
                disabled={checkingConn}
                className="sticker-btn px-2.5 py-1 rounded-lg bg-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingConn ? "animate-spin" : ""}`} />
                Verificar
              </button>
            </div>

            {connStatus?.connected ? (
              <div className="p-4 rounded-xl bg-[#D6F8EA] border-2 border-[#14181F] flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#00C27A] shrink-0" />
                <div>
                  <p className="text-xs font-extrabold">WhatsApp conectado!</p>
                  {connStatus.phone && (
                    <p className="text-[11px] text-[#4B5563]">Número: {connStatus.phone}</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-center">
                <button
                  onClick={handleFetchQr}
                  disabled={loadingQr}
                  className="sticker-btn w-full py-2.5 rounded-xl bg-[#00C27A] text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  {loadingQr ? "Gerando QR Code..." : "Gerar QR Code para Conectar"}
                </button>
                {qrCode && (
                  <div className="p-3 bg-white rounded-xl border-2 border-[#14181F] inline-block">
                    <img src={qrCode} alt="QR Code WhatsApp" className="w-48 h-48 mx-auto" />
                    <p className="text-[11px] font-bold text-[#4B5563] mt-2">
                      Abra o WhatsApp → Dispositivos conectados → Ler QR Code
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="pt-3 border-t-2 border-[#14181F]/15 space-y-2">
              <p className="text-xs font-extrabold">Enviar Mensagem de Teste</p>
              <input
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="DDD + Número (ex: 62999999999)"
                className="w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
              />
              <input
                value={testText}
                onChange={(e) => setTestText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-[#FAF6EE] text-xs font-semibold"
              />
              <button
                onClick={handleSendTest}
                disabled={sendingTest}
                className="sticker-btn w-full py-2 rounded-xl bg-white text-xs font-extrabold cursor-pointer"
              >
                {sendingTest ? "Enviando..." : "Disparar Teste"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
