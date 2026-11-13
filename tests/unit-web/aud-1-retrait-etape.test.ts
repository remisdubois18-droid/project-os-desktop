/**
 * AUD-1 : la fenêtre « Retirer l’étape » doit citer les documents et les réunions attendus rattachés à l’étape. Elle ne citait que le point
 * de sortie, les types attendus et les éléments de départ : une étape qui porte des documents attendus disait « citée par 1 point de
 * validation… » sans eux, et le retrait laissait ensuite 4 à 6 problèmes bloquants (« rattaché à une étape absente de la méthode »).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { etapes_2_0_0 } from '../../src/core/methods/library';
import { stepCitations } from '../../src/core/studio/editing';
import { citationsSentence } from '../../src/renderer/features/studio/step-messages';

const d = etapes_2_0_0 as MethodDefinition;
const phase = d.phases.find((p) => (d.deliverables ?? []).some((x) => x.phase === p.key) && (d.expectedMeetings ?? []).some((x) => x.phase === p.key))!;
const documents = (d.deliverables ?? []).filter((x) => x.phase === phase.key);
const meetings = (d.expectedMeetings ?? []).filter((x) => x.phase === phase.key);

describe('AUD-1 : retirer une étape qui porte des documents et des réunions attendus', () => {
  it('les citations listent les documents et les réunions attendus de l’étape', () => {
    const c = stepCitations(d, phase.key) as ReturnType<typeof stepCitations> & { documents?: string[]; meetings?: string[] };
    expect(documents.length).toBeGreaterThan(1);
    expect(c.documents).toEqual(documents.map((x) => x.label));
    expect(c.meetings).toEqual(meetings.map((x) => x.label));
  });
  it('la phrase les compte', () => {
    const phrase = citationsSentence(stepCitations(d, phase.key));
    expect(phrase).toContain(`${documents.length} documents attendus`);
    expect(phrase).toContain(meetings.length === 1 ? '1 réunion attendue' : `${meetings.length} réunions attendues`);
  });
  it('une étape sans document ni réunion garde sa phrase', () => {
    const vide = { ...d, deliverables: [], expectedMeetings: [] } as MethodDefinition;
    expect(citationsSentence(stepCitations(vide, phase.key))).not.toMatch(/document attendu|documents attendus|réunion attendue|réunions attendues/);
  });
});
