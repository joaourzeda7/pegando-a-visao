import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pegando a visão — Garimpo de Comércios & CRM",
  description:
    "Encontre comércios locais sem site ou só com rede social e gerencie sua prospecção de landing pages.",
  icons: {
    icon: "/brand/icon.jpg",
    apple: "/brand/icon.jpg",
  },
  appleWebApp: {
    capable: true,
    title: "Pegando a visão",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#14181F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen antialiased selection:bg-[#FFB800] selection:text-[#14181F]">
        {children}
      </body>
    </html>
  );
}
