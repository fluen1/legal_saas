'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  beregnOpsigelsesvarsel,
  formatDanskDato,
  todayCopenhagen,
  type Funktionaer,
  type OpsigelsesvarselResultat,
} from '@/lib/tools/opsigelsesvarsel';

const FUNKTIONAER_VALG: Array<{ value: Funktionaer; label: string }> = [
  { value: 'ja', label: 'Ja' },
  { value: 'nej', label: 'Nej' },
  { value: 'ved-ikke', label: 'Ved ikke' },
];

function maanederTekst(n: number): string {
  return `${n} ${n === 1 ? 'måned' : 'måneder'}`;
}

export function OpsigelsesvarselForm() {
  const uid = useId();
  const [ansat, setAnsat] = useState('');
  const [opsagt, setOpsagt] = useState(() => todayCopenhagen());
  const [funktionaer, setFunktionaer] = useState<Funktionaer | null>(null);
  const [proeve, setProeve] = useState(false);
  const [dage120, setDage120] = useState(false);
  const [alder, setAlder] = useState('');
  const [graviditet, setGraviditet] = useState(false);
  const [tillid, setTillid] = useState(false);
  const [sygdom, setSygdom] = useState(false);
  const [resultat, setResultat] = useState<OpsigelsesvarselResultat | null>(null);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (funktionaer === null) {
      setResultat({ status: 'fejl', fejl: ['Vælg, om medarbejderen er funktionær (Ja, Nej eller Ved ikke), før varslet kan beregnes.'] });
      return;
    }
    const alderTal = alder.trim() === '' ? undefined : Number(alder);
    setResultat(
      beregnOpsigelsesvarsel({
        ansaettelsesdato: ansat,
        opsigelsesdato: opsagt,
        funktionaer,
        proevetidAftalt: proeve,
        hundredeOgTyveDageAftalt: dage120,
        alder: alderTal,
        saerligBeskyttelse: { graviditetBarsel: graviditet, tillidsrepraesentant: tillid, sygdom },
      }),
    );
  }

  return (
    <div className="mt-8 space-y-8">
      <form onSubmit={onSubmit} className="space-y-6" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`${uid}-ansat`}>Ansættelsesdato</Label>
            <Input id={`${uid}-ansat`} type="date" value={ansat} onChange={(e) => setAnsat(e.target.value)} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${uid}-opsagt`}>Opsigelsesdato (den dag opsigelsen gives)</Label>
            <Input id={`${uid}-opsagt`} type="date" value={opsagt} onChange={(e) => setOpsagt(e.target.value)} required />
          </div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Er medarbejderen funktionær?</legend>
          <div className="flex flex-wrap gap-4">
            {FUNKTIONAER_VALG.map((v) => (
              <label key={v.value} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={`${uid}-funktionaer`}
                  value={v.value}
                  checked={funktionaer === v.value}
                  onChange={() => setFunktionaer(v.value)}
                />
                {v.label}
              </label>
            ))}
          </div>
          <p className="text-sm text-gray-600">
            Funktionærer er typisk kontor-, handels-, tekniske og ledende medarbejdere, der arbejder mere end 8 timer om
            ugen (funktionærlovens § 1). Er du i tvivl, så vælg Ved ikke.
          </p>
        </fieldset>

        <div className="space-y-2">
          <Label htmlFor={`${uid}-alder`}>Medarbejderens alder ved opsigelsen (valgfri)</Label>
          <Input
            id={`${uid}-alder`}
            type="number"
            inputMode="numeric"
            min={14}
            max={100}
            value={alder}
            onChange={(e) => setAlder(e.target.value)}
            className="max-w-32"
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Aftaler i kontrakten</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={proeve} onChange={(e) => setProeve(e.target.checked)} />
            Der er aftalt prøvetid (de første 3 måneder)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={dage120} onChange={(e) => setDage120(e.target.checked)} />
            Kontrakten indeholder en 120-dages-sygeregel
          </label>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Gælder noget af dette? (kræver særlig vurdering)</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={graviditet} onChange={(e) => setGraviditet(e.target.checked)} />
            Graviditet eller barsel
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={tillid} onChange={(e) => setTillid(e.target.checked)} />
            Tillidsrepræsentant
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={sygdom} onChange={(e) => setSygdom(e.target.checked)} />
            Sygdom
          </label>
        </fieldset>

        <Button type="submit">Beregn varsel</Button>
      </form>

      <div aria-live="polite">
        {resultat?.status === 'fejl' && (
          <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-900">
            <p className="font-medium">Tjek oplysningerne</p>
            <ul className="mt-2 list-disc pl-5">
              {resultat.fejl.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        {resultat?.status === 'gaelder-muligvis-ikke' && (
          <Card>
            <CardHeader>
              <CardTitle>Funktionærloven gælder muligvis ikke</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{resultat.besked}</p>
            </CardContent>
          </Card>
        )}

        {resultat?.status === 'ok' && (
          <Card>
            <CardHeader>
              <CardTitle>Resultat</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
              <div>
                <p className="text-gray-600">Arbejdsgiverens varsel</p>
                <p className="text-2xl font-semibold">
                  {resultat.varselDage !== null ? `${resultat.varselDage} dage` : maanederTekst(resultat.varselMaaneder)}
                </p>
                <p className="mt-1">
                  Tidligste fratræden: <strong>{formatDanskDato(resultat.fratraedelsesdato)}</strong>
                </p>
                <p className="text-gray-600">Anciennitet ved opsigelsen: {resultat.anciennitetTekst}</p>
              </div>

              <div>
                <p className="font-medium">Hvis medarbejderen selv opsiger</p>
                <p>
                  {maanederTekst(resultat.medarbejdersVarselMaaneder)} til udgangen af en måned: fratræden{' '}
                  {formatDanskDato(resultat.medarbejdersFratraedelsesdato)} (§ 2, stk. 6).
                </p>
              </div>

              {resultat.fratraedelsesgodtgoerelseMaaneder > 0 && (
                <div>
                  <p className="font-medium">Fratrædelsesgodtgørelse</p>
                  <p>
                    Vejledende skøn: {resultat.fratraedelsesgodtgoerelseMaaneder === 1 ? '1 måneds' : `${resultat.fratraedelsesgodtgoerelseMaaneder} måneders`} løn ved fratræden
                    (§ 2 a), hvis ansættelsen har været uafbrudt og medarbejderen opsiges.
                  </p>
                </div>
              )}

              {resultat.alternativ120 && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950">
                  <p className="font-medium">120-dages-reglen ({resultat.alternativ120.paragraf})</p>
                  <p>{resultat.alternativ120.tekst}</p>
                  <p className="mt-1">
                    Hvis den finder anvendelse: fratræden {formatDanskDato(resultat.alternativ120.fratraedelsesdato)}.
                  </p>
                </div>
              )}

              {resultat.advarsler.length > 0 && (
                <div>
                  <p className="font-medium">Vær opmærksom på</p>
                  <ul className="mt-2 space-y-2">
                    {resultat.advarsler.map((a) => (
                      <li key={a.tekst} className="rounded-md border border-gray-200 bg-gray-50 p-3">
                        {a.niveau === 'vurdering' && <span className="font-medium">Kræver vurdering. </span>}
                        {a.tekst}
                        {a.paragraf && <span className="text-gray-600"> ({a.paragraf})</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="font-medium">Kilder (funktionærloven)</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {resultat.kilder.map((k) => (
                    <li key={`${k.paragraf}-${k.tekst}`}>
                      <strong>{k.paragraf}</strong>: {k.tekst}
                    </li>
                  ))}
                </ul>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <section className="rounded-md border border-gray-200 bg-white p-4 text-sm">
        <h2 className="font-semibold">Er opsigelsen i orden?</h2>
        <p className="mt-1 text-gray-700">
          Beregneren siger kun noget om varslets længde. Få en gennemgang af selve opsigelsen i Retsklars kommende
          Advarsel-tjek.
        </p>
        <Link href="/advarsel" className="mt-2 inline-block font-medium underline">
          Læs om Advarsel-tjekket
        </Link>
      </section>
    </div>
  );
}
