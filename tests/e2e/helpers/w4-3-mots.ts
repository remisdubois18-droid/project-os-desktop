/**
 * Motifs de mots interdits à l’écran (sans dépendance à Playwright : éprouvés par vitest). Mêmes règles que le contrôle de W3-1
 * (`helpers/w3-1-ecran.ts`) : apostrophe droite devant une lettre (accentuée comprise), « (s) », « dérogation », « Phase » pour une
 * étape, clés techniques, valeurs brutes (snake_case, états en anglais), anglais courant, identifiants (UUID) et erreurs système.
 */
export const INTERDITS: [string, RegExp][] = [
  ['« (s) »', /\p{L}\(s\)/u],
  ['« dérogation »', /d[ée]rogation/i],
  ['« Phase » pour une étape', /\bPhases?\b/],
  ['apostrophe droite dans un mot', /[\p{L}\d]'\p{L}/u],
  ['clé technique', /\b(builtin\.|undefined|NaN\b|null\b|projects\.|items\.|meetings\.|FORBIDDEN|NOT_FOUND|VALIDATION)|\[object/],
  ['valeur ou clé brute (snake_case, camelCase, état en anglais)', /\b([a-z]{2,}_[a-z_]{2,}|[a-z]+[A-Z][a-z]+(Key|Id|Phase)\b|closed|archived)\b/],
  ['identifiant (UUID)', /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i],
  ['anglais courant', /\b(Loading|Error|Cancel|Delete|Save|Submit|Search|Settings|Dashboard|Overview|Please|Failed|Undefined|Warning|Close)\b/],
  ['erreur système', /Error:|ENOENT|EPERM|EACCES/],
];

export function motsInterdits(texte: string): [string, RegExp][] {
  return INTERDITS.filter(([, motif]) => motif.test(texte));
}
