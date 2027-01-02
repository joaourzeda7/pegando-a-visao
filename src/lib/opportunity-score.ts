export interface OpportunityScore {
  score: number; // 0-100
  tier: "ouro" | "quente" | "morno";
  label: string;
  badgeBg: string;
  badgeText: string;
}

export function computeOpportunityScore(input: {
  webPresence: string;
  phone?: string | null;
  rating?: number | null;
  userRatingCount?: number | null;
}): OpportunityScore {
  let score = 0;

  if (input.webPresence === "no_site") score += 45;
  else if (input.webPresence === "social_only") score += 30;
  else score += 5;

  if (input.phone && input.phone.trim().length >= 8) {
    score += 20;
  }

  const reviews = input.userRatingCount ?? 0;
  if (reviews >= 50) score += 20;
  else if (reviews >= 15) score += 12;
  else if (reviews >= 5) score += 6;

  const rating = input.rating ?? 0;
  if (rating >= 4.5) score += 15;
  else if (rating >= 4.0) score += 10;
  else if (rating >= 3.5) score += 5;

  const clamped = Math.min(100, Math.max(0, score));

  if (clamped >= 70) {
    return {
      score: clamped,
      tier: "ouro",
      label: `🔥 Ouro (${clamped})`,
      badgeBg: "bg-[#FFB800]",
      badgeText: "text-[#14181F]",
    };
  }
  if (clamped >= 45) {
    return {
      score: clamped,
      tier: "quente",
      label: `⚡ Quente (${clamped})`,
      badgeBg: "bg-[#D6F8EA]",
      badgeText: "text-[#14181F]",
    };
  }
  return {
    score: clamped,
    tier: "morno",
    label: `Morno (${clamped})`,
    badgeBg: "bg-[#F3F4F6]",
    badgeText: "text-[#4B5563]",
  };
}
