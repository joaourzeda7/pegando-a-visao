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

export type WhatsappProvider = "evolution" | "zapi" | "uazapi";

export const DEFAULT_TEMPLATE_VARIATIONS: string[] = [
  DEFAULT_WHATSAPP_TEMPLATE,
  `Oi! Tudo certo por aí na *{{nome}}*? Vi vocês aqui no Google em {{cidade}} e achei o trabalho bem avaliado, mas percebi que ainda não têm um site próprio para transformar buscas do Google em pedidos no WhatsApp.\n\nEu monto páginas rápidas e focadas em conversão para {{nicho}}. Posso te mandar um exemplo rápido de como ficaria?`,
  `Fala, pessoal da *{{nome}}*! Tudo bem? Pesquisando por {{nicho}} em {{cidade}}, encontrei o perfil de vocês no Google Maps.\n\nNotei que o link principal ainda não leva para uma página profissional de vendas/agendamento. Se fizer sentido, posso te mostrar em 1 minuto como uma landing page pode aumentar seus chamados no WhatsApp. Posso enviar?`,
];

export const DEFAULT_FOLLOWUP_TEMPLATES: Record<1 | 2 | 3, string> = {
  1: `Oi! Passando só pra saber se você chegou a ver minha mensagem sobre a página da *{{nome}}*. Se quiser, te mando um modelo pronto de {{nicho}} pra você dar uma olhada sem compromisso!`,
  2: `Olá! Tudo bem? Fiz um rascunho mental aqui de como a *{{nome}}* poderia aparecer melhor no Google em {{cidade}} e captar mais clientes direto no WhatsApp. Posso te enviar a ideia?`,
  3: `Último toque por aqui! Caso não seja o momento para a *{{nome}}* investir em uma página nova, sem problemas. Fico à disposição se precisarem atrair mais clientes pelo Google e Instagram!`,
};

export interface DefaultAgentRuleSeed {
  title: string;
  triggerIntent: string;
  responseGuide: string;
  nextStatus: LeadStatus | null;
  pauseAfterReply: boolean;
}

export const DEFAULT_AGENT_RULES: DefaultAgentRuleSeed[] = [
  {
    title: "Pediu para ver exemplo / portfólio",
    triggerIntent: "pode mandar, manda sim, quero ver, mostra exemplo, tem portfolio, como funciona",
    responseGuide:
      "Envie o link do portfólio (se configurado), explique em 2 frases que a página já vai com botão direto para o WhatsApp, mapa e prova social, e pergunte se querem ver uma prévia personalizada para a empresa.",
    nextStatus: "respondeu",
    pauseAfterReply: false,
  },
  {
    title: "Perguntou preço / valor",
    triggerIntent: "quanto custa, qual valor, preço, orçamento, investimento, quanto fica",
    responseGuide:
      "Informe a faixa de investimento configurada na oferta (sem esconder o jogo), destaque que inclui design responsivo, botão de WhatsApp e entrega rápida, e convide para fechar ou tirar dúvidas em uma conversa rápida.",
    nextStatus: "proposta",
    pauseAfterReply: false,
  },
  {
    title: "Disse que já tem Instagram / não precisa de site",
    triggerIntent: "já tenho instagram, só uso insta, não preciso de site, já tenho",
    responseGuide:
      "Valide que o Instagram é ótimo, mas explique que quem pesquisa no Google Maps ou clica em anúncio converte muito mais numa página direta e rápida do que caindo no feed. Pergunte se gostariam de testar uma prévia.",
    nextStatus: "respondeu",
    pauseAfterReply: false,
  },
  {
    title: "Sem interesse / pediu para parar",
    triggerIntent: "não tenho interesse, não quero, obrigado não, para de mandar, sair",
    responseGuide:
      "Agradeça educadamente pelo tempo, deseje sucesso ao negócio e diga que não vai mais incomodar.",
    nextStatus: "perdido",
    pauseAfterReply: true,
  },
];
