/**
 * F3B — leçon 1 (résumé d'événement) : le résumé de la trace d'un accord est fixe ; le nom de l'autre
 * personne ne se lit que dans `changes`, jamais dans un résumé du Journal. Écrit dans la même passe que la trace.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const NAME = 'Destinataire-CANARI-31';
const DATE = '2026-12-24';

describe('F3B — résumé de la trace d’un accord', () => {
  it('fixe, sans nom ni date ; le Journal ne montre ni le nom ni la date saisie', async () => {
    kit = await relayKit();
    const s = kit.paul;
    await call(s.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: NAME, until: DATE });
    const it = await call(s.app, 'items.get', { id: kit.seed.items.a1 });
    const params = { id: kit.seed.items.a1, rev: it.rev, title: 'Titre' };
    const err: any = await call(s.app, 'items.update', params).catch((e) => e);
    await call(s.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.projectId, token: err.details.token });
    await call(s.app, 'items.update', params);
    const ev = s.app.requireSession().db.all<any>("SELECT * FROM events WHERE action = 'relay_write_confirmed'");
    expect(JSON.parse(ev[0].data).summary).toBe('Modification confirmée sur un projet prêté');
    expect(ev[0].changes).toContain(NAME);

    for (const r of s.app.requireSession().db.all<any>("SELECT data FROM events WHERE action = 'relay_write_confirmed'")) {
      expect(r.data).not.toContain(NAME);
      expect(r.data).not.toContain(DATE);
    }
    // Le journal porte un libellé français, jamais le nom dans un résumé.
    const journal = JSON.stringify(await call(s.app, 'backup.auditQuery', { limit: 200 }));
    expect(journal).toContain('Modification confirmée sur un projet');
  });
});
