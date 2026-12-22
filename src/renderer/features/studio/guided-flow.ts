/**
 * Parcours de l'assistant « Créer ma méthode » (E1-METHODE-GUIDEE) : pages, navigation, validité d'une page, réponses modifiées
 * par les gestes de l'écran, et création du brouillon. Fonctions pures (la création reçoit son client en argument) : essayées
 * directement par `tests/unit-web/e-methode-assistant.test.ts`, sans rendu. La liste et l'ordre des pages vivent ici, à un seul endroit.
 */
import type { Issue } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import {
  buildGuidedDraft,
  defaultInfos,
  isFreeBoard,
  kindList,
  mainKind,
  kindLabel,
  kindPluralLabel,
  offeredInfos,
  validateAnswers,
  viewAvailability,
  PROVISIONAL_METHOD_VERSION,
  type GuidedAnswers,
  type GuidedGenre,
  type GuidedView,
  type KindId,
  type StagePlan,
  type StandardInfo,
} from '../../../core/studio/guided';

export type WizardPage = 'nom' | 'genres' | 'etapes' | 'infos' | 'documents' | 'vues' | 'recap';

/** Position dans l'assistant : la page, et le genre en cours sur la page des informations (un genre à la fois). */
export interface WizardPosition {
  page: WizardPage;
  sub: number;
}

const ORDER: readonly WizardPage[] = ['nom', 'genres', 'etapes', 'infos', 'documents', 'vues', 'recap'];

export const PAGE_TITLES: Record<WizardPage, string> = {
  nom: 'Le nom de votre méthode',
  genres: 'Ce que vous suivez',
  etapes: 'Les statuts',
  infos: 'Les informations',
  documents: 'Les documents',
  vues: 'Les vues',
  recap: 'Récapitulatif',
};

/** Genres qui ont une page d'informations (les risques reprennent l'exemple du module). */
export function infoKinds(a: GuidedAnswers): KindId[] {
  return kindList(a).filter((k) => k !== 'risque');
}

/** Pages affichées pour ces réponses, dans l'ordre. */
export function wizardPages(a: GuidedAnswers): WizardPage[] {
  const hasKinds = infoKinds(a).length > 0;
  return ORDER.filter((page) => {
    if (page === 'etapes' || page === 'infos') return hasKinds;
    if (page === 'documents') return a.genres.includes('document');
    if (page === 'vues') return mainKind(a) !== null;
    return true;
  });
}

export function startPosition(): WizardPosition {
  return { page: 'nom', sub: 0 };
}

/** Ramène une position devenue impossible (un genre décoché) à la page la plus proche qui existe. */
export function normalizePosition(a: GuidedAnswers, pos: WizardPosition): WizardPosition {
  const pages = wizardPages(a);
  let page = pos.page;
  for (let i = ORDER.indexOf(page); i >= 0 && !pages.includes(ORDER[i]!); i--) page = ORDER[i - 1] ?? 'nom';
  if (!pages.includes(page)) page = 'nom';
  const subs = page === 'infos' ? Math.max(1, infoKinds(a).length) : 1;
  return { page, sub: page === 'infos' ? Math.min(Math.max(pos.sub, 0), subs - 1) : 0 };
}

export function nextPosition(a: GuidedAnswers, pos: WizardPosition): WizardPosition {
  const cur = normalizePosition(a, pos);
  if (cur.page === 'infos' && cur.sub + 1 < infoKinds(a).length) return { page: 'infos', sub: cur.sub + 1 };
  const pages = wizardPages(a);
  const next = pages[pages.indexOf(cur.page) + 1];
  return next ? { page: next, sub: 0 } : cur;
}

export function previousPosition(a: GuidedAnswers, pos: WizardPosition): WizardPosition {
  const cur = normalizePosition(a, pos);
  if (cur.page === 'infos' && cur.sub > 0) return { page: 'infos', sub: cur.sub - 1 };
  const pages = wizardPages(a);
  const previous = pages[pages.indexOf(cur.page) - 1];
  if (!previous) return cur;
  return { page: previous, sub: previous === 'infos' ? Math.max(0, infoKinds(a).length - 1) : 0 };
}

