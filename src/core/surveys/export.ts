/**
 * Sondages — tables d'export (chantier SONDAGES, D-258 ; étude § 5.2). Fonctions pures : elles rendent un en-tête et des lignes
 * de texte, écrits ensuite par les écrivains communs (`toCsv`, `odsTablePackage`) ; aucun second écrivain.
 *
 * Trois contenus : la **synthèse** (une ligne par option ou par indicateur), les **commentaires** seuls (une ligne par texte,
 * dans l'ordre rendu par la source de mélange), et les **réponses** d'un sondage nominatif (une ligne par réponse). Un sondage
 * anonyme n'a jamais de table « une ligne par personne » : rien, dans ses données, ne relie deux réponses d'un même bulletin.
 */
import type { FieldValue } from '../contracts/entities';
import { displayValue, exactValue } from '../domain/fields';
import { questionFields, type SurveyQuestion } from './model';
import type { Shuffle, SurveySummary } from './results';

export interface ExportTable {
  header: string[];
  rows: string[][];
}

const num = (n: number | null): string => (n === null ? '' : String(n).replace('.', ','));
const percent = (share: number): string => `${Math.round(share * 100)} %`;

/** Synthèse : une ligne par option, par indicateur ou par date ; une question sous le seuil : sa seule phrase. */
export function summaryTable(summary: SurveySummary): ExportTable {
  const header = ['Question', 'Indicateur', 'Valeur', 'Part'];
  const rows: string[][] = [];
  if (summary.status !== 'ok') return { header, rows: [[summary.message ?? '', '', '', '']] };
  rows.push(['Ensemble du sondage', 'Réponses reçues', num(summary.responses), '']);
  for (const q of summary.questions) {
    switch (q.kind) {
      case 'withheld':
        rows.push([q.label, q.message, '', '']);
        break;
      case 'choice':
        rows.push([q.label, 'Réponses', num(q.answered), '']);
        for (const o of q.options) rows.push([q.label, o.label, num(o.count), percent(o.share)]);
        break;
      case 'number':
        rows.push([q.label, 'Réponses', num(q.answered), '']);
        rows.push([q.label, 'Moyenne', num(q.mean), ''], [q.label, 'Médiane', num(q.median), ''], [q.label, 'Minimum', num(q.min), ''], [q.label, 'Maximum', num(q.max), '']);
        for (const d of q.distribution) rows.push([q.label, `Valeur ${num(d.value)}`, num(d.count), q.answered ? percent(d.count / q.answered) : '']);
        break;
      case 'dates':
        rows.push([q.label, 'Réponses', num(q.answered), '']);
        for (const d of q.values) rows.push([q.label, displayValue({ key: q.key, label: q.label, type: 'date' }, d.value), num(d.count), q.answered ? percent(d.count / q.answered) : '']);
        break;
      case 'texts':
        rows.push([q.label, 'Textes reçus', num(q.answered), '']);
        break;
    }
  }
  return { header, rows };
}

/** Commentaires seuls : une ligne par texte, mélangés par `shuffle` (obligatoire : jamais l'ordre d'arrivée). */
export function commentsTable(summary: SurveySummary, shuffle: Shuffle): ExportTable {
  const header = ['Question', 'Commentaire'];
  const rows: string[][] = [];
  if (summary.status !== 'ok') return { header, rows: [[summary.message ?? '', '']] };
  for (const q of summary.questions) if (q.kind === 'texts') for (const text of shuffle(q.texts)) rows.push([q.label, text]);
  return { header, rows };
}

/**
 * Réponses d'un sondage **nominatif** : une ligne par réponse, une colonne par question. `pseudonyms` : les noms sont remplacés
 * par « Personne 1 », « Personne 2 »… (vocabulaire de l'export anonymisé de l'espace), dans l'ordre des lignes.
 */
export function responsesTable(questions: readonly SurveyQuestion[], responses: readonly { respondentName: string; answers: Readonly<Record<string, FieldValue>> }[], opts: { pseudonyms?: boolean } = {}): ExportTable {
  const fields = questionFields(questions);
  return {
    header: ['Répondant', ...fields.map((f) => f.label)],
    rows: responses.map((r, i) => [opts.pseudonyms ? `Personne ${i + 1}` : r.respondentName, ...fields.map((f) => exactValue(f, r.answers[f.key]))]),
  };
}
