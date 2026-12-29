/** Nombres de la TVA, tels qu'ils se lisent et s'écrivent à l'écran. */
export const rateText = (rate: number): string => `${String(rate).replace('.', ',')} %`;

/** `null` : rien d'écrit, ou pas un nombre. */
export function typedNumber(text: string): number | null {
  const clean = text.replace(/\s/g, '').replace(',', '.');
  const n = clean === '' ? NaN : Number(clean);
  return Number.isFinite(n) ? n : null;
}
