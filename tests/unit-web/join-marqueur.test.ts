/**
 * QA-15 (UC-36, UC-42) — au rejet de `sync.join`, le marqueur de jonction doit survivre si l'espace rejoint s'est ouvert,
 * quel que soit l'ordre entre la réponse et l'événement `workspace.changed` (écran encore monté ou non).
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { clearJoinPending, finishVisible, isJoinPending, markJoinPending, shouldClearJoinPending } from '../../src/renderer/features/team-setup/join-finish';

const team = { team: true, currentAccount: null, selectableAccounts: [{ id: 'a', name: 'Alice', hasCode: null }] } as Parameters<typeof finishVisible>[0];

/** Reproduit le `catch` de l'assistant : l'écran est encore monté (rejet reçu avant le démontage). */
const rejectWhileMounted = (before: { id: string } | null, after: { id: string } | null) => {
  markJoinPending();
  if (shouldClearJoinPending(before, after)) clearJoinPending();
};

beforeEach(() => clearJoinPending());

describe('marqueur de jonction au rejet', () => {
  it('espace rejoint ouvert (accueil sans espace) : le marqueur reste, l’étape s’affiche', () => {
    rejectWhileMounted(null, { id: 'equipe' });
    expect(isJoinPending()).toBe(true);
    expect(finishVisible(team)).toBe(true);
  });
  it('espace rejoint ouvert (depuis un autre espace) : le marqueur reste', () => {
    rejectWhileMounted({ id: 'ancien' }, { id: 'equipe' });
    expect(finishVisible(team)).toBe(true);
  });
  it('aucun espace ouvert : le marqueur est effacé', () => {
    rejectWhileMounted(null, null);
    expect(isJoinPending()).toBe(false);
  });
  it('ancien espace rouvert après l’échec : le marqueur est effacé', () => {
    rejectWhileMounted({ id: 'ancien' }, { id: 'ancien' });
    expect(isJoinPending()).toBe(false);
  });
});
