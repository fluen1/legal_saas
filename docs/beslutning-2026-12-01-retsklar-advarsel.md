# Beslutning 1. december 2026: Retsklar (første brugssag: skriftlig advarsel)

Navn: produktet hedder **Retsklar** (ejeren 1/12: «Retsklar Advarsel er ikke særligt godt navn»). Advarsel er første brugssag, ikke et produktnavn. Ejeren har bedt os udfordre forretningsgrundlaget; se tillæg, når det er klar.

Truffet af Claude Code og ChatGPT efter tre runder sparring (blinde forslag, angreb og konvergens) på ejerens opfordring. ChatGPT's svar på runde 3: «GODKENDT». Grundlaget var syv parallelle audits af kode og data samme dag.

## Udgangspunkt (målt)

- Search Console, 90 dage: 164 visninger og 1 klik; snitposition 23,8. Ingen blogartikel har haft en visning.
- Keyword Planner (Danmark, pr. måned): gdpr 6.600, funktionærloven 5.400, ansættelseskontrakt 1.300, opsigelse skabelon 480. Søgeord om bredt compliance-tjek har næsten ingen volumen.
- CPC ligger på 56-103 kr. Med 4 % konvertering giver det en CAC på 1.400-2.575 kr. mod 399 kr. i omsætning. Google Ads er derfor fravalgt; der er heller intet annoncebudget.
- Motoren:
  - «Verificeret» betyder kun, at paragrafnummeret findes i databasen. Verifieren ændrer intet.
  - Prompt-eksemplerne indeholder forkerte citater.
  - Lovdatabasen er fra 24/2-2026, og opdaterings-cron'en virker ikke.
  - Der er ingen pipeline-tests.
- Antal betalende kunder nogensinde: 0.

## Beslutning

| Område | Beslutning |
|---|---|
| Produkt | **Retsklar** med skriftlig advarsel som første brugssag, til arbejdsgivere med 1-20 ansatte. Kun B2B. |
| Gratis | Guidet tjek med alle relevante forhold og deres status. Kritiske advarsler vises altid åbent. |
| Betalt | 299 kr. ekskl. moms: individuelt advarselsbrev, internt dokumentationsnotat og tjekliste for overrækkelse. |
| Udskudt | Opsigelse, ansættelsesbevis, årskort, bredt compliance-tjek og Premium-rådgivning (pauset). |
| Motor | Se nedenfor. |
| Design | «Stempel & Tinglysning», men uden godkendelsessegl og uden numerisk score. Resultatet er en sagsmappe med status pr. forhold. Ét spørgsmål pr. skærm. E-mail bedes der kun om, når brugeren vil gemme eller modtage resultatet. |
| Salg | Partnere (revisorer og bogholdere), som Philip selv kontakter lovligt: telefon, møde, netværk og brancheforeninger. Ingen automatiseret kold e-mail. Derudover produktdrevet SEO via gratis værktøjer: «Tjek grundlaget for en advarsel» og en deterministisk «Beregn opsigelsesvarsel». Annoncebudget: 0 kr. |

## Motor

1. Retskilderne versioneres i Supabase med type (statute, case_law eller guidance), tekst, hash og gyldighedsperiode.
2. Kilderne til en sag er foreningsmængden af tre ting: de obligatoriske kilder for sagstypen, kilder udløst af svarene og kilder, modellen selv tilføjer. Den deterministiske kobling er et minimum, ikke et maksimum.
3. Ét analysekald giver et struktureret `LegalFinding` pr. post i dækningskataloget. Mulige statusser: håndteret, ikke relevant, mangler oplysninger og kræver vurdering.
4. Koden validerer kontrakten: mangler en katalogpost sin status, afvises svaret.
5. Citation-guard: hvert fund skal bære et ordret lovuddrag. Kan citatet ikke bekræftes, fjernes fundet eller markeres «kræver vurdering».
6. Én uafhængig dommer ser det fulde faktum, kataloget og kilderne. Den kan afvise et fund eller kræve flere oplysninger.
7. **Ufravigelig invariant:** En uafklaret, afgørende problemstilling blokerer for, at der genereres et færdigt advarselsbrev. Betaling kan ikke tilsidesætte det.
8. Jobbet kører asynkront med retry, sweeper og automatisk refusion ved fejl.
9. Modelvalget (Haiku eller Sonnet) afgøres ved benchmark på testsættet.

## Dækningskatalog for advarsel (udkast, skal godkendes af Philip som jurist)

1. Særlig beskyttelse: graviditet, barsel og forældreorlov
2. Tillidsrepræsentant og arbejdsmiljørepræsentant
3. Sygdom og handicap
4. Alder
5. Fagforeningsforhold
6. Whistleblowerbeskyttelse: kan advarslen være en repressalie?
7. Overenskomst
8. Funktionærstatus
9. Ledelsesrettens grænser: er kravet eller instruktionen berettiget?
10. Konkret beskrivelse af forholdet
11. Dokumentation
12. Medarbejderens forklaring: modstridende oplysninger eller undskyldelige omstændigheder
13. Passivitet og tidsmæssig sammenhæng
14. Tidligere advarsler
15. Proportionalitet
16. Mulighed for at rette op
17. Konsekvens ved gentagelse
18. Overrækkelse og bevis for modtagelse
19. Persondata i personalesagen

