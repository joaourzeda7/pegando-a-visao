export type LeadStatus =
  | "novo"
  | "abordado"
  | "respondeu"
  | "proposta"
  | "fechado"
  | "perdido";

export type WebPresence = "no_site" | "social_only" | "has_site";

export const CRM_STATUSES: Array<{
  id: LeadStatus;
  label: string;
  badgeBg: string;
  badgeText: string;
  accent: string;
}> = [
  {
    id: "novo",
    label: "Novo",
    badgeBg: "bg-[#FFF2CC]",
    badgeText: "text-[#14181F]",
    accent: "#FFB800",
  },
  {
    id: "abordado",
    label: "Abordado",
    badgeBg: "bg-[#E0F2FE]",
    badgeText: "text-[#14181F]",
    accent: "#38BDF8",
  },
  {
    id: "respondeu",
    label: "Respondeu",
    badgeBg: "bg-[#F3E8FF]",
    badgeText: "text-[#14181F]",
    accent: "#A855F7",
  },
  {
    id: "proposta",
    label: "Proposta",
    badgeBg: "bg-[#FFE4DA]",
    badgeText: "text-[#14181F]",
    accent: "#FF5A26",
  },
  {
    id: "fechado",
    label: "Fechado",
    badgeBg: "bg-[#D6F8EA]",
    badgeText: "text-[#14181F]",
    accent: "#00C27A",
  },
  {
    id: "perdido",
    label: "Perdido",
    badgeBg: "bg-[#E5E7EB]",
    badgeText: "text-[#4B5563]",
    accent: "#9CA3AF",
  },
];

export const DEFAULT_NICHE_PRESETS = [
  "Barbearia",
  "Clínica Odontológica",
  "Oficina Mecânica",
  "Clínica Estética",
  "Pet Shop",
  "Restaurante",
  "Academia",
  "Salão de Beleza",
  "Fisioterapia",
  "Pizzaria",
  "Escritório de Advocacia",
  "Imobiliária",
];

export const DEFAULT_WHATSAPP_TEMPLATE = `Olá, tudo bem? Vi o perfil da *{{nome}}* aqui no Google em {{cidade}} e notei que vocês ainda não têm uma página própria focada em agendamentos/orçamentos.

Eu crio landing pages rápidas voltadas pra trazer clientes do Google e do Instagram direto pro WhatsApp. Posso te mandar uma ideia rápida de como ficaria pra {{nome}}?`;

// Serper.dev Google Places/Maps API:
// Free tier: 2,500 searches free (no credit card required). After that: ~$1 / 1,000 searches ($0.001/req).
export const DEFAULT_MONTHLY_FREE_QUOTA = 2500;
export const DEFAULT_MONTHLY_SAFE_LIMIT = 2400;
export const ESTIMATED_COST_PER_REQUEST_USD = 0.001;
