/**
 * V2-1 : les champs de nom du Studio portent la borne que le noyau applique (120 signes). Avec `maxLength={200}`, un nom de 150 signes
 * est accepté par le champ puis rogné à 120 en silence par `deliverable-editing`, `meeting-editing` et `rule-editing`.
 */
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../../src/renderer/features/studio/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const read = (f: string): string[] => (SOURCES[`../../src/renderer/features/studio/${f}`] ?? '').split('\n');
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
