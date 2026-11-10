/**
 * « Ce qui change » — les mots (SM-16, §25-§26) : phrase de synthèse, lignes de détail, choix de la version précédente et
 * lecture des deux versions par des fonctions injectées. Logique pure, partagée par la fenêtre de publication et la page d'une
 * version (SM-18 et SM-26 la reprennent : une seule copie). Aucun identifiant ni aucune clé technique n'est écrit ici : le
 * calcul (`domain/method-diff.ts`) ne rend que des noms affichés.
 */
import type { MethodDefinition } from '../contracts/method';
import { diffMethods, type ChangeKind, type ChangeType, type MethodChange, type MethodChanges } from '../domain/method-diff';
import { compareSemver } from '../domain/semver';

/** Textes fixes de l'écran « Ce qui change ». */
export const CHANGES = {
  title: 'Ce qui change',
  against: (version: string) => `Par rapport à la version ${version}`,
  none: 'Aucune différence.',
  first: 'Première version de cette méthode : il n’y a rien à comparer.',
  loading: 'Comparaison avec la version précédente…',
  failed: 'La comparaison avec la version précédente n’a pas pu être faite : rien n’est bloqué.',
  detail: 'Voir le détail',
  checksLimit: 'Les prérequis d’une validation n’ont pas de nom : un prérequis déplacé est compté comme modifié.',
} as const;

interface Noun {
  one: string;
  many: string;
  fem: boolean;
  /** Mots propres à « modifié » et « renommé » (une validation, pour un point de validation). */
  changed?: { one: string; many: string; fem: boolean };
}
const NOUNS: Record<ChangeKind, Noun> = {
  step: { one: 'étape', many: 'étapes', fem: true },
  type: { one: 'type d’élément', many: 'types d’éléments', fem: false },
  field: { one: 'champ', many: 'champs', fem: false },
  state: { one: 'statut', many: 'statuts', fem: false },
  role: { one: 'rôle de projet', many: 'rôles de projet', fem: false },
  view: { one: 'vue', many: 'vues', fem: true },
  category: { one: 'catégorie de document', many: 'catégories de document', fem: true },
  document: { one: 'document', many: 'documents', fem: false },
  meeting: { one: 'réunion', many: 'réunions', fem: true },
  rule: { one: 'règle de la méthode', many: 'règles de la méthode', fem: true },
  point: { one: 'point de validation', many: 'points de validation', fem: false, changed: { one: 'validation', many: 'validations', fem: true } },
  setting: { one: 'réglage', many: 'réglages', fem: false },
};
/** Ordre d'écriture : les étapes d'abord, puis ce qu'elles contiennent, puis les réglages. */
const KIND_ORDER: ChangeKind[] = ['step', 'type', 'field', 'state', 'role', 'view', 'category', 'document', 'meeting', 'rule', 'point', 'setting'];
const CHANGE_ORDER: ChangeType[] = ['added', 'removed', 'renamed', 'modified'];
const SIGN: Record<ChangeType, string> = { added: '+', removed: '−', renamed: '~', modified: '~' };
const PARTICIPLE: Record<ChangeType, [string, string]> = { added: ['ajouté', 'ajoutée'], removed: ['supprimé', 'supprimée'], renamed: ['renommé', 'renommée'], modified: ['modifié', 'modifiée'] };

const nounFor = (kind: ChangeKind, change: ChangeType): Noun => {
  const n = NOUNS[kind];
  return n.changed && (change === 'modified' || change === 'renamed') ? { ...n.changed, fem: n.changed.fem } : n;
};
const participle = (change: ChangeType, fem: boolean, n: number): string => PARTICIPLE[change][fem ? 1 : 0] + (n > 1 ? 's' : '');

/** `+ 2 nouveaux documents`, `− 1 réunion supprimée`, `~ 3 règles de la méthode modifiées` : un groupe par genre et changement. */
function groupPhrase(kind: ChangeKind, change: ChangeType, n: number): string {
  const noun = nounFor(kind, change);
  const word = n > 1 ? noun.many : noun.one;
  if (change === 'added') return `${SIGN.added} ${n} ${n > 1 ? (noun.fem ? 'nouvelles' : 'nouveaux') : noun.fem ? 'nouvelle' : 'nouveau'} ${word}`;
  return `${SIGN[change]} ${n} ${word} ${participle(change, noun.fem, n)}`;
}

