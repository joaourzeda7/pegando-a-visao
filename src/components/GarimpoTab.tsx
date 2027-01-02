"use client";

import {
  AlertCircle,
  Binoculars,
  BookmarkCheck,
  BookmarkPlus,
  ExternalLink,
  FlaskConical,
  Instagram,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { GarimpoPlace } from "@/lib/demo-places";
import type { LeadRow } from "@/lib/db/schema";
import type { QuotaSummary } from "@/lib/settings-server";
import { computeOpportunityScore } from "@/lib/opportunity-score";
import {
  buildInstagramSearchUrl,
  buildWhatsAppUrl,
  extractInstagramHandle,
} from "@/lib/web-presence";
import { PresenceBadge } from "./PresenceBadge";

interface GarimpoTabProps {
  nichePresets: string[];
  whatsappTemplate: string;
  quota: QuotaSummary;
  crmPlaceIds: Set<string>;
  onLeadsSaved: (newLeads: LeadRow[]) => void;
  onQuotaUpdated: (quota: QuotaSummary) => void;
  onNotify: (msg: string) => void;
}

type FilterMode = "all" | "opportunities" | "no_site" | "social_only" | "has_site";

const GARIMPO_CACHE_KEY = "pegandoavisao_garimpo_cache_v1";
const MAX_CACHED_PLACES = 200;

interface GarimpoCache {
  niche: string;
  city: string;
  results: GarimpoPlace[];
  nextPage: number | null;
  searchLl: string | null;
  isDemoResults: boolean;
  filter: FilterMode;
}

export function GarimpoTab({
  nichePresets,
  whatsappTemplate,
  quota,
  crmPlaceIds,
  onLeadsSaved,
  onQuotaUpdated,
  onNotify,
}: GarimpoTabProps) {
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");
  const [results, setResults] = useState<GarimpoPlace[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [searchLl, setSearchLl] = useState<string | null>(null);
  const [isDemoResults, setIsDemoResults] = useState(false);
  const [filter, setFilter] = useState<FilterMode>("all");
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [savingBatch, setSavingBatch] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore last scraped batch from localStorage (lightweight, client-only)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(GARIMPO_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GarimpoCache>;
        if (typeof parsed.niche === "string") setNiche(parsed.niche);
        if (typeof parsed.city === "string") setCity(parsed.city);
        if (Array.isArray(parsed.results)) setResults(parsed.results);
        if (typeof parsed.nextPage === "number" || parsed.nextPage === null) {
          setNextPage(parsed.nextPage ?? null);
        }
        if (typeof parsed.searchLl === "string" || parsed.searchLl === null) {
          setSearchLl(parsed.searchLl ?? null);
        }
        if (typeof parsed.isDemoResults === "boolean") {
          setIsDemoResults(parsed.isDemoResults);
        }
        if (parsed.filter) setFilter(parsed.filter);
      }
    } catch {
      // ignore corrupted cache
    } finally {
      setHydrated(true);
    }
  }, []);

  // Persist current batch to localStorage whenever it changes
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (results.length === 0 && !niche && !city) {
        window.localStorage.removeItem(GARIMPO_CACHE_KEY);
        return;
      }
      const payload: GarimpoCache = {
        niche,
        city,
        results: results.slice(0, MAX_CACHED_PLACES),
        nextPage,
        searchLl,
        isDemoResults,
        filter,
      };
      window.localStorage.setItem(GARIMPO_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [hydrated, niche, city, results, nextPage, searchLl, isDemoResults, filter]);

  function clearGarimpoResults() {
    setResults([]);
    setNextPage(null);
    setSearchLl(null);
    setIsDemoResults(false);
    setFilter("all");
    try {
      window.localStorage.removeItem(GARIMPO_CACHE_KEY);
    } catch {
      // ignore
    }
    onNotify("Resultados do garimpo limpos.");
  }

  async function runSearch(options: { demo?: boolean; page?: number }) {
    const cleanNiche = niche.trim();
    const cleanCity = city.trim();
    if (!cleanNiche || !cleanCity) {
      setError("Preencha o nicho e a cidade/bairro para garimpar.");
      return;
    }

    setError(null);
    const isAppend = Boolean(options.page && options.page > 1);
    if (isAppend) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const res = await fetch("/api/garimpo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          niche: cleanNiche,
          city: cleanCity,
          page: options.page ?? 1,
          ll: isAppend ? searchLl || undefined : undefined,
          demo: options.demo,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        places?: GarimpoPlace[];
        nextPage?: number | null;
        ll?: string | null;
        isDemo?: boolean;
        quota?: QuotaSummary;
        error?: string;
      };

      if (data.quota) {
        onQuotaUpdated(data.quota);
      }

      if (!res.ok) {
        setError(data.error || "Não foi possível realizar o garimpo.");
        return;
      }

      const incoming = data.places || [];
      setIsDemoResults(Boolean(data.isDemo));
      setNextPage(data.nextPage || null);
      if (data.ll) {
        setSearchLl(data.ll);
      } else if (!isAppend) {
        setSearchLl(null);
      }

      if (isAppend) {
        setResults((prev) => {
          const seen = new Set(prev.map((p) => p.placeId));
          return [...prev, ...incoming.filter((p) => !seen.has(p.placeId))];
        });
      } else {
        setResults(incoming);
        setFilter("all");
      }

      if (incoming.length === 0) {
        onNotify("Nenhum comércio encontrado para essa combinação.");
      }
    } catch {
      setError("Erro de conexão ao consultar a busca.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runSearch({ demo: false });
  }

  const counts = useMemo(() => {
    let noSite = 0;
    let socialOnly = 0;
    let hasSite = 0;
    for (const r of results) {
      if (r.webPresence === "no_site") noSite++;
      else if (r.webPresence === "social_only") socialOnly++;
      else hasSite++;
    }
    return {
      all: results.length,
      opportunities: noSite + socialOnly,
      noSite,
      socialOnly,
      hasSite,
    };
  }, [results]);

  const filteredResults = useMemo(() => {
    return results.filter((item) => {
      if (filter === "all") return true;
      if (filter === "opportunities") {
        return item.webPresence === "no_site" || item.webPresence === "social_only";
      }
      return item.webPresence === filter;
    });
  }, [results, filter]);

  const unsavedOpportunities = useMemo(
    () =>
      results.filter(
        (r) =>
          (r.webPresence === "no_site" || r.webPresence === "social_only") &&
          !crmPlaceIds.has(r.placeId)
      ),
    [results, crmPlaceIds]
  );

  async function saveSingle(place: GarimpoPlace) {
    setSavingIds((prev) => new Set(prev).add(place.placeId));
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(place),
      });
      if (res.ok) {
        const data = (await res.json()) as { leads: LeadRow[]; createdCount: number };
        if (data.leads.length > 0) {
          onLeadsSaved(data.leads);
          onNotify(`"${place.name}" salvo no CRM!`);
        } else {
          onNotify("Esse comércio já estava no CRM.");
        }
      }
    } finally {
      setSavingIds((prev) => {
        const next = new Set(prev);
        next.delete(place.placeId);
        return next;
      });
    }
  }

  async function saveAllOpportunities() {
    if (unsavedOpportunities.length === 0) return;
    setSavingBatch(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: unsavedOpportunities }),
      });
      if (res.ok) {
        const data = (await res.json()) as { leads: LeadRow[]; createdCount: number };
        onLeadsSaved(data.leads);
        onNotify(`${data.createdCount} leads salvos no CRM!`);
      }
    } finally {
      setSavingBatch(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Search Card */}
      <section className="sticker-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-xl sm:text-2xl font-extrabold flex items-center gap-2"
              style={{ fontFamily: "var(--font-display)" }}
            >
              <Binoculars className="w-6 h-6 text-[#FF5A26]" />
              Garimpar comércios na região
            </h2>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              Busque por nicho + cidade ou bairro e filtre quem ainda não tem site próprio.
            </p>
          </div>
          {!quota.hasGoogleApiKey && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFE4DA] border-2 border-[#14181F] text-xs font-extrabold">
              <AlertCircle className="w-3.5 h-3.5 text-[#FF5A26]" />
              SERPER_API_KEY não configurada — crie grátis em serper.dev ou teste o Demo
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-extrabold uppercase tracking-wider mb-1 text-[#4B5563]">
              Nicho / Tipo de comércio
            </label>
            <input
              type="text"
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Ex: Barbearia, Clínica Odontológica..."
              className="sticker-input w-full px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-extrabold uppercase tracking-wider mb-1 text-[#4B5563]">
              Cidade ou Bairro
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ex: Goiânia, Pinheiros SP..."
              className="sticker-input w-full px-3.5 py-2.5 text-sm font-semibold"
            />
          </div>
          <div className="sm:col-span-3 flex items-end gap-2">
            <button
              type="submit"
              disabled={loading}
              className="sticker-btn flex-1 py-2.5 px-4 rounded-xl bg-[#FFB800] hover:bg-[#FFC933] text-[#14181F] font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              {loading ? "Buscando..." : "Garimpar"}
            </button>
            <button
              type="button"
              disabled={loading}
              title="Testar com dados de demonstração (não gasta cota da API)"
              onClick={() => {
                if (!niche.trim()) setNiche("Barbearia");
                if (!city.trim()) setCity("Goiânia");
                setTimeout(() => {
                  const n = niche.trim() || "Barbearia";
                  const c = city.trim() || "Goiânia";
                  setNiche(n);
                  setCity(c);
                  fetch("/api/garimpo", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ niche: n, city: c, demo: true }),
                  })
                    .then((r) => r.json())
                    .then((d: { places?: GarimpoPlace[]; quota?: QuotaSummary }) => {
                      setResults(d.places || []);
                      setIsDemoResults(true);
                      setNextPage(null);
                      setSearchLl(null);
                      setError(null);
                      if (d.quota) onQuotaUpdated(d.quota);
                      onNotify("Modo Demo carregado (custo zero de API)!");
                    });
                }, 0);
              }}
              className="sticker-btn py-2.5 px-3 rounded-xl bg-white hover:bg-[#FAF6EE] text-[#14181F] font-extrabold text-xs flex items-center gap-1 cursor-pointer"
            >
              <FlaskConical className="w-4 h-4 text-[#FF5A26]" />
              <span className="hidden xl:inline">Demo</span>
            </button>
          </div>
        </form>

        {/* Quick Niche Presets */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-extrabold uppercase text-[#6B7280] mr-1">
            Presets:
          </span>
          {nichePresets.map((preset) => {
            const active = niche.toLowerCase() === preset.toLowerCase();
            return (
              <button
                key={preset}
                type="button"
                onClick={() => setNiche(preset)}
                className={`px-2.5 py-1 rounded-full text-xs font-bold border-2 border-[#14181F] transition cursor-pointer ${
                  active
                    ? "bg-[#14181F] text-[#FFB800]"
                    : "bg-[#FAF6EE] hover:bg-[#FFF2CC] text-[#14181F]"
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FFE4DA] border-2 border-[#14181F] text-xs sm:text-sm font-bold">
            <AlertCircle className="w-4 h-4 text-[#FF5A26] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Results Area */}
      {results.length === 0 ? (
        <div className="sticker-card p-8 sm:p-10 text-center flex flex-col items-center">
          <div className="w-36 h-36 rounded-2xl overflow-hidden border-2 border-[#14181F] bg-[#FAF6EE] shadow-[3px_3px_0px_#14181F] mb-4">
            <img
              src="/brand/mascot.jpg"
              alt="Mascote Carcará Pegando a visão"
              className="w-full h-full object-cover"
            />
          </div>
          <h3
            className="text-xl font-extrabold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Olho vivo na região!
          </h3>
          <p className="text-sm text-[#4B5563] max-w-md mt-1">
            Escolha um nicho acima, digite a cidade ou bairro e clique em{" "}
            <strong>Garimpar</strong> (ou teste agora no botão <strong>Demo</strong>{" "}
            sem gastar nada da sua cota).
          </p>
        </div>
      ) : (
        <section className="space-y-4">
          {isDemoResults && (
            <div className="px-4 py-2.5 rounded-xl bg-[#FFF2CC] border-2 border-[#14181F] text-xs font-bold flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#FF5A26] shrink-0" />
              <span>
                Exibindo <strong>dados de demonstração</strong> para você testar o fluxo
                completo (salvar no CRM, Kanban, WhatsApp). Nenhuma chamada real à API
                do Google foi cobrada.
              </span>
            </div>
          )}

          {/* Filter Bar + Bulk Save */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: "all", label: `Todos (${counts.all})` },
                  {
                    id: "opportunities",
                    label: `Oportunidades (${counts.opportunities})`,
                  },
                  { id: "no_site", label: `Sem site (${counts.noSite})` },
                  {
                    id: "social_only",
                    label: `Só rede/bio (${counts.socialOnly})`,
                  },
                  { id: "has_site", label: `Tem site (${counts.hasSite})` },
                ] as Array<{ id: FilterMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border-2 border-[#14181F] cursor-pointer transition ${
                    filter === tab.id
                      ? "bg-[#14181F] text-white shadow-[2px_2px_0px_#FFB800]"
                      : "bg-white hover:bg-[#FFF2CC] text-[#14181F]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {unsavedOpportunities.length > 0 && (
                <button
                  onClick={saveAllOpportunities}
                  disabled={savingBatch}
                  className="sticker-btn px-4 py-2 rounded-xl bg-[#00C27A] hover:bg-[#00D687] text-[#14181F] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {savingBatch
                    ? "Salvando..."
                    : `Salvar ${unsavedOpportunities.length} sem site/rede no CRM`}
                </button>
              )}
              <button
                onClick={clearGarimpoResults}
                title="Limpar resultados desta leva"
                className="sticker-btn px-3 py-2 rounded-xl bg-white hover:bg-[#FFE4DA] text-[#14181F] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-[#FF5A26]" />
                Limpar
              </button>
            </div>
          </div>

          {/* Results Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredResults.map((place) => {
              const inCrm = crmPlaceIds.has(place.placeId);
              const isSaving = savingIds.has(place.placeId);
              const waUrl = buildWhatsAppUrl(place.phone, whatsappTemplate, {
                nome: place.name,
                nicho: place.niche,
                cidade: place.city,
              });
              const igHandle = extractInstagramHandle(place.website);
              const igUrl =
                igHandle && place.website
                  ? place.website
                  : buildInstagramSearchUrl(place.name, place.city);

              return (
                <article
                  key={place.placeId}
                  className="sticker-card-sm p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PresenceBadge
                          webPresence={place.webPresence}
                          label={place.webPresenceLabel}
                        />
                        {(() => {
                          const opp = computeOpportunityScore(place);
                          return (
                            <span
                              className={`px-2 py-0.5 rounded-full border border-[#14181F] text-[10px] font-extrabold ${opp.badgeBg} ${opp.badgeText}`}
                            >
                              {opp.label}
                            </span>
                          );
                        })()}
                      </div>
                      {place.rating !== null && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold bg-[#FAF6EE] px-2 py-0.5 rounded-full border border-[#14181F]">
                          <Star className="w-3 h-3 fill-[#FFB800] text-[#14181F]" />
                          {place.rating.toFixed(1)}
                          {place.userRatingCount !== null && (
                            <span className="text-[#6B7280] font-semibold">
                              ({place.userRatingCount})
                            </span>
                          )}
                        </span>
                      )}
                    </div>

                    <h3
                      className="text-base font-extrabold leading-snug"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {place.name}
                    </h3>

                    {place.address && (
                      <p className="text-xs text-[#4B5563] flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#14181F]" />
                        <span>{place.address}</span>
                      </p>
                    )}

                    {place.phone && (
                      <p className="text-xs font-bold text-[#14181F] flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                        <span>{place.phone}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={igUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-lg border-2 border-[#14181F] transition ${
                          igHandle
                            ? "bg-[#FCE7F3] text-[#14181F] hover:bg-[#FBCFE8]"
                            : "bg-[#FAF6EE] text-[#4B5563] hover:bg-[#FCE7F3] hover:text-[#14181F]"
                        }`}
                      >
                        <Instagram className="w-3.5 h-3.5 text-[#E1306C]" />
                        {igHandle ? igHandle : "Buscar IG"}
                      </a>
                      {place.website && !igHandle && (
                        <a
                          href={place.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#14181F] underline hover:text-[#FF5A26]"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {place.webPresenceLabel}
                        </a>
                      )}
                      {place.googleMapsUri && (
                        <a
                          href={place.googleMapsUri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4B5563] hover:text-[#14181F] underline"
                        >
                          <MapPin className="w-3 h-3" />
                          Maps
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[#14181F]/15">
                    {inCrm ? (
                      <span className="flex-1 py-2 px-3 rounded-xl bg-[#D6F8EA] border-2 border-[#14181F] text-xs font-extrabold flex items-center justify-center gap-1.5">
                        <BookmarkCheck className="w-4 h-4 text-[#00C27A]" />
                        Já está no CRM
                      </span>
                    ) : (
                      <button
                        onClick={() => saveSingle(place)}
                        disabled={isSaving}
                        className="sticker-btn flex-1 py-2 px-3 rounded-xl bg-[#FFB800] hover:bg-[#FFC933] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <BookmarkPlus className="w-4 h-4" />
                        {isSaving ? "Salvando..." : "Salvar no CRM"}
                      </button>
                    )}

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir WhatsApp"
                        className="sticker-btn p-2 rounded-xl bg-[#00C27A] hover:bg-[#00D687] text-[#14181F]"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {nextPage && (
            <div className="flex justify-center pt-2">
              <button
                onClick={() => runSearch({ page: nextPage })}
                disabled={loadingMore}
                className="sticker-btn px-6 py-2.5 rounded-xl bg-white hover:bg-[#FFF2CC] text-xs font-extrabold flex items-center gap-2 cursor-pointer"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                {loadingMore
                  ? "Carregando mais..."
                  : `Carregar página ${nextPage}`}
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
