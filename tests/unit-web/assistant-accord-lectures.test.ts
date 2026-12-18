/**
 * UC-34 / ap-T4 : les alertes de doublon de l'onglet « Assistants » comparent une proposition aux propositions en
 * attente de toute origine (réunion comprise), et non aux seules propositions d'assistant. L'affichage de la liste,
 * lui, reste celui des propositions d'assistant.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const call = vi.fn(async (..._args: unknown[]) => []);
vi.mock('../../src/renderer/api/client', () => ({ call: (...args: unknown[]) => call(...args) }));

import { assistantsReads } from '../../src/renderer/features/providers/reads';

describe('lectures de l’onglet Assistants (ap-T4)', () => {
  beforeEach(() => call.mockClear());

  it('la liste affichée reste celle des propositions d’assistant', async () => {
    await assistantsReads.proposals('prj');
    expect(call).toHaveBeenCalledWith('proposals.list', { projectId: 'prj', sourceKind: 'ai' });
  });

  it('la lecture des alertes ne filtre pas l’origine : réunion et assistant', async () => {
    await assistantsReads.alertProposals('prj');
    expect(call).toHaveBeenCalledWith('proposals.list', { projectId: 'prj' });
  });
});
