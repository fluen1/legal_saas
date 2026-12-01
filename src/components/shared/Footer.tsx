import Link from 'next/link';
import { Logo } from './Logo';
import { EMAILS } from '@/config/constants';
import { COMPANY, COMPANY_ADDRESS_LINES } from '@/config/company';

export function Footer() {
  return (
    <footer className="border-t border-surface-border bg-white">
      <div className="mx-auto max-w-[1200px] px-6 py-12 md:px-12">
        <div className="grid gap-10 md:grid-cols-4">
          {/* Om */}
          <div className="md:col-span-1">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-text-secondary">
              Retsklar — juridisk compliance-tjek for virksomheder. Få overblik over din
              compliance-status med AI-drevet analyse.
            </p>
          </div>

          {/* Links: Indhold */}
          <div>
            <h4 className="mb-4 text-sm font-semibold text-text-primary">
              Indhold
            </h4>
            <ul className="space-y-2.5 text-sm text-text-secondary">
              <li>
                <Link
                  href="/#hvordan"
                  className="transition-colors hover:text-text-primary"
                >
                  Sådan virker det
                </Link>
              </li>
              <li>
                <Link
                  href="/#priser"
                  className="transition-colors hover:text-text-primary"
                >
                  Priser
                </Link>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="transition-colors hover:text-text-primary"
                >
                  Blog
                </Link>
              </li>
              <li>
                <Link
                  href="/ressourcer"
                  className="transition-colors hover:text-text-primary"
                >
                  Gratis ressourcer
                </Link>
              </li>
            </ul>
          </div>

          {/* Links: Juridisk */}
          <div>
            <h4 className="mb-4 text-sm font-semibold text-text-primary">
              Juridisk
            </h4>
            <ul className="space-y-2.5 text-sm text-text-secondary">
              <li>
                <Link
                  href="/privatlivspolitik"
                  className="transition-colors hover:text-text-primary"
                >
                  Privatlivspolitik
                </Link>
              </li>
              <li>
                <Link
                  href="/handelsbetingelser"
                  className="transition-colors hover:text-text-primary"
                >
                  Handelsbetingelser
                </Link>
              </li>
              <li>
                <Link
                  href="/cookiepolitik"
                  className="transition-colors hover:text-text-primary"
                >
                  Cookiepolitik
                </Link>
              </li>
            </ul>
          </div>

          {/* Kontakt */}
          <div>
            <h4 className="mb-4 text-sm font-semibold text-text-primary">
              Kontakt
            </h4>
            <ul className="space-y-2.5 text-sm text-text-secondary">
              <li>{EMAILS.contact}</li>
              <li>{COMPANY.name}</li>
              <li>CVR: {COMPANY.cvr}</li>
              <li>{COMPANY_ADDRESS_LINES.map((part, i) => (
                <span key={i}>{i > 0 && <br />}{part}</span>
              ))}</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-surface-border pt-6">
          <p className="text-center text-xs leading-relaxed text-text-secondary">
            &copy; {new Date().getFullYear()} {COMPANY.brand} ({COMPANY.name}). Alle rettigheder
            forbeholdes. AI-genererede rapporter erstatter ikke individuel
            juridisk rådgivning.
          </p>
        </div>
      </div>
    </footer>
  );
}
