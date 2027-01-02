import type { WhatsappProvider } from "./constants";
import type { WhatsappGatewayConfig } from "./settings-server";

export interface ConnectionStatusResult {
  configured: boolean;
  connected: boolean;
  state: string;
  phone?: string | null;
  qrCodeBase64?: string | null;
  error?: string;
}

export interface SendMessageResult {
  ok: boolean;
  providerMessageId?: string | null;
  error?: string;
}

export interface NormalizedWebhookMessage {
  phone: string;
  pushName?: string | null;
  text: string;
  fromMe: boolean;
  messageId?: string | null;
}

/**
 * Normalizes a Brazilian phone number to digits with country code 55.
 */
export function normalizeWhatsappPhone(raw?: string | null): string | null {
  if (!raw) return null;
  // Strip JID suffix like @s.whatsapp.net or @c.us
  const withoutJid = raw.split("@")[0] || "";
  const digits = withoutJid.replace(/\D/g, "");
  if (digits.length < 8) return null;
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return digits;
}

/**
 * Returns the last 8 digits of a phone number for flexible BR 9th-digit matching.
 */
export function phoneMatchSuffix(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.slice(-8);
}

function cleanBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

function isConfigured(cfg: WhatsappGatewayConfig): boolean {
  return Boolean(cfg.baseUrl.trim() && cfg.apiKey.trim());
}

