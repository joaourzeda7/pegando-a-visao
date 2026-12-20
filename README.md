# Pegando a visão

App próprio de garimpo de comércios locais + mini-CRM para prospecção de landing pages.

## Funcionalidades

- **Acesso protegido:** Tela de login com senha única (`APP_PASSWORD`), cookie assinado via HMAC-SHA256 (`HttpOnly`, `SameSite=Lax`, `Secure` em produção) e rate limit contra força bruta.
- **Garimpo com Google Places API (New):** Busca por nicho + cidade/bairro, presets rápidos editáveis, paginação (`+20`) e **Modo Demo** para testar sem gastar cota.
- **Classificação automática de presença web:**
  - **Sem site** (ouro)
  - **Só rede/link-bio** (Instagram, Facebook, Linktree, `wa.me`, iFood, Goomer, Trinks, etc.)
  - **Tem site**
- **Mini-CRM completo:**
  - Alternância entre **Lista/Tabela** e **Kanban** com drag-and-drop (`Novo` → `Abordado` → `Respondeu` → `Proposta` → `Fechado` / `Perdido`)
  - Deduplicação automática via `place_id`
  - Gaveta de detalhes com **anotações**, **histórico de interações** e **botão de WhatsApp** com template personalizável (`{{nome}}`, `{{nicho}}`, `{{cidade}}`)
- **Controle de cota da API:** Contador mensal de chamadas + trava de segurança configurável para não estourar a faixa gratuita.

## Como rodar localmente

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`. A senha padrão no `.env.local` é `pegandoavisao123` (troque quando quiser).

## Como gerar a `GOOGLE_PLACES_API_KEY`

1. Acesse [console.cloud.google.com](https://console.cloud.google.com) e crie um projeto (ex: `pegando-a-visao`).
2. Ative o faturamento no projeto (o Google exige cartão cadastrado para liberar a faixa gratuita mensal de ~1.000 buscas/mês da Places API New).
3. Vá em **APIs e Serviços → Biblioteca**, procure por **Places API (New)** e clique em **Ativar**.
4. Vá em **APIs e Serviços → Credenciais → Criar credenciais → Chave de API**.
5. Clique em **Editar chave** e em **Restrições de API** selecione apenas **Places API (New)** (boa prática de segurança).
6. Cole a chave em `GOOGLE_PLACES_API_KEY` no seu `.env.local` (e nas variáveis de ambiente da Vercel).

## Deploy na Vercel

1. Suba o repositório para o GitHub e importe na Vercel.
2. Crie um banco gratuito no [Turso](https://turso.tech) (ou pelo Marketplace da Vercel) e copie `DATABASE_URL` (`libsql://...`) e `DATABASE_AUTH_TOKEN`.
3. Configure as variáveis de ambiente na Vercel:
   - `APP_PASSWORD` (uma senha forte)
   - `SESSION_SECRET` (string aleatória longa, 32+ caracteres)
   - `GOOGLE_PLACES_API_KEY`
   - `DATABASE_URL`
   - `DATABASE_AUTH_TOKEN`
4. Faça o deploy — as tabelas são criadas automaticamente na primeira requisição.
