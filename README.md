# Vora

Sistema de gestão para revendedora de cosméticos: vendas, clientes, cobranças do fiado, estoque e caixa.

## Stack

- **Front:** React, TypeScript, Vite
- **Interface:** shadcn/ui, Tailwind CSS
- **Banco e autenticação:** Supabase (RLS em todas as tabelas, regra de negócio em RPCs)

## Rodar no computador

```bash
npm install
npm run dev
```

O arquivo `.env` precisa de `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.

## Conferir antes de entregar

```bash
npx tsc --noEmit -p tsconfig.app.json
npm run build
```

O plano de correções em andamento está em `docs/PLANO-CORRECOES-2026-12.md`.
