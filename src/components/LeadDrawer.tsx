"use client";

import {
  Clock,
  Copy,
  ExternalLink,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Save,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { CRM_STATUSES, type LeadStatus } from "@/lib/constants";
import type { LeadHistoryRow, LeadRow } from "@/lib/db/schema";
import {
  buildInstagramSearchUrl,
  buildWhatsAppUrl,
  extractInstagramHandle,
  renderWhatsAppMessage,
} from "@/lib/web-presence";
import { PresenceBadge } from "./PresenceBadge";

interface LeadDrawerProps {
  lead: LeadRow | null;
  whatsappTemplate: string;
  onClose: () => void;
  onUpdated: (lead: LeadRow) => void;
  onDeleted: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function LeadDrawer({
  lead,
  whatsappTemplate,
  onClose,
  onUpdated,
  onDeleted,
  onNotify,
}: LeadDrawerProps) {
  const [notes, setNotes] = useState("");
  const [websiteInput, setWebsiteInput] = useState("");
  const [savingWebsite, setSavingWebsite] = useState(false);
  const [newLogNote, setNewLogNote] = useState("");
  const [history, setHistory] = useState<LeadHistoryRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [addingLog, setAddingLog] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!lead) return;
    setNotes(lead.notes || "");
    setWebsiteInput(lead.website || "");
    setNewLogNote("");
    setConfirmDelete(false);
    setLoadingHistory(true);

    fetch(`/api/leads/${lead.id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { history?: LeadHistoryRow[] } | null) => {
        if (data?.history) setHistory(data.history);
      })
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, [lead?.id]);

  if (!lead) return null;

  const previewMessage = renderWhatsAppMessage(whatsappTemplate, {
    nome: lead.name,
    nicho: lead.niche,
    cidade: lead.city,
  });

  const waUrl = buildWhatsAppUrl(lead.phone, whatsappTemplate, {
    nome: lead.name,
    nicho: lead.niche,
    cidade: lead.city,
  });
  const igHandle = extractInstagramHandle(lead.website);
  const igUrl =
    igHandle && lead.website
      ? lead.website
      : buildInstagramSearchUrl(lead.name, lead.city);

  async function handleStatusChange(nextStatus: LeadStatus) {
    if (!lead) return;
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      const data = (await res.json()) as { lead: LeadRow; history: LeadHistoryRow[] };
      onUpdated(data.lead);
      setHistory(data.history);
      onNotify("Status atualizado!");
    }
  }

  async function handleSaveWebsite() {
    if (!lead) return;
    setSavingWebsite(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ website: websiteInput.trim() || null }),
      });
      if (res.ok) {
        const data = (await res.json()) as { lead: LeadRow; history: LeadHistoryRow[] };
        onUpdated(data.lead);
        setWebsiteInput(data.lead.website || "");
        setHistory(data.history);
        onNotify("Site/Instagram atualizado e reclassificado!");
      }
    } finally {
      setSavingWebsite(false);
    }
  }

  async function handleSaveNotes() {
    if (!lead) return;
    setSavingNotes(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      if (res.ok) {
        const data = (await res.json()) as { lead: LeadRow; history: LeadHistoryRow[] };
        onUpdated(data.lead);
        setHistory(data.history);
        onNotify("Anotações salvas!");
      }
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleAddHistoryNote() {
    if (!lead || !newLogNote.trim()) return;
    setAddingLog(true);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addHistoryNote: newLogNote.trim() }),
      });
      if (res.ok) {
        const data = (await res.json()) as { lead: LeadRow; history: LeadHistoryRow[] };
        onUpdated(data.lead);
        setHistory(data.history);
        setNewLogNote("");
        onNotify("Registro adicionado ao histórico!");
      }
    } finally {
      setAddingLog(false);
    }
  }

  async function handleOpenWhatsApp() {
    if (!lead || !waUrl) return;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logWhatsAppClick: true }),
    });
    if (res.ok) {
      const data = (await res.json()) as { lead: LeadRow; history: LeadHistoryRow[] };
      onUpdated(data.lead);
      setHistory(data.history);
    }
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(previewMessage);
      onNotify("Mensagem copiada!");
    } catch {
      onNotify("Não foi possível copiar automaticamente.");
    }
  }

  async function handleDelete() {
    if (!lead) return;
    const res = await fetch(`/api/leads/${lead.id}`, { method: "DELETE" });
    if (res.ok) {
      onDeleted(lead.id);
      onClose();
      onNotify("Lead removido do CRM.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]">
      <div className="w-full max-w-lg bg-[#FAF6EE] border-l-[3px] border-[#14181F] h-full overflow-y-auto p-5 sm:p-6 flex flex-col gap-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <PresenceBadge
                webPresence={lead.webPresence}
                label={lead.webPresenceLabel}
              />
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white border-2 border-[#14181F]">
                {lead.niche}
              </span>
              <button
                onClick={async () => {
                  const nextPaused = lead.aiPaused !== 1;
                  const res = await fetch(`/api/leads/${lead.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ aiPaused: nextPaused }),
                  });
                  if (res.ok) {
                    const data = (await res.json()) as { lead: LeadRow };
                    onUpdated(data.lead);
                    onNotify(nextPaused ? "Agente IA pausado para este lead." : "Agente IA reativado para este lead.");
                  }
                }}
                className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border-2 border-[#14181F] cursor-pointer ${
                  lead.aiPaused === 1 ? "bg-[#FFE4DA]" : "bg-[#D6F8EA]"
                }`}
              >
                {lead.aiPaused === 1 ? "IA: Pausada" : "IA: Ativa"}
              </button>
            </div>
            <h2
              className="text-xl font-extrabold leading-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {lead.name}
            </h2>
            <p className="text-xs text-[#4B5563] mt-0.5">{lead.city}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar detalhes"
            className="sticker-btn p-2 rounded-xl bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status selector */}
        <div className="sticker-card-sm p-4">
          <label className="block text-xs font-extrabold uppercase tracking-wider text-[#4B5563] mb-2">
            Etapa no funil
          </label>
          <div className="grid grid-cols-3 gap-2">
            {CRM_STATUSES.map((st) => {
              const active = lead.status === st.id;
              return (
                <button
                  key={st.id}
                  onClick={() => handleStatusChange(st.id)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border-2 border-[#14181F] cursor-pointer transition ${
                    active
                      ? `${st.badgeBg} shadow-[2px_2px_0px_#14181F] -translate-y-0.5`
                      : "bg-white hover:bg-[#FAF6EE]"
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Contact & details */}
        <div className="sticker-card-sm p-4 space-y-2.5 text-sm">
          {lead.rating !== null && (
            <div className="flex items-center gap-2 font-bold">
              <Star className="w-4 h-4 fill-[#FFB800] text-[#14181F]" />
              <span>{lead.rating.toFixed(1)}</span>
              {lead.userRatingCount !== null && (
                <span className="text-xs text-[#6B7280] font-medium">
                  ({lead.userRatingCount} avaliações no Google)
                </span>
              )}
            </div>
          )}
          {lead.phone && (
            <div className="flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#14181F] shrink-0" />
              <span className="font-semibold">{lead.phone}</span>
            </div>
          )}
          {lead.address && (
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#14181F] shrink-0 mt-0.5" />
              <span className="text-xs text-[#374151]">{lead.address}</span>
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={igUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1.5 rounded-lg border-2 border-[#14181F] ${
                igHandle
                  ? "bg-[#FCE7F3] hover:bg-[#FBCFE8]"
                  : "bg-[#FAF6EE] hover:bg-[#FCE7F3]"
              }`}
            >
              <Instagram className="w-3.5 h-3.5 text-[#E1306C]" />
              {igHandle ? igHandle : "Buscar Instagram"}
            </a>
            {lead.website && !igHandle && (
              <a
                href={lead.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#FAF6EE] border-2 border-[#14181F] hover:bg-[#FFF2CC]"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir link atual
              </a>
            )}
            {lead.googleMapsUri && (
              <a
                href={lead.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-[#FAF6EE] border-2 border-[#14181F] hover:bg-[#FFF2CC]"
              >
                <MapPin className="w-3.5 h-3.5" />
                Ver no Google Maps
              </a>
            )}
          </div>
          <div className="pt-2 border-t border-[#14181F]/15 space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase text-[#4B5563]">
              Site ou Instagram (atualiza o selo automaticamente)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={websiteInput}
                onChange={(e) => setWebsiteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSaveWebsite();
                }}
                placeholder="https://instagram.com/... ou site"
                className="sticker-input flex-1 px-2.5 py-1.5 text-xs font-medium"
              />
              <button
                onClick={handleSaveWebsite}
                disabled={savingWebsite}
                className="sticker-btn px-3 py-1.5 rounded-lg bg-[#FFB800] text-xs font-extrabold cursor-pointer"
              >
                {savingWebsite ? "..." : "Salvar"}
              </button>
            </div>
          </div>
        </div>

        {/* WhatsApp pitch */}
        <div className="sticker-card-sm p-4 space-y-3 bg-[#ECFDF5]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#14181F]">
              Abordagem no WhatsApp
            </span>
            <button
              onClick={handleCopyMessage}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#14181F] hover:underline cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar texto
            </button>
          </div>
          <p className="text-xs whitespace-pre-wrap bg-white p-3 rounded-xl border-2 border-[#14181F] text-[#1F2937]">
            {previewMessage}
          </p>
          <button
            onClick={handleOpenWhatsApp}
            disabled={!waUrl}
            className="sticker-btn w-full py-2.5 px-4 rounded-xl bg-[#00C27A] hover:bg-[#00D687] text-[#14181F] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            {waUrl
              ? "Abrir conversa no WhatsApp"
              : "Sem telefone válido para WhatsApp"}
          </button>
        </div>

        {/* Fixed notes */}
        <div className="sticker-card-sm p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-extrabold uppercase tracking-wider text-[#4B5563]">
              Anotações do lead
            </label>
            <button
              onClick={handleSaveNotes}
              disabled={savingNotes}
              className="sticker-btn px-3 py-1 rounded-lg bg-[#FFB800] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingNotes ? "Salvando..." : "Salvar"}
            </button>
          </div>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex: Dono chama Marcos, pediu pra retornar na quinta à tarde com ideia de preço..."
            className="sticker-input w-full p-3 text-sm"
          />
        </div>

        {/* Timeline history */}
        <div className="sticker-card-sm p-4 space-y-3">
          <label className="block text-xs font-extrabold uppercase tracking-wider text-[#4B5563]">
            Histórico de contato
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={newLogNote}
              onChange={(e) => setNewLogNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleAddHistoryNote();
              }}
              placeholder="Registrar interação rápida..."
              className="sticker-input flex-1 px-3 py-2 text-xs font-medium"
            />
            <button
              onClick={handleAddHistoryNote}
              disabled={addingLog || !newLogNote.trim()}
              className="sticker-btn px-3 py-2 rounded-xl bg-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>

          {loadingHistory ? (
            <p className="text-xs text-[#6B7280]">Carregando histórico...</p>
          ) : history.length === 0 ? (
            <p className="text-xs text-[#6B7280]">Sem registros ainda.</p>
          ) : (
            <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="p-2.5 rounded-xl bg-[#FAF6EE] border border-[#14181F]/20 text-xs"
                >
                  <p className="font-semibold text-[#14181F]">{item.content}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] mt-1">
                    <Clock className="w-3 h-3" />
                    {new Date(item.createdAt).toLocaleString("pt-BR")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Danger zone */}
        <div className="pt-2 border-t-2 border-dashed border-[#14181F]/20 flex items-center justify-between">
          {!confirmDelete ? (
            <button
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DC2626] hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remover lead do CRM
            </button>
          ) : (
            <div className="flex items-center gap-2 w-full justify-between">
              <span className="text-xs font-extrabold text-[#DC2626]">
                Confirmar exclusão?
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border-2 border-[#14181F] text-xs font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white border-2 border-[#14181F] text-xs font-extrabold cursor-pointer"
                >
                  Excluir
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
