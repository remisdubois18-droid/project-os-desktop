/**
 * Parcours de l'assistant « Créer ma méthode » en 7 pages (SM-25, E03) : pages, « Page ‹n› sur 7 », raisons d'un bouton désactivé et
 * création du brouillon. Fonctions pures (la création reçoit son client en argument, celui de `guided-flow.ts`) : essayées par
 * `tests/unit-web/sm25-assistant-flux.test.ts` sans rendu. Les pages sont numérotées de 0 à 6 ici, de 1 à 7 à l'écran.
 *
 * Jamais de publication : le client n'offre que `validate`, `listKeys` et `createDraft` ; un seul `createDraft` écrit le brouillon et
 * sa définition dans la même transaction (SM-11, ARB-I-06 (4)), donc une erreur ne laisse aucun brouillon.
 */
import { foldText } from '../../../core/domain/text';
import { buildWizardDefinition, validateWizard, wizardSteps, type WizardAnswers, type WizardItem } from '../../../core/studio/wizard-model';
import { PROVISIONAL_METHOD_VERSION } from '../../../core/studio/guided';
import { GuidedCreateError, isConflict, reasonOf, type GuidedApi } from './guided-flow';

export const WIZARD_PAGE_COUNT = 7;

/**
 * Retire des documents attendus ou des réunions attendues (positions `gone`). Les règles de la méthode citent un élément par sa
 * position : celles qui visaient un élément retiré sont à rechoisir, les autres sont décalées (jamais une règle qui vise en
 * silence un autre élément).
 */
function removeItems(a: WizardAnswers, list: 'documents' | 'meetings', gone: ReadonlySet<number>): WizardAnswers {
  const kind = list === 'documents' ? 'deliverable' : 'meeting';
  const shift = (i: number) => i - [...gone].filter((g) => g < i).length;
  return {
    ...a,
    [list]: a[list].filter((_, i) => !gone.has(i)),
    rules: a.rules.map((r) => {
      if (!r.target.startsWith(`${kind}:`)) return r;
      const i = Number(r.target.slice(kind.length + 1));
      return gone.has(i) || !Number.isInteger(i) ? { ...r, target: '' } : { ...r, target: `${kind}:${shift(i)}` };
    }),
  };
}

export function removeItem(a: WizardAnswers, list: 'documents' | 'meetings', index: number): WizardAnswers {
  const kind = list === 'documents' ? 'deliverable' : 'meeting';
  return {
    ...a,
    [list]: a[list].filter((_, i) => i !== index),
    rules: a.rules.map((r) => (r.target.startsWith(`${kind}:`) ? { ...r, target: '' } : r)),
  };
}

/**
 * Nouveau texte des étapes (page 2) : les validations, documents et réunions déjà choisis restent rattachés à LEUR étape.
 * Les lignes inchangées sont retrouvées par leur texte (même déplacées) ; quand autant de lignes ont changé de texte qu'il y
 * en a de nouvelles (une étape que l'on renomme), elles se suivent dans l'ordre ; sinon la ligne disparue est retirée avec ce
 * qui lui était rattaché, et `stepNotice` le dit à l'écran. Les étapes ajoutées n'ont rien de rattaché.
 */
export function setStepsText(a: WizardAnswers, stepsText: string): WizardAnswers {
  const before = wizardSteps(a);
  const after = wizardSteps({ ...a, stepsText });
  const newOf = new Map<number, number>(); // ancienne position -> nouvelle position
  const takenNew = new Set<number>();
  before.forEach((s, i) => {
    const j = after.findIndex((t, k) => !takenNew.has(k) && foldText(t) === foldText(s));
    if (j >= 0) {
      newOf.set(i, j);
      takenNew.add(j);
    }
  });
  const lostOld = before.map((_, i) => i).filter((i) => !newOf.has(i));
  const freshNew = after.map((_, k) => k).filter((k) => !takenNew.has(k));
  if (lostOld.length > 0 && lostOld.length === freshNew.length) lostOld.forEach((i, n) => newOf.set(i, freshNew[n]!));

  const removed = before.map((_, i) => i).filter((i) => !newOf.has(i));
  const validations: Record<number, string> = {};
  for (const [k, label] of Object.entries(a.validations)) {
    const j = newOf.get(Number(k));
    if (j !== undefined) validations[j] = label;
  }
  const moveItems = (list: WizardItem[]) => list.map((it) => (it.step === null ? it : { ...it, step: newOf.get(it.step) ?? -1 }));
  const docs = moveItems(a.documents);
  const meets = moveItems(a.meetings);
  const goneDocs = new Set(docs.flatMap((d, i) => (d.step === -1 ? [i] : [])));
  const goneMeets = new Set(meets.flatMap((m, i) => (m.step === -1 ? [i] : [])));
  let out: WizardAnswers = { ...a, stepsText, validations, documents: docs, meetings: meets, stepNotice: '' };
  out = removeItems(out, 'documents', goneDocs);
  out = removeItems(out, 'meetings', goneMeets);

  const notices = removed.map((i) => {
    const parts: string[] = [];
    if (a.validations[i] !== undefined) parts.push('sa validation');
    const nd = a.documents.filter((d) => d.step === i).length;
    const nm = a.meetings.filter((m) => m.step === i).length;
    if (nd > 0) parts.push(nd === 1 ? '1 document attendu' : `${nd} documents attendus`);
    if (nm > 0) parts.push(nm === 1 ? '1 réunion attendue' : `${nm} réunions attendues`);
    return parts.length === 0 ? '' : `L’étape « ${before[i]} » n’est plus dans la liste : ${parts.join(', ')} ${parts.length > 1 || nd > 1 || nm > 1 ? 'ont été retirés' : 'a été retiré'} avec elle.`;
  });
  const lines = notices.filter((n) => n !== '');
  const rulesBlanked = out.rules.some((r, i) => r.target === '' && a.rules[i]?.target !== '');
  if (rulesBlanked) lines.push('Une règle de la méthode visait un élément retiré : choisissez-en un autre à la page 7.');
  return { ...out, stepNotice: lines.join(' ') };
}

