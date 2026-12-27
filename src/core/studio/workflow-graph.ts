/**
 * Parcours des statuts, lu comme un dessin et comme un tableau (D-630) : flèches réunies par paire de statuts, passages d'une case, gestes
 * d'édition. Fonctions pures ; la place des cases du dessin se calcule dans `renderer/components/diagram/state-layout.ts`.
 */
import type { DrawingPlace, MethodDefinition, TransitionDef, WorkflowDef } from '../contracts/method';
import { reservationWords } from '../domain/passage-who';
import { plural } from '../domain/text';
import { uniqueKey } from './editing';

/** Départ d'un passage permis depuis tout statut. */
export const ANY_STATE = '*';

export interface GraphEdge {
  from: string;
  to: string;
  /** Rangs des passages réunis dans cette flèche. */
  passages: number[];
  /** Nom donné au passage ; vide : aucun. */
  label: string;
  /** Ce que le passage exige, en quelques mots. */
  marks: string[];
}

const covers = (t: TransitionDef, from: string): boolean => (from === ANY_STATE ? t.from === '*' : t.from !== '*' && t.from.includes(from));

/** Ce qu'un passage exige, en quelques mots, sans les détails. */
export function passageMarks(t: TransitionDef): string[] {
  return [
    ...(t.conditions?.length ? [plural(t.conditions.length, 'condition', 'conditions')] : []),
    ...(t.roles?.length || t.otherPerson ? ['réservé'] : []),
    ...(t.ask?.length ? ['champs demandés'] : []),
    ...(t.commentRequired ? ['commentaire'] : []),
  ];
}

/** Flèches du dessin, une par paire de statuts, dans l'ordre des passages. Statuts libres : aucune. Un statut inconnu est ignoré. */
export function workflowEdges(w: WorkflowDef): GraphEdge[] {
  const known = new Set(w.states.map((s) => s.key));
  const edges = new Map<string, GraphEdge>();
  (w.transitions ?? []).forEach((t, i) => {
    if (!known.has(t.to)) return;
    for (const from of t.from === '*' ? [ANY_STATE] : t.from) {
      if (from === t.to || (from !== ANY_STATE && !known.has(from))) continue;
      const id = `${from}>${t.to}`;
      const edge = edges.get(id) ?? { from, to: t.to, passages: [], label: '', marks: [] };
      edge.passages.push(i);
      edge.label ||= t.label ?? '';
      for (const m of passageMarks(t)) if (!edge.marks.includes(m)) edge.marks.push(m);
      edges.set(id, edge);
    }
  });
  return [...edges.values()];
}

/** Passages d'une case du tableau : ceux qui partent de ce statut lui-même, ou de « Tout statut » pour sa propre ligne. */
export const passagesBetween = (w: WorkflowDef, from: string, to: string): number[] => (w.transitions ?? []).flatMap((t, i) => (t.to === to && covers(t, from) ? [i] : []));

/** Passages permis de `from` à `to` parce qu'ils partent de tout statut. */
export const passagesFromAny = (w: WorkflowDef, to: string): number[] => passagesBetween(w, ANY_STATE, to);

/** Ce que l'on peut faire depuis un statut : les passages qui le citent, puis ceux de tout statut. */
export const passagesFrom = (w: WorkflowDef, from: string): number[] =>
  (w.transitions ?? []).flatMap((t, i) => (covers(t, from) ? [i] : [])).concat(from === ANY_STATE ? [] : (w.transitions ?? []).flatMap((t, i) => (t.from === '*' && t.to !== from ? [i] : [])));

/** Ajoute un passage ; des statuts libres restent tels quels (il n'y a rien à déclarer). */
export function addPassage(w: WorkflowDef, from: string, to: string): WorkflowDef {
  if (!w.transitions || from === to) return w;
  return { ...w, transitions: [...w.transitions, { from: from === ANY_STATE ? '*' : [from], to }] };
}

/** Pas de la grille du dessin, et bord que les cases ne touchent pas. */
export const PLACE_STEP = 10;
const PLACE_MAX = 4000;
export const snapPlace = (x: number, y: number): DrawingPlace => {
  const fit = (n: number): number => Math.min(PLACE_MAX, Math.max(PLACE_STEP, Math.round(n / PLACE_STEP) * PLACE_STEP));
  return { x: fit(x), y: fit(y) };
};

/** Vrai si une case au moins a été placée à la main (D-686). */
export const isPlaced = (w: WorkflowDef): boolean => w.anyAt !== undefined || w.states.some((s) => s.at !== undefined);

/** Garde la place de toutes les cases montrées : en déplacer une ne fait pas bouger les autres. */
export function placeStates(w: WorkflowDef, places: ReadonlyMap<string, DrawingPlace>): WorkflowDef {
  const any = places.get(ANY_STATE);
  return { ...w, states: w.states.map((s) => { const at = places.get(s.key); return at ? { ...s, at } : s; }), ...(any ? { anyAt: any } : {}) };
}

/** Rend le rangement automatique. */
export function unplaceStates(w: WorkflowDef): WorkflowDef {
  const { anyAt: _any, ...rest } = w;
  return { ...rest, states: w.states.map(({ at: _at, ...s }) => s) };
}

/** Premier dessin de statuts libres : chaque statut mène au suivant, et un statut annulé se prend depuis tout statut. */
export function chainPassages(w: WorkflowDef): WorkflowDef {
  const start = w.states.filter((s) => s.key === w.initial);
  const line = [...start, ...w.states.filter((s) => s.key !== w.initial && s.category !== 'cancelled')];
  const out = w.states.filter((s) => s.category === 'cancelled' && s.key !== w.initial);
  return { ...w, transitions: [...line.slice(1).map((s, i): TransitionDef => ({ from: [line[i]!.key], to: s.key })), ...out.map((s): TransitionDef => ({ from: '*', to: s.key }))] };
}

/** Copie d'un passage, juste après lui. */
export function duplicatePassage(w: WorkflowDef, index: number): WorkflowDef {
  const t = w.transitions?.[index];
  return t ? { ...w, transitions: w.transitions!.toSpliced(index + 1, 0, structuredClone(t)) } : w;
}

/** Copie de tout un parcours sous un autre nom ; aucun type d'élément ne la suit encore. */
export function duplicateWorkflow(def: MethodDefinition, index: number): MethodDefinition {
  const w = def.workflows[index];
  if (!w) return def;
  const labels = new Set(def.workflows.map((x) => x.label));
  const base = w.label.slice(0, 105);
  let label = `${base} (copie)`;
  for (let n = 2; labels.has(label); n++) label = `${base} (copie ${n})`;
  return { ...def, workflows: [...def.workflows, { ...structuredClone(w), key: uniqueKey(label, def.workflows.map((x) => x.key)), label }] };
}

/** Un passage en une phrase, pour qui ne voit pas le dessin. */
export function passageText(w: WorkflowDef, t: TransitionDef, roles: readonly { key: string; label: string }[] = []): string {
  const label = (k: string) => w.states.find((s) => s.key === k)?.label ?? k;
  const more = [...passageMarks(t).filter((m) => m !== 'réservé'), ...reservationWords(t, roles)];
  return `${t.from === '*' ? 'Tout statut' : t.from.map(label).join(', ')} → ${label(t.to)}${t.label ? `, « ${t.label} »` : ''}${more.length ? ` (${more.join(', ')})` : ''}`;
}
