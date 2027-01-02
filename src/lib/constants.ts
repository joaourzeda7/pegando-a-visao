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
  1: `Oi! Te mandei um oi ontem mas acabei não explicando o motivo — vi o perfil da *{{nome}}* aqui em {{cidade}} e notei uma oportunidade pra vocês captarem mais clientes de {{nicho}} pelo Google e Instagram direto no WhatsApp. Faz sentido te mostrar rapidinho como funciona?`,
  2: `Olá! Tudo bem? Fiz um rascunho mental aqui de como a *{{nome}}* poderia aparecer melhor no Google em {{cidade}} e captar mais clientes direto no WhatsApp. Posso te enviar a ideia?`,
  3: `Último toque por aqui! Caso não seja o momento para a *{{nome}}* investir em uma página nova, sem problemas. Fico à disposição se precisarem atrair mais clientes pelo Google e Instagram!`,
};

export interface DefaultAgentRuleSeed {
  title: string;
  triggerIntent: string;
  responseGuide: string;
  nextStatus: LeadStatus | null;
  pauseAfterReply: boolean;
  firstReplyOnly?: boolean;
}

export const DEFAULT_AGENT_RULES: DefaultAgentRuleSeed[] = [
  {
    title: "Sem interesse / pediu para parar",
    triggerIntent: "não tenho interesse, não quero, obrigado não, para de mandar, sair",
    responseGuide:
      "Agradeça educadamente pelo tempo, deseje sucesso ao negócio e diga que não vai mais incomodar. Sem emojis.",
    nextStatus: "perdido",
    pauseAfterReply: true,
    firstReplyOnly: false,
  },
  {
    title: "respondeu a PRIMEIRA mensagem da conversa",
    triggerIntent:
      "oi, olá, ola, bom dia, boa tarde, boa noite, tudo bem, tudo ótimo, tudo otimo, tudo e você, tudo e vc, pois não, pois nao, diga, fala, opa, pode falar, pode dizer, beleza, blz, quem é, quem fala, em que posso ajudar, como posso ajudar, precisa de orçamento, o que seria, do que se trata",
    responseGuide:
      'A primeira mensagem enviada foi apenas um "oi, tudo bem?" para iniciar contato. Agora inicie a conversa de forma leve, natural e humana (sem emojis e sem parecer pitch seco de vendas).\n1. Só diga "Tudo ótimo por aqui!" se o lead tiver PERGUNTADO explicitamente "tudo bem?", "tudo e você?" ou "como vai?". Se ele disse apenas "oi", "olá", "diga" ou "pois não", pule isso.\n2. Se ele perguntou "em que posso ajudar?" ou achou que você é cliente, esclareça com leveza (ex: "Opa, na verdade aqui é o João!").\n3. Em vez de jogar "crio landing pages" do nada, crie uma ponte natural: diga que estava pesquisando negócios do nicho dele na cidade no Google, encontrou a empresa e notou que ainda não aparece um site/página própria pra quem pesquisa por lá (adapte se ele já tiver site). Depois conecte suavemente dizendo que ajuda negócios locais a transformarem essas buscas em mensagens no WhatsApp.\n4. Feche com 1 pergunta leve e sem pressão (ex: "Posso te mandar rapidinho uma ideia de como ficaria pra vocês?" ou "Hoje a maioria dos clientes de vocês chega pelo Instagram ou pelo Google?"). Máximo 3 frases curtas, sem jargões técnicos como "landing page" na primeira abordagem.',
    nextStatus: "respondeu",
    pauseAfterReply: false,
    firstReplyOnly: true,
  },
  {
    title: "Quer avançar / fechar",
    triggerIntent:
      "vamos fechar, quero fazer, bora fazer, como fazemos, manda o pix, pode começar, quero contratar, fechou",
    responseGuide:
      "Confirme com entusiasmo e objetividade (sem emojis), diga que já vai mandar os próximos passos para começar hoje mesmo — já peça o logo ou fotos/serviços principais da empresa para montar a página e avise que já envia os dados do pagamento com entrega em até 3 dias. Fale como se fosse você mesmo o tempo todo (nunca diga 'vou assumir a partir daqui' nem mencione bot/atendimento).",
    nextStatus: "proposta",
    pauseAfterReply: true,
    firstReplyOnly: false,
  },
  {
    title: "Sem tempo / falar depois",
    triggerIntent:
      "agora não, estou ocupado, em reunião, na correria, depois falamos, semana que vem, mês que vem, outro dia, mais tarde",
    responseGuide:
      'Respeite o tempo do lead imediatamente, sem tentar vender nessa mensagem e sem emojis. Agradeça por avisar e sugira um momento específico para retomar em 1 linha (ex: "Sem problemas! Prefere que eu te dê um toque na terça pela manhã ou na quinta à tarde?").',
    nextStatus: "respondeu",
    pauseAfterReply: false,
    firstReplyOnly: false,
  },
  {
    title: "Achou caro / pediu desconto",
    triggerIntent:
      "tá caro, muito caro, caro, desconto, faz mais barato, parcela, sem grana, apertado, fora do orçamento",
    responseGuide:
      "Valide com educação sem baixar o preço de cara e sem emojis. Reforce que o valor a partir de R$ 297 é pagamento único (sem mensalidade obrigatória), com entrega em até 3 dias, e que basta 1 ou 2 clientes novos vindos do Google/WhatsApp para a página se pagar. Pergunte se o impedimento é o momento agora ou se faz sentido ver um exemplo antes de decidir.",
    nextStatus: "proposta",
    pauseAfterReply: false,
    firstReplyOnly: false,
  },
  {
    title: "Já tem site",
    triggerIntent: "já tenho site, já temos site, temos site, já fizemos site, meu site",
    responseGuide:
      "Elogie a iniciativa de já terem site sem criticar o trabalho atual e sem emojis. Explique em 1 frase que o nosso foco é página rápida específica para conversão no WhatsApp (diferente de site institucional lento) e pergunte se hoje o site atual já traz contatos frequentes pelo Google e Instagram ou se está mais parado.",
    nextStatus: "respondeu",
    pauseAfterReply: false,
    firstReplyOnly: false,
  },
  {
    title: "Pediu para ver exemplo / portfólio",
    triggerIntent: "pode mandar, manda sim, quero ver, mostra exemplo, tem portfolio, como funciona",
    responseGuide:
      "Envie o link do portfólio (se configurado), explique em 2 frases sem emojis que a página já vai com botão direto para o WhatsApp, mapa e prova social, e pergunte se querem ver uma prévia personalizada gratuita e sem compromisso para a empresa.",
    nextStatus: "respondeu",
    pauseAfterReply: false,
    firstReplyOnly: false,
  },
  {
    title: "Perguntou preço / valor",
    triggerIntent: "quanto custa, qual valor, preço, orçamento, investimento, quanto fica, vou ter que pagar, tem custo, é pago, é grátis",
    responseGuide:
      "ATENÇÃO AO CONTEXTO: Se você acabou de oferecer uma prévia e o cliente perguntar 'vou ter que pagar?', 'tem custo?' ou 'é pago?', responda primeiro que NÃO — a prévia é 100% gratuita e sem compromisso, e só tem valor se ele gostar e quiser colocar no ar (aí sim informe a faixa de investimento configurada, pagamento único e entrega rápida). Se ele perguntou direto o preço da página completa, informe a faixa de investimento sem esconder o jogo, destaque pagamento único e entrega rápida, e convide para ver uma prévia gratuita antes de decidir. Sem emojis.",
    nextStatus: "proposta",
    pauseAfterReply: false,
    firstReplyOnly: false,
  },
  {
    title: "Disse que já tem Instagram / não precisa de site",
    triggerIntent: "já tenho instagram, só uso insta, não preciso de site, já tenho",
    responseGuide:
      "Valide que o Instagram é ótimo, sem emojis, mas explique que quem pesquisa no Google Maps ou clica em anúncio converte muito mais numa página direta e rápida do que caindo no feed. Pergunte se gostariam de testar uma prévia.",
    nextStatus: "respondeu",
    pauseAfterReply: false,
    firstReplyOnly: false,
  },
];
