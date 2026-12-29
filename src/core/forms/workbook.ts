/**
 * Formulaire en classeur Excel (D-703) : ce que contient chaque ligne, et la lecture des réponses. Fonctions pures, communes à l'écriture et à la
 * relecture. Une ligne par question ; une question à plusieurs choix a une ligne par choix, où l'on répond « Oui ».
 *
 * Colonne A, masquée : la marque du formulaire (`A1`), puis la clé de chaque ligne. Colonne B : l'intitulé. Colonne C : la réponse.
 */
import { parseDate, parseNumber } from '../domain/values';
import { conditionText } from '../surveys/conditions';
import type { SurveyQuestion } from '../surveys/model';

export const WORKBOOK_MARK = 'project-os/formulaire:1:';
export const NAME_ROW = '@nom';
export const YES = 'Oui';
export const NO = 'Non';

export type AnswerKind = 'text' | 'longtext' | 'number' | 'date' | 'list' | 'none';
export interface SheetRow {
  /** Clé de la ligne (colonne A). Clé de question, ou `question/option` pour un choix parmi plusieurs. */
  id: string;
  label: string;
  required: boolean;
  help: string;
  kind: AnswerKind;
  /** Choix à dérouler (`list`). */
  choices: string[];
  min?: number;
  max?: number;
  /** Nombre entier seulement (note). */
  whole?: true;
  /** Choix d'une question à plusieurs réponses : écrit en retrait. */
  sub?: true;
  /** Question posée selon une autre réponse : « si « Titre » : Oui ». Un classeur la montre toujours, l'aide dit quand la remplir. */
  when?: string;
}

const optionRow = (question: string, option: string): string => `${question}/${option}`;

/** Deux libellés écrits pareil, à la casse et aux espaces près. */
const sameText = (text: string): string => text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
/** Clé qu'aucun choix ne porte : le contrôle commun la refuse. */
const UNKNOWN_CHOICE = '?';

/** Libellés des choix, tous différents : un classeur ne rend que le libellé choisi. */
export function choiceLabels(options: readonly { key: string; label: string }[]): string[] {
  const seen = new Set<string>();
  return options.map(({ label }) => {
    let text = label;
    for (let n = 2; seen.has(sameText(text)); n++) text = `${label} (${n})`;
    seen.add(sameText(text));
    return text;
  });
}

function questionRows(q: SurveyQuestion): SheetRow[] {
  const f = q.field;
  const row: SheetRow = { id: f.key, label: f.label, required: f.required === true, help: f.description ?? '', kind: 'text', choices: [] };
  switch (f.type) {
    case 'text':
    case 'longtext':
      return [{ ...row, kind: f.type, ...(f.max === undefined ? {} : { max: f.max }) }];
    case 'date':
      return [{ ...row, kind: 'date' }];
    case 'number':
      return [{ ...row, kind: 'number', ...(f.min === undefined ? {} : { min: f.min }), ...(f.max === undefined ? {} : { max: f.max }), ...(q.display === 'scale' ? { whole: true as const } : {}) }];
    case 'boolean':
      return [{ ...row, kind: 'list', choices: [YES, NO] }];
    case 'enum':
      return [{ ...row, kind: 'list', choices: choiceLabels(f.options ?? []) }];
    case 'multienum': {
      const labels = choiceLabels(f.options ?? []);
      return [
        { ...row, kind: 'none' },
        ...(f.options ?? []).map((o, i): SheetRow => ({ id: optionRow(f.key, o.key), label: labels[i]!, required: false, help: '', kind: 'list', choices: [YES], sub: true })),
      ];
    }
  }
}

export const sheetRows = (questions: readonly SurveyQuestion[]): SheetRow[] => [
  { id: NAME_ROW, label: 'Votre nom', required: true, help: 'Prénom et nom, pour savoir qui répond.', kind: 'text', choices: [], max: 200 },
  ...questions.flatMap((q) => {
    const when = conditionText(questions, q);
    return questionRows(q).map((row) => (when === null || row.sub ? row : { ...row, when }));
  }),
];

/**
 * Réponses d'après les cellules lues (clé de ligne → texte de la cellule). Une valeur qui ne se lit pas reste telle quelle : le contrôle commun
 * (`checkAnswers`) la refuse et dit à quelle question, sans la recopier.
 */
export function answersFromCells(questions: readonly SurveyQuestion[], cells: ReadonlyMap<string, string>): Record<string, unknown> {
  const answers: Record<string, unknown> = {};
  for (const { field: f } of questions) {
    if (f.type === 'multienum') {
      const chosen = (f.options ?? []).flatMap((o) => {
        const text = cells.get(optionRow(f.key, o.key)) ?? '';
        return text.trim() === '' || isNo(text) ? [] : [isYes(text) ? o.key : UNKNOWN_CHOICE];
      });
      if (chosen.length) answers[f.key] = chosen;
      continue;
    }
    const text = (cells.get(f.key) ?? '').trim();
    if (text === '') continue;
    if (f.type === 'text' || f.type === 'longtext') answers[f.key] = text;
    else if (f.type === 'date') answers[f.key] = valueOr(parseDate(text), text);
    else if (f.type === 'number') answers[f.key] = valueOr(parseNumber(text), text);
    else if (f.type === 'boolean') answers[f.key] = isYes(text) ? true : isNo(text) ? false : text;
    else {
      const at = choiceLabels(f.options ?? []).findIndex((l) => sameText(l) === sameText(text));
      answers[f.key] = f.options?.[at]?.key ?? UNKNOWN_CHOICE;
    }
  }
  return answers;
}

/** Lignes remplies qu'aucune question ne connaît : la réponse a été donnée à un autre état du formulaire. */
export function unknownRows(questions: readonly SurveyQuestion[], cells: ReadonlyMap<string, string>): number {
  const known = new Set(sheetRows(questions).map((r) => r.id));
  return [...cells].filter(([id, text]) => text.trim() !== '' && !known.has(id)).length;
}

const valueOr = <T>(read: { ok: true; value: T } | { ok: false; error: string }, text: string): T | string => (read.ok ? read.value : text);
const isYes = (text: string): boolean => ['oui', 'vrai', 'x', '1'].includes(text.trim().toLowerCase());
const isNo = (text: string): boolean => ['non', 'faux', '0'].includes(text.trim().toLowerCase());
