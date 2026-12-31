/**
 * « Tout ce qui la concerne » (FDP-08, option A, D-469 ; audit du 21/12/2026) — noyau pur : recherche d'une personne par son nom et ses
 * autres écritures, forme du résultat, limites à dire, page lisible d'un export.
 *
 * Répond à une demande d'accès (RGPD, art. 15) **sans rien modifier**. La recherche se fait par le nom : sans égard à la casse, aux
 * accents ni à la ponctuation entre les mots (« Jean Dupont », « jean-dupont », « jean.dupont@… »), prénom ou nom devant (« Dupont
 * Jean », « LE GOFF Marie »). Un surnom, une faute de frappe, un prénom ou un nom seul lui échappent, et un homonyme est trouvé à tort : le résultat est à
 * relire par une personne avant d'être remis (`PERSON_TRACE_LIMITS`, dit à l'écran et dans l'export).
 */
import { formatDateFr, toIsoDate } from '../domain/dates';
import { plural } from '../domain/text';
import { PRINT_CSP } from '../documents/print-html';
import { escapeXml } from '../documents/xml';

/* ------------------------------------------------------------------ recherche du nom */

/** Lettres liées ou barrées, écrites souvent sans leur signe (« Œuvrard », « Oeuvrard »). */
const LETTERS: Readonly<Record<string, string>> = { œ: 'oe', æ: 'ae', ß: 'ss', ø: 'o', ł: 'l' };
const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[œæßøł]/g, (c) => LETTERS[c]!);
const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Entre deux mots d'un même nom : quelques signes qui ne sont ni une lettre ni un chiffre (blanc, trait d'union, point, virgule…). */
const GAP = String.raw`[^\p{L}\p{N}]{1,6}`;

