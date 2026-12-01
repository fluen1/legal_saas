import { LegalPageLayout } from '@/components/shared/LegalPageLayout';
import { SITE_URL } from "@/config/constants";
import type { Metadata } from 'next';

export const metadata: Metadata = {
  alternates: { canonical: `${SITE_URL}/cookiepolitik` },
  title: 'Cookiepolitik — Retsklar',
  description: 'Læs om Retsklars brug af cookies.',
};

export default function CookiepolitikPage() {
  return (
    <LegalPageLayout title="Cookiepolitik" lastUpdated="1. december 2026">
      <section>
        <h2>1. Hvad er cookies?</h2>
        <p>
          Cookies er små tekstfiler, der gemmes på din enhed, når du besøger en hjemmeside. De bruges
          til at få hjemmesiden til at fungere, huske dine præferencer og indsamle statistik.
        </p>
      </section>

      <section>
        <h2>2. Vores brug af cookies</h2>

        <h3>Nødvendige cookies (kræver ikke samtykke)</h3>
        <table>
          <thead>
            <tr>
              <th>Cookie</th>
              <th>Formål</th>
              <th>Udløber</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>rk_hc</td>
              <td>Binder dit igangværende helbredstjek til din browser (httpOnly, kun sendt til helbredstjek-API&rsquo;et), så ingen andre kan genbruge eller se det</td>
              <td>1 time</td>
            </tr>
            <tr>
              <td>Login-session (Supabase)</td>
              <td>Holder dig logget ind, hvis du opretter eller bruger en konto</td>
              <td>Ved session-slut eller log ud</td>
            </tr>
            <tr>
              <td>Cookie-samtykke</td>
              <td>Husker dit cookie-valg</td>
              <td>12 måneder</td>
            </tr>
          </tbody>
        </table>
        <p>Disse cookies er nødvendige for, at hjemmesiden fungerer. De kan ikke fravælges.</p>

        <h3>Statistik-cookies (kræver samtykke)</h3>
        <p>
          Vi bruger Google Analytics 4 til at forstå hvordan besøgende bruger vores hjemmeside.
          Cookies sættes kun hvis du accepterer statistik-cookies via vores cookie-banner.
        </p>
        <table>
          <thead>
            <tr>
              <th>Cookie</th>
              <th>Formål</th>
              <th>Udbyder</th>
              <th>Udløber</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>_ga</td>
              <td>Skelner mellem brugere (statistik)</td>
              <td>Google Analytics</td>
              <td>2 år</td>
            </tr>
            <tr>
              <td>_ga_*</td>
              <td>Bevarer session-tilstand</td>
              <td>Google Analytics</td>
              <td>2 år</td>
            </tr>
          </tbody>
        </table>

        <h3>Anonym måling uden cookies</h3>
        <p>
          Vi bruger Vercel Analytics og Vercel Speed Insights til at måle sidevisninger og
          hastighed. De bruger <strong>ingen cookies</strong> og gemmer ingen personhenførbare
          identifikatorer eller data i din browser, og de indlæses derfor uden samtykke. Målingen
          er anonym og kan ikke bruges til at genkende dig på tværs af besøg eller websteder.
        </p>

        <h3>Marketing-cookies</h3>
        <p>Vi bruger <strong>ingen</strong> marketing- eller tracking-cookies.</p>
      </section>

      <section>
        <h2>3. Tredjeparter</h2>
        <p>Følgende tredjeparter kan sætte cookies i forbindelse med deres tjenester:</p>
        <table>
          <thead>
            <tr>
              <th>Tjeneste</th>
              <th>Formål</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Stripe</td>
              <td>Betalingshåndtering og svindelforebyggelse</td>
              <td>Nødvendig</td>
            </tr>
            <tr>
              <td>Google Analytics</td>
              <td>Statistik og trafikmåling</td>
              <td>Statistik</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>4. Administr&eacute;r dine cookies</h2>
        <p>
          Du kan til enhver tid ændre dine cookie-præferencer via cookie-banneret på vores side
          eller ved at slette cookies i din browser:
        </p>
        <ul>
          <li><strong>Chrome:</strong> Indstillinger &rarr; Privatliv og sikkerhed &rarr; Cookies</li>
          <li><strong>Safari:</strong> Indstillinger &rarr; Privatliv</li>
          <li><strong>Firefox:</strong> Indstillinger &rarr; Privatliv og sikkerhed</li>
        </ul>
        <p>Bemærk at sletning af nødvendige cookies kan påvirke hjemmesidens funktionalitet.</p>
      </section>

      <section>
        <h2>5. Retsgrundlag</h2>
        <p>
          Nødvendige cookies sættes jf. cookiebekendtgørelsens &sect; 3, stk. 2 (undtagelsen for
          teknisk nødvendige cookies). Øvrige cookies sættes kun med dit samtykke jf.
          cookiebekendtgørelsens &sect; 3, stk. 1.
        </p>
      </section>

      <section>
        <h2>6. Kontakt</h2>
        <p>
          Har du spørgsmål til vores brug af cookies, kontakt os på{' '}
          <a href="mailto:kontakt@retsklar.dk">kontakt@retsklar.dk</a>.
        </p>
      </section>
    </LegalPageLayout>
  );
}
