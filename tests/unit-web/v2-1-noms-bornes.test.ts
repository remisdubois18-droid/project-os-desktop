/**
 * V2-1 : les champs de nom du Studio portent la borne que le noyau applique (120 signes). Avec `maxLength={200}`, un nom de 150 signes
 * est accepté par le champ puis rogné à 120 en silence par `deliverable-editing`, `meeting-editing` et `rule-editing`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (f: string): string[] => readFileSync(`src/renderer/features/studio/${f}`, 'utf8').split('\n');
const inputLine = (lines: string[], needle: string): string => lines.find((l) => l.includes(needle)) ?? `(aucune ligne : ${needle})`;

const CHAMPS: Array<[string, string]> = [
  ['StepDeliverables.tsx', 'aria-label={`Nom du document'],
  ['StepDeliverables.tsx', 'aria-label={`Nom de la catégorie'],
  ['StepDeliverables.tsx', 'aria-label="Nom de la nouvelle catégorie"'],
  ['StepMeetings.tsx', 'aria-label={`Nom de la réunion'],
  ['RuleSentence.tsx', 'aria-label={`Nom ${suffix}`}'],
];

describe('V2-1 : borne des champs de nom du Studio', () => {
  it.each(CHAMPS)('%s : %s porte maxLength 120', (file, needle) => {
    expect(inputLine(read(file), needle)).toContain('maxLength={120}');
  });
});