/** Phrase de synthèse ; « Aucune différence. » s'il n'y en a pas. Jamais « (s) ». */
export function summaryLine(c: MethodChanges): string {
  const parts: string[] = [];
  for (const kind of KIND_ORDER) {
    for (const change of CHANGE_ORDER) {
      const n = c.changes.filter((x) => x.kind === kind && x.change === change).length;
      if (n > 0) parts.push(groupPhrase(kind, change, n));
    }
    if (kind === 'step' && c.stepOrderChanged) parts.push('~ ordre des étapes modifié');
  }
  return parts.length === 0 ? CHANGES.none : parts.join(', ');
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const ACTION: Record<ChangeType, string> = { added: 'ajout', removed: 'retrait', renamed: 'renommage', modified: 'modification' };

/** Une ligne de détail : `+ Document « Charte de projet » ajouté (étape « Cadrage »)` ; un réglage : `~ Tableau de bord : modification`. */
export function describeChange(x: MethodChange): string {
  if (x.kind === 'setting') return `${SIGN[x.change]} ${capital(x.name)} : ${[ACTION[x.change], ...x.details].join(', ')}`;
  const noun = nounFor(x.kind, x.change);
  const who = x.unnamed ? x.name : `« ${x.name} »`;
  const notes = [...(x.before !== undefined ? [`avant « ${x.before} »`] : []), ...(x.where !== undefined ? [x.where] : [])];
  const head = `${SIGN[x.change]} ${capital(noun.one)} ${who} ${participle(x.change, noun.fem, 1)}`;
  return head + (notes.length ? ` (${notes.join(' ; ')})` : '') + (x.details.length ? ` : ${x.details.join(' ; ')}` : '');
}

/** Détail, dans l'ordre d'écriture de la synthèse (la ligne de l'ordre des étapes suit les étapes). */
export function changeLines(c: MethodChanges): string[] {
  const out: string[] = [];
  for (const kind of KIND_ORDER) {
    for (const change of CHANGE_ORDER) for (const x of c.changes) if (x.kind === kind && x.change === change) out.push(describeChange(x));
    if (kind === 'step' && c.stepOrderChanged) out.push('~ Ordre des étapes modifié');
  }
  return out;
}

/** La limite des prérequis sans nom, dite seulement quand elle s'applique. */
export function limitNote(c: MethodChanges): string | null {
  return c.checksByPosition ? CHANGES.checksLimit : null;
}

/**
 * Version précédente (ARB-R-14) : la plus haute version diffusée (publiée ou archivée) de la même méthode inférieure à celle
 * qu'on regarde. Jamais un brouillon ; comparaison par nombres (1.10.0 suit 1.9.0).
 */
export function previousVersion(all: readonly { version: string; status: string }[], shown: string): string | null {
  const earlier = all.filter((v) => v.status !== 'draft' && compareSemver(v.version, shown) < 0).map((v) => v.version);
  return earlier.length === 0 ? null : earlier.reduce((a, b) => (compareSemver(a, b) >= 0 ? a : b));
}

export interface ChangesDeps {
  /** Versions de la méthode (lecture existante `methods.list`). */
  list: () => Promise<{ version: string; status: string }[]>;
  /** Définition d'une version (lecture existante `methods.get`). */
  get: (version: string) => Promise<MethodDefinition>;
}

/**
 * Compare une définition à celle de la version précédente. `versions` : les versions déjà connues de l'écran (aucune lecture de
 * liste alors). Première version : rien n'est lu. Une lecture qui échoue rejette : l'écran dit sa phrase, sans rien bloquer.
 */
export async function compareWithPrevious(
  deps: ChangesDeps,
  shown: string,
  definition: MethodDefinition,
  versions?: readonly { version: string; status: string }[],
): Promise<{ previous: string | null; changes: MethodChanges | null }> {
  const previous = previousVersion(versions ?? (await deps.list()), shown);
  if (previous === null) return { previous: null, changes: null };
  return { previous, changes: diffMethods(await deps.get(previous), definition) };
}
