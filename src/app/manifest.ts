import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pegando a visão",
    short_name: "Pegando a visão",
    description: "Garimpo de comércios locais e mini-CRM para vender landing pages.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF6EE",
    theme_color: "#14181F",
    icons: [
      {
        src: "/brand/icon.jpg",
        sizes: "512x512",
        type: "image/jpeg",
      },
    ],
  };
}
