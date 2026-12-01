import { LegalPageLayout } from '@/components/shared/LegalPageLayout';
import { SITE_URL, PRICES, WIZARD } from '@/config/constants';
import { COMPANY } from '@/config/company';
import { PREMIUM_ENABLED } from '@/config/features';
import { LAW_DATABASE_DATE } from '@/lib/utils/constants';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  alternates: { canonical: `${SITE_URL}/handelsbetingelser` },
  title: `Handelsbetingelser — ${COMPANY.brand}`,
  description: `Handelsbetingelser for køb af juridisk helbredstjek hos ${COMPANY.brand}.`,
};

export default function HandelsbetingelserPage() {
  return (
    <LegalPageLayout title="Handelsbetingelser" lastUpdated="1. december 2026">
      <section>
        <h2>1. Virksomhedsoplysninger</h2>
        <p>
          {COMPANY.brand} drives af {COMPANY.name}<br />
          {COMPANY.address}<br />
          {COMPANY.zip} {COMPANY.city}<br />
          CVR-nr.: {COMPANY.cvr}<br />
          Email: <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
        </p>
        <p>{COMPANY.name} er sælger og aftalepart.</p>
      </section>

      <section>
        <h2>2. Hvem tilbyder vi {COMPANY.brand} til?</h2>
        <p>
          {COMPANY.brand} er rettet mod erhvervsdrivende, fx selskaber og selvstændige, der vil have
          overblik over deres juridiske compliance-status. Når du køber som erhvervsdrivende, gælder
          de særlige forbrugerregler (fx fortrydelsesret og klage til Nævnenes Hus) ikke, og
          aftalen er omfattet af de almindelige regler for erhvervskøb samt disse betingelser.
        </p>
        <p>
          Hvis du alligevel køber som forbruger (uden for din erhvervsmæssige virksomhed), gælder
          de ufravigelige forbrugerrettigheder, som er beskrevet i de relevante afsnit nedenfor.
          Intet i disse betingelser begrænser sådanne rettigheder.
        </p>
      </section>

      <section>
        <h2>3. Produktet</h2>
        <p>
          {COMPANY.brand} tilbyder et AI-drevet juridisk helbredstjek for virksomheder. Produktet
          består af:
        </p>
        <ul>
          <li>
            <strong>Gratis Mini-Scan (0 kr):</strong> Overordnet juridisk score baseret på{' '}
            {WIZARD.freeQuestions} af de {WIZARD.displayQuestionCount} spørgsmål. Kræver
            email-adresse.
          </li>
          <li>
            <strong>Fuld Rapport ({PRICES.full.label}):</strong> Detaljeret juridisk analyse baseret
            på alle {WIZARD.displayQuestionCount} spørgsmål med lovhenvisninger og handlingsplan.
          </li>
          {PREMIUM_ENABLED && (
            <li>
              <strong>Premium ({PRICES.premium.label}):</strong> Fuld rapport samt{' '}
              {WIZARD.consultationMinutes} minutters vejledende gennemgang af rapporten. Gennemgangen
              er ikke advokatbistand, og {COMPANY.brand} er ikke et advokatfirma.
            </li>
          )}
        </ul>
      </section>

      <section>
        <h2>4. Vigtigt forbehold</h2>
        <p>
          <strong>{COMPANY.brand} er ikke juridisk rådgivning.</strong> Rapporten er et AI-genereret
          overblik (Anthropic Claude) baseret på dine svar og en lovdatabase pr. {LAW_DATABASE_DATE}.
          Den erstatter ikke individuel rådgivning fra en advokat eller anden juridisk rådgiver.
        </p>
        <p>
          Rapporten er baseret på de oplysninger, du selv angiver. Jo mere præcise dine svar er, desto
          mere retvisende er resultatet. Lovgivning kan være ændret efter lovdatabasens dato. Vi kan
          ikke garantere, at rapporten er fuldstændig eller fejlfri.
        </p>
      </section>

      <section>
        <h2>5. Priser og betaling</h2>
        <p>
          Alle priser er angivet i danske kroner (DKK). Priserne er inklusive moms, i det omfang
          moms er pålagt.
        </p>
        <p>
          Betaling sker via Stripe. Vi modtager ikke dine kortoplysninger — de håndteres direkte af
          Stripe i overensstemmelse med PCI DSS-standarden.
        </p>
      </section>

      <section>
        <h2>6. Levering</h2>
        <p>
          Rapporten leveres digitalt umiddelbart efter betaling og analyse. Besvarelsen af
          spørgsmålene tager {WIZARD.completionTimeText}, og AI-analysen tager derefter{' '}
          {WIZARD.analysisTimeText}. Du modtager adgang til rapporten på skærmen og via email.
        </p>
        {PREMIUM_ENABLED && (
          <p>
            For Premium-pakken aftales den personlige opfølgning separat via email inden for 5
            hverdage efter købet.
          </p>
        )}
      </section>

      <section>
        <h2>7. Fortrydelsesret (kun forbrugere)</h2>
        <p>
          Fortrydelsesretten gælder kun, hvis du køber som forbruger. Erhvervsdrivende har ikke
          fortrydelsesret.
        </p>
        <p>
          Hvis du er forbruger, og leveringen af det digitale indhold påbegyndes, før
          fortrydelsesfristen er udløbet, sker det alene efter din udtrykkelige anmodning. Du skal
          samtidig anerkende, at du mister din fortrydelsesret, når ydelsen er leveret fuldt ud
          (forbrugeraftalelovens &sect; 18, stk. 2, nr. 13). Samtykke og anerkendelse indhentes,
          før betalingen gennemføres. Uden dit samtykke og din anerkendelse bevarer du din
          fortrydelsesret.
        </p>
      </section>

      <section>
        <h2>8. Reklamation</h2>
        <p>
          Hvis rapporten indeholder åbenlyse fejl (fx forkerte lovhenvisninger eller manglende analyse
          af et område, du har besvaret spørgsmål om), kan du kontakte os på{' '}
          <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>. Vi vil vurdere, om du er
          berettiget til en ny analyse eller hel/delvis refusion.
        </p>
        <p>
          Som erhvervsdrivende skal du reklamere inden rimelig tid efter, at du har opdaget
          fejlen. Som forbruger gælder købelovens regler om forbrugerkøb af digitalt indhold og
          digitale tjenester (købelovens &sect; 1, stk. 3), som ikke kan fraviges til din ulempe.
        </p>
      </section>

      <section>
        <h2>9. Ansvar</h2>
        <p>
          {COMPANY.name}s ansvar er begrænset til det betalte vederlag. Begrænsningen gælder ikke
          ved forsæt eller grov uagtsomhed, og den gælder ikke i det omfang ufravigelig lovgivning,
          herunder forbrugerbeskyttelse, kræver andet. Som udgangspunkt er {COMPANY.name} ikke
          ansvarlig for indirekte tab og følgeskader, i det omfang dette er lovligt.
        </p>
        <p>
          Rapporten er en AI-genereret screening og ikke juridisk rådgivning. Du bør søge individuel
          rådgivning, før du træffer væsentlige beslutninger på baggrund af rapporten.
        </p>
      </section>

      <section>
        <h2>10. Immaterielle rettigheder</h2>
        <p>
          Rapportens indhold er genereret til dig og må bruges frit internt i din virksomhed.
          {' '}{COMPANY.brand}s brand, design, system og metode tilhører {COMPANY.name} og må ikke
          kopieres eller videredistribueres.
        </p>
      </section>

      <section>
        <h2>11. Tvister</h2>
        <p>
          Disse handelsbetingelser er undergivet dansk ret. Tvister søges løst i mindelighed. Kan
          enighed ikke opnås, afgøres tvisten ved de danske domstole.
        </p>
        <p>Hvis du er forbruger, kan du også klage til Nævnenes Hus:</p>
        <p>
          Nævnenes Hus<br />
          Toldboden 2<br />
          8800 Viborg<br />
          <a href="https://www.naevneneshus.dk" target="_blank" rel="noopener noreferrer">www.naevneneshus.dk</a>
        </p>
      </section>

      <section>
        <h2>12. Ændringer</h2>
        <p>
          Vi forbeholder os retten til at ændre disse handelsbetingelser. Ændringer gælder kun for
          køb foretaget efter ændringsdatoen.
        </p>
      </section>
    </LegalPageLayout>
  );
}
