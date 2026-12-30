/**
 * Question posée selon la réponse à une autre (D-970), pour les sondages et les formulaires. Fonctions pures.
 *
 * `askIf` cite une question **placée avant**, dont la réponse se choisit : un choix, plusieurs choix, oui ou non, note. La question est posée si
 * l'une des réponses citées est donnée. Une question qui n'est pas posée ne compte pas : ni obligatoire, ni gardée, et celles qui dépendent
 * d'elle ne sont pas posées non plus. L'ordre suffit donc à interdire toute boucle.
 */
import { z } from 'zod';
import { keySchema } from '../contracts/method';
import type { SurveyQuestion } from './model';

/** Écart maximal d'une échelle de note (0 à 10). */
export const SURVEY_SCALE_MAX_SPAN = 10;

export const SurveyConditionSchema = z.strictObject({
  /** Question dont dépend celle-ci. */
  key: keySchema,
  /** Réponses qui la font poser, écrites comme dans `conditionChoices`. */
  in: z.array(z.string().min(1).max(200)).max(100),
});
export type SurveyCondition = z.infer<typeof SurveyConditionSchema>;

const YES_NO = [{ key: 'oui', label: 'Oui' }, { key: 'non', label: 'Non' }] as const;

/** Réponses entre lesquelles on choisit ; `null` : cette sorte de question n'en fait pas poser une autre. */
export function conditionChoices(q: SurveyQuestion): { key: string; label: string }[] | null {
  const { type, options, min, max } = q.field;
  if (type === 'enum' || type === 'multienum') return (options ?? []).map((o) => ({ key: o.key, label: o.label }));
  if (type === 'boolean') return [...YES_NO];
  if (q.display !== 'scale' || !Number.isInteger(min) || !Number.isInteger(max) || max! <= min! || max! - min! > SURVEY_SCALE_MAX_SPAN) return null;
  return Array.from({ length: max! - min! + 1 }, (_, i) => ({ key: String(min! + i), label: String(min! + i) }));
}

/** Une réponse, écrite comme dans `conditionChoices`. */
function chosenKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'boolean') return [value ? 'oui' : 'non'];
  return typeof value === 'string' || typeof value === 'number' ? [String(value)] : [];
}

/** Questions posées d'après les réponses données, dans leur ordre. */
export function askedQuestions(questions: readonly SurveyQuestion[], answers: Readonly<Record<string, unknown>>): SurveyQuestion[] {
  const asked = new Set<string>();
  return questions.filter(({ field, askIf }) => {
    if (askIf && !(asked.has(askIf.key) && Object.hasOwn(answers, askIf.key) && chosenKeys(answers[askIf.key]).some((k) => askIf.in.includes(k)))) return false;
    asked.add(field.key);
    return true;
  });
}

/** « si « Titre » : Oui ou Non » ; `null` : la question est toujours posée. */
export function conditionText(questions: readonly SurveyQuestion[], q: SurveyQuestion): string | null {
  if (!q.askIf) return null;
  const parent = questions.find((x) => x.field.key === q.askIf!.key);
  const labels = (parent && conditionChoices(parent) ? conditionChoices(parent)! : []).filter((c) => q.askIf!.in.includes(c.key)).map((c) => c.label);
  return `si « ${parent?.field.label ?? 'question retirée'} » : ${labels.join(' ou ') || 'réponse à choisir'}`;
}

/** Ce qui empêche la condition d'une question de servir, en mots ; `null` : elle est bonne. */
export function conditionProblem(questions: readonly SurveyQuestion[], index: number): string | null {
  const { askIf } = questions[index]!;
  if (!askIf) return null;
  const at = questions.findIndex((x) => x.field.key === askIf.key);
  if (at < 0) return 'elle dépend d’une question qui n’existe plus. Choisissez quand la poser.';
  const parent = questions[at]!;
  if (at >= index) return `elle dépend de « ${parent.field.label} », placée après elle. Remettez cette question avant, ou choisissez quand la poser.`;
  const choices = conditionChoices(parent);
  if (!choices) return `elle dépend de « ${parent.field.label} », qui n’a plus de réponse à choisir dans une liste. Choisissez quand la poser.`;
  return choices.some((c) => askIf.in.includes(c.key)) ? null : `choisissez la réponse à « ${parent.field.label} » qui la fait poser.`;
}

/**
 * Un sondage anonyme pose toutes ses questions à tout le monde. Sinon, une réponse dirait à elle seule ce que la même personne a répondu à une
 * autre question, alors que ses réponses ne doivent pas pouvoir être reliées. `null` : rien à revoir.
 */
export function anonymousConditionProblem(questions: readonly SurveyQuestion[]): string | null {
  const q = questions.find((x) => x.askIf);
  return q ? `« ${q.field.label} » : un sondage anonyme pose toutes ses questions à chacun, sinon une réponse en révélerait une autre. Réglez « Poser cette question » sur « Toujours », ou choisissez le mode « Nominatif ».` : null;
}

/** Question dont la réponse manque ou est refusée, et dont dépend `q`, de près ou de loin : on ne sait pas si `q` était à remplir. */
export function unclearParent(questions: readonly SurveyQuestion[], q: SurveyQuestion, refused: ReadonlySet<string>): SurveyQuestion | null {
  const parent = q.askIf && questions.find((x) => x.field.key === q.askIf!.key);
  if (!parent) return null;
  return refused.has(parent.field.key) ? parent : unclearParent(questions, parent, refused);
}

/** Condition sans réponse disparue ni citée deux fois. */
export function tidyCondition(questions: readonly SurveyQuestion[], q: SurveyQuestion): SurveyQuestion {
  const parent = q.askIf && questions.find((x) => x.field.key === q.askIf!.key);
  const choices = parent && conditionChoices(parent);
  return choices ? { ...q, askIf: { key: q.askIf!.key, in: choices.map((c) => c.key).filter((k) => q.askIf!.in.includes(k)) } } : q;
}

/**
 * Remplace la question `index`. Une option retirée quitte les conditions qui la citaient : sa clé pourrait revenir sous un autre libellé. Une autre
 * sorte de réponse les vide, et l'enregistrement demande de choisir de nouveau.
 */
export function replaceQuestion(questions: readonly SurveyQuestion[], index: number, next: SurveyQuestion): SurveyQuestion[] {
  const before = questions[index]!;
  const sameKind = before.field.type === next.field.type && before.display === next.display;
  const left = new Set((next.field.options ?? []).map((o) => o.key));
  const gone = new Set((before.field.options ?? []).map((o) => o.key).filter((k) => !left.has(k)));
  return questions.map((q, i) => {
    if (i === index) return next;
    if (q.askIf?.key !== before.field.key || (sameKind && gone.size === 0)) return q;
    return { ...q, askIf: { ...q.askIf, in: sameKind ? q.askIf.in.filter((k) => !gone.has(k)) : [] } };
  });
}
