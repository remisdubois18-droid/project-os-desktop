/**
 * Points contrôlés pendant une visite (D-1077). La grille s'écrit en toutes lettres dans les constats de la visite, sous un titre : elle se lit
 * dans la fiche, un export ou un document, sans l'écran qui la remplit. Le reste des constats n'est jamais touché.
 */
import { plural } from '../domain/text';

export const POINT_STATES = ['ok', 'ko', 'na', 'todo'] as const;
export type PointState = (typeof POINT_STATES)[number];
export const POINT_WORDS: Record<PointState, string> = { ok: 'Conforme', ko: 'Non conforme', na: 'Sans objet', todo: 'À contrôler' };
export interface GridPoint {
  text: string;
  state: PointState;
}
export const GRID_POINTS_MAX = 200;
/** Un point nouveau, qui peut devenir le titre d'une réserve. */
export const GRID_POINT_CHARS = 500;
export const GRID_TITLE = 'Points contrôlés';

const TITLE = /^\s*(?:#{1,3}\s*)?(?:\*\*)?points contr[ôo]l[ée]s(?:\*\*)?\s*:?\s*$/i;
const POINT = /^\s*[-*•]\s*(conforme|non conforme|sans objet|[àa] contr[ôo]ler)\s*:\s*(\S.*)$/i;
const stateOf = (word: string): PointState => ({ c: 'ok', n: 'ko', s: 'na' } as Record<string, PointState>)[word[0]!.toLowerCase()] ?? 'todo';

/** Texte d'un point : une ligne, sans puce au début ; rien d'autre ne change (« 60*40*20 », un lien, un long texte écrit à la main). */
export const pointText = (text: string): string => text.replace(/\s+/g, ' ').trim().replace(/^[-*•]\s+/, '');

/** Grille écrite dans des constats et ce qui l'entoure ; `points` vide : aucune grille. */
export function readGrid(notes: string): { before: string; points: GridPoint[]; after: string } {
  const lines = notes.replace(/\r\n?/g, '\n').split('\n');
  for (let at = 0; at < lines.length; at++) {
    if (!TITLE.test(lines[at]!)) continue;
    const points: GridPoint[] = [];
    let end = at + 1;
    for (let n = at + 1; n < lines.length; n++) {
      const m = POINT.exec(lines[n]!);
      if (m) {
        points.push({ state: stateOf(m[1]!), text: m[2]!.trim() });
        end = n + 1;
      } else if (lines[n]!.trim()) break;
    }
    // Un titre écrit par quelqu'un, sans aucun point dessous, reste un texte ordinaire.
    if (points.length > 0) return { before: lines.slice(0, at).join('\n').trimEnd(), points, after: lines.slice(end).join('\n').replace(/^\n+/, '').trimEnd() };
  }
  return { before: notes, points: [], after: '' };
}

/** Constats avec cette grille à la place de l'ancienne, ou à la fin ; sans point, la grille disparaît. */
export function writeGrid(notes: string, points: readonly GridPoint[]): string {
  const { before, after } = readGrid(notes);
  const kept = points.map((p) => ({ ...p, text: pointText(p.text) })).filter((p) => p.text);
  const block = kept.length > 0 ? `## ${GRID_TITLE}\n${kept.map((p) => `- ${POINT_WORDS[p.state]} : ${p.text}`).join('\n')}` : '';
  return [before.trimEnd(), block, after].filter((x) => x.trim()).join('\n\n');
}

/** Une liste collée : un point par ligne non vide, sans puce ni numéro, sans doublon avec ceux déjà là. */
export function pastedPoints(text: string, known: readonly GridPoint[]): GridPoint[] {
  const seen = new Set(known.map((p) => pointKey(p.text)));
  const out: GridPoint[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const one = pointText(line.replace(/^\s*(?:[-*•]|\d{1,3}[.)])\s+/, ''));
    if (!one || seen.has(pointKey(one))) continue;
    seen.add(pointKey(one));
    out.push({ text: one, state: 'todo' });
  }
  return out;
}

/** Même point, écrit avec une autre casse ou d'autres blancs. */
export const pointKey = (text: string): string => text.toLocaleLowerCase('fr').replace(/\s+/g, ' ').trim();

/** Nom propre à chaque point : le second « Éclairage » se dit « Éclairage (2) », sinon l'un des deux perdrait son état (D-1257). La grille garde ses mots. */
export function pointLabels(points: readonly Pick<GridPoint, 'text'>[]): string[] {
  const taken = new Set(points.map((p) => pointKey(p.text)));
  const seen = new Set<string>();
  return points.map(({ text }) => {
    if (!seen.has(pointKey(text))) {
      seen.add(pointKey(text));
      return text;
    }
    for (let n = 2; ; n++) {
      const tail = ` (${n})`;
      const label = `${text.slice(0, GRID_POINT_CHARS - tail.length).trimEnd()}${tail}`;
      if (taken.has(pointKey(label))) continue;
      taken.add(pointKey(label));
      return label;
    }
  });
}

/** Pourquoi ces points ne s'ajoutent pas tels quels ; `null` : rien à redire. Rien n'est coupé en silence. */
export function pointsProblem(added: readonly GridPoint[], known: readonly GridPoint[]): string | null {
  const long = added.find((p) => p.text.length > GRID_POINT_CHARS);
  if (long) return `Un point tient en ${GRID_POINT_CHARS} caractères au plus. À raccourcir : « ${long.text.slice(0, 60)}… »`;
  if (added.length > 0 && known.length + added.length > GRID_POINTS_MAX) return `Une grille tient ${GRID_POINTS_MAX} points au plus : il y en aurait ${known.length + added.length}.`;
  return null;
}

/** « 2 points contrôlés sur 4, dont 1 non conforme » : un point encore à voir ne compte pas comme contrôlé (D-1504). */
export function gridWords(points: readonly GridPoint[]): string {
  const seen = points.length - countPoints(points, 'todo');
  const wrong = countPoints(points, 'ko');
  const all = seen === points.length ? '' : ` sur ${points.length}`;
  if (seen === 0) return `Aucun point contrôlé${all}`;
  return `${plural(seen, 'point contrôlé', 'points contrôlés')}${all}, ${wrong === 0 ? 'aucun non conforme' : `dont ${plural(wrong, 'non conforme', 'non conformes')}`}`;
}

export const countPoints = (points: readonly GridPoint[], state: PointState): number => points.filter((p) => p.state === state).length;

/** Points non conformes dont aucune réserve de la visite ne porte déjà le nom ; deux points de même texte y sont distingués (`pointLabels`). */
export const pointsWithoutReserve = (points: readonly GridPoint[], titles: readonly string[]): GridPoint[] => {
  const known = new Set(titles.map(pointKey));
  const labels = pointLabels(points);
  return points.map((p, n) => ({ ...p, text: labels[n]! })).filter((p) => p.state === 'ko' && !known.has(pointKey(p.text)));
};
