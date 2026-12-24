/**
 * Texte d'un projet écrit dans un canal de discussion (D-588) : rien de ce qu'une personne a saisi (un titre d'action, un
 * compte rendu) ne doit notifier tout un canal ni cacher l'adresse d'un lien.
 *
 * `defuse` glisse un caractère invisible (U+200B) là où un outil lirait une commande : `@tous`, `<!everyone>`, `<users/all>`,
 * `<@123>`, `[texte](adresse)`, `{{DATE(…)}}`. Une adresse électronique (« nom@exemple.fr ») reste copiable telle quelle.
 * C'est la seule protection qui vaille pour tous : Mattermost, Rocket.Chat et Google Chat ne documentent aucun échappement
 * des mentions. S'y ajoute, dans `render.ts`, ce que Slack et Discord documentent.
 */
const ZW = '\u200b';

/** Caractères de contrôle (hors tabulation) et marques qui renversent le sens de lecture : retirés. */
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

export function defuse(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(HIDDEN, '')
    .replace(/(^|[^\p{L}\p{N}])([@\uff20])(?=\S)/gu, `$1$2${ZW}`)
    .replace(/<(?=\S)/g, `<${ZW}`)
    .replace(/\](?=[([])/g, `]${ZW}`)
    .replace(/\{(?=\{)/g, `{${ZW}`);
}

/** Règle de Slack pour un texte ordinaire : ces trois caractères seulement. */
export const slackEscape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Mise en forme Markdown (Mattermost, Discord) neutralisée : un titre « *urgent* » s'affiche avec ses étoiles. */
export function markdownEscape(line: string): string {
  return line
    .replace(/[\\`*_~|[\]]/g, '\\$&')
    .replace(/^(\s*)([#>+\-=])/, '$1\\$2')
    .replace(/^(\s*\d+)([.)])/, '$1\\$2');
}

/** Une ligne : blancs réunis, coupée à `max` caractères. */
export function oneLine(text: string, max = 300): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const chars = [...t];
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : t;
}
