import type { WebPresence } from "./constants";

const SOCIAL_OR_BIO_HOSTS: Array<{ match: string; label: string }> = [
  { match: "instagram.com", label: "Instagram" },
  { match: "instagr.am", label: "Instagram" },
  { match: "facebook.com", label: "Facebook" },
  { match: "fb.com", label: "Facebook" },
  { match: "m.facebook.com", label: "Facebook" },
  { match: "linktr.ee", label: "Linktree" },
  { match: "linktree.com", label: "Linktree" },
  { match: "wa.me", label: "WhatsApp" },
  { match: "api.whatsapp.com", label: "WhatsApp" },
  { match: "chat.whatsapp.com", label: "WhatsApp" },
  { match: "whatsapp.com", label: "WhatsApp" },
  { match: "ifood.com.br", label: "iFood" },
  { match: "goomer.app", label: "Goomer" },
  { match: "anota.ai", label: "Anota AI" },
  { match: "cardapioweb.com", label: "Cardápio Web" },
  { match: "beacons.ai", label: "Beacons" },
  { match: "bio.site", label: "Bio.site" },
  { match: "lnk.bio", label: "Lnk.bio" },
  { match: "campsite.bio", label: "Campsite" },
  { match: "taplink.cc", label: "Taplink" },
  { match: "tiktok.com", label: "TikTok" },
  { match: "youtube.com", label: "YouTube" },
  { match: "youtu.be", label: "YouTube" },
  { match: "sites.google.com", label: "Google Sites" },
  { match: "business.site", label: "Google Business Site" },
  { match: "g.page", label: "Google Maps" },
  { match: "maps.app.goo.gl", label: "Google Maps" },
  { match: "bit.ly", label: "Link encurtado" },
  { match: "trinks.com", label: "Trinks" },
  { match: "appbarber.com.br", label: "AppBarber" },
  { match: "books.app", label: "App de agendamento" },
  { match: "fresha.com", label: "Fresha" },
];

const IG_RESERVED_SEGMENTS = new Set([
  "p",
  "reel",
  "reels",
  "stories",
  "explore",
  "accounts",
  "direct",
  "tv",
  "share",
  "s",
  "ar",
]);

function parseSafeHttpUrl(raw: string): URL | null {
  try {
    const withProtocol =
      raw.startsWith("http://") || raw.startsWith("https://")
        ? raw
        : `https://${raw}`;
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function unwrapRedirectUrl(url: URL, depth = 0): URL {
  if (depth >= 3) return url;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");

  // Google redirect links: google.com/url?q=... or google.com.br/url?url=...
  if (
    (host === "google.com" || host.startsWith("google.com.")) &&
    url.pathname === "/url"
  ) {
    const target = url.searchParams.get("q") || url.searchParams.get("url");
    if (target) {
      const next = parseSafeHttpUrl(target.trim());
      if (next) return unwrapRedirectUrl(next, depth + 1);
    }
  }

  // Instagram / Facebook outbound redirectors
  if (
    host === "l.instagram.com" ||
    host === "l.facebook.com" ||
    host === "lm.facebook.com"
  ) {
    const target = url.searchParams.get("u");
    if (target) {
      const next = parseSafeHttpUrl(target.trim());
      if (next) return unwrapRedirectUrl(next, depth + 1);
    }
  }

  return url;
}

export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parseSafeHttpUrl(trimmed);
  if (!parsed) return null;
  return unwrapRedirectUrl(parsed).toString();
}

export function extractInstagramHandle(rawUrl?: string | null): string | null {
  const clean = sanitizeExternalUrl(rawUrl);
  if (!clean) return null;
  try {
    const parsed = new URL(clean);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "instagram.com" && host !== "instagr.am") return null;

    const segments = parsed.pathname
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length === 0) return null;

    const first = segments[0].replace(/^@/, "");
    if (!first || IG_RESERVED_SEGMENTS.has(first.toLowerCase())) return null;
    return `@${first}`;
  } catch {
    return null;
  }
}

export function buildInstagramSearchUrl(name: string, city?: string | null): string {
  const query = `site:instagram.com "${name.trim()}" ${city?.trim() || ""}`.trim();
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

export function classifyWebPresence(websiteUri?: string | null): {
  webPresence: WebPresence;
  webPresenceLabel: string;
  cleanUrl: string | null;
} {
  const cleanUrl = sanitizeExternalUrl(websiteUri);
  if (!cleanUrl) {
    return {
      webPresence: "no_site",
      webPresenceLabel: "Sem site",
      cleanUrl: null,
    };
  }

  try {
    const parsed = new URL(cleanUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

    // Plain Google Maps / Google Search links are not real business websites
    if (
      (host === "google.com" || host.startsWith("google.com.")) &&
      (parsed.pathname.startsWith("/maps") ||
        parsed.pathname.startsWith("/search") ||
        parsed.pathname === "/" ||
        parsed.pathname === "")
    ) {
      return {
        webPresence: "social_only",
        webPresenceLabel: "Google Maps",
        cleanUrl,
      };
    }

    for (const entry of SOCIAL_OR_BIO_HOSTS) {
      if (host === entry.match || host.endsWith(`.${entry.match}`)) {
        return {
          webPresence: "social_only",
          webPresenceLabel: entry.label,
          cleanUrl,
        };
      }
    }
    return {
      webPresence: "has_site",
      webPresenceLabel: host,
      cleanUrl,
    };
  } catch {
    return {
      webPresence: "no_site",
      webPresenceLabel: "Sem site",
      cleanUrl: null,
    };
  }
}

export function normalizeBrazilianPhone(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function renderWhatsAppMessage(
  template: string,
  vars: { nome: string; nicho?: string | null; cidade?: string | null }
): string {
  return template
    .replace(/\{\{\s*nome\s*\}\}/gi, vars.nome || "seu negócio")
    .replace(/\{\{\s*nicho\s*\}\}/gi, vars.nicho || "seu segmento")
    .replace(/\{\{\s*cidade\s*\}\}/gi, vars.cidade || "sua região");
}

export function buildWhatsAppUrl(
  phone: string | null | undefined,
  template: string,
  vars: { nome: string; nicho?: string | null; cidade?: string | null }
): string | null {
  const normalized = normalizeBrazilianPhone(phone);
  if (!normalized) return null;
  const message = renderWhatsAppMessage(template, vars);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
