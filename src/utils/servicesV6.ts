/**
 * Référentiel canonique des services V6 RC4 — aligné 1:1 avec le site web public (agence-menage-v2).
 * Permet d'afficher uniquement les prestations actives du site dans les filtres CRM,
 * tout en continuant de faire correspondre proprement les variantes historiques en base
 * (ex: "Ménage Standard — Abonnement", "Ménage bureaux", "Ménage Air BnB", "Nettoyage fin de chantier").
 */

export const V6_SERVICES_BY_SEGMENT = {
  particulier: [
    'Ménage standard',
    'Grand ménage',
    'Ménage Airbnb',
    'Ménage fin de chantier',
    'Ménage post-sinistre',
  ],
  entreprise: [
    'Ménage de bureaux',
    'Ménage fin de chantier',
    'Ménage post-sinistre',
    'Gestion RH',
    'Gestion 360°',
  ],
} as const;

export const V6_SERVICES_FILTER_LIST = [
  'Ménage standard',
  'Grand ménage',
  'Ménage Airbnb',
  'Ménage de bureaux',
  'Ménage fin de chantier',
  'Ménage post-sinistre',
  'Gestion RH',
  'Gestion 360°',
] as const;

const normalizeText = (value?: string | null): string =>
  (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const getCanonicalV6ServiceKey = (serviceName?: string | null): string => {
  const norm = normalizeText(serviceName);
  if (!norm) return '';
  if (norm.includes('airbnb') || norm.includes('air bnb')) return 'airbnb';
  if (norm.includes('bureau')) return 'menage_bureaux';
  if (norm.includes('360')) return 'gestion_360';
  if (norm.includes('gestion rh') || norm.includes('placement')) return 'gestion_rh';
  if (norm.includes('chantier') || norm.includes('travaux')) return 'fin_chantier';
  if (norm.includes('sinistre')) return 'post_sinistre';
  if (norm.includes('grand')) return 'grand_menage';
  if (norm.includes('standard') || norm.includes('abonnement')) return 'menage_standard';
  return norm;
};

export const matchesV6ServiceFilter = (
  demandeService?: string | null,
  selectedFilter?: string | null
): boolean => {
  if (!selectedFilter) return true;
  const fNorm = normalizeText(selectedFilter);
  if (!fNorm || fNorm === 'tous' || fNorm === 'tout' || fNorm === 'toutes') return true;
  return getCanonicalV6ServiceKey(demandeService) === getCanonicalV6ServiceKey(selectedFilter);
};
