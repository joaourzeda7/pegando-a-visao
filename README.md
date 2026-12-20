<div align="center">
  <img src="./public/brand/logo.jpg" alt="Logo Pegando a visão" width="240" />

  <h1>Pegando a visão</h1>
  <p>
    <strong>Garimpo de comércios locais + mini-CRM para prospecção de landing pages.</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/Next.js-15-14181F?style=for-the-badge&logo=nextdotjs&logoColor=FFB800" alt="Next.js" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-14181F?style=for-the-badge&logo=typescript&logoColor=FFB800" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-14181F?style=for-the-badge&logo=tailwindcss&logoColor=00C27A" alt="Tailwind CSS" />
    <img src="https://img.shields.io/badge/Turso-libSQL-14181F?style=for-the-badge&logo=sqlite&logoColor=00C27A" alt="Turso libSQL" />
  </p>
</div>

---

## O que o app faz

- **Acesso protegido:** Tela de login com senha única (`APP_PASSWORD`), cookie assinado via HMAC-SHA256 (`HttpOnly`, `SameSite=Lax`, `Secure` em produção) e rate limit contra força bruta.
- **Garimpo com Serper.dev (Google Maps):** Busca por nicho + cidade/bairro, presets rápidos editáveis, paginação e **Modo Demo** para testar sem gastar créditos.
- **Classificação automática de presença web:**
  - **Sem site** (ouro)
  - **Só rede/link-bio** (Instagram, Facebook, Linktree, `wa.me`, iFood, Goomer, Trinks, etc. — incluindo desembrulho automático de redirecionamentos `google.com/url?q=...`)
  - **Tem site**
- **Instagram direto no card:** Exibe o `@usuario` clicável quando presente no Google Maps, ou atalho **"Buscar IG"** em 1 clique.
- **Mini-CRM completo:**
  - Alternância entre **Lista/Tabela** e **Kanban** com drag-and-drop (`Novo` → `Abordado` → `Respondeu` → `Proposta` → `Fechado` / `Perdido`)
  - Deduplicação automática por `place_id`
  - Gaveta de detalhes com **anotações**, **histórico cronológico de contato** e **botão de WhatsApp** com template editável (`{{nome}}`, `{{nicho}}`, `{{cidade}}`)
- **Controle de cota da API:** Contador mensal de buscas + trava de segurança configurável para não estourar os 2.500 créditos gratuitos.

## Como rodar localmente

```bash
npm install
cp .env.example .env.local
npm run dev
```

Acesse `http://localhost:3000`. A senha padrão de desenvolvimento no `.env.local` é configurada via `APP_PASSWORD`.

## Como gerar a `SERPER_API_KEY` (grátis, sem cartão)

1. Acesse [serper.dev](https://serper.dev) e clique em **Sign up** (pode entrar com sua conta Google — não pede cartão).
2. Você já ganha **2.500 buscas grátis** no Google Maps.
3. No painel, vá em **API Key**, copie sua chave e cole em `SERPER_API_KEY` no `.env.local` (e nas variáveis de ambiente da Vercel).

## Deploy na Vercel

1. Importe o repositório na Vercel.
2. Crie um banco gratuito no [Turso](https://turso.tech) e copie `DATABASE_URL` (`libsql://...`) e `DATABASE_AUTH_TOKEN`.
3. Configure as variáveis de ambiente na Vercel:
   - `APP_PASSWORD` (uma senha forte)
   - `SESSION_SECRET` (string aleatória longa, 32+ caracteres)
   - `SERPER_API_KEY`
   - `DATABASE_URL`
   - `DATABASE_AUTH_TOKEN`
4. Faça o deploy — as tabelas são criadas automaticamente na primeira requisição.
