/**
 * F3B — logique de l'écran de confirmation, sans .tsx ni jsdom : rejeu une fois non récursif, pas de boucle, un seul refus en attente
 * par projet (les gestes enchaînés attendent la même réponse), refus rendu, jamais pour une méthode du relais, état de la logique
 * entre deux projets de suite. Le focus rendu et l'instance réutilisée sont prouvés par l'e2e `f3b-pret-confirmation`.
 * Note honnête : écrits dans la même passe que le code du client.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, lentRefusalOf, onLentConfirmRequest, LENT_DECLINED_MESSAGE } from '../../src/renderer/api/client';
import { relayBannerHint } from '../../src/renderer/features/sharing/relay-messages';
import { lentConfirmView } from '../../src/renderer/features/sharing/lent-confirm-messages';

const refusal = (projectId: string, token: string, extra: object = {}) => ({
  ok: false,
  error: { code: 'FORBIDDEN', message: 'Ce projet est chez Marie : confirmez la modification dans l’application. Rien n’a été modifié.', details: { reason: 'lent_confirmation_required', projectId, token, relayKind: 'lend', counterpartName: 'Marie', since: '2026-10-30', until: '2026-11-14', overdueDays: 0, ...extra } },
});

function bridge(handler: (method: string, params: any, n: number) => unknown) {
  const sent: { method: string; params: any }[] = [];
  const counts = new Map<string, number>();
  const invoke = vi.fn(async (method: string, params: any) => {
    sent.push({ method, params });
    const n = (counts.get(method) ?? 0) + 1;
    counts.set(method, n);
    return handler(method, params, n);
  });
  (globalThis as unknown as { window: object }).window = { projectOs: { invoke, on: () => () => undefined } };
  return { sent };
}
afterEach(() => {
  onLentConfirmRequest(null);
  (globalThis as unknown as { window: object }).window = {};
});

describe('F3B — client : confirmation puis rejeu une fois', () => {
  it('« Modifier quand même » : confirme avec le jeton du refus, puis rejoue l’appel une fois', async () => {
    const b = bridge((m, _p, n) => (m === 'items.update' ? (n === 1 ? refusal('P1', 'T1') : { ok: true, data: 'fait' }) : { ok: true, data: { projectId: 'P1', validForSeconds: 60 } }));
    const asked: string[] = [];
    onLentConfirmRequest(async (r) => (asked.push(r.refusal.counterpartName), true));
    await expect(call('items.update', { id: 'x', rev: 1, title: 't' } as never)).resolves.toBe('fait');
    expect(b.sent.map((s) => s.method)).toEqual(['items.update', 'projectfile.confirmLentWrite', 'items.update']);
    expect(b.sent[1]!.params).toEqual({ projectId: 'P1', token: 'T1' });
    expect(asked).toEqual(['Marie']);
  });

  it('jamais de boucle : un second refus après l’accord est rendu tel quel, sans seconde fenêtre', async () => {
    const b = bridge((m) => (m === 'items.update' ? refusal('P1', 'T') : { ok: true, data: {} }));
    const handler = vi.fn(async () => true);
    onLentConfirmRequest(handler);
    await expect(call('items.update', { id: 'x' } as never)).rejects.toMatchObject({ code: 'FORBIDDEN', details: { reason: 'lent_confirmation_required' } });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(b.sent.filter((s) => s.method === 'items.update')).toHaveLength(2);
  });

  it('« Ne rien modifier » : l’appel est refusé avec « Rien n’a été modifié. » et rien n’est confirmé ni rejoué', async () => {
    const b = bridge(() => refusal('P1', 'T'));
    onLentConfirmRequest(async () => false);
    await expect(call('items.update', { id: 'x' } as never)).rejects.toMatchObject({ message: LENT_DECLINED_MESSAGE, details: { reason: 'lent_declined' } });
    expect(LENT_DECLINED_MESSAGE).toBe('Rien n’a été modifié.');
    expect(b.sent.map((s) => s.method)).toEqual(['items.update']);
  });

  it('une seule fenêtre à la fois par projet : les gestes enchaînés attendent la réponse, chacun confirme son jeton', async () => {
    const tokens = ['TA', 'TB'];
    let issued = 0;
    const b = bridge((m, p, n) => {
      if (m === 'projectfile.confirmLentWrite') return { ok: true, data: {} };
      if (n <= 1 && issued < 2 && !(p as any).replayed) return refusal('P1', tokens[issued++]!);
      return { ok: true, data: 'fait' };
    });
    let release: (v: boolean) => void = () => undefined;
    const handler = vi.fn(() => new Promise<boolean>((r) => (release = r)));
    onLentConfirmRequest(handler);
    const first = call('items.update', { id: 'a' } as never);
    const second = call('items.create', { id: 'b' } as never);
    await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(handler).toHaveBeenCalledTimes(1); // jamais une seconde fenêtre
    release(true);
    await expect(Promise.all([first, second])).resolves.toEqual(['fait', 'fait']);
    expect(b.sent.filter((s) => s.method === 'projectfile.confirmLentWrite').map((s) => s.params.token).sort()).toEqual(['TA', 'TB']);
  });

  it('deux projets prêtés de suite : la logique ne garde rien du premier', async () => {
    bridge((m, _p, n) => (m === 'projectfile.confirmLentWrite' ? { ok: true, data: {} } : n % 2 === 1 ? refusal(n === 1 ? 'P1' : 'P2', `T${n}`, n === 1 ? {} : { counterpartName: 'Léa', until: '2026-11-15' }) : { ok: true, data: 'fait' }));
    const seen: string[] = [];
    onLentConfirmRequest(async (r) => (seen.push(`${r.refusal.projectId}:${r.refusal.counterpartName}`), true));
    await call('items.update', {} as never);
    await call('items.update', {} as never);
    expect(seen).toEqual(['P1:Marie', 'P2:Léa']);
  });

  it('jamais pour une méthode du relais, ni sans fenêtre installée, ni pour une écriture de fond (sans jeton)', async () => {
    bridge(() => refusal('P1', 'T'));
    const handler = vi.fn(async () => true);
    onLentConfirmRequest(handler);
    await expect(call('projectfile.reclaim', { projectId: 'P1', motive: 'x' } as never)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(handler).not.toHaveBeenCalled();
    onLentConfirmRequest(null);
    await expect(call('items.update', {} as never)).rejects.toMatchObject({ details: { reason: 'lent_confirmation_required' } });
    onLentConfirmRequest(handler);
    bridge(() => refusal('P1', null as never));
    await expect(call('items.update', {} as never)).rejects.toMatchObject({ details: { reason: 'lent_confirmation_required' } });
    expect(handler).not.toHaveBeenCalled();
    expect(lentRefusalOf('FORBIDDEN', { reason: 'autre' })).toBeNull();
  });

  it('un autre refus (droit, projet supprimé) n’ouvre jamais la fenêtre', async () => {
    bridge(() => ({ ok: false, error: { code: 'FORBIDDEN', message: 'Ce projet est dans la corbeille.' } }));
    const handler = vi.fn(async () => true);
    onLentConfirmRequest(handler);
    await expect(call('items.update', {} as never)).rejects.toMatchObject({ message: 'Ce projet est dans la corbeille.' });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('F3B — phrases de la fenêtre', () => {
  const r = { projectId: 'P', token: 'T', relayKind: 'lend' as const, counterpartName: 'Marie', since: '2026-10-30', until: '2026-11-14', overdueDays: 0 };
  it('prêt, prêt en retard, don définitif', () => {
    expect(lentConfirmView(r)).toMatchObject({ title: 'Ce projet est chez Marie', confirmLabel: 'Modifier quand même', declineLabel: 'Ne rien modifier' });
    expect(lentConfirmView(r).body).toContain('Vous l’avez prêté le 30/10/2026, jusqu’au 14/11/2026.');
    expect(lentConfirmView({ ...r, overdueDays: 3 }).body).toContain('devait être rendu le 14/11/2026');
    const gift = lentConfirmView({ ...r, relayKind: 'transfer', until: null });
    expect(gift.title).toBe('Vous avez donné ce projet à Marie');
    expect(gift.body).toContain('Vous l’avez donné le 30/10/2026.');
  });
  it('un nom hostile est nettoyé avant l’écran', () => {
    const v = lentConfirmView({ ...r, counterpartName: 'Ma\u0000rie‮' });
    expect(`${v.title}${v.body}`).not.toMatch(/[\u0000‮]/);
  });
});

describe('F3B — bandeau : la phrase n’est dite que chez celui qui a donné', () => {
  const relay = (o: object) => ({ id: 'r', projectId: 'p1', role: 'gave', kind: 'lend', state: 'open', closedReason: null, counterpartName: 'Marie', until: '2026-11-14', openedAt: '2026-10-30T09:00:00.000Z', due: { state: 'upcoming', days: 5, text: '' }, ...o }) as never;
  it('donné : oui ; tenu, fermé, autre projet, aucun relais : non', () => {
    expect(relayBannerHint([relay({})], 'p1')).toBe('Une confirmation vous sera demandée avant de modifier ce projet ; elle vaut 2 minutes.');
    expect(relayBannerHint([relay({ role: 'holds' })], 'p1')).toBeNull();
    expect(relayBannerHint([relay({ state: 'closed' })], 'p1')).toBeNull();
    expect(relayBannerHint([relay({ projectId: 'autre' })], 'p1')).toBeNull();
    expect(relayBannerHint([], 'p1')).toBeNull();
  });
});

/* ------------------------------------------------------------------ Partie B : bandeau de fin de prêt (logique pure) ---- */
import { closeLabelOf, nextFocusAfterClose, shownNotices, withoutNotice } from '../../src/renderer/features/sharing/end-notice-messages';

