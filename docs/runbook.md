# Retsklar: driftsmanual (runbook)

Sidst opdateret: 1. december 2026. Ejer: Philip Birkenborg Andersen (Copenai, CVR 42767107).

## Arkitektur

- **Next.js 16** (App Router, React 19) på **Vercel** (region arn1).
- **Supabase** (Postgres + auth). Appen skriver altid med service role fra API-ruter. Browseren bruger kun login og dashboard-læsning (RLS).
- **Stripe**: engangsbetaling via Checkout-redirect. Webhook `/api/stripe/webhook` sætter `payment_status`.
- **Resend**: mails (velkomst, nurture, køb, admin-alarmer).
- **Claude-pipeline** (`src/lib/ai`): kører i baggrunden via `after()` fra `POST /api/health-check` (maxDuration 300 s, intern timeout 270 s).
- Fejlsporing uden ekstern leverandør: admin-alarmer på mail (`src/lib/email/admin-alert.ts`) og `onRequestError` i `src/instrumentation.ts` (begrænset til max 10 mails pr. 10 min pr. instans).

## Miljøvariabler (kun navne, aldrig værdier i git)

| Navn | Bruges til |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase |
| `ANTHROPIC_API_KEY` | Claude |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PRICE_FULL_REPORT`, `STRIPE_PRICE_PREMIUM_REPORT` | Stripe |
| `RESEND_API_KEY`, `ADMIN_EMAIL` | Mail og admin-alarmer |
| `CRON_SECRET` | Vercel Cron sender `Authorization: Bearer <CRON_SECRET>`. Skal være sat i Vercel. |
| `ADMIN_SECRET` | Manuel kørsel af cron-ruter: header `x-admin-secret` eller `Authorization: Bearer`. Aldrig i URL. |
| `FREE_CHECKS_DAILY_CAP` | Globalt loft på gratis pipeline-kørsler pr. glidende 24 timer. Standard 200. `0` lukker helt. |
| `RATE_LIMIT_SALT` | **Påkrævet i produktion** (mindst 16 tegn, tilfældig). Hemmelig HMAC-nøgle til hashing af IP og e-mail i rate limit-tabellen. Mangler den, lukker det gratis helbredstjek (503, fail closed), fordi hashes uden nøgle kan vendes tilbage. Generér fx med `openssl rand -hex 32`. Skift af nøglen nulstiller blot tællerne. |
| `USE_MULTI_AGENT_PIPELINE`, `PIPELINE_TIMEOUT_MS`, `SKIP_VERIFIER` | Pipeline-indstillinger |
| `VERCEL_GIT_COMMIT_SHA` | Sættes af Vercel; vises i `/api/health` |

## Crons (vercel.json)

| Rute | Tidspunkt (UTC) | Formål |
|---|---|---|
| `/api/cron/maintenance` | dagligt 02:30 | Sweeper (hængende analyser), opbevaring/sletning, oprydning af rate limit-hændelser |
| `/api/cron/nurture` | dagligt 09:00 | Nurture-mails |
| `/api/cron/seed-citations` | dagligt 03:00 | Verificerer lovhenvisninger |
| `/api/admin/update-laws` | 1. i måneden 03:00 | **Kun rapport**: sammenligner med retsinformation.dk og mailer ved nye lovversioner. Skriver intet. |

Alle kræver `Authorization: Bearer <CRON_SECRET>` (eller `ADMIN_SECRET` i header). Manuel kørsel:

```
curl -H "x-admin-secret: $ADMIN_SECRET" https://www.retsklar.dk/api/cron/maintenance
```

Vercel Hobby tillader kun daglige crons. Derfor er der også en doven sweep i `GET /api/health-check/[id]/status`: poller brugerens browser en række, der har stået i `processing` i mere end 10 minutter, markeres den `failed` og admin-alarmen sendes med det samme (kun den, der skifter rækken, sender mailen). På Pro kan maintenance desuden sættes til `*/10 * * * *`.

Lovopdatering: når admin-mailen melder ny version, kør lokalt `npx tsx scripts/fetch-laws.ts`, gennemgå diff i `src/data/laws`, commit og deploy.

## Databasemigrationer

Filerne i `supabase/migrations` køres manuelt (Supabase SQL-editor eller CLI). Rækkefølge er vigtig. **Kør 014 før deploy af denne version**, ellers lukker det gratis helbredstjek bevidst (fail closed, 503) fordi rate limit-funktionen mangler.

- 014: `usage_events` og `claim_free_check_slot` (rate limit + dagligt loft)
- 015: RLS deny-all på app-interne tabeller, fjerner åben INSERT-policy på `health_checks`, aktiverer RLS på ukendte tabeller
- 016: `anonymised_at`, indekser til oprydning

## Gratis helbredstjek: beskyttelse

- Pr. IP: 6 pr. time. Pr. e-mail: 3 pr. døgn. Globalt: `FREE_CHECKS_DAILY_CAP` pr. glidende døgn. Alt tælles atomisk i Postgres på hashede nøgler.
- Når loftet rammes: friendly dansk besked (503) og én admin-alarm pr. døgn.
- En klient-leveret `healthCheckId` genbruges kun hvis rækken har samme e-mail, er oprettet i samme browser (httpOnly-cookie `rk_hc`) eller tilhører den loggede bruger, og er `free` og ikke `processing`. Ellers oprettes en ny række.

## Opbevaring og sletning

Kører i `/api/cron/maintenance` (kode: `src/lib/retention.ts`):

| Data | Regel |
|---|---|
| Ubetalte `health_checks` | Slettes 12 måneder efter oprettelse. Mislykkede/ufuldendte slettes efter 30 dage. |
| Betalte/refunderede/bestridte `health_checks` (eller rækker med Stripe payment intent) | Efter 12 måneder anonymiseres e-mail, svar, rapport og bruger-id. Id, betalingsstatus, tier, Stripe-id'er og datoer bevares. Slettes helt 6 år efter oprettelse (bogføringsloven: 5 år). |
| `nurture_emails`, `lead_magnets`, `waitlist` | Slettes efter 12 måneder |
| `email_preferences` | Bevares (afmeldinger skal kunne overholdes) |
| `usage_events` | Slettes efter 2 døgn |

Beløbet gemmes ikke i `health_checks`; det ligger i Stripe og udledes af `tier`. Privatlivspolitikken (pkt. 7) skal matche tabellen ovenfor.

## Hændelser

### Stripe-webhook fejler
1. Stripe Dashboard, Developers, Webhooks: se fejlede leveringer og svarkode.
2. Admin-mails "Stripe webhook signature fejl" betyder forkert `STRIPE_WEBHOOK_SECRET` i Vercel.
3. Ret fejlen, tryk "Resend" på de fejlede events i Stripe. Opdateringen er idempotent (sætter blot `paid`).
4. Verificér i Supabase: `select id, email, payment_status from health_checks where stripe_checkout_session_id = '...'`.

### Refundering
1. Stripe Dashboard, Payments, find betalingen, "Refund".
2. Webhooken `charge.refunded` sætter `payment_status = 'refunded'` og sender admin-mail.
3. Afvent ikke kundens svar for digitalt indhold, der ikke kunne leveres: refundér.

### Pipeline fejler (almindelig kunde)
1. Admin-mail "Pipeline fejl/timeout" indeholder id. Rækken er markeret `failed`; brugeren kan starte et nyt tjek.
2. Tjek Vercel logs for `[Health Check]`, og Anthropic-status/kvote.

### Pipeline fejler for en betalende kunde
1. Mailen har emnet "BETALENDE KUNDE" og indeholder id og e-mail. Rækken er `failed`.
2. **Refundering er manuel**: følg "Refundering" ovenfor, og skriv kort til kunden fra kontakt@retsklar.dk.
3. Hvis fejlen var forbigående, kan analysen køres igen manuelt; betalte rækker kan ikke genstartes via API'et (bevidst).

### Analyse hænger
Rækker i `processing` i mere end 10 minutter markeres `failed` og giver admin-mail (betalende flages), enten straks når brugerens statussiden poller (doven sweep) eller via det daglige maintenance-cron (samlet mail). Kør manuelt: `curl -H "x-admin-secret: ..." .../api/cron/maintenance`.

### Dagligt loft nået
Admin-mail "Dagligt loft for gratis helbredstjek nået". Tjek Vercel logs for misbrug. Hæv `FREE_CHECKS_DAILY_CAP` i Vercel (kræver redeploy) hvis trafikken er ægte.

### Gendannelse (restore)
- Supabase Pro: Point-in-time recovery eller daglige backups i Supabase Dashboard, Database, Backups. Gendan til nyt projekt, verificér, skift derefter `NEXT_PUBLIC_SUPABASE_URL` og nøgler i Vercel.
- Uden Pro: kør periodisk `pg_dump` (connection string fra Supabase) og opbevar krypteret uden for Supabase. **Ejerbeslutning: vælg backupniveau før første betaling.**
- Efter gendannelse: kør migration 014-016 hvis de mangler, og tjek `/api/health`.
- Kode: Vercel Deployments, "Promote to Production" på en tidligere deployment giver øjeblikkelig rollback.

### Overvågning
Sæt en gratis uptime-monitor (fx UptimeRobot) på `https://www.retsklar.dk/api/health` (200 = ok, 503 = databasen svarer ikke; svaret indeholder commit-sha) og på forsiden.

## Release-tjekliste
1. `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` (CI kører alle fire).
2. Kør nye migrationer mod Supabase før deploy.
3. Efter deploy: `/api/health` viser forventet commit-sha, og et testtjek med `Retsklar`-testadressen går igennem.
