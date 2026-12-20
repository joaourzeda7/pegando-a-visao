import { Flame, Globe, Sparkles } from "lucide-react";
import type { WebPresence } from "@/lib/constants";

interface PresenceBadgeProps {
  webPresence: WebPresence | string;
  label?: string | null;
}

export function PresenceBadge({ webPresence, label }: PresenceBadgeProps) {
  if (webPresence === "no_site") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFB800] border-2 border-[#14181F] text-[#14181F] text-xs font-extrabold whitespace-nowrap">
        <Sparkles className="w-3 h-3" />
        Sem site
      </span>
    );
  }

  if (webPresence === "social_only") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF5A26] border-2 border-[#14181F] text-white text-xs font-extrabold whitespace-nowrap">
        <Flame className="w-3 h-3" />
        Só {label || "rede/bio"}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F3F4F6] border-2 border-[#14181F] text-[#374151] text-xs font-bold whitespace-nowrap">
      <Globe className="w-3 h-3" />
      Tem site
    </span>
  );
}
