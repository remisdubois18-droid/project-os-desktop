/**
 * Saisie d'un brouillon de sondage (relecture des réunions, G-reunions-2 et G-reunions-8). La saisie garde la version
 * enregistrée d'où elle part (`base`) : on enregistre et on ouvre ce qui est à l'écran, à la révision de cette version. Une autre
 * version qui arrive prend sa place si rien n'est tapé ; sinon la saisie reste, et la personne choisit.
 */
import { useRef, useState } from 'react';
import { typingSource } from '../../components/undo/typing-source';
import { emptyHistory, trackChange, trackStep, type History, type UndoStep } from '../../components/undo/undo-history';
import { surveyDefinition, type Survey, type SurveyDefinition } from '../../../core/contracts/api/surveys';
import { ApiError } from '../../api/client';
import type { DraftCopy } from '../../components/draft-copy';

export interface SurveyDraft {
  /** Version enregistrée d'où part la saisie. */
  base: Survey;
  values: SurveyDefinition;
  /** Ce que « Annuler » et « Rétablir » rendent (D-1109). */
  history: History<SurveyDefinition>;
  /** Dernière lecture déjà prise en compte ; `null` : la prochaine compte. */
  seen: Survey | null;
  /** Enregistrement en route : la version qui arrive est sans doute la nôtre, rien n'est demandé avant sa réponse. */
  saving: boolean;
}

const same = (a: SurveyDefinition, b: SurveyDefinition): boolean => JSON.stringify(a) === JSON.stringify(b);

export const startDraft = (survey: Survey): SurveyDraft => ({ base: survey, values: surveyDefinition(survey), history: emptyHistory(), seen: survey, saving: false });

export const draftDirty = (d: SurveyDraft): boolean => !same(d.values, surveyDefinition(d.base));

/** Saisie après une nouvelle lecture du sondage. Rendue telle quelle si une autre version attend le choix de la personne. */
export function followSurvey(d: SurveyDraft, survey: Survey): SurveyDraft {
  if (survey === d.seen || d.saving) return d;
  const arrived = surveyDefinition(survey);
  // Une version venue d'ailleurs vide la pile : « Annuler » effacerait le travail d'une autre personne.
  if (!draftDirty(d)) return same(arrived, d.values) ? { ...d, base: survey, seen: survey } : startDraft(survey);
  // La révision est un compteur, pas une version : le contenu seul dit s'il y a un choix à faire.
  return same(arrived, surveyDefinition(d.base)) || same(arrived, d.values) ? { ...d, base: survey, seen: survey } : d;
}

/** La saisie gardée remplacera `other`. Les états d'avant partent : « Annuler » remettrait une version que personne n'a choisi de garder. */
export const keptOver = (d: SurveyDraft, other: Survey): SurveyDraft => ({ ...d, base: other, seen: other, history: emptyHistory() });

/** Brouillon gardé avant un arrêt (D-1401) : le sondage tel qu'il était écrit, ou le refus de le reprendre. */
export function keptSurvey(copy: DraftCopy): SurveyDefinition {
  try {
    const kept = JSON.parse(copy.content) as Partial<SurveyDefinition> | null;
    if (Array.isArray(kept?.questionnaire?.questions) && kept.mode) return kept as SurveyDefinition;
  } catch {
    /* Dit plus bas. */
  }
  throw new ApiError('VALIDATION', 'Ce brouillon est abîmé. Le sondage enregistré n’a pas changé.');
}

/** Ce que l'autre version change, en mots (« titre, questions »). */
export function changedParts(base: Survey, other: Survey): string[] {
  const parts = (s: Survey): [string, unknown][] => [
    ['titre', s.title],
    ['consigne', s.intro],
    ['information sur l’usage des réponses', s.info],
    ['mode', s.mode],
    ['seuil d’anonymat', s.threshold],
    ['questions', [s.questions, s.layout]],
  ];
  const before = parts(base);
  return parts(other).flatMap(([name, value], i) => (JSON.stringify(value) === JSON.stringify(before[i]![1]) ? [] : [name]));
}

export function useSurveyDraft(survey: Survey) {
  const [stored, setStored] = useState<SurveyDraft>(() => startDraft(survey));
  const latest = useRef(survey);
  latest.current = survey;
  const draft = followSurvey(stored, survey);
  const update = (change: (d: SurveyDraft) => SurveyDraft) => setStored((d) => change(followSurvey(d, latest.current)));
  return {
    base: draft.base,
    values: draft.values,
    dirty: draftDirty(draft),
    /** Autre version enregistrée pendant la saisie, tant que la personne n'a pas choisi. */
    other: draft.saving || draft.seen === survey ? null : survey,
    change: (next: (v: SurveyDefinition) => SurveyDefinition) => {
      const source = typingSource();
      const at = Date.now();
      update((d) => {
        const { now, history } = trackChange({ now: d.values, history: d.history }, next(d.values), source, at);
        return { ...d, values: now, history };
      });
    },
    history: draft.history,
    step: (step: UndoStep) =>
      update((d) => {
        const { now, history } = trackStep({ now: d.values, history: d.history }, step);
        return { ...d, values: now, history };
      }),
    /** Garder la saisie : elle remplacera l'autre version au prochain enregistrement. */
    keepMine: () => setStored((d) => keptOver(d, latest.current)),
    /** Reprendre un brouillon gardé avant un arrêt (D-1401) : il reste à enregistrer, à la place de la version qui est là. */
    resume: (values: SurveyDefinition) => setStored({ ...startDraft(latest.current), values }),
    /** Prendre la version enregistrée : la saisie est abandonnée. */
    takeSaved: () => setStored(startDraft(latest.current)),
    /** Enregistre par `send` ; ce qui est tapé pendant l'envoi reste à enregistrer. */
    save: async (send: () => Promise<Survey | null>): Promise<Survey | null> => {
      const sent = draft.values;
      update((d) => ({ ...d, saving: true }));
      const saved = await send();
      setStored((d) =>
        saved ? { ...d, base: saved, values: same(d.values, sent) ? surveyDefinition(saved) : d.values, seen: latest.current.rev > saved.rev ? null : latest.current, saving: false } : { ...d, saving: false },
      );
      return saved;
    },
  };
}