export async function getWhatsappConnectionStatus(
  cfg: WhatsappGatewayConfig
): Promise<ConnectionStatusResult> {
  if (!isConfigured(cfg)) {
    return {
      configured: false,
      connected: false,
      state: "not_configured",
    };
  }

  const base = cleanBaseUrl(cfg.baseUrl);
  try {
    if (cfg.provider === "evolution") {
      const instance = encodeURIComponent(cfg.instanceName.trim() || "default");
      const res = await fetch(`${base}/instance/connectionState/${instance}`, {
        headers: { apikey: cfg.apiKey.trim() },
        cache: "no-store",
      });
      if (!res.ok) {
        return {
          configured: true,
          connected: false,
          state: "error",
          error: `Evolution API HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        instance?: { state?: string; owner?: string };
        state?: string;
      };
      const state = data.instance?.state || data.state || "close";
      return {
        configured: true,
        connected: state === "open" || state === "connected",
        state,
        phone: data.instance?.owner?.split("@")[0] || null,
      };
    }

    if (cfg.provider === "zapi") {
      // baseUrl for Z-API: https://api.z-api.io/instances/INSTANCE_ID/token/TOKEN
      const res = await fetch(`${base}/status`, {
        headers: { "Client-Token": cfg.apiKey.trim() },
        cache: "no-store",
      });
      if (!res.ok) {
        return {
          configured: true,
          connected: false,
          state: "error",
          error: `Z-API HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as { connected?: boolean; smartphoneConnected?: boolean };
      const connected = Boolean(data.connected);
      return {
        configured: true,
        connected,
        state: connected ? "open" : "close",
      };
    }

    // uazapi
    const res = await fetch(`${base}/instance/status`, {
      headers: { token: cfg.apiKey.trim() },
      cache: "no-store",
    });
    if (!res.ok) {
      return {
        configured: true,
        connected: false,
        state: "error",
        error: `Uazapi HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      instance?: { status?: string; owner?: string };
      status?: { connected?: boolean };
    };
    const connected =
      data.instance?.status === "connected" || Boolean(data.status?.connected);
    return {
      configured: true,
      connected,
      state: connected ? "open" : "close",
      phone: data.instance?.owner || null,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      state: "unreachable",
      error: err instanceof Error ? err.message : "Falha de conexão com a instância",
    };
  }
}

export async function fetchWhatsappQrCode(
  cfg: WhatsappGatewayConfig
): Promise<{ ok: boolean; qrCodeBase64?: string; error?: string }> {
  if (!isConfigured(cfg)) {
    return { ok: false, error: "Configure a URL e API Key primeiro." };
  }

  const base = cleanBaseUrl(cfg.baseUrl);
  try {
    if (cfg.provider === "evolution") {
      const instance = encodeURIComponent(cfg.instanceName.trim() || "default");
      const res = await fetch(`${base}/instance/connect/${instance}`, {
        headers: { apikey: cfg.apiKey.trim() },
        cache: "no-store",
      });
      if (!res.ok) {
        return { ok: false, error: `Evolution API HTTP ${res.status}` };
      }
      const data = (await res.json()) as {
        base64?: string;
        qrcode?: { base64?: string };
      };
      const b64 = data.base64 || data.qrcode?.base64;
      if (!b64) {
        return { ok: false, error: "QR Code não retornado (instância já conectada?)." };
      }
      return { ok: true, qrCodeBase64: b64 };
    }

    if (cfg.provider === "zapi") {
      const res = await fetch(`${base}/qr-code/image`, {
        headers: { "Client-Token": cfg.apiKey.trim() },
        cache: "no-store",
      });
      if (!res.ok) {
        return { ok: false, error: `Z-API HTTP ${res.status}` };
      }
      const data = (await res.json()) as { value?: string };
      if (!data.value) return { ok: false, error: "QR Code indisponível." };
      return { ok: true, qrCodeBase64: data.value };
    }

    // uazapi
    const res = await fetch(`${base}/instance/connect`, {
      method: "POST",
      headers: { token: cfg.apiKey.trim(), "Content-Type": "application/json" },
      body: JSON.stringify({}),
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, error: `Uazapi HTTP ${res.status}` };
    }
    const data = (await res.json()) as { instance?: { qrcode?: string }; qrcode?: string };
    const b64 = data.instance?.qrcode || data.qrcode;
    if (!b64) return { ok: false, error: "QR Code indisponível." };
    return { ok: true, qrCodeBase64: b64 };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao buscar QR Code.",
    };
  }
}

export async function sendWhatsappText(
  cfg: WhatsappGatewayConfig,
  rawPhone: string,
  text: string
): Promise<SendMessageResult> {
  if (!isConfigured(cfg)) {
    return { ok: false, error: "Gateway WhatsApp não configurado." };
  }
  const phone = normalizeWhatsappPhone(rawPhone);
  if (!phone) {
    return { ok: false, error: "Número de telefone inválido." };
  }

  const base = cleanBaseUrl(cfg.baseUrl);
  try {
    if (cfg.provider === "evolution") {
      const instance = encodeURIComponent(cfg.instanceName.trim() || "default");
      const res = await fetch(`${base}/message/sendText/${instance}`, {
        method: "POST",
        headers: {
          apikey: cfg.apiKey.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          number: phone,
          text,
          delay: 1200,
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        return { ok: false, error: `Evolution HTTP ${res.status}: ${errText.slice(0, 120)}` };
      }
      const data = (await res.json().catch(() => ({}))) as {
        key?: { id?: string };
      };
      return { ok: true, providerMessageId: data.key?.id || null };
    }

    if (cfg.provider === "zapi") {
      const res = await fetch(`${base}/send-text`, {
        method: "POST",
        headers: {
          "Client-Token": cfg.apiKey.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone, message: text }),
      });
      if (!res.ok) {
        return { ok: false, error: `Z-API HTTP ${res.status}` };
      }
      const data = (await res.json().catch(() => ({}))) as { messageId?: string };
      return { ok: true, providerMessageId: data.messageId || null };
    }

    // uazapi
    const res = await fetch(`${base}/send/text`, {
      method: "POST",
      headers: {
        token: cfg.apiKey.trim(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ number: phone, text }),
    });
    if (!res.ok) {
      return { ok: false, error: `Uazapi HTTP ${res.status}` };
    }
    const data = (await res.json().catch(() => ({}))) as { id?: string; messageid?: string };
    return { ok: true, providerMessageId: data.id || data.messageid || null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Erro ao enviar mensagem.",
    };
  }
}

/**
 * Parses inbound webhook payloads from Evolution API, Z-API, or Uazapi.
 */
export function parseWhatsappWebhook(
  provider: WhatsappProvider,
  payload: unknown
): NormalizedWebhookMessage | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;

  if (provider === "evolution") {
    const event = String(p.event || "").toLowerCase();
    if (event && !event.includes("messages.upsert") && !event.includes("messages_upsert")) {
      return null;
    }
    const data = (p.data && typeof p.data === "object" ? p.data : p) as Record<string, unknown>;
    const key = (data.key && typeof data.key === "object" ? data.key : {}) as Record<string, unknown>;
    const remoteJid = String(key.remoteJid || "");
    if (!remoteJid || remoteJid.endsWith("@g.us") || remoteJid === "status@broadcast") {
      return null; // Ignore group messages and status
    }
    const phone = normalizeWhatsappPhone(remoteJid);
    if (!phone) return null;

    const msg = (data.message && typeof data.message === "object" ? data.message : {}) as Record<
      string,
      unknown
    >;
    const ext = (msg.extendedTextMessage && typeof msg.extendedTextMessage === "object"
      ? msg.extendedTextMessage
      : {}) as Record<string, unknown>;
    const text = String(msg.conversation || ext.text || "").trim();
    if (!text) return null;

    return {
      phone,
      pushName: typeof data.pushName === "string" ? data.pushName : null,
      text,
      fromMe: Boolean(key.fromMe),
      messageId: typeof key.id === "string" ? key.id : null,
    };
  }

  if (provider === "zapi") {
    if (p.isGroup) return null;
    const phone = normalizeWhatsappPhone(String(p.phone || p.connectedPhone || ""));
    const textObj = (p.text && typeof p.text === "object" ? p.text : {}) as Record<string, unknown>;
    const text = String(textObj.message || p.message || "").trim();
    if (!phone || !text) return null;
    return {
      phone,
      pushName: typeof p.senderName === "string" ? p.senderName : null,
      text,
      fromMe: Boolean(p.fromMe),
      messageId: typeof p.messageId === "string" ? p.messageId : null,
    };
  }

  // uazapi
  const msgObj = (p.message && typeof p.message === "object" ? p.message : p) as Record<
    string,
    unknown
  >;
  const sender = String(msgObj.sender || msgObj.chatid || p.sender || "");
  if (sender.endsWith("@g.us")) return null;
  const phone = normalizeWhatsappPhone(sender);
  const text = String(msgObj.text || msgObj.content || p.text || "").trim();
  if (!phone || !text) return null;
  return {
    phone,
    pushName: typeof msgObj.senderName === "string" ? msgObj.senderName : null,
    text,
    fromMe: Boolean(msgObj.fromMe),
    messageId: typeof msgObj.messageid === "string" ? msgObj.messageid : null,
  };
}