describe('F3B partie B — bandeau de fin de prêt (logique)', () => {
  const n = (i: number) => ({ id: `id-${i}`, kind: 'returned' as const, projectId: `p${i}`, projectName: `Projet ${i}`, fromName: 'Marie', text: `Texte ${i}` });
  it('au plus trois messages, puis « et N autres » accordé', () => {
    expect(shownNotices([n(1), n(2), n(3)])).toEqual({ shown: [n(1), n(2), n(3)], more: null });
    expect(shownNotices([n(1), n(2), n(3), n(4)]).more).toBe('et 1 autre message dans Partage de projets.');
    expect(shownNotices([1, 2, 3, 4, 5, 6].map(n)).more).toBe('et 3 autres messages dans Partage de projets.');
    expect(shownNotices([])).toEqual({ shown: [], more: null });
  });
  it('fermer retire le message (idempotent) ; le focus passe au suivant ou à la page', () => {
    const all = [n(1), n(2), n(3), n(4)];
    expect(withoutNotice(all, 'id-2').map((x) => x.id)).toEqual(['id-1', 'id-3', 'id-4']);
    expect(withoutNotice(withoutNotice(all, 'id-2'), 'id-2')).toHaveLength(3);
    expect(nextFocusAfterClose(all, 'id-1')).toBe('id-2');
    expect(nextFocusAfterClose([n(1)], 'id-1')).toBeNull();
  });
  it('aucun état d’un message précédent : la logique ne garde rien entre deux appels', () => {
    expect(shownNotices([n(1)]).shown[0]!.text).toBe('Texte 1');
    expect(shownNotices([n(9)]).shown[0]!.text).toBe('Texte 9');
    expect(closeLabelOf(n(1))).toBe('Fermer le message sur « Projet 1 »');
  });
});
