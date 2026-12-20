"use client";

import {
  Instagram,
  Kanban,
  List,
  MessageCircle,
  Search,
  Star,
  StickyNote,
} from "lucide-react";
import { useMemo, useState } from "react";
import { CRM_STATUSES, type LeadStatus } from "@/lib/constants";
import type { LeadRow } from "@/lib/db/schema";
import {
  buildInstagramSearchUrl,
  buildWhatsAppUrl,
  extractInstagramHandle,
} from "@/lib/web-presence";
import { PresenceBadge } from "./PresenceBadge";

interface CrmTabProps {
  leads: LeadRow[];
  whatsappTemplate: string;
  onSelectLead: (lead: LeadRow) => void;
  onStatusChange: (leadId: string, nextStatus: LeadStatus) => Promise<void>;
  onWhatsAppClick: (lead: LeadRow, url: string) => Promise<void>;
}

export function CrmTab({
  leads,
  whatsappTemplate,
  onSelectLead,
  onStatusChange,
  onWhatsAppClick,
}: CrmTabProps) {
  const [view, setView] = useState<"table" | "kanban">("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [presenceFilter, setPresenceFilter] = useState<string>("all");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (statusFilter !== "all" && lead.status !== statusFilter) return false;
      if (presenceFilter !== "all" && lead.webPresence !== presenceFilter)
        return false;
      if (q) {
        const hay = `${lead.name} ${lead.niche} ${lead.city} ${lead.phone || ""} ${
          lead.notes || ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [leads, search, statusFilter, presenceFilter]);

  const funnelStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of CRM_STATUSES) counts[s.id] = 0;
    for (const l of leads) counts[l.status] = (counts[l.status] || 0) + 1;
    return counts;
  }, [leads]);

  if (leads.length === 0) {
    return (
      <div className="sticker-card p-8 sm:p-10 text-center flex flex-col items-center">
        <div className="w-32 h-32 rounded-2xl overflow-hidden border-2 border-[#14181F] bg-[#FAF6EE] shadow-[3px_3px_0px_#14181F] mb-4">
          <img
            src="/brand/mascot.jpg"
            alt="Mascote Carcará"
            className="w-full h-full object-cover"
          />
        </div>
        <h3
          className="text-xl font-extrabold"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Seu CRM ainda está vazio
        </h3>
        <p className="text-sm text-[#4B5563] max-w-md mt-1">
          Vá na aba <strong>Garimpo</strong>, busque um nicho na sua região e salve
          os comércios sem site para começar a prospecção!
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Mini Funnel KPIs */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
        {CRM_STATUSES.map((st) => (
          <button
            key={st.id}
            onClick={() =>
              setStatusFilter((prev) => (prev === st.id ? "all" : st.id))
            }
            className={`sticker-card-sm p-3 text-left transition cursor-pointer ${
              statusFilter === st.id
                ? `${st.badgeBg} -translate-y-0.5`
                : "bg-white hover:bg-[#FAF6EE]"
            }`}
          >
            <div className="text-[11px] font-extrabold uppercase text-[#4B5563]">
              {st.label}
            </div>
            <div
              className="text-2xl font-extrabold mt-0.5"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {funnelStats[st.id] || 0}
            </div>
          </button>
        ))}
      </div>

      {/* Controls Bar */}
      <div className="sticker-card-sm p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar lead, nicho, cidade..."
              className="sticker-input w-full pl-9 pr-3 py-2 text-xs font-semibold"
            />
          </div>

          <select
            value={presenceFilter}
            onChange={(e) => setPresenceFilter(e.target.value)}
            className="sticker-input px-3 py-2 text-xs font-bold cursor-pointer"
          >
            <option value="all">Todas presenças</option>
            <option value="no_site">Sem site</option>
            <option value="social_only">Só rede/link-bio</option>
            <option value="has_site">Tem site</option>
          </select>

          {statusFilter !== "all" && (
            <button
              onClick={() => setStatusFilter("all")}
              className="text-xs font-extrabold underline text-[#FF5A26] cursor-pointer"
            >
              Limpar filtro de status
            </button>
          )}
        </div>

        {/* View Switcher */}
        <div className="inline-flex rounded-xl border-2 border-[#14181F] overflow-hidden bg-[#FAF6EE]">
          <button
            onClick={() => setView("table")}
            className={`px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              view === "table" ? "bg-[#14181F] text-[#FFB800]" : "text-[#14181F]"
            }`}
          >
            <List className="w-4 h-4" />
            Lista
          </button>
          <button
            onClick={() => setView("kanban")}
            className={`px-3.5 py-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
              view === "kanban" ? "bg-[#14181F] text-[#FFB800]" : "text-[#14181F]"
            }`}
          >
            <Kanban className="w-4 h-4" />
            Kanban
          </button>
        </div>
      </div>

      {/* Table / List View */}
      {view === "table" ? (
        <div className="sticker-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#14181F] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-extrabold">Comércio</th>
                  <th className="py-3 px-4 font-extrabold">Presença Web</th>
                  <th className="py-3 px-4 font-extrabold">Nota</th>
                  <th className="py-3 px-4 font-extrabold">Etapa</th>
                  <th className="py-3 px-4 font-extrabold text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y-2 divide-[#14181F]/10 text-sm">
                {filteredLeads.map((lead) => {
                  const waUrl = buildWhatsAppUrl(lead.phone, whatsappTemplate, {
                    nome: lead.name,
                    nicho: lead.niche,
                    cidade: lead.city,
                  });
                  return (
                    <tr
                      key={lead.id}
                      className="hover:bg-[#FAF6EE]/80 transition"
                    >
                      <td className="py-3 px-4">
                        <button
                          onClick={() => onSelectLead(lead)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-extrabold text-[#14181F] group-hover:text-[#FF5A26] flex items-center gap-1.5">
                            <span>{lead.name}</span>
                            {lead.notes && (
                              <StickyNote
                                className="w-3.5 h-3.5 text-[#FFB800] shrink-0"
                                aria-label="Possui anotações"
                              />
                            )}
                          </div>
                          <div className="text-xs text-[#4B5563]">
                            {lead.niche} • {lead.city}
                            {lead.phone ? ` • ${lead.phone}` : ""}
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <PresenceBadge
                          webPresence={lead.webPresence}
                          label={lead.webPresenceLabel}
                        />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {lead.rating !== null ? (
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold">
                            <Star className="w-3.5 h-3.5 fill-[#FFB800] text-[#14181F]" />
                            {lead.rating.toFixed(1)}
                            {lead.userRatingCount !== null && (
                              <span className="text-[#6B7280] font-medium">
                                ({lead.userRatingCount})
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="text-xs text-[#9CA3AF]">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={lead.status}
                          onChange={(e) =>
                            onStatusChange(lead.id, e.target.value as LeadStatus)
                          }
                          className="px-2.5 py-1.5 rounded-lg border-2 border-[#14181F] bg-white text-xs font-extrabold cursor-pointer"
                        >
                          {CRM_STATUSES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {waUrl && (
                            <button
                              onClick={() => onWhatsAppClick(lead, waUrl)}
                              className="sticker-btn px-2.5 py-1.5 rounded-lg bg-[#00C27A] hover:bg-[#00D687] text-[#14181F] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </button>
                          )}
                          <button
                            onClick={() => onSelectLead(lead)}
                            className="sticker-btn px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FFF2CC] text-xs font-extrabold cursor-pointer"
                          >
                            Detalhes
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Kanban View */
        <div className="flex gap-4 overflow-x-auto pb-4">
          {CRM_STATUSES.map((col) => {
            const colLeads = filteredLeads.filter((l) => l.status === col.id);
            const isOver = dragOverCol === col.id;
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverCol(col.id);
                }}
                onDragLeave={() => setDragOverCol(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverCol(null);
                  const id = e.dataTransfer.getData("text/plain") || draggingId;
                  if (id) {
                    onStatusChange(id, col.id);
                  }
                  setDraggingId(null);
                }}
                className={`w-72 shrink-0 rounded-2xl border-2 border-[#14181F] p-3 flex flex-col gap-3 transition ${
                  isOver
                    ? "bg-[#FFF2CC] shadow-[4px_4px_0px_#FFB800]"
                    : "bg-[#F3EDE0]"
                }`}
              >
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full border-2 border-[#14181F]"
                      style={{ backgroundColor: col.accent }}
                    />
                    <h3
                      className="font-extrabold text-sm"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {col.label}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-white border-2 border-[#14181F] text-xs font-extrabold">
                    {colLeads.length}
                  </span>
                </div>

                <div className="space-y-2.5 min-h-[120px]">
                  {colLeads.map((lead) => {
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
                    return (
                      <div
                        key={lead.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingId(lead.id);
                          e.dataTransfer.setData("text/plain", lead.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDragOverCol(null);
                        }}
                        className="sticker-card-sm p-3 space-y-2 cursor-grab active:cursor-grabbing"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <PresenceBadge
                            webPresence={lead.webPresence}
                            label={lead.webPresenceLabel}
                          />
                          {lead.rating !== null && (
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold">
                              <Star className="w-3 h-3 fill-[#FFB800] text-[#14181F]" />
                              {lead.rating.toFixed(1)}
                            </span>
                          )}
                        </div>

                        <button
                          onClick={() => onSelectLead(lead)}
                          className="block text-left w-full cursor-pointer"
                        >
                          <div className="font-extrabold text-sm leading-snug hover:text-[#FF5A26]">
                            {lead.name}
                          </div>
                          <div className="text-[11px] text-[#4B5563]">
                            {lead.niche} • {lead.city}
                          </div>
                        </button>

                        {lead.notes && (
                          <p className="text-[11px] text-[#374151] bg-[#FAF6EE] p-2 rounded-lg line-clamp-2 border border-[#14181F]/15">
                            {lead.notes}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-1.5 pt-1">
                          {waUrl ? (
                            <button
                              onClick={() => onWhatsAppClick(lead, waUrl)}
                              className="sticker-btn flex-1 py-1.5 px-2 rounded-lg bg-[#00C27A] text-[#14181F] text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </button>
                          ) : (
                            <span className="text-[11px] text-[#9CA3AF]">
                              Sem telefone
                            </span>
                          )}
                          <a
                            href={igUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={igHandle || "Buscar Instagram"}
                            className="p-1.5 rounded-lg bg-[#FCE7F3] border border-[#14181F] hover:bg-[#FBCFE8]"
                          >
                            <Instagram className="w-3.5 h-3.5 text-[#E1306C]" />
                          </a>
                          <button
                            onClick={() => onSelectLead(lead)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#FAF6EE] border border-[#14181F] text-[11px] font-extrabold cursor-pointer hover:bg-[#FFF2CC]"
                          >
                            Abrir
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