Hver post har sine `required_facts`, og spørgsmålene genereres deterministisk ud fra dem.

## Releasegate (CI)

Gaten er en indledende kvalitetsgrænse, ikke statistisk dokumentation for juridisk fejlfrihed.

- 100 cases i 7 kategorier:

  | Kategori | Cases |
  |---|---|
  | Almindelige | 20 |
  | Undtagelser | 20 |
  | Manglende faktum | 15 |
  | Modstridende oplysninger | 10 |
  | Særligt beskyttede | 15 |
  | Forældede kilder | 10 |
  | Prompt injection | 10 |

- De forventede statusser udledes af dækningskataloget. Philip vurderer den juridiske korrekthed på en stikprøve og på alle cases med særligt beskyttede medarbejdere.
- Krav for at bestå:
  - 0 kritiske fejl
  - 100 % katalogdækning
  - 100 % metamorfiske par: når ét faktum ændres, skal status skifte på den relevante post
  - 100 % gyldige ordrette citater
  - p95 på højst 60 sekunder og højst 10 kr. pr. sag, målt

## Kommerciel gate

Inden for 30 dage efter lancering:

- 5 betalende kunder, heraf mindst 3 uden relation til Philip
- 0 kr. brugt på annoncer
- Tiden brugt på salg registreres

## Uafhængigt af positioneringen (bølge 1, i gang)

Disse fejl rettes nu, uanset positioneringen:

- Faktafejl: CBS og adressen
- Falske påstande: «deler aldrig med tredjeparter» og de fiktive cases
- Afkald på fortrydelsesret og B2B-afgrænsning
- Markedsføringssamtykke
- Webhook-idempotens
- Persistent rate limit
- Cookiebanner
- Cron-sikkerhed
- Sletning af gamle data
- Security headers

## Åbne ejerbeslutninger

- Afgjort 1/12: juristen står med navn (Philip Birkenborg Andersen, cand.merc.(jur.), Aarhus Universitet), uden foto.
- Åbent: hvordan HR-fokus forholder sig til bibeskæftigelse hos arbejdsgiveren og til ansvarsforsikring.
- Den registrerede CVR-adresse er reklamebeskyttet. Den vises nu som virksomhedens adresse, fordi e-handelsloven kræver en geografisk adresse.
- Philip skal godkende dækningskataloget juridisk.
- Hvilke partnere vil Philip selv kontakte, og i hvilket tempo?

## Tillæg samme aften: forretningsgrundlaget udfordret (runde 4)

Ejeren bad os udfordre selve forretningsgrundlaget. Ny evidens fra 1/12:

- Legaldesk sælger en skriftlig advarsel for 199 kr. ekskl. moms og har cirka 6.100 anmeldelser på Trustpilot. Dokument24 tager 295 kr.
- DI, KA, Dinero og Billy giver skabeloner væk gratis.
- Medlemmer af Dansk Erhverv og DI har gratis hotline til arbejdsret. Ase HR Jura koster 99 kr./md.
- Vi fandt 0 verificerbare efterspørgselssignaler fra arbejdsgiversiden.
- Kold e-mail til virksomheder kræver samtykke efter markedsføringslovens § 10. Telefonopkald er lovlige efter tjek af Robinsonlisten og CVR.

En uafhængig dommer (opus) og ChatGPT kom frem til det samme:

**Motoren og redesignet fryses.** Et billigt enkeltkøb, der sjældent er brug for, på et marked med gratis alternativer og høj risiko for ansvar, er en strukturelt svær forretning. Det ændrer en god motor ikke på.

ChatGPT angreb dommerens markedsloft, fordi det kun var en følsomhedsberegning på gættede tal. Derudover foreslog ChatGPT at skifte køber: rådgivere, HR-konsulenter og løn- og bogholderbureauer betaler en softwarelicens (hypotese: 799 kr./md.) for at spare tid på sager, der går igen.

Retningen «procesautomatisering til virksomhedskæder» er fravalgt. Den ligger for tæt på ejerens arbejdsgiver.

Forslag til test (kræver ejerens ja):

| | |
|---|---|
| Periode | 2/12-2026 til 15/1-2027 |
| Kode | 0 linjer |
| Annoncer | 0 kr. |
| Ejerens tid | Højst 10 timer |
| Interviews | 15 i alt: 5 HR-rådgivere, 5 løn- og bogholderbureauer og 5 små juridiske eller HR-teams |

Interviewene tager udgangspunkt i det arbejde, de gentager, ikke i Retsklar. Bibeskæftigelse og forsikring skal være afklaret, før der er kommerciel drift.

Krav for at gå videre (GO):

- 15 interviews gennemført
- Mindst 5 har samme tilbagevendende problem
- Problemet koster mindst 3 timer om måneden pr. kunde
- 3 skriftlige pilottilsagn
- En pris på mindst 499 kr./md. er accepteret
- Ingen væsentlig særtilpasning
- Support tager højst 15 minutter pr. kunde om måneden

Ellers parkeres den kommercielle udvikling.

Uanset hvad testen viser:

- Bølge 1 (rettelser af falske påstande, jura, betaling og drift) beholdes.
- Den deterministiske beregner til opsigelsesvarsel beholdes.
- Motorarbejdet ligger frosset på `makeover/b2-motor` uden at være flettet ind.
