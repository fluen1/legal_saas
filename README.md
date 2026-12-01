# Retsklar.dk

AI-baseret juridisk helbredstjek for danske virksomheder. Drevet af Copenai (CVR 42767107).

Stack: Next.js 16 (App Router) på Vercel, Supabase, Stripe (engangsbetaling), Resend og en Claude-pipeline.

## Kom i gang

```bash
npm ci
cp .env.local.example .env.local   # udfyld med egne værdier (i produktion kræves også RATE_LIMIT_SALT, se docs/runbook.md)
npm run dev
```

## Kommandoer

| Kommando | Formål |
|---|---|
| `npm run dev` | Udviklingsserver |
| `npx tsc --noEmit` | Typetjek |
| `npm run lint` | ESLint |
| `npm test` | Vitest (enhedstests) |
| `npm run test:e2e` | Playwright (kræver kørende app og nøgler) |
| `npm run build` | Produktionsbuild (kræver mindst `NEXT_PUBLIC_SUPABASE_URL` og `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |

## Drift

Arkitektur, miljøvariabler (navne), crons, opbevaring, migrationer og hændelsesprocedurer
(webhook-fejl, refundering, pipeline-fejl, gendannelse) står i [docs/runbook.md](docs/runbook.md).

Supabase-migrationer ligger i `supabase/migrations` og køres manuelt i nummerorden.
