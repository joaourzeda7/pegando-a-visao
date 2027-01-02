"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  MessageSquare,
  Plus,
  Save,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { AppSettingsData, QuotaSummary } from "@/lib/settings-server";
import { renderWhatsAppMessage } from "@/lib/web-presence";

interface SettingsModalProps {
  open: boolean;
  settings: AppSettingsData;
  quota: QuotaSummary;
  onClose: () => void;
  onSaved: (settings: AppSettingsData, quota: QuotaSummary) => void;
  onNotify: (msg: string) => void;
}

export function SettingsModal({
  open,
  settings,
  quota,
  onClose,
  onSaved,
  onNotify,
}: SettingsModalProps) {
  const [template, setTemplate] = useState(settings.whatsappTemplate);
  const [presets, setPresets] = useState<string[]>(settings.nichePresets);
  const [newPreset, setNewPreset] = useState("");
  const [safeLimit, setSafeLimit] = useState(String(settings.monthlySafeLimit));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const freePct = Math.min(
    100,
    Math.round((quota.requestsThisMonth / Math.max(1, quota.freeQuota)) * 100)
  );
  const nearLimit = quota.requestsThisMonth >= quota.safeLimit * 0.8;

  function insertVar(token: string) {
    setTemplate((prev) => `${prev}${prev.endsWith(" ") ? "" : " "}${token}`);
  }

  function addPreset() {
    const clean = newPreset.trim();
    if (!clean || presets.includes(clean)) return;
    setPresets((prev) => [...prev, clean]);
    setNewPreset("");
  }

  function removePreset(target: string) {
    if (presets.length <= 1) return;
    setPresets((prev) => prev.filter((p) => p !== target));
  }

  async function handleSave() {
    setSaving(true);
    try {
      const parsedLimit = Math.max(10, Math.min(10000, Number(safeLimit) || 900));
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsappTemplate: template,
          nichePresets: presets,
          monthlySafeLimit: parsedLimit,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          settings: AppSettingsData;
          quota: QuotaSummary;
        };
        onSaved(data.settings, data.quota);
        onNotify("Configurações salvas!");
        onClose();
      } else {
        onNotify("Erro ao salvar configurações.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto sticker-card bg-[#FAF6EE] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2
              className="text-xl font-extrabold"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Configurações & Cota da API
            </h2>
            <p className="text-xs text-[#4B5563]">
              Controle seus créditos do Serper.dev (Google Maps), template de WhatsApp e presets.
            </p>
          </div>
          <button
            onClick={onClose}
            className="sticker-btn p-2 rounded-xl bg-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Google Places API Quota */}
        <section className="sticker-card-sm p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Gauge className="w-5 h-5 text-[#14181F]" />
              <h3 className="font-extrabold text-sm">
                Uso Serper.dev / Google Maps ({quota.month})
              </h3>
            </div>
            {quota.hasGoogleApiKey ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#D6F8EA] border-2 border-[#14181F] text-xs font-extrabold">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00C27A]" />
                Chave configurada
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFE4DA] border-2 border-[#14181F] text-xs font-extrabold">
                <AlertTriangle className="w-3.5 h-3.5 text-[#FF5A26]" />
                Sem chave (SERPER_API_KEY)
              </span>
            )}
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold mb-1">
              <span>
                {quota.requestsThisMonth} / {quota.freeQuota} chamadas grátis no mês
              </span>
              <span>
                Custo estimado: US$ {quota.estimatedCostUsd.toFixed(2)}
              </span>
            </div>
            <div className="w-full h-4 rounded-full bg-[#FAF6EE] border-2 border-[#14181F] overflow-hidden">
              <div
                className={`h-full transition-all ${
                  nearLimit ? "bg-[#FF5A26]" : "bg-[#00C27A]"
                }`}
                style={{ width: `${freePct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#4B5563] mt-1.5">
              Cada busca (ou clique em &quot;Carregar página&quot;) consome 1 crédito no
              Serper.dev (~10–20 comércios do Google Maps). O plano gratuito inclui
              2.500 buscas sem cartão de crédito.
            </p>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#14181F]/15">
            <div className="flex items-center gap-2 text-xs font-bold">
              <ShieldCheck className="w-4 h-4 text-[#00C27A]" />
              <span>Trava de segurança mensal (bloqueia antes de cobrar):</span>
            </div>
            <input
              type="number"
              min={10}
              max={10000}
              value={safeLimit}
              onChange={(e) => setSafeLimit(e.target.value)}
              className="sticker-input w-24 px-2.5 py-1.5 text-xs font-extrabold text-center"
            />
          </div>
        </section>

        {/* WhatsApp Template */}
        <section className="sticker-card-sm p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-[#14181F]" />
              <h3 className="font-extrabold text-sm">Template de WhatsApp</h3>
            </div>
            <div className="flex gap-1.5">
              {["{{nome}}", "{{nicho}}", "{{cidade}}"].map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => insertVar(token)}
                  className="px-2 py-1 rounded-lg bg-[#FFF2CC] border border-[#14181F] text-[11px] font-extrabold hover:bg-[#FFB800] cursor-pointer"
                >
                  + {token}
                </button>
              ))}
            </div>
          </div>

          <textarea
            rows={4}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="sticker-input w-full p-3 text-xs font-medium"
          />

          <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#14181F]/30">
            <p className="text-[11px] font-extrabold uppercase text-[#047857] mb-1">
              Prévia da mensagem:
            </p>
            <p className="text-xs whitespace-pre-wrap text-[#14181F]">
              {renderWhatsAppMessage(template, {
                nome: "Barbearia Raiz",
                nicho: "Barbearia",
                cidade: "Goiânia",
              })}
            </p>
          </div>
        </section>

        {/* Niche presets */}
        <section className="sticker-card-sm p-4 space-y-3">
          <h3 className="font-extrabold text-sm">Presets rápidos de nicho</h3>
          <div className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <span
                key={preset}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF6EE] border-2 border-[#14181F] text-xs font-bold"
              >
                {preset}
                <button
                  type="button"
                  onClick={() => removePreset(preset)}
                  className="hover:text-[#FF5A26] cursor-pointer"
                  aria-label={`Remover ${preset}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newPreset}
              onChange={(e) => setNewPreset(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addPreset();
                }
              }}
              placeholder="Adicionar novo nicho (ex: Hamburgueria)"
              className="sticker-input flex-1 px-3 py-2 text-xs font-medium"
            />
            <button
              type="button"
              onClick={addPreset}
              className="sticker-btn px-3 py-2 rounded-xl bg-white text-xs font-extrabold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </button>
          </div>
        </section>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="sticker-btn px-4 py-2.5 rounded-xl bg-white text-xs font-extrabold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="sticker-btn px-5 py-2.5 rounded-xl bg-[#FFB800] hover:bg-[#FFC933] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? "Salvando..." : "Salvar configurações"}
          </button>
        </div>
      </div>
    </div>
  );
}