/** Mots qui peuvent toucher un nom complet sans en faire celui d'une autre personne : civilité, forme d'une société, « et ». */
const TITLES = 'm|mr|mme|mlle|monsieur|madame|mademoiselle|dr|docteur|pr|professeur|me|maitre|et|ou|cabinet|entreprise|societe|ets|etablissements';
const FORMS = 'et|ou|sarl|sas|sasu|eurl|eirl|ei|sa|sci|snc|scop|selarl|cie';
/** Signes qui finissent ou commencent une autre partie du texte : « Direction, Jean Dupont », « Jean Dupont (accueil) ». */
const SEPARATOR = String.raw`[,;:/|()\[\]{}<>«»"“”&+*•!?@\n\t]`;
const CLEAR_BEFORE = new RegExp(String.raw`(?:^[^\p{L}\p{N}]*|(?:${SEPARATOR}|\s[-–—]|\p{N})[^\p{L}\p{N}]*|(?<![\p{L}\p{N}])(?:${TITLES})\.?\s*)$`, 'u');
const CLEAR_AFTER = new RegExp(String.raw`^(?:[^\p{L}\p{N}]*$|\s*${SEPARATOR}|\s+[-–—]|\.\s|[^\p{L}\p{N}]*\p{N}|\s+(?:${FORMS})(?![\p{L}\p{N}]))`, 'u');
/** Un ou plusieurs blancs d'une même ligne : un retour à la ligne sépare deux phrases. */
const BLANK = String.raw`[^\S\r\n]+`;
/** Mots qui précèdent un nom sans en faire partie, même en début de phrase ou tout en majuscules (D-1524). */
const OPENERS = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:(?:${TITLES})\.(?:${BLANK})?|(?:${TITLES}|a|absence|appel|appeler|avec|bonjour|chez|contacter|dans|de|demander|depuis|merci|mail|par|pour|prevenir|rdv|relance|relancer|remplacer|sans|selon|si|sur|voir|vu)${BLANK})$`, 'u');
/** Un autre mot de nom touche la citation : « Anne-Marie Martin », « Anne Marie Martin », « A. Marie Martin »… */
const LONGER_BEFORE = new RegExp(String.raw`(?:\p{L}[-‐‑–.]|(?<![\p{L}\p{N}])(?:\p{Lu}[\p{L}'’]*|\p{Lu}\.)${BLANK})$`, 'u');
/** … « Marie Martin-Dupuis », « Marie Martin Dupuis », « Marie Martin de La Tour ». */
const LONGER_AFTER = new RegExp(String.raw`^(?:[-‐‑–.]\p{L}|${BLANK}(?:(?:d[eiua]|des|la|les?|v[ao]n|der|den|del|della|ben|el|al)${BLANK}|[dl]['’])*\p{Lu})`, 'u');
/** Nom écrit en minuscules : la casse ne dit plus rien, tout mot qui le touche laisse un doute. */
const TOUCHED_BEFORE = new RegExp(String.raw`\p{L}${BLANK}$`, 'u');
const TOUCHED_AFTER = new RegExp(String.raw`^${BLANK}\p{L}`, 'u');
/** Signes lus de part et d'autre d'un nom pour dire s'il est complet. */
const NEAR = 40;

export interface NameMatcher {
  /** Vrai si le texte cite l'une des écritures. */
  test(text: string): boolean;
  /** Vrai si le texte est l'une des écritures, et rien d'autre. */
  whole(text: string): boolean;
  /**
   * Vrai si le texte, court (champ « personne », intervenant, contact), désigne la personne : l'une de ses écritures seule, ou son nom complet
   * à côté d'une civilité, d'une fonction ou d'une autre personne. Un nom plus long (« Anne-Marie Martin » pour « Marie Martin ») est celui
   * d'une autre personne ; une écriture d'un seul mot ne désigne que si elle est seule.
   */
  designates(text: string): boolean;
  /** Vrai si une phrase la nomme par une écriture de plusieurs mots, sans qu'un autre mot de nom la touche ; faux au doute (D-1524). */
  named(text: string): boolean;
  /** Places du texte où l'une des écritures est citée. */
  spans(text: string): Span[];
  /** Passages du texte autour de chaque citation (`around` signes de part et d'autre ; citations voisines réunies). */
  passages(text: string, around: number): string[];
}

/** Début et fin (exclue) d'une citation dans un texte. */
export type Span = [number, number];

/** Passages d'un texte autour de ses citations ; les citations voisines sont réunies. */
export function passagesAt(text: string, spans: readonly Span[], around: number): string[] {
  const cut: Span[] = [];
  for (const [start, end] of [...spans].sort((a, b) => a[0] - b[0])) {
    const from = Math.max(0, start - around);
    const to = Math.min(text.length, end + around);
    const last = cut.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else cut.push([from, to]);
  }
  return cut.map(([a, b]) => `${a > 0 ? '…' : ''}${text.slice(a, b).replace(/\s+/g, ' ').trim()}${b < text.length ? '…' : ''}`);
}

/** Cherche l'une des écritures d'une personne. Une écriture sans aucune lettre ni chiffre est ignorée. */
export function nameMatcher(names: readonly string[]): NameMatcher {
  const patterns = new Set<string>();
  const complete = new Set<string>();
  for (const name of names) {
    const words = fold(name)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean)
      .map(escapeRegExp);
    if (words.length === 0) continue;
    // Le nom écrit devant le prénom (« DUPONT, Jean », « LE GOFF Marie ») : les mêmes mots à la suite, en partant de chacun.
    for (let i = 0; i < words.length; i++) {
      const pattern = [...words.slice(i), ...words.slice(0, i)].join(GAP);
      patterns.add(pattern);
      if (words.length > 1) complete.add(pattern);
    }
  }
  const source = patterns.size === 0 ? null : `(?<!\\p{L})(?:${[...patterns].join('|')})(?!\\p{L})`;
  const quick = source === null ? null : new RegExp(source, 'u');
  const alone = source === null ? null : new RegExp(`^[^\\p{L}\\p{N}]*(?:${[...patterns].join('|')})[^\\p{L}\\p{N}]*$`, 'u');
  const whole = (text: string) => alone !== null && alone.test(fold(text));
  const full = complete.size === 0 ? null : new RegExp(`(?<!\\p{L})(?:${[...complete].join('|')})(?!\\p{L})`, 'gu');
  const spans = (text: string): Span[] => {
    if (source === null || !quick!.test(fold(text))) return [];
    // Places dans le texte d'origine : le pli peut changer la longueur (accents décomposés, ligatures).
    let folded = '';
    const at: number[] = [];
    let i = 0;
    for (const ch of text) {
      const f = fold(ch);
      for (let k = 0; k < f.length; k++) at.push(i);
      folded += f;
      i += ch.length;
    }
    at.push(text.length);
    return [...folded.matchAll(new RegExp(source, 'gu'))].map((m) => [at[m.index]!, at[m.index + m[0].length]!]);
  };
  return {
    test: (text) => quick !== null && quick.test(fold(text)),
    whole,
    designates(text) {
      if (whole(text)) return true;
      if (full === null) return false;
      const folded = fold(text);
      for (const m of folded.matchAll(full)) {
        const end = m.index + m[0].length;
        // Texte coupé : la lettre ajoutée dit qu'il continue.
        const before = `${m.index > NEAR ? 'x' : ''}${folded.slice(Math.max(0, m.index - NEAR), m.index)}`;
        const after = `${folded.slice(end, end + NEAR)}${folded.length > end + NEAR ? 'x' : ''}`;
        if (CLEAR_BEFORE.test(before) && CLEAR_AFTER.test(after)) return true;
      }
      return false;
    },
    named: (text) =>
      spans(text).some(([start, end]) => {
        if (!/[\p{L}\p{N}][^\p{L}\p{N}]+[\p{L}\p{N}]/u.test(text.slice(start, end))) return false;
        const [before, after] = [text.slice(Math.max(0, start - NEAR), start), text.slice(end, end + NEAR)];
        const plain = !/\p{Lu}/u.test(text.slice(start, end));
        const opened = OPENERS.test(fold(before)) || !(LONGER_BEFORE.test(before) || (plain && TOUCHED_BEFORE.test(before)));
        return opened && !LONGER_AFTER.test(after) && !(plain && TOUCHED_AFTER.test(after));
      }),
    spans,
    passages: (text, around) => passagesAt(text, spans(text), around),
  };
}

/* ------------------------------------------------------------------ résultat */

/** Familles du résultat, dans l'ordre de l'écran et de l'export. */
export const PERSON_TRACE_GROUPS = [
  ['fiche', 'Fiche de la personne, capacité et jours de travail'],
  ['elements', 'Projets et éléments (champs)'],
  ['commentaires', 'Commentaires et listes de contrôle'],
  ['reunions', 'Réunions, notes et comptes rendus'],
  ['enregistrements', 'Enregistrements et transcriptions'],
  ['documents', 'Documents et pièces'],
  ['suivi', 'Suivi : temps passés, affectations, visas, décisions, rapports'],
  ['echanges', 'Échanges, imports et assistants'],
  ['portefeuille', 'Portefeuille et organisation'],
  ['autres', 'Autres données de l’Espace de travail'],
  ['auteur', 'Ce que la personne a écrit (auteur)'],
  ['journal', 'Journal'],
] as const;
export type PersonTraceGroup = (typeof PERSON_TRACE_GROUPS)[number][0];

/** Une donnée de l'espace qui concerne la personne. */
export interface PersonTrace {
  group: PersonTraceGroup;
  /** Nature de la donnée (« Commentaire », « Point d'une réunion »). */
  label: string;
  projectId: string | null;
  projectName: string | null;
  itemId: string | null;
  /** Élément, réunion ou document : référence et titre ; `null` hors d'un élément. */
  ref: string | null;
  title: string | null;
  /** Champ qui la cite ; `null` quand la nature suffit. */
  field: string | null;
  /** Passage autour du nom, ou valeurs de la ligne rattachée à la fiche. */
  text: string;
  at: string | null;
  /** Élément ou projet dans la corbeille. */
  trashed: boolean;
  /** Donnée propre à ce poste (note privée…) : montrée à l'écran, jamais écrite dans l'export. */
  privateToStation: boolean;
}

export interface PersonTraces {
  name: string;
  /** Écritures cherchées : le nom, puis les autres écritures de la fiche. */
  names: string[];
  /** Courriels et téléphones cherchés (D-1432) : relevés dans les fiches qui la décrivent, ou donnés à la main. */
  contacts: string[];
  at: string;
  total: number;
  groups: { key: PersonTraceGroup; label: string; total: number; entries: PersonTrace[] }[];
  /** Passages trouvés dans des données propres au poste, jamais écrites dans un export (notes privées…) : à relire à l'écran. */
  privateCount: number;
  /** Ce qui n'a pas pu être cherché cette fois (pièces illisibles, liste coupée) : phrases dites à l'écran et dans l'export. */
  missing: string[];
}

/** Limites de la recherche, dites à l'écran et dans l'export. */
export const PERSON_TRACE_LIMITS: readonly string[] = [
  'La recherche se fait par le nom et ses autres écritures : un surnom, une faute de frappe, un prénom seul ou des initiales ne sont pas trouvés, et un homonyme peut l’être à tort.',
  'Les courriels et les téléphones lus dans les fiches qui la décrivent sont cherchés aussi, sauf l’adresse d’un service (« accueil@… ») et ce qui figure aussi sur la fiche d’une autre personne. Une donnée trouvée ainsi peut encore être celle de quelqu’un d’autre : seul le passage est montré.',
  'Un nom plus long que le sien (« Anne-Marie Martin » pour « Marie Martin ») peut être celui d’une autre personne : seul le passage est montré. Vérifiez-le, et ouvrez la fiche si c’est bien elle.',
  'Une fiche qui décrit la personne (invité, inscription, partie prenante, contact d’un fournisseur, réponse à un formulaire) est montrée en entier, avec ses commentaires. Ailleurs, seul le passage qui la cite est montré. Ses paroles ne sont trouvées que si la transcription dit que c’est elle qui parle.',
  'Quand un commentaire la nomme sans doute possible, les autres messages du même échange sont montrés aussi. Sinon, ou si elle a seulement écrit le commentaire, « échange à lire » vous dit d’ouvrir la fiche.',
  'Le contenu d’une pièce jointe n’est trouvé que si Project OS sait lire son texte ; celui d’une image ou d’un scan est reconnu avec des fautes possibles, et le son n’est pas cherché.',
  'Les réponses d’un sondage anonyme ne sont jamais rattachées à une personne. Les sauvegardes déjà faites, les fichiers exportés et les documents rangés ailleurs ne sont pas lus.',
  'Un passage peut citer d’autres personnes : relisez tout, et masquez ce qui ne concerne pas la personne avant de remettre quoi que ce soit.',
];
export const PERSON_TRACE_REVIEW = 'À relire par une personne avant d’être remis.';

/** Phrase des passages gardés hors de l'export, ou `null`. */
export function privateNote(n: number): string | null {
  return n === 0
    ? null
    : `${plural(n, 'passage trouvé dans des notes privées ou d’autres données propres à ce poste n’est pas écrit', 'passages trouvés dans des notes privées ou d’autres données propres à ce poste ne sont pas écrits')} dans l’export : relisez-${n > 1 ? 'les' : 'le'} à l’écran.`;
}

/** Phrase des courriels et téléphones cherchés, suivie d'une espace ; vide sans aucun. */
export const contactsNote = (contacts: readonly string[]): string => (contacts.length === 0 ? '' : `Courriels et téléphones cherchés : ${contacts.join(' ; ')}. `);

/** Range les données trouvées par famille ; `max` borne ce qui est rendu par famille, jamais les totaux. */
export function groupTraces(traces: readonly PersonTrace[], max: number): PersonTraces['groups'] {
  return PERSON_TRACE_GROUPS.flatMap(([key, label]) => {
    const all = traces.filter((t) => t.group === key);
    return all.length === 0 ? [] : [{ key, label, total: all.length, entries: all.slice(0, max) }];
  });
}

/* ------------------------------------------------------------------ page lisible */

/** Jour local d'un instant, ou jour tel quel (« AAAA-MM-JJ »). */
export function traceDay(iso: string | null): string {
  if (iso === null) return '';
  const at = new Date(iso);
  return formatDateFr(iso.length === 10 || Number.isNaN(at.getTime()) ? iso.slice(0, 10) : toIsoDate(at));
}

const MARK = '<meta name="generator" content="Project OS, tout ce qui concerne une personne">';
/** Vrai si le texte est une page écrite par `personTracesHtml` (relue avant d'en écrire une version en clair). */
export const isPersonTracesHtml = (page: string): boolean => page.startsWith('<!DOCTYPE html>') && page.slice(0, 2000).includes(MARK);

/** Page HTML autonome (aucun script, aucune ressource extérieure) : le contenu de l'export chiffré. */
export function personTracesHtml(r: PersonTraces, workspaceName: string): string {
  const e = escapeXml;
  const section = (g: PersonTraces['groups'][number]) => `<h2>${e(g.label)} (${g.total})</h2>
<table><thead><tr><th>Nature</th><th>Projet</th><th>Élément</th><th>Champ</th><th>Passage</th><th>Date</th></tr></thead><tbody>
${g.entries
  .map(
    (t) =>
      `<tr><td>${e(t.label)}</td><td>${e(t.projectName ?? '')}</td><td>${e([t.ref, t.title].filter(Boolean).join(' '))}${t.trashed ? ' (supprimé)' : ''}</td><td>${e(t.field ?? '')}</td><td>${e(t.text)}</td><td>${e(traceDay(t.at))}</td></tr>`,
  )
  .join('\n')}
</tbody></table>`;
  const note = privateNote(r.privateCount);
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PRINT_CSP}">${MARK}
<title>${e(`Données concernant ${r.name}`)}</title>
<style>body{font-family:system-ui,sans-serif;margin:2rem;color:#1a1a1a}table{border-collapse:collapse;width:100%;margin-bottom:1.5rem}th,td{border:1px solid #bbb;padding:.35rem .5rem;text-align:left;vertical-align:top;font-size:.9rem}th{background:#eee}.note{border:1px solid #b58900;padding:.5rem 1rem;margin-bottom:1rem}</style>
</head><body>
<h1>${e(`Données concernant ${r.name}`)}</h1>
<p>${e(`Espace de travail « ${workspaceName} », recherche faite le ${traceDay(r.at)}. Écritures cherchées : ${r.names.join(' ; ')}. ${contactsNote(r.contacts)}${plural(r.total, 'donnée trouvée', 'données trouvées', 'Aucune donnée trouvée')}.`)}</p>
<div class="note"><p><strong>${e(PERSON_TRACE_REVIEW)}</strong></p><ul>${[...PERSON_TRACE_LIMITS, ...(note === null ? [] : [note]), ...r.missing].map((l) => `<li>${e(l)}</li>`).join('')}</ul></div>
${r.groups.map(section).join('\n')}
</body></html>
`;
}
