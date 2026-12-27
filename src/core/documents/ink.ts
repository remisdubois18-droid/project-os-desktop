/** Couleur du texte posé sur une couleur choisie par la personne : blanc ou presque noir, celle des deux qui se lit. Logique pure. */
const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => [0.2126, 0.7152, 0.0722].reduce((sum, w, i) => sum + w * channel(parseInt(hex.slice(i * 2, i * 2 + 2), 16) / 255), 0);

export const INK_DARK = '1C2330';
/** Écart de lecture entre deux couleurs, de 1 à 21 (règle WCAG). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export const inkOn = (fill: string): string => (contrast(fill, 'FFFFFF') >= Math.min(4.5, contrast(fill, INK_DARK)) ? 'FFFFFF' : INK_DARK);
