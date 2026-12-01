// Single source of truth for virksomhedsoplysninger (sælger/dataansvarlig).
// Brug dette i handelsbetingelser, privatlivspolitik, footer og JSON-LD —
// hardkod aldrig navn, CVR eller adresse andre steder.

export const COMPANY = {
  name: 'Copenai',
  brand: 'Retsklar',
  cvr: '42767107',
  address: 'Lyngby Hovedgade 84D, st. tv.',
  zip: '2800',
  city: 'Kongens Lyngby',
  email: 'kontakt@retsklar.dk',
  // Ejerbeslutning 1/12-2026: navnet vises, men intet foto.
  jurist: 'Philip Birkenborg Andersen' as string | null,
};

/** "Lyngby Hovedgade 84D, st. tv., 2800 Kongens Lyngby" */
export const COMPANY_FULL_ADDRESS = `${COMPANY.address}, ${COMPANY.zip} ${COMPANY.city}`;

/** Linjer til visning i footer og juridiske sider. */
export const COMPANY_ADDRESS_LINES = [
  COMPANY.address,
  `${COMPANY.zip} ${COMPANY.city}`,
] as const;
