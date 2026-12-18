/**
 * Normalisation et appariement canonique E.164 / local marocain pour les recherches CRM (CRM-A08 / C12).
 * Permet à une recherche `06 64 33 14 63`, `0664331463`, `212664331463` ou `+212664331463`
 * de retrouver n'importe quel format stocké.
 */

const ARABIC_DIGITS_MAP: Record<string, string> = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
};

function normalizeDigits(raw: string): string {
  return (raw || '').replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_DIGITS_MAP[ch] ?? ch);
}

export function normalizePhoneCompact(raw: string | null | undefined): string {
  if (!raw) return '';
  let compact = normalizeDigits(String(raw)).trim().replace(/[\s().-]+/g, '');
  if (!compact) return '';
  if (compact.startsWith('00')) {
    compact = `+${compact.slice(2)}`;
  }
  if (/^\+2120[5-8]\d+$/.test(compact)) {
    compact = `+212${compact.slice(5)}`;
  } else if (/^2120[5-8]\d+$/.test(compact)) {
    compact = `+212${compact.slice(4)}`;
  } else if (/^212[5-8]\d+$/.test(compact)) {
    compact = `+${compact}`;
  } else if (/^0[5-8]\d+$/.test(compact)) {
    compact = `+212${compact.slice(1)}`;
  }
  return compact;
}

export function buildPhoneSearchVariants(query: string): string[] {
  const compactRaw = normalizeDigits(query || '').trim().replace(/[\s().-]+/g, '');
  if (!/^\+?\d{3,}$/.test(compactRaw)) return [];

  const canonical = normalizePhoneCompact(compactRaw);
  const variants = new Set<string>([compactRaw]);
  if (canonical) {
    variants.add(canonical);
    if (canonical.startsWith('+212') && canonical.length >= 5) {
      const rest = canonical.slice(4);
      variants.add(`0${rest}`);
      variants.add(`212${rest}`);
      if (rest.length >= 3) variants.add(rest);
    } else if (canonical.startsWith('+')) {
      variants.add(canonical.slice(1));
    }
  }
  return Array.from(variants).filter((v) => v.length >= 3);
}

export function matchesNormalizedPhone(phoneValue: string | null | undefined, searchQuery: string): boolean {
  if (!phoneValue || !searchQuery) return false;
  const q = searchQuery.trim().toLowerCase();
  if (!q) return true;
  if (phoneValue.toLowerCase().includes(q)) return true;

  const phoneCompact = normalizePhoneCompact(phoneValue);
  const phoneRawCompact = normalizeDigits(phoneValue).replace(/[\s().-]+/g, '');
  const variants = buildPhoneSearchVariants(searchQuery);
  if (variants.length === 0) return false;

  return variants.some(
    (v) =>
      (phoneCompact && phoneCompact.includes(v)) ||
      (phoneRawCompact && phoneRawCompact.includes(v))
  );
}
