/**
 * MC18-R-3 (coordination) : libellés d'historique des actions inscrites par le backend. La remise en attente d'une
 * décision locale remplacée par celle du point (`reset_from_point`, K-15) et l'attribution d'un rôle
 * (`role_assigned`) s'affichaient sous leur nom technique dans le Journal et l'historique du projet.
 * Garde-fou : toute action littérale `action: '…'` inscrite à l'historique par le backend a un libellé au Journal.
 */
import { describe, expect, it } from 'vitest';
import { ACTION_LABELS as JOURNAL_LABELS } from '../../src/renderer/features/history/JournalPage';
import { ACTION_LABELS as HISTORY_LABELS, actionLabel } from '../../src/renderer/features/projects/history-text';
import type { HistoryEvent } from '../../src/core/contracts/entities';

const sources = import.meta.glob('../../src/backend/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Actions littérales inscrites à l'historique ; les contrôles d'accès (`checkServiceWrite`) emploient aussi `action:`. */
function recordedActions(): Map<string, string> {
  const found = new Map<string, string>();
  for (const [file, text] of Object.entries(sources)) {
    for (const line of text.split('\n')) {
      if (line.includes('checkServiceWrite')) continue;
      for (const m of line.matchAll(/\baction: '([a-z_]+)'/g)) if (!found.has(m[1]!)) found.set(m[1]!, file);
    }
  }
  return found;
}

describe('libellés d’historique (MC18-R-3)', () => {
  it('remise en attente reçue du point et attribution de rôle : libellés au Journal et à l’historique du projet', () => {
    expect(JOURNAL_LABELS['reset_from_point']).toBe('Décision remise en attente (décision reçue du point)');
    expect(HISTORY_LABELS['reset_from_point']).toBe('décision remise en attente (décision reçue du point)');
    expect(actionLabel({ action: 'reset_from_point' } as HistoryEvent)).toBe('décision remise en attente (décision reçue du point)');
    expect(JOURNAL_LABELS['role_assigned']).toBe('Attribution de rôle');
    expect(actionLabel({ action: 'role_assigned' } as HistoryEvent)).toBe('attribution de rôle');
  });

  it('toute action littérale inscrite par le backend a un libellé au Journal', () => {
    const actions = recordedActions();
    expect(actions.size).toBeGreaterThan(20);
    expect(actions.has('reset_from_point')).toBe(true);
    const missing = [...actions].filter(([a]) => !JOURNAL_LABELS[a]).map(([a, f]) => `${a} (${f})`);
    expect(missing).toEqual([]);
  });
});