/** « Étape 2 sur 7 » : les pages comptent, pas les genres de la page des informations. */
export function positionLabel(a: GuidedAnswers, pos: WizardPosition): string {
  // Tant que rien n'est coché, le total est celui d'un parcours courant (une chose à suivre) : il ne saute pas à la page 2.
  const pages = wizardPages(a.genres.length === 0 ? { ...a, genres: ['action'] } : a);
  const index = pages.indexOf(normalizePosition(a, pos).page);
  return `Étape ${Math.max(index, 0) + 1} sur ${pages.length}`;
}

/** Pourquoi « Suivant » est désactivé : la première raison des réponses de cette page, sinon `null`. */
export function pageProblem(a: GuidedAnswers, pos: WizardPosition): string | null {
  const cur = normalizePosition(a, pos);
  const issues = validateAnswers(a);
  const kind = cur.page === 'infos' ? infoKinds(a)[cur.sub] : undefined;
  const mine = (issue: Issue): boolean => {
    const path = issue.path ?? '';
    switch (cur.page) {
      case 'nom':
        return path === 'name' || path === 'description';
      case 'genres':
        return path === 'genres' || path === 'otherNames';
      case 'etapes':
        return path.endsWith('.stages');
      case 'infos':
        return kind !== undefined && path === `kinds.${kind}.extra`;
      case 'documents':
        return path === 'documentNames';
      case 'vues':
        return path === 'views';
      case 'recap':
        return true;
    }
  };
  return issues.find(mine)?.message ?? null;
}

/* -------------------------------------------------------------------------------------------- Réponses modifiées */

/** Une sorte de tableau libre qui n'est plus le genre principal, ou qui n'existe plus, revient aux étapes proposées. */
function cleaned(a: GuidedAnswers): GuidedAnswers {
  const kinds = kindList(a);
  const main = mainKind(a);
  const next: GuidedAnswers['kinds'] = {};
  for (const [kind, choices] of Object.entries(a.kinds)) {
    if (!kinds.includes(kind)) continue;
    const free = choices.stages?.kind === 'free';
    next[kind] = free && kind !== main ? { ...choices, stages: { kind: 'default' } } : choices;
  }
  const out: GuidedAnswers = { ...a, kinds: next };
  return main !== null && isFreeBoard(out, main) ? { ...out, views: out.views.filter((v) => v !== 'calendar' && v !== 'timeline') } : out;
}

export function withGenre(a: GuidedAnswers, genre: GuidedGenre, on: boolean): GuidedAnswers {
  const genres = on ? (a.genres.includes(genre) ? a.genres : [...a.genres, genre]) : a.genres.filter((g) => g !== genre);
  const otherNames = on && genre === 'autre' && a.otherNames.length === 0 ? [''] : a.otherNames;
  return cleaned({ ...a, genres, otherNames });
}

/**
 * `removed` : position du nom retiré. Les clés `autre:<position>` des choix suivent leur nom : ceux du nom retiré sont jetés,
 * ceux des noms suivants reculent d'une place.
 */
export function withOtherNames(a: GuidedAnswers, otherNames: string[], removed?: number): GuidedAnswers {
  if (removed === undefined) return cleaned({ ...a, otherNames });
  const kinds: GuidedAnswers['kinds'] = {};
  for (const [kind, choices] of Object.entries(a.kinds)) {
    const at = kind.startsWith('autre:') ? Number(kind.slice(6)) : -1;
    if (at === removed) continue;
    kinds[at > removed ? `autre:${at - 1}` : kind] = choices;
  }
  return cleaned({ ...a, otherNames, kinds });
}

export function withStages(a: GuidedAnswers, kind: KindId, stages: StagePlan): GuidedAnswers {
  return cleaned({ ...a, kinds: { ...a.kinds, [kind]: { ...a.kinds[kind], stages } } });
}

export function withInfo(a: GuidedAnswers, kind: KindId, info: StandardInfo, on: boolean): GuidedAnswers {
  const current = a.kinds[kind]?.infos ?? defaultInfos(kind);
  const infos = offeredInfos(kind).filter((i) => (i === info ? on : current.includes(i)));
  const next = { ...a, kinds: { ...a.kinds, [kind]: { ...a.kinds[kind], infos } } };
  // Sans information de date, le calendrier et le planning sont grisés à la page 6 : ils ne restent pas dans les réponses.
  const avail = viewAvailability(next);
  return { ...next, views: next.views.filter((v) => avail[v].available) };
}

