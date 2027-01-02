"use client";

import {
  CalendarClock,
  CheckSquare,
  Flame,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
  Square,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LeadRow } from "@/lib/db/schema";
import { computeOpportunityScore } from "@/lib/opportunity-score";
import type { AppSettingsData } from "@/lib/settings-server";

interface QueueItem {
  id: string;
  leadId: string;
  leadName: string;
  leadPhone: string | null;
  leadCity: string;
  leadStatus: string;
  step: number;
  message: string;
  status: string;
  scheduledFor: number;
  sentAt: number | null;
  error: string | null;
}

interface OutreachTabProps {
  leads: LeadRow[];
  settings: AppSettingsData;
  onSettingsUpdated: (next: AppSettingsData) => void;
  onRefreshLeads: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export function OutreachTab({
  leads,
  settings,
  onSettingsUpdated,
  onRefreshLeads,
  onNotify,
}: OutreachTabProps) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);

  // Lead selection
  const [onlyNew, setOnlyNew] = useState(true);
  const [onlyNoSite, setOnlyNoSite] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [scheduleFollowUps, setScheduleFollowUps] = useState(true);
  const [enqueuing, setEnqueuing] = useState(false);

  // Config & Variations
  const [outreachCfg, setOutreachCfg] = useState(settings.outreach);
  const [savingCfg, setSavingCfg] = useState(false);
  const [showConfig, setShowConfig] = useState(false);

  // Live queue player
  const [running, setRunning] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const runningRef = useRef(false);

  async function loadQueue() {
    setLoadingQueue(true);
    try {
      const res = await fetch("/api/outreach");
      if (res.ok) {
        const data = (await res.json()) as { queue: QueueItem[] };
        setQueue(data.queue);
      }
    } finally {
      setLoadingQueue(false);
    }
  }

  useEffect(() => {
    loadQueue();
    return () => {
      runningRef.current = false;
    };
  }, []);

  const eligibleLeads = useMemo(() => {
    return leads
      .filter((l) => {
        if (!l.phone || l.phone.replace(/\D/g, "").length < 8) return false;
        if (onlyNew && l.status !== "novo") return false;
        if (onlyNoSite && l.webPresence === "has_site") return false;
        return true;
      })
      .map((l) => ({
        lead: l,
        opp: computeOpportunityScore(l),
      }))
      .sort((a, b) => b.opp.score - a.opp.score);
  }, [leads, onlyNew, onlyNoSite]);

  const queueStats = useMemo(() => {
    const now = Date.now();
    let readyNow = 0;
    let scheduledFuture = 0;
    let sent = 0;
    let failed = 0;
    for (const item of queue) {
      if (item.status === "pending") {
        if (item.scheduledFor <= now) readyNow++;
        else scheduledFuture++;
      } else if (item.status === "sent") sent++;
      else if (item.status === "failed") failed++;
    }
    return { readyNow, scheduledFuture, sent, failed };
  }, [queue]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllEligible() {
    if (selectedIds.size === eligibleLeads.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(eligibleLeads.map((e) => e.lead.id)));
    }
  }

  async function handleEnqueue() {
    if (selectedIds.size === 0) return;
    setEnqueuing(true);
    try {
      const res = await fetch("/api/outreach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "enqueue",
          leadIds: Array.from(selectedIds),
          scheduleFollowUps,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          enqueued: number;
          skippedNoPhone: number;
        };
        onNotify(
          `${data.enqueued} leads adicionados à fila${
            scheduleFollowUps ? " (com follow-ups D+1/D+3/D+7)" : ""
          }!`
        );
        setSelectedIds(new Set());
        await loadQueue();
      }
    } finally {
      setEnqueuing(false);
    }
  }

  async function handleSaveOutreachCfg() {
    setSavingCfg(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outreach: outreachCfg }),
      });
      if (res.ok) {
        const data = (await res.json()) as { settings: AppSettingsData };
        onSettingsUpdated(data.settings);
        onNotify("Templates e cadência anti-ban salvos!");
        setShowConfig(false);
      }
    } finally {
      setSavingCfg(false);
    }
  }

  async function processOne(): Promise<boolean> {
    const res = await fetch("/api/outreach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "process_next" }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      processed: boolean;
      ok?: boolean;
      leadName?: string;
      error?: string;
    };
    if (!data.processed) return false;
    if (data.ok) {
      onNotify(`Enviado para ${data.leadName}!`);
    } else {
      onNotify(`Falha ao enviar para ${data.leadName || "lead"}: ${data.error || "erro"}`);
    }
    await loadQueue();
    await onRefreshLeads();
    return true;
  }

  async function startAutoRunner() {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);

    while (runningRef.current) {
      const didProcess = await processOne();
      if (!didProcess) {
        onNotify("Fila pronta concluída!");
        break;
      }
      const min = Math.max(5, outreachCfg.delaySecondsMin);
      const max = Math.max(min, outreachCfg.delaySecondsMax);
      const waitSec = Math.floor(Math.random() * (max - min + 1)) + min;

      for (let s = waitSec; s > 0; s--) {
        if (!runningRef.current) break;
        setCountdown(s);
        await new Promise((r) => setTimeout(r, 1000));
      }
      setCountdown(null);
    }

    runningRef.current = false;
    setRunning(false);
    setCountdown(null);
  }

  function stopAutoRunner() {
    runningRef.current = false;
    setRunning(false);
    setCountdown(null);
  }

  async function handleCancelItem(id: string) {
    await fetch(`/api/outreach?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await loadQueue();
  }

  async function handleClearDone() {
    await fetch(`/api/outreach?mode=clear_done`, { method: "DELETE" });
    await loadQueue();
    onNotify("Itens concluídos limpos da fila.");
  }

  return (
    <div className="space-y-5">
      {/* Top KPIs & Runner Controls */}
      <div className="sticker-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3 py-1.5 rounded-xl bg-[#FFF2CC] border-2 border-[#14181F] text-xs font-extrabold">
            Prontos agora: {queueStats.readyNow}
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#E0F2FE] border-2 border-[#14181F] text-xs font-extrabold">
            Follow-ups agendados: {queueStats.scheduledFuture}
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#D6F8EA] border-2 border-[#14181F] text-xs font-extrabold">
            Enviados: {queueStats.sent}
          </div>
          {queueStats.failed > 0 && (
            <div className="px-3 py-1.5 rounded-xl bg-[#FFE4DA] border-2 border-[#14181F] text-xs font-extrabold">
              Falhas: {queueStats.failed}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowConfig((v) => !v)}
            className="sticker-btn px-3 py-2 rounded-xl bg-white text-xs font-extrabold cursor-pointer"
          >
            {showConfig ? "Fechar Config & Templates" : "Variações & Anti-Ban"}
          </button>

          {running ? (
            <button
              onClick={stopAutoRunner}
              className="sticker-btn px-4 py-2 rounded-xl bg-[#FF5A26] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              {countdown !== null ? `Pausar (próximo em ${countdown}s)` : "Pausar Fila"}
            </button>
          ) : (
            <button
              onClick={startAutoRunner}
              disabled={queueStats.readyNow === 0}
              className="sticker-btn px-4 py-2 rounded-xl bg-[#00C27A] text-[#14181F] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              Iniciar Disparo Automático
            </button>
          )}
        </div>
      </div>

      {/* Config & Variations Panel */}
      {showConfig && (
        <div className="sticker-card p-5 space-y-4 bg-[#FAF6EE]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h3
                className="text-base font-extrabold"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Cadência Anti-Ban & Variações de Mensagem
              </h3>
              <p className="text-xs text-[#4B5563]">
                O sistema alterna automaticamente entre as variações abaixo e respeita o intervalo aleatório entre disparos.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#FFF2CC] border border-[#14181F] text-[11px] font-extrabold flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" /> Recomendado: 35s–65s entre envios
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                Delay Mínimo (segundos)
              </label>
              <input
                type="number"
                value={outreachCfg.delaySecondsMin}
                onChange={(e) =>
                  setOutreachCfg((p) => ({
                    ...p,
                    delaySecondsMin: Number(e.target.value) || 30,
                  }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                Delay Máximo (segundos)
              </label>
              <input
                type="number"
                value={outreachCfg.delaySecondsMax}
                onChange={(e) =>
                  setOutreachCfg((p) => ({
                    ...p,
                    delaySecondsMax: Number(e.target.value) || 60,
                  }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-bold"
              />
            </div>
            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                Limite Diário
              </label>
              <input
                type="number"
                value={outreachCfg.dailyLimit}
                onChange={(e) =>
                  setOutreachCfg((p) => ({
                    ...p,
                    dailyLimit: Number(e.target.value) || 40,
                  }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-bold"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold">
                Variações de Abertura (use {"{{nome}}"}, {"{{nicho}}"}, {"{{cidade}}"})
              </label>
              <button
                onClick={() =>
                  setOutreachCfg((p) => ({
                    ...p,
                    templateVariations: [
                      ...p.templateVariations,
                      "Oi! Tudo bem? Vi a *{{nome}}* em {{cidade}}...",
                    ],
                  }))
                }
                className="sticker-btn px-2.5 py-1 rounded-lg bg-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Variação
              </button>
            </div>
            {outreachCfg.templateVariations.map((tpl, idx) => (
              <div key={idx} className="flex gap-2 items-start">
                <textarea
                  rows={2}
                  value={tpl}
                  onChange={(e) => {
                    const next = [...outreachCfg.templateVariations];
                    next[idx] = e.target.value;
                    setOutreachCfg((p) => ({ ...p, templateVariations: next }));
                  }}
                  className="flex-1 px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
                />
                {outreachCfg.templateVariations.length > 1 && (
                  <button
                    onClick={() =>
                      setOutreachCfg((p) => ({
                        ...p,
                        templateVariations: p.templateVariations.filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-2 text-[#FF5A26] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                Follow-up D+1 (24h)
              </label>
              <textarea
                rows={3}
                value={outreachCfg.followUpD1}
                onChange={(e) =>
                  setOutreachCfg((p) => ({ ...p, followUpD1: e.target.value }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                Follow-up D+3 (3 dias)
              </label>
              <textarea
                rows={3}
                value={outreachCfg.followUpD3}
                onChange={(e) =>
                  setOutreachCfg((p) => ({ ...p, followUpD3: e.target.value }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
              />
            </div>
            <div>
              <label className="text-[11px] font-extrabold uppercase text-[#4B5563]">
                Follow-up D+7 (7 dias)
              </label>
              <textarea
                rows={3}
                value={outreachCfg.followUpD7}
                onChange={(e) =>
                  setOutreachCfg((p) => ({ ...p, followUpD7: e.target.value }))
                }
                className="mt-1 w-full px-3 py-2 rounded-xl border-2 border-[#14181F] bg-white text-xs font-semibold"
              />
            </div>
          </div>

          <button
            onClick={handleSaveOutreachCfg}
            disabled={savingCfg}
            className="sticker-btn px-5 py-2.5 rounded-xl bg-[#FFB800] text-xs font-extrabold flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingCfg ? "Salvando..." : "Salvar Configurações de Disparo"}
          </button>
        </div>
      )}

      {/* Main Grid: Left = Select Leads, Right = Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Select Leads */}
        <div className="lg:col-span-6 sticker-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3
              className="text-base font-extrabold"
              style={{ fontFamily: "var(--font-display)" }}
            >
              1. Selecionar Leads ({eligibleLeads.length} com WhatsApp)
            </h3>
            <button
              onClick={selectAllEligible}
              className="sticker-btn px-2.5 py-1 rounded-lg bg-white text-xs font-bold cursor-pointer"
            >
              {selectedIds.size === eligibleLeads.length && eligibleLeads.length > 0
                ? "Desmarcar todos"
                : "Selecionar todos"}
            </button>
          </div>

          <div className="flex flex-wrap gap-3 text-xs font-bold">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyNew}
                onChange={(e) => setOnlyNew(e.target.checked)}
              />
              Apenas status &quot;Novo&quot;
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyNoSite}
                onChange={(e) => setOnlyNoSite(e.target.checked)}
              />
              Sem site / Só rede
            </label>
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
            {eligibleLeads.length === 0 ? (
              <p className="text-xs text-[#4B5563] py-6 text-center">
                Nenhum lead elegível com os filtros atuais.
              </p>
            ) : (
              eligibleLeads.map(({ lead, opp }) => {
                const checked = selectedIds.has(lead.id);
                return (
                  <button
                    key={lead.id}
                    onClick={() => toggleSelect(lead.id)}
                    className={`w-full text-left p-2.5 rounded-xl border-2 flex items-center justify-between gap-2 cursor-pointer ${
                      checked
                        ? "border-[#14181F] bg-[#FFF2CC]"
                        : "border-[#14181F]/15 bg-white hover:bg-[#FAF6EE]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 shrink-0 text-[#14181F]" />
                      ) : (
                        <Square className="w-4 h-4 shrink-0 text-[#4B5563]" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold truncate">{lead.name}</p>
                        <p className="text-[10px] text-[#4B5563] truncate">
                          {lead.niche} • {lead.city} • {lead.phone}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full border border-[#14181F] text-[10px] font-extrabold shrink-0 ${opp.badgeBg} ${opp.badgeText}`}
                    >
                      {opp.label}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="pt-2 border-t-2 border-[#14181F]/15 flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={scheduleFollowUps}
                onChange={(e) => setScheduleFollowUps(e.target.checked)}
              />
              <CalendarClock className="w-3.5 h-3.5" />
              Agendar Follow-ups (D+1, D+3, D+7)
            </label>
            <button
              onClick={handleEnqueue}
              disabled={selectedIds.size === 0 || enqueuing}
              className="sticker-btn px-4 py-2 rounded-xl bg-[#FFB800] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {enqueuing
                ? "Enfileirando..."
                : `Enfileirar (${selectedIds.size})`}
            </button>
          </div>
        </div>

        {/* Queue List */}
        <div className="lg:col-span-6 sticker-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3
              className="text-base font-extrabold"
              style={{ fontFamily: "var(--font-display)" }}
            >
              2. Fila de Disparos & Follow-up
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                onClick={processOne}
                disabled={queueStats.readyNow === 0}
                className="sticker-btn px-2.5 py-1 rounded-lg bg-[#D6F8EA] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Disparar 1
              </button>
              <button
                onClick={handleClearDone}
                className="sticker-btn px-2.5 py-1 rounded-lg bg-white text-xs font-bold cursor-pointer"
              >
                Limpar concluídos
              </button>
              <button
                onClick={loadQueue}
                className="p-1.5 rounded-lg hover:bg-[#FAF6EE] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingQueue ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto space-y-2 pr-1">
            {queue.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#4B5563]">
                <Flame className="w-8 h-8 mx-auto mb-2 text-[#FFB800]" />
                Fila vazia. Selecione leads à esquerda para iniciar sua campanha!
              </div>
            ) : (
              queue.map((item) => (
                <div
                  key={item.id}
                  className="sticker-card-sm p-3 bg-white space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-extrabold truncate">
                        {item.leadName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-[#FAF6EE] border border-[#14181F] text-[10px] font-extrabold">
                        {item.step === 0
                          ? "Inicial"
                          : `Follow-up D+${item.step === 1 ? 1 : item.step === 2 ? 3 : 7}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border border-[#14181F] ${
                          item.status === "sent"
                            ? "bg-[#D6F8EA]"
                            : item.status === "failed"
                            ? "bg-[#FFE4DA]"
                            : item.status === "cancelled"
                            ? "bg-[#E5E7EB]"
                            : "bg-[#FFF2CC]"
                        }`}
                      >
                        {item.status === "pending"
                          ? item.scheduledFor > Date.now()
                            ? `Agendado ${new Date(item.scheduledFor).toLocaleDateString("pt-BR")}`
                            : "Pronto"
                          : item.status === "sent"
                          ? "Enviado"
                          : item.status === "failed"
                          ? "Falhou"
                          : "Cancelado"}
                      </span>
                      {item.status === "pending" && (
                        <button
                          onClick={() => handleCancelItem(item.id)}
                          className="p-1 text-[#FF5A26] cursor-pointer"
                          title="Cancelar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-[#4B5563] line-clamp-2">
                    {item.message}
                  </p>
                  {item.error && (
                    <p className="text-[10px] font-bold text-[#FF5A26]">
                      Erro: {item.error}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
