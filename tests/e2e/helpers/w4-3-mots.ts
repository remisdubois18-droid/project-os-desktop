/** Motifs de mots interdits à l’écran (sans dépendance à Playwright : éprouvés par vitest). */
export const INTERDITS: [string, RegExp][] = [
  ['« (s) »', /\w\(s\)/],
  ['apostrophe droite dans un mot', /\w'\w/],
  ['mot interdit', /dérogation|\bPhase\b|\bundefined\b|\[object|Error:|ENOENT|EPERM|EACCES/i],
];

export function motsInterdits(texte: string): [string, RegExp][] {
  return INTERDITS.filter(([, motif]) => motif.test(texte));
}