export const WIZARD_PAGE_TITLES: readonly string[] = [
  'Nom de la méthode',
  'Les étapes',
  'Les validations',
  'Les documents attendus',
  'Les réunions attendues',
  'Les niveaux',
  'Les règles de la méthode',
];

/** Où chaque page lit ses problèmes (`path` de `validateWizard`). */
const PAGE_PATHS: readonly (readonly string[])[] = [['name', 'appliesTo'], ['steps'], ['validations'], ['documents'], ['meetings'], ['levels'], ['rules']];

export const pageLabel = (page: number): string => `Page ${page + 1} sur ${WIZARD_PAGE_COUNT}`;
export const nextPage = (page: number): number => Math.min(page + 1, WIZARD_PAGE_COUNT - 1);
export const previousPage = (page: number): number => Math.max(page - 1, 0);

const NO_STEP = 'Écrivez au moins une étape.';

/** Pourquoi « Suivant » est désactivé : la première raison des réponses de cette page, sinon `null`. */
export function pageProblem(a: WizardAnswers, page: number): string | null {
  const paths = PAGE_PATHS[page] ?? [];
  const mine = validateWizard(a).find((i) => paths.includes(i.path ?? ''));
  if (mine) return mine.message;
  return page === 1 && wizardSteps(a).length === 0 ? NO_STEP : null;
}

/**
 * Pourquoi « Créer et essayer ma méthode » est désactivé, sinon `null`. Le bouton est offert dès la page 2 ; il demande des réponses
 * bonnes sur toutes les pages (une erreur plus loin se corrige en y allant), et au moins une étape.
 */
export function tryProblem(a: WizardAnswers, page: number): string | null {
  if (page < 1) return 'Écrivez d’abord le nom : « Créer et essayer ma méthode » est offert dès la page 2.';
  const issues = validateWizard(a);
  const name = issues.find((i) => i.path === 'name');
  if (name) return name.message;
  if (wizardSteps(a).length === 0) return NO_STEP;
  return issues[0]?.message ?? null;
}

/**
 * Crée le brouillon : contrôle des réponses, contrôle de la définition par `methods.validate` (la même règle que l'éditeur), puis un
 * seul `createDraft` (clé et version calculées ici) avec la définition et « À quels projets ». Clé déjà prise : une seule nouvelle
 * tentative sur la liste relue. Échec : rien n'est écrit, une phrase claire est levée, les réponses restent à l'écran.
 */
export async function createWizardMethod(
  api: GuidedApi,
  answers: WizardAnswers,
  keyOf: (name: string, takenKeys: readonly string[]) => string,
): Promise<{ key: string; version: string }> {
  const invalid = tryProblem(answers, 1);
  if (invalid !== null) throw new GuidedCreateError(invalid);
  const built = buildWizardDefinition(answers);
  const issues = await api.validate(built);
  if (issues.length > 0) throw new GuidedCreateError(`Votre méthode ne passe pas le contrôle : ${issues.map((i) => i.message).join(' ')}`);

  const version = PROVISIONAL_METHOD_VERSION;
  const name = answers.name.trim();
  const appliesTo = answers.appliesTo.trim();
  const make = (key: string) => api.createDraft({ key, version, name, definition: { ...built, key, version }, ...(appliesTo !== '' ? { appliesTo } : {}) });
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
