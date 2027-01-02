"use client";

import {
  Binoculars,
  Bot,
  Briefcase,
  Gauge,
  LogOut,
  Send,
  Settings,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { LeadStatus } from "@/lib/constants";
import type { LeadRow } from "@/lib/db/schema";
import type { AppSettingsData, QuotaSummary } from "@/lib/settings-server";
import { CrmTab } from "./CrmTab";
import { GarimpoTab } from "./GarimpoTab";
import { LeadDrawer } from "./LeadDrawer";
import { OutreachTab } from "./OutreachTab";
import { SettingsModal } from "./SettingsModal";
import { WhatsappAgentTab } from "./WhatsappAgentTab";

interface DashboardClientProps {
  initialLeads: LeadRow[];
  initialSettings: AppSettingsData;
  initialQuota: QuotaSummary;
}

export function DashboardClient({
  initialLeads,
  initialSettings,
  initialQuota,
}: DashboardClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "garimpo" | "crm" | "disparos" | "whatsapp"
  >("garimpo");
  const [leads, setLeads] = useState<LeadRow[]>(initialLeads);
  const [settings, setSettings] = useState<AppSettingsData>(initialSettings);
  const [quota, setQuota] = useState<QuotaSummary>(initialQuota);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3200);
  }

  const crmPlaceIds = useMemo(
    () => new Set(leads.map((l) => l.placeId)),
    [leads]
  );

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  function handleLeadsSaved(newLeads: LeadRow[]) {
    setLeads((prev) => {
      const existing = new Set(prev.map((l) => l.id));
      const unique = newLeads.filter((l) => !existing.has(l.id));
      return [...unique, ...prev];
    });
  }

  function handleLeadUpdated(updated: LeadRow) {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  }

  function handleLeadDeleted(id: string) {
    setLeads((prev) => prev.filter((l) => l.id !== id));
    if (selectedLeadId === id) setSelectedLeadId(null);
  }

  async function handleStatusChange(leadId: string, nextStatus: LeadStatus) {
    // Optimistic update
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, status: nextStatus } : l))
    );
    const res = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      const data = (await res.json()) as { lead: LeadRow };
      handleLeadUpdated(data.lead);
    }
  }

  async function handleWhatsAppClick(lead: LeadRow, url: string) {
    window.open(url, "_blank", "noopener,noreferrer");
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ logWhatsAppClick: true }),
    });
    if (res.ok) {
      const data = (await res.json()) as { lead: LeadRow };
      handleLeadUpdated(data.lead);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const nearQuota = quota.requestsThisMonth >= quota.safeLimit * 0.8;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#FAF6EE]/95 backdrop-blur border-b-[2.5px] border-[#14181F]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden border-2 border-[#14181F] shadow-[2px_2px_0px_#14181F] shrink-0">
              <img
                src="/brand/icon.jpg"
                alt="Ícone Pegando a visão"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <h1
                className="text-base sm:text-lg font-extrabold leading-none tracking-tight whitespace-nowrap"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Pegando a visão
              </h1>
              <p className="text-[11px] font-bold text-[#4B5563] whitespace-nowrap">
                Garimpo de comércios & CRM
              </p>
            </div>
          </div>

          {/* Primary Tabs */}
          <nav className="flex items-center gap-1.5 sm:gap-2 order-3 lg:order-2 w-full lg:w-auto overflow-x-auto">
            <button
              onClick={() => setActiveTab("garimpo")}
              className={`sticker-btn flex-1 lg:flex-none px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "garimpo"
                  ? "bg-[#FFB800] text-[#14181F]"
                  : "bg-white text-[#14181F]"
              }`}
            >
              <Binoculars className="w-4 h-4 shrink-0" />
              Garimpo
            </button>
            <button
              onClick={() => setActiveTab("crm")}
              className={`sticker-btn flex-1 lg:flex-none px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "crm"
                  ? "bg-[#FFB800] text-[#14181F]"
                  : "bg-white text-[#14181F]"
              }`}
            >
              <Briefcase className="w-4 h-4 shrink-0" />
              CRM
              <span className="px-1.5 py-0.5 rounded-full bg-[#14181F] text-[#FFB800] text-[10px] font-extrabold leading-none">
                {leads.length}
              </span>
            </button>
            <button
              onClick={() => setActiveTab("disparos")}
              className={`sticker-btn flex-1 lg:flex-none px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "disparos"
                  ? "bg-[#FFB800] text-[#14181F]"
                  : "bg-white text-[#14181F]"
              }`}
            >
              <Send className="w-4 h-4 shrink-0" />
              Disparos
            </button>
            <button
              onClick={() => setActiveTab("whatsapp")}
              className={`sticker-btn flex-1 lg:flex-none px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === "whatsapp"
                  ? "bg-[#FFB800] text-[#14181F]"
                  : "bg-white text-[#14181F]"
              }`}
            >
              <Bot className="w-4 h-4 shrink-0" />
              WhatsApp & IA
            </button>
          </nav>

          {/* Right controls: Quota Pill + Settings + Logout */}
          <div className="flex items-center gap-2 order-2 lg:order-3 shrink-0">
            <button
              onClick={() => setSettingsOpen(true)}
              title="Ver uso da API e configurações"
              className={`sticker-btn px-2.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                nearQuota ? "bg-[#FFE4DA]" : "bg-white"
              }`}
            >
              <Gauge
                className={`w-4 h-4 shrink-0 ${
                  nearQuota ? "text-[#FF5A26]" : "text-[#00C27A]"
                }`}
              />
              <span className="hidden xl:inline">API:</span>
              <span>
                {quota.requestsThisMonth}/{quota.freeQuota}
              </span>
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              aria-label="Configurações"
              className="sticker-btn p-2 rounded-xl bg-white cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              onClick={handleLogout}
              aria-label="Sair"
              title="Sair"
              className="sticker-btn p-2 rounded-xl bg-white hover:bg-[#FFE4DA] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === "garimpo" ? (
          <GarimpoTab
            nichePresets={settings.nichePresets}
            whatsappTemplate={settings.whatsappTemplate}
            quota={quota}
            crmPlaceIds={crmPlaceIds}
            onLeadsSaved={handleLeadsSaved}
            onQuotaUpdated={setQuota}
            onNotify={notify}
          />
        ) : activeTab === "crm" ? (
          <CrmTab
            leads={leads}
            whatsappTemplate={settings.whatsappTemplate}
            onSelectLead={(lead) => setSelectedLeadId(lead.id)}
            onStatusChange={handleStatusChange}
            onWhatsAppClick={handleWhatsAppClick}
          />
        ) : activeTab === "disparos" ? (
          <OutreachTab
            leads={leads}
            settings={settings}
            onSettingsUpdated={setSettings}
            onRefreshLeads={async () => {
              const res = await fetch("/api/leads");
              if (res.ok) {
                const data = (await res.json()) as { leads: LeadRow[] };
                setLeads(data.leads);
              }
            }}
            onNotify={notify}
          />
        ) : (
          <WhatsappAgentTab
            settings={settings}
            leads={leads}
            onSettingsUpdated={setSettings}
            onLeadUpdated={handleLeadUpdated}
            onNotify={notify}
          />
        )}
      </main>

      {/* Lead Detail Drawer */}
      <LeadDrawer
        lead={selectedLead}
        whatsappTemplate={settings.whatsappTemplate}
        onClose={() => setSelectedLeadId(null)}
        onUpdated={handleLeadUpdated}
        onDeleted={handleLeadDeleted}
        onNotify={notify}
      />

      {/* Settings & Quota Modal */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        quota={quota}
        onClose={() => setSettingsOpen(false)}
        onSaved={(nextSettings, nextQuota) => {
          setSettings(nextSettings);
          setQuota(nextQuota);
        }}
        onNotify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-[#14181F] text-[#FFB800] border-2 border-[#FFB800] shadow-[4px_4px_0px_#14181F] text-xs sm:text-sm font-extrabold">
          {toast}
        </div>
      )}
    </div>
  );
}