export function withView(a: GuidedAnswers, view: GuidedView, on: boolean): GuidedAnswers {
  const order: GuidedView[] = ['list', 'kanban', 'timeline', 'calendar'];
  const views = order.filter((v) => (v === view ? on : a.views.includes(v)));
  return { ...a, views };
}

/* ------------------------------------------------------------------------------------------------------ Création */

/** Les appels que la création utilise ; l'écran les branche sur l'API, l'essai sur un faux client. */
export interface GuidedApi {
  validate(definition: MethodDefinition): Promise<Issue[]>;
  /** Clés de toutes les méthodes de l'espace, brouillons compris, et de celles que ne portent plus que des brouillons archivés (pour calculer une clé libre). */
  listKeys(): Promise<string[]>;
  /** Un seul appel (SM-11, ARB-I-06 (4)) : brouillon et définition initiale dans la même transaction ; en cas d'échec, rien n'est écrit. */
  createDraft(params: { key: string; version: string; name: string; definition: MethodDefinition; appliesTo?: string }): Promise<{ key: string; version: string }>;
}

export class GuidedCreateError extends Error {}

export const isConflict = (e: unknown): boolean => (e as { code?: string } | null)?.code === 'CONFLICT';
export const reasonOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/**
 * Crée le brouillon de l'assistant : contrôle des réponses, contrôle de la définition par `methods.validate` (la même règle
 * que l'éditeur), puis `createDraft` avec une clé et une version calculées ici (jamais dérivées de la base locale) ET la
 * définition, en un seul appel. Clé déjà prise à l'origine : une seule nouvelle tentative sur la liste relue. Échec : rien n'est
 * écrit (ni brouillon, ni archive), une phrase claire est levée ; les réponses restent à l'écran de l'appelant.
 */
export async function createGuidedMethod(
  api: GuidedApi,
  answers: GuidedAnswers,
  keyOf: (name: string, takenKeys: readonly string[]) => string,
  /** V-12 : « À quels projets s'applique-t-elle ? », écrit à la première page avant « Préciser davantage » ; gardé avec le brouillon. */
  appliesTo = '',
): Promise<{ key: string; version: string }> {
  const invalid = validateAnswers(answers)[0];
  if (invalid) throw new GuidedCreateError(invalid.message);
  const built = buildGuidedDraft(answers);
  const issues = await api.validate(built);
  if (issues.length > 0) throw new GuidedCreateError(`Votre méthode ne passe pas le contrôle : ${issues.map((i) => i.message).join(' ')}`);

  const version = PROVISIONAL_METHOD_VERSION;
  const name = answers.name.trim();
  const applies = appliesTo.trim();
  const make = (key: string) => api.createDraft({ key, version, name, definition: { ...built, key, version }, ...(applies !== '' ? { appliesTo: applies } : {}) });
  let key = keyOf(name, await api.listKeys());
  try {
    await make(key);
  } catch (first) {
    if (!isConflict(first)) throw new GuidedCreateError(`Votre méthode n’a pas pu être créée : ${reasonOf(first)}. Vos réponses sont gardées : vous pouvez réessayer.`);
    key = keyOf(name, await api.listKeys());
    try {
      await make(key);
    } catch (second) {
      if (isConflict(second)) throw new GuidedCreateError('Une méthode du même nom existe déjà : choisissez un autre nom pour votre méthode.');
      throw new GuidedCreateError(`Votre méthode n’a pas pu être créée : ${reasonOf(second)}. Vos réponses sont gardées : vous pouvez réessayer.`);
    }
  }
  return { key, version };
}

/** Phrase d'aide de la page des informations, au singulier : « chaque action », « chaque décision »… */
export function eachLabel(a: GuidedAnswers, kind: KindId): string {
  return kind.startsWith('autre:') ? `« ${kindLabel(a, kind)} »` : kindLabel(a, kind).toLowerCase();
}

/** Pluriel en minuscules : « vos actions » ; le nom donné à « autre chose » est repris tel quel, entre guillemets. */
export function pluralLower(a: GuidedAnswers, kind: KindId): string {
  return kind.startsWith('autre:') ? `« ${kindPluralLabel(a, kind)} »` : kindPluralLabel(a, kind).toLowerCase();
}
