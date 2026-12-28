/**
 * Documents et réunions attendus que le projet crée d'office (D-767, D-768) : fonctions pures. Le réglage `autoCreate` est porté par chaque document
 * et chaque réunion de la méthode ; absent, une personne les crée à la main. Les obligations viennent de `obligations.ts`, jamais recalculées ici.
 */
import type { FieldValues } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import type { AutoMoment, Deliverable, ExpectedMeeting } from '../contracts/method-v2';
import { decideCreation } from './item-decisions';
import { findType, findWorkflow, typesWithTrait } from './method-model';
import type { MethodModel } from './method-reader';
import { deliverableObligations, meetingObligations, type Checkpoint, type RuleResolution } from './obligations';
import { plural } from './text';

/** Jours de travail proposés au départ, dans le Studio. */
export const AUTO_MEETING_DAYS = 5;

export interface AutoElement {
  kind: 'deliverable' | 'meeting';
  id: string;
  label: string;
  /** Sorte d'élément à créer ; `null` : la méthode n'a pas de sorte « réunion ». */
  typeKey: string | null;
  /** Réunion : jours de travail entre la création et la date proposée. */
  after?: number;
  meetingType?: string | undefined;
}

/**
 * Ce que le projet doit avoir d'office à cet instant : ce qui s'applique à l'étape en cours et, dans la dernière étape (`closing`), à la fin du
 * projet. `required` : seulement tant que l'élément est obligatoire. Devenu nécessaire après son étape, un élément est contrôlé plus loin
 * (`rule.late`) : il est attendu là où il est contrôlé.
 */
export function autoElements(model: MethodModel, rules: RuleResolution | undefined, at: { current: string | null; closing: boolean }): AutoElement[] {
  const now = (own: string | null, when: AutoMoment | undefined, o: { required: boolean; checkpoint: Checkpoint; rule?: { late: boolean } }) => {
    const phase = o.rule?.late ? (o.checkpoint.kind === 'closure' ? null : o.checkpoint.phaseKey) : own;
    return when !== undefined && (when === 'start' || o.required) && (phase === null ? at.closing : phase === at.current);
  };
  const meetingType = typesWithTrait(model.definition, 'meeting')[0]?.key ?? null;
  return [
    ...deliverableObligations(model, rules).flatMap((o): AutoElement[] => {
      const d = o.deliverable;
      return now(d.phase, d.autoCreate?.when, o) ? [{ kind: 'deliverable', id: d.id, label: d.label, typeKey: d.typeKey }] : [];
    }),
    ...meetingObligations(model, rules).flatMap((o): AutoElement[] => {
      const m = o.meeting;
      return m.autoCreate && now(m.phase, m.autoCreate.when, o) ? [{ kind: 'meeting', id: m.id, label: m.label, typeKey: meetingType, after: m.autoCreate.after, meetingType: m.meetingType }] : [];
    }),
  ];
}

/** La méthode crée-t-elle au moins un élément d'office ? Lu sur la définition gardée, sans l'interpréter. */
export const createsExpected = (def: Pick<MethodDefinition, 'deliverables' | 'expectedMeetings'>): boolean => [...(def.deliverables ?? []), ...(def.expectedMeetings ?? [])].some((e) => e.autoCreate !== undefined);

/** Champs remplis à la création d'office : la date proposée, pour une réunion dont la sorte en a une. */
export function autoFields(def: MethodDefinition, typeKey: string, date: string | null): FieldValues {
  const type = findType(def, typeKey);
  const key = type?.traits.includes('meeting') ? type.roles?.date : undefined;
  return key && date ? { [key]: date } : {};
}

/**
 * Pourquoi cette sorte d'élément ne peut pas se créer sans personne pour répondre ; `null` : elle le peut. Une sorte absente est dite ailleurs.
 * Sans `real` (contrôle de la méthode), un titre et une date d'exemple.
 */
export function autoCreateProblem(def: MethodDefinition, typeKey: string, real: { title: string; date: string | null } = { title: 'Titre', date: '2026-01-05' }): string | null {
  const type = findType(def, typeKey);
  if (!type) return null;
  const fields = autoFields(def, typeKey, real.date);
  return decideCreation({ type, workflow: findWorkflow(def, type.key), title: real.title, fields, references: () => [], phaseIssues: [] }).issues[0]?.message ?? null;
}

/** Choix du Studio, par sorte et par étape (`null` : fin du projet). */
export function autoMomentLabel(when: AutoMoment | null, kind: AutoElement['kind'], phase: string | null): string {
  if (when === null) return 'À la main';
  if (when === 'start') return phase === null ? 'D’office, au début de la dernière étape' : 'D’office, au début de l’étape';
  return kind === 'meeting' ? 'D’office, quand elle devient obligatoire' : 'D’office, quand il devient obligatoire';
}

/** Le réglage en toutes lettres (comparaison de versions, fiche à imprimer). */
export function autoCreateText(e: Pick<Deliverable, 'autoCreate' | 'phase'> | Pick<ExpectedMeeting, 'autoCreate' | 'phase'>, kind: AutoElement['kind']): string {
  const auto = e.autoCreate;
  const text = autoMomentLabel(auto?.when ?? null, kind, e.phase);
  if (!auto || !('after' in auto)) return text;
  return `${text}, date proposée ${auto.after === 0 ? 'le jour même' : `${plural(auto.after, 'jour de travail', 'jours de travail')} après`}`;
}
