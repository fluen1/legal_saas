import { Scale } from 'lucide-react';
import { getWhoIsBehindText } from '@/config/faq';

export function Trust() {
  return (
    <section id="trust" className="bg-[#F3F4F6] py-16 md:py-24">
      <div className="mx-auto max-w-[800px] px-6 text-center md:px-12">
        <div className="mx-auto mb-6 flex size-20 items-center justify-center rounded-full border-2 border-surface-border bg-white">
          <Scale className="size-10 text-text-secondary" />
        </div>

        <p className="text-lg leading-relaxed text-text-primary">
          {getWhoIsBehindText()}
        </p>

        <div className="mx-auto mt-8 max-w-lg">
          <p className="text-sm leading-relaxed text-text-secondary">
            Baseret på gældende dansk lovgivning inkl. GDPR,
            ansættelsesbevisloven, selskabsloven, bogføringsloven og
            markedsføringsloven.
          </p>
        </div>
      </div>
    </section>
  );
}
