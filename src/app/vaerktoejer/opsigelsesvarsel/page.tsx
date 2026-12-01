import { Header } from '@/components/shared/Header';
import { SITE_URL } from '@/config/constants';
import { OpsigelsesvarselForm } from './OpsigelsesvarselForm';

const TITLE = 'Beregn opsigelsesvarsel efter funktionærloven';
const DESCRIPTION =
  'Gratis beregner af arbejdsgiverens opsigelsesvarsel og fratrædelsesdato efter funktionærloven. Ren beregning efter lovteksten, uden AI og uden at gemme dine oplysninger.';

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/vaerktoejer/opsigelsesvarsel` },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: `${SITE_URL}/vaerktoejer/opsigelsesvarsel`,
    type: 'website',
    locale: 'da_DK',
  },
};

export default function OpsigelsesvarselPage() {
  return (
    <>
      <Header />
      <main id="main-content" className="min-h-screen bg-gray-50 pb-16">
        <div className="mx-auto max-w-2xl px-4 py-10">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">{TITLE}</h1>
          <p className="mt-3 text-gray-700">
            Find ud af, hvor langt et varsel en arbejdsgiver som udgangspunkt skal give en funktionær, og hvornår
            fratrædelsen tidligst kan ske.
          </p>
          <p
            className="mt-4 rounded-md border border-gray-300 bg-white p-3 text-sm text-gray-700"
            role="note"
          >
            Dette er en deterministisk beregning efter lovteksten (funktionærloven), ikke juridisk rådgivning. Der
            bruges ingen AI, og dine oplysninger sendes ikke til en server. Kontrakt, overenskomst og de konkrete
            omstændigheder kan ændre resultatet.
          </p>
          <OpsigelsesvarselForm />
        </div>
      </main>
    </>
  );
}
