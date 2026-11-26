/**
 * Sondages — texte de la synthèse d'un sondage pour le compte rendu d'une réunion (chantier SONDAGES-REUNIONS, D-263).
 * Fonction pure : aucune lecture, aucune horloge (les dates sont données), aucun aléa.
 *
 * - Les chiffres viennent des lignes de `summaryTable` (CH-12 : aucun second formatage) ; le nombre de réponses est toujours écrit.
 * - **Sondage anonyme** : l'entrée est la **seule synthèse figée à la clôture** — elle n'a ni réponses ni noms (union
 *   discriminée par le mode ; une entrée fabriquée qui en porterait est refusée). Les textes sortent de `commentsTable`, tels
 *   qu'écrits, sans nom, dans l'ordre de la synthèse (déjà mélangé à la clôture : il n'est pas refait) ; sous le seuil, pour le
 *   sondage ou pour une question, la phrase du noyau seule.
 * - **Sondage nominatif** (réponse du propriétaire : « Tels quels, nom si nominatif ») : chaque texte tel qu'écrit, avec le nom
 *   de son auteur, tiré de `responsesTable` ; notes et choix restent des effectifs, jamais un nom. Aucun seuil : les résultats
 *   réels sont montrés, avec le nombre de réponses (« le compte rendu montre la réalité »).
 * - Les options les plus choisies sont dites « les plus choisies », toutes nommées à égalité : le texte ne dit jamais qu'une
 *   option est retenue (aucune décision n'est tirée d'un sondage).
 */
import type { FieldValue } from '../contracts/entities';
import { formatDateFr } from '../domain/dates';
import { commentsTable, responsesTable, summaryTable } from './export';
import { SURVEY_MODE_LABELS, type SurveyQuestion } from './model';
import type { QuestionSummary, SurveySummary } from './results';

interface SurveyMinutesHead {
  title: string;
  /** Jour de la clôture (AAAA-MM-JJ), `null` si le sondage n'est pas clos. */
  closedOn: string | null;
  /** Jour de l'ajout au compte rendu (AAAA-MM-JJ) : le texte est une photo à cette date. */
  asOf: string;
  summary: SurveySummary;
}

export interface NamedMinutesResponse {
  respondentName: string;
  answers: Readonly<Record<string, FieldValue>>;
}

export type SurveyMinutesInput =
  | (SurveyMinutesHead & { mode: 'anonymous'; questions?: never; responses?: never })
  | (SurveyMinutesHead & { mode: 'named'; questions: readonly SurveyQuestion[]; responses: readonly NamedMinutesResponse[] });

const identity = <T,>(list: readonly T[]): T[] => [...list];

/** Lignes d'une table de synthèse (hors colonne « Question ») : « Indicateur : valeur (part) » ; une phrase seule reste seule. */
function figureLines(rows: readonly string[][]): string[] {
  return rows.map(([, indicator = '', value = '', share = '']) => (value === '' && share === '' ? indicator : `- ${indicator} : ${value}${share ? ` (${share})` : ''}`));
}

function topLine(q: QuestionSummary): string[] {
  if (q.kind !== 'choice' || q.top.length === 0) return [];
  const labels = q.options.filter((o) => q.top.includes(o.key)).map((o) => o.label);
  return [labels.length === 1 ? `- Option la plus choisie : ${labels[0]}` : `- Options les plus choisies, à égalité : ${labels.join(', ')}`];
}

export function surveyMinutesText(input: SurveyMinutesInput): string {
  const forged = input as { responses?: unknown; questions?: unknown };
  if (input.mode === 'anonymous' && (forged.responses !== undefined || forged.questions !== undefined)) {
    throw new Error('Un sondage anonyme n’entre dans un compte rendu que par sa synthèse : aucune réponse, aucun nom.');
  }
  const { summary } = input;
  const name = `Sondage « ${input.title} » (${SURVEY_MODE_LABELS[input.mode].toLowerCase()})`;
  // Sous le seuil ou avant la clôture : la phrase du noyau seule, sans date ni nombre.
  if (summary.status !== 'ok') return `${name}\n${summaryTable(summary).rows[0]![0]}`;

  const closed = input.closedOn ? `clos le ${formatDateFr(input.closedOn)}` : 'non clos';
  const [overall = []] = summaryTable({ ...summary, questions: [] }).rows;
  const head = [`${name}, ${closed}. État au ${formatDateFr(input.asOf)}.`, `${overall[1]} : ${overall[2]}`].join('\n');

  // Nominatif seulement : « Répondant », puis une colonne par question, dans l'ordre des questions.
  const named = input.mode === 'named' ? responsesTable(input.questions, input.responses) : null;
  const blocks = summary.questions.map((q, index) => {
    const one: SurveySummary = { ...summary, questions: [q] };
    const lines = [q.label, ...figureLines(summaryTable(one).rows.slice(1)), ...topLine(q)];
    if (q.kind === 'texts') {
      if (named && input.mode === 'named') {
        // La synthèse suit l'ordre des questions ; la clé est revérifiée (deux questions peuvent porter le même libellé).
        const at = (input.questions[index]?.field.key === q.key ? index : input.questions.findIndex((x) => x.field.key === q.key)) + 1;
        if (at > 0) for (const row of named.rows) if (row[at]) lines.push(`- ${row[0]} : ${row[at]}`);
      } else {
        for (const [, text] of commentsTable(one, identity).rows) lines.push(`- ${text}`);
      }
    }
    return lines.join('\n');
  });
  return [head, ...blocks].join('\n\n');
}
