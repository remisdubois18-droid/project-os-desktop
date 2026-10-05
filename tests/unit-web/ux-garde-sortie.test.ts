/**
 * Chantier U — garde de sortie (MC71-UA-5, MC73-UB-1) : elle n'est consultée, et retirée, que si l'écran change ; un
 * nouveau clic sur l'écran affiché ou un autre onglet du même projet ne la fait pas disparaître.
 */
import { describe, expect, it } from 'vitest';
import { leaveDecision, sameScreen } from '../../src/renderer/shell/menu/model';

describe('même écran', () => {
  it('même entrée du cadre, même rubrique, même projet (autre onglet ou fiche)', () => {
    expect(sameScreen({ kind: 'my-work' }, { kind: 'my-work' })).toBe(true);
    expect(sameScreen({ kind: 'section', key: 'studio' }, { kind: 'section', key: 'studio' })).toBe(true);
    expect(sameScreen({ kind: 'project', projectId: 'p' }, { kind: 'project', projectId: 'p', tab: 'tab:meetings', itemId: 'i' })).toBe(true);
  });

  it('écran différent : autre entrée, autre rubrique, autre projet', () => {
    expect(sameScreen({ kind: 'my-work' }, { kind: 'meetings' })).toBe(false);
    expect(sameScreen({ kind: 'section', key: 'studio' }, { kind: 'section', key: 'journal' })).toBe(false);
    expect(sameScreen({ kind: 'project', projectId: 'p' }, { kind: 'project', projectId: 'q' })).toBe(false);
    expect(sameScreen({ kind: 'projects' }, { kind: 'project', projectId: 'p' })).toBe(false);
  });
});

describe('décision avec une garde de sortie', () => {
  it('même écran : la garde n’est ni consultée ni retirée', () => {
    let calls = 0;
    const d = leaveDecision({ kind: 'meetings' }, { kind: 'meetings' }, () => (calls++, true));
    expect(d).toEqual({ go: true, clearGuard: false });
    expect(calls).toBe(0);
  });

  it('autre écran : refus → on reste et la garde reste ; accord → on part et la garde est retirée', () => {
    expect(leaveDecision({ kind: 'section', key: 'studio' }, { kind: 'my-work' }, () => false)).toEqual({ go: false, clearGuard: false });
    expect(leaveDecision({ kind: 'section', key: 'studio' }, { kind: 'my-work' }, () => true)).toEqual({ go: true, clearGuard: true });
    expect(leaveDecision({ kind: 'section', key: 'studio' }, { kind: 'my-work' }, null)).toEqual({ go: true, clearGuard: true });
  });
});
