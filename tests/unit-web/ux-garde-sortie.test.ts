/**
 * Chantier U — garde de sortie (MC71-UA-5, MC73-UB-1) : elle n'est consultée, et retirée, que si l'écran change ; un
 * nouveau clic sur l'écran affiché ou un autre onglet du même projet ne la fait pas disparaître. `guardedNavigator` est
 * la logique employée telle quelle par le cadre (`WorkspaceLayout`) : branche « même écran » depuis un écran de projet
 * (MC74-UC-1) et « Changer d'espace » gardé (U11-1).
 */
import { describe, expect, it } from 'vitest';
import { closeWorkspaceGuarded, guardedNavigator, leaveDecision, sameScreen } from '../../src/renderer/shell/menu/model';
import type { Route } from '../../src/renderer/shell/navigation';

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
  it('même écran : la garde n’est ni consultée ni retirée', async () => {
    let calls = 0;
    const d = await leaveDecision({ kind: 'meetings' }, { kind: 'meetings' }, () => (calls++, true));
    expect(d).toEqual({ go: true, clearGuard: false });
    expect(calls).toBe(0);
  });

  it('autre écran : refus → on reste et la garde reste ; accord → on part et la garde est retirée', async () => {
    expect(await leaveDecision({ kind: 'section', key: 'studio' }, { kind: 'my-work' }, () => false)).toEqual({ go: false, clearGuard: false });
    expect(await leaveDecision({ kind: 'section', key: 'studio' }, { kind: 'my-work' }, () => true)).toEqual({ go: true, clearGuard: true });
    expect(await leaveDecision({ kind: 'section', key: 'studio' }, { kind: 'my-work' }, null)).toEqual({ go: true, clearGuard: true });
  });
});

describe('navigation gardée du cadre (guardedNavigator)', () => {
  const setup = (start: Route) => {
    let route = start;
    const writes: Route[] = [];
    const nav = guardedNavigator(
      () => route,
      (next) => {
        route = next;
        writes.push(next);
      },
    );
    return { nav, writes, current: () => route };
  };

  it('écran de projet gardé : autre onglet du même projet sans consulter la garde, qui reste pour la sortie suivante', async () => {
    const { nav, writes, current } = setup({ kind: 'project', projectId: 'p' });
    let asked = 0;
    let answer = false;
    nav.setGuard(() => (asked++, answer));
    expect(await nav.go({ kind: 'project', projectId: 'p', tab: 'tab:meetings' })).toBe(true);
    expect(asked).toBe(0);
    expect(writes).toHaveLength(1);
    // La garde n'a pas disparu : la sortie vers un autre écran la consulte, et le refus garde l'écran.
    expect(await nav.go({ kind: 'my-work' })).toBe(false);
    expect(asked).toBe(1);
    expect(current()).toEqual({ kind: 'project', projectId: 'p', tab: 'tab:meetings' });
    answer = true;
    expect(await nav.go({ kind: 'my-work' })).toBe(true);
    // Accord : garde retirée ; l'écran suivant n'est plus gardé.
    expect(await nav.go({ kind: 'meetings' })).toBe(true);
    expect(asked).toBe(2);
    expect(nav.navigated).toBe(true);
  });

  it('« Changer d’espace » : refus → on reste ; accord → on peut partir ; sans garde → on part', async () => {
    const { nav } = setup({ kind: 'section', key: 'studio' });
    expect(await nav.leaveWorkspace()).toBe(true);
    let answer = false;
    nav.setGuard(() => answer);
    expect(await nav.leaveWorkspace()).toBe(false);
    answer = true;
    expect(await nav.leaveWorkspace()).toBe(true);
  });

  it('« Changer d’espace » accepté puis fermeture refusée : la garde reste en place (MC86-U-1)', async () => {
    const { nav, current } = setup({ kind: 'section', key: 'studio' });
    let asked = 0;
    let answer = true;
    nav.setGuard(() => (asked++, answer));
    expect(await nav.leaveWorkspace()).toBe(true);
    // La fermeture a échoué : l'appelant n'a pas retiré la garde ; la sortie suivante la consulte encore.
    answer = false;
    expect(await nav.go({ kind: 'my-work' })).toBe(false);
    expect(asked).toBe(2);
    expect(current()).toEqual({ kind: 'section', key: 'studio' });
  });

  it('nouveau clic sur la rubrique ouverte : la garde décide et reste en place', async () => {
    const { nav, writes } = setup({ kind: 'section', key: 'studio' });
    let answer = false;
    nav.setGuard(() => answer);
    expect(await nav.reselect()).toBe(false);
    answer = true;
    expect(await nav.reselect()).toBe(true);
    answer = false;
    expect(await nav.reselect()).toBe(false);
    expect(writes).toEqual([]);
    expect(nav.navigated).toBe(false);
  });
});

describe('« Changer d’espace » : fermer, puis retirer la garde (closeWorkspaceGuarded, MC88-U-2)', () => {
  const setup = () => {
    const nav = guardedNavigator(
      () => ({ kind: 'section', key: 'studio' }),
      () => undefined,
    );
    let asked = 0;
    let answer = true;
    nav.setGuard(() => (asked++, answer));
    return { nav, asked: () => asked, answer: (v: boolean) => (answer = v) };
  };

  it('fermeture réussie : garde retirée', async () => {
    const { nav, asked, answer } = setup();
    let closed = 0;
    expect(await closeWorkspaceGuarded(nav, async () => void closed++)).toEqual({ outcome: 'closed' });
    expect(closed).toBe(1);
    answer(false);
    expect(await nav.go({ kind: 'my-work' })).toBe(true);
    expect(asked()).toBe(1);
  });

  it('fermeture refusée par le noyau : garde gardée, erreur rendue', async () => {
    const { nav, asked, answer } = setup();
    const r = await closeWorkspaceGuarded(nav, async () => {
      throw new Error('fermeture impossible');
    });
    expect(r).toMatchObject({ outcome: 'failed', error: { message: 'fermeture impossible' } });
    answer(false);
    expect(await nav.go({ kind: 'my-work' })).toBe(false);
    expect(asked()).toBe(2);
  });

  it('garde qui refuse : rien n’est fermé', async () => {
    const { nav, answer } = setup();
    answer(false);
    let closed = 0;
    expect(await closeWorkspaceGuarded(nav, async () => void closed++)).toEqual({ outcome: 'refused' });
    expect(closed).toBe(0);
  });
});
