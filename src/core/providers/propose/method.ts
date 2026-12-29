/**
 * Méthode proposée par l'IA (D-721) : des réponses pour l'assistant « Créer ma méthode » en sept pages, que la personne relit et corrige avant
 * qu'un brouillon existe. Aucune règle de blocage n'est proposée : elle reste à la main de la personne.
 */
import { METHOD_APPLIES_TO_MAX } from '../../contracts/api/core';
import { foldText, plural } from '../../domain/text';
import { emptyWizardAnswers, validateWizard, WIZARD_FOLLOWS, type WizardAnswers, type WizardFollow, type WizardItem } from '../../studio/wizard-model';
import { isJson, listOf, plain, PROPOSE_SYSTEM_COMMON, proposeText, replyObject, said, sizeFor, textsOf } from './common';

const LABEL_MAX = 120;
export const METHOD_STEPS_MAX = 30;
const PER_STEP = 10;
/** Documents ou réunions de toute la méthode : une méthode en accepte 200, il reste de la place pour la main. */
const ITEMS_MAX = 150;
const LEVELS_MAX = 10;

const FOLLOWS: ReadonlyMap<string, WizardFollow> = new Map([['risques', 'risque'], ['decisions', 'decision'], ['reunions', 'reunion'], ['documents', 'document'], ['budget', 'budget'], ...WIZARD_FOLLOWS.map((f) => [f.key, f.key] as [string, WizardFollow])]);

const METHOD_SYSTEM =
  'Tu prépares une méthode de projet pour l’application Project OS : les étapes que suivront plusieurs projets du même genre. ' +
  PROPOSE_SYSTEM_COMMON +
  'Forme attendue : {"nom": "…", "pour": "à quels projets elle s’applique", "suivi": ["risques", "decisions", "reunions", "documents", "budget"], "etapes": [{"nom": "…", "validation": "nom du point de validation, ou null", "documents": [{"nom": "…", "obligatoire": true}], "reunions": [{"nom": "…", "obligatoire": false}]}], "niveaux": ["Faible", "Fort"]}. ' +
  '« suivi » ne garde que ce qui sert. « niveaux » donne des niveaux de criticité, du plus bas au plus haut, ou une liste vide. ' +
  'Reste sobre : peu d’étapes, peu de documents, une validation seulement là où quelqu’un doit décider.';

export function buildMethodRequest(p: { need: string; token: string; maxTokens: number }): { system: string; text: string } {
  return { system: METHOD_SYSTEM, text: proposeText([`Propose ${sizeFor(p.maxTokens, 6, 10, 12)} étapes au plus.`], p.need, p.token) };
}

export interface ProposedMethod {
  answers: WizardAnswers;
  warnings: string[];
}

/** `null` : la réponse ne porte aucune étape lisible. */
export function readMethodReply(raw: string): ProposedMethod | null {
  const reply = replyObject(raw);
  if (!reply) return null;
  const warnings: string[] = [];
  const steps: string[] = [];
  const seen = new Set<string>();
  const answers = emptyWizardAnswers();
  const list = listOf(reply['etapes'], METHOD_STEPS_MAX);
  let left = 0;
  const items = (value: unknown, step: number, before: number): WizardItem[] => {
    const all = Array.isArray(value) ? value : [];
    // L'assistant refuse deux fois le même nom dans une étape (D-877) : le premier est gardé.
    const names = new Set<string>();
    const kept = all.slice(0, Math.min(PER_STEP, ITEMS_MAX - before)).flatMap((v): WizardItem[] => {
      const label = said(isJson(v) ? v['nom'] : v, LABEL_MAX);
      if (names.has(foldText(label))) return [];
      names.add(foldText(label));
      return label ? [{ label, step, required: isJson(v) && v['obligatoire'] === true }] : [];
    });
    left += all.length - kept.length;
    return kept;
  };
  for (const row of list.rows) {
    const label = said(row['nom'], LABEL_MAX);
    if (!label || seen.has(plain(label))) {
      left += 1;
      continue;
    }
    seen.add(plain(label));
    const step = steps.push(label) - 1;
    const point = said(row['validation'], LABEL_MAX);
    if (point) answers.validations[step] = point;
    answers.documents.push(...items(row['documents'], step, answers.documents.length));
    answers.meetings.push(...items(row['reunions'], step, answers.meetings.length));
  }
  if (steps.length === 0) return null;
  answers.name = said(reply['nom'], LABEL_MAX);
  answers.appliesTo = said(reply['pour'], METHOD_APPLIES_TO_MAX);
  answers.stepsText = steps.join('\n');
  if (Array.isArray(reply['suivi'])) {
    const wanted = new Set(textsOf(reply['suivi'], 20, 40).flatMap((t) => FOLLOWS.get(plain(t)) ?? []));
    answers.follows = WIZARD_FOLLOWS.map((f) => f.key).filter((k) => wanted.has(k));
  }
  const levels = [...new Map(textsOf(Array.isArray(reply['niveaux']) ? reply['niveaux'] : [], LEVELS_MAX, LABEL_MAX).map((l) => [plain(l), l])).values()];
  if (levels.length >= 2) answers.levelsText = levels.join('\n');
  if (list.over > 0) warnings.push(`${plural(list.over, 'étape de trop n’est pas reprise', 'étapes de trop ne sont pas reprises')} : une méthode proposée en a ${METHOD_STEPS_MAX} au plus.`);
  if (left > 0) warnings.push(`${plural(left, 'ligne illisible, en double ou de trop n’est pas reprise', 'lignes illisibles, en double ou de trop ne sont pas reprises')}.`);
  // Un nom manquant se complète à la première page ; tout autre défaut est une erreur de ce lecteur.
  return validateWizard(answers).every((i) => i.path === 'name') ? { answers, warnings } : null;
}
