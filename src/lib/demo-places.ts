import { classifyWebPresence } from "./web-presence";

export interface GarimpoPlace {
  placeId: string;
  name: string;
  niche: string;
  city: string;
  address: string | null;
  phone: string | null;
  website: string | null;
  webPresence: "no_site" | "social_only" | "has_site";
  webPresenceLabel: string;
  rating: number | null;
  userRatingCount: number | null;
  googleMapsUri: string | null;
  alreadyInCrm: boolean;
}

export function generateDemoPlaces(niche: string, city: string): Omit<GarimpoPlace, "alreadyInCrm">[] {
  const cleanNiche = niche.trim() || "Barbearia";
  const cleanCity = city.trim() || "Goiânia";
  const slug = `${cleanNiche}-${cleanCity}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 24);

  const rawSamples = [
    {
      suffix: "01",
      name: `${cleanNiche} Raiz do Centro`,
      address: `Av. Goiás, 412 - Centro, ${cleanCity}`,
      phone: "(62) 99142-3381",
      website: null,
      rating: 4.9,
      userRatingCount: 184,
    },
    {
      suffix: "02",
      name: `${cleanNiche} Estilo & Ponto`,
      address: `Rua 9, 1180 - Setor Oeste, ${cleanCity}`,
      phone: "(62) 98410-9920",
      website: "https://instagram.com/estiloeponto.oficial",
      rating: 4.8,
      userRatingCount: 127,
    },
    {
      suffix: "03",
      name: `Studio ${cleanNiche} Prime`,
      address: `Av. T-63, 2050 - Setor Bueno, ${cleanCity}`,
      phone: "(62) 99605-4412",
      website: "https://linktr.ee/studioprimebr",
      rating: 4.7,
      userRatingCount: 93,
    },
    {
      suffix: "04",
      name: `${cleanNiche} do Bairro`,
      address: `Rua das Palmeiras, 88 - Jardim América, ${cleanCity}`,
      phone: "(62) 98119-7740",
      website: null,
      rating: 4.6,
      userRatingCount: 64,
    },
    {
      suffix: "05",
      name: `${cleanNiche} Dom Pedro`,
      address: `Av. 85, 1520 - Setor Marista, ${cleanCity}`,
      phone: "(62) 99208-1155",
      website: "https://wa.me/5562992081155",
      rating: 4.9,
      userRatingCount: 215,
    },
    {
      suffix: "06",
      name: `${cleanNiche} Moderna Concept`,
      address: `Alameda Ricardo Paranhos, 740 - ${cleanCity}`,
      phone: "(62) 3281-4090",
      website: "https://modernaconcept.com.br",
      rating: 4.5,
      userRatingCount: 310,
    },
  ];

  return rawSamples.map((item) => {
    const classified = classifyWebPresence(item.website);
    return {
      placeId: `demo-${slug}-${item.suffix}`,
      name: item.name,
      niche: cleanNiche,
      city: cleanCity,
      address: item.address,
      phone: item.phone,
      website: classified.cleanUrl,
      webPresence: classified.webPresence,
      webPresenceLabel: classified.webPresenceLabel,
      rating: item.rating,
      userRatingCount: item.userRatingCount,
      googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${item.name} ${cleanCity}`
      )}`,
    };
  });
}
