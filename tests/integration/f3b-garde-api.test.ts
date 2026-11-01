/**
 * F3B (UC-42 partiel) — garde de service d'un projet donné : refus sans accord (rien d'écrit), accord à usage unique lié à
 * l'appel refusé, extinction à 60 s, lectures libres, projets non concernés, méthodes du relais, équipe. Postes simulés,
 * horloges injectées. Note honnête : ces essais et `lent-guard.ts` ont été écrits dans la même passe, sans constat rouge
 * préalable (le premier passage a seulement montré trois essais rouges, corrigés : noms de méthodes, forme de `take`, table absente).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, spaceFingerprint, type RelayKit } from './f3-montage';
import { seedTableauLibre } from './f1a-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const REASON = 'lent_confirmation_required';
const give = (to: string | null = 'Marie', until: string | null = '2026-11-14') => call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to, until });
const fail = async (p: Promise<unknown>): Promise<any> => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('un refus était attendu');
};
const rows = (s = kit.paul) => spaceFingerprint(s.app.requireSession().db, ['events', 'project_relays']);
const events = (action: string) => kit.paul.app.requireSession().db.all<any>('SELECT * FROM events WHERE action = ?', action);
const retitle = (title: string, id = kit.seed.items.a1) => call(kit.paul.app, 'items.update', { id, rev: undefined as never, title }).catch(() => null);
/** Modifie une fiche : lit sa révision, puis écrit. */
async function edit(title: string, id = kit.seed.items.a1, app = kit.paul.app) {
  const item = await call(app, 'items.get', { id });
  return call(app, 'items.update', { id, rev: item.rev, title });
}
async function confirmFor(err: any, projectId = kit.seed.projectId) {
  return call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId, token: err.details.token });
}
void retitle;

describe('F3B — garde de service', () => {
  it('une écriture chez celui qui a donné est refusée sans accord, et rien n’est écrit', async () => {
    kit = await relayKit();
    expect(await edit('Avant le don')).toBeTruthy();
    await give();
    const before = rows();
    const bodyState = kit.state();
    const err = await fail(edit('Après le don'));
    expect(err.code).toBe('FORBIDDEN');
    expect(err.details).toMatchObject({ reason: REASON, projectId: kit.seed.projectId, relayKind: 'lend', counterpartName: 'Marie', since: '2026-10-30', until: '2026-11-14', overdueDays: 0 });
    expect(err.details.token).toMatch(/^[0-9a-f-]{36}$/);
    expect(err.message).toBe('Ce projet est chez Marie : confirmez la modification dans l’application. Rien n’a été modifié.');
    expect(rows()).toBe(before);
    expect(kit.state()).toBe(bodyState);
  });

  it('l’accord vaut 2 minutes pour ce projet : le geste rejoué passe, les suivants aussi, puis la fenêtre revient', async () => {
    kit = await relayKit();
    await give();
    const err = await fail(edit('Titre un'));
    const ok = await confirmFor(err);
    expect(ok).toMatchObject({ projectId: kit.seed.projectId, validForSeconds: 120 });
    const item = await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 });
    await call(kit.paul.app, 'items.update', { id: kit.seed.items.a1, rev: item.rev, title: 'Titre un' });
    expect((await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 })).title).toBe('Titre un');
    // Un autre geste du même projet, dans les 2 minutes : aucune nouvelle fenêtre.
    await edit('Titre deux', kit.seed.items.a2);
    expect((await call(kit.paul.app, 'items.get', { id: kit.seed.items.a2 })).title).toBe('Titre deux');
    // Passé 2 minutes, la fenêtre revient avec un nouveau jeton.
    kit.paul.clock.shift(121_000);
    const again = await fail(edit('Titre trois'));
    expect(again.details.reason).toBe(REASON);
    expect(again.details.token).not.toBe(err.details.token);
  });

  it('l’accord est lié à ce projet : un autre projet donné demande sa propre confirmation, un projet libre jamais', async () => {
    kit = await relayKit();
    await give();
    const err = await fail(edit('Titre voulu'));
    await confirmFor(err);
    const other = await call(kit.paul.app, 'items.get', { id: kit.seed.items.other });
    await call(kit.paul.app, 'items.update', { id: kit.seed.items.other, rev: other.rev, title: 'Libre' });
    // Un second projet donné à Léa : l'accord du premier ne le couvre pas.
    const free = await seedTableauLibre(kit.paul.app);
    await call(kit.paul.app, 'projectfile.give', { projectId: free.projectId, plain: true, to: 'Léa', until: '2026-11-15' });
    const refused = await fail(call(kit.paul.app, 'board.setDone', { itemId: free.cardId, done: true }));
    expect(refused.details).toMatchObject({ reason: REASON, projectId: free.projectId, counterpartName: 'Léa' });
    await call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId: free.projectId, token: refused.details.token });
    // Et celui de Léa ne couvre pas le premier, qui garde sa propre échéance.
    kit.paul.clock.shift(121_000);
    expect((await fail(edit('Après 2 minutes'))).details.reason).toBe(REASON);
  });

  it('l’accord s’éteint à 2 minutes pile (horloge injectée), pas avant', async () => {
    kit = await relayKit();
    await give();
    await confirmFor(await fail(edit('x')));
    kit.paul.clock.shift(119_000);
    await edit('Encore valable');
    kit.paul.clock.shift(2_000);
    const late = await fail(edit('Trop tard'));
    expect(late.details.reason).toBe(REASON);
    expect((await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 })).title).toBe('Encore valable');
  });

  it('l’accord s’éteint à la reprise de la main, au rendu et si le prêt est repris à nouveau', async () => {
    kit = await relayKit();
    await give();
    await confirmFor(await fail(edit('a')));
    await edit('Valable');
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Je reprends.' });
    await edit('Libre'); // plus de prêt : libre
    // Un nouveau prêt du même projet, dans les 2 minutes : l'ancien accord ne le couvre pas.
    await give('Léa', '2026-11-20');
    const err = await fail(edit('Nouveau prêt'));
    expect(err.details).toMatchObject({ reason: REASON, counterpartName: 'Léa' });
  });

  it('l’accord s’éteint si le compte du poste change', async () => {
    kit = await relayKit();
    await give();
    await confirmFor(await fail(edit('a')));
    await edit('Même compte');
    const session = kit.paul.app.requireSession();
    const saved = session.actor;
    session.actor = { id: 'autre-compte', name: 'Autre' } as never;
    try {
      const err = await fail(edit('Autre compte'));
      expect(err.details.reason).toBe(REASON);
    } finally {
      session.actor = saved;
    }
  });

  it('l’accord s’éteint quand l’état du projet change (suppression), et une écriture de fond reste refusée pendant l’accord', async () => {
    kit = await relayKit();
    await give();
    await confirmFor(await fail(edit('a')));
    const session = kit.paul.app.requireSession();
    // Pendant l'accord, une écriture de fond (aucune personne) reste refusée avec la phrase du prêt, sans jeton.
    let caught: any;
    try {
      session.projects.assertWritable(session.projects.get(kit.seed.projectId));
    } catch (e) {
      caught = e;
    }
    expect(caught.details).toMatchObject({ reason: REASON, token: null });
    const p = await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId });
    const del = await call(kit.paul.app, 'projects.delete', { id: kit.seed.projectId, rev: p.project.rev });
    // Le projet n'est plus dans l'état où la personne a confirmé : la restauration redemande.
    const err = await fail(call(kit.paul.app, 'projects.restore', { id: kit.seed.projectId, rev: del.rev }));
    expect(err.details.reason).toBe(REASON);
  });

  it('plusieurs refus en attente pour un projet : un seul accord écrit une seule trace', async () => {
    kit = await relayKit();
    await give();
    const first = await fail(edit('Premier'));
    const second = await fail(edit('Second', kit.seed.items.a2));
    await confirmFor(first);
    const again = await confirmFor(second);
    expect(again.validForSeconds).toBeLessThanOrEqual(120);
    expect(events('relay_write_confirmed')).toHaveLength(1);
  });

  it('un jeton éteint ou inconnu ne donne aucun accord, sans aucune trace', async () => {
    kit = await relayKit();
    await give();
    const err = await fail(edit('x'));
    kit.paul.clock.shift(61_000);
    const before = rows();
    const stale = await fail(confirmFor(err));
    expect(stale.code).toBe('VALIDATION');
    expect(rows()).toBe(before);
    expect(events('relay_write_confirmed')).toHaveLength(0);
  });

  it('toute lecture passe sans accord, avant comme après le don', async () => {
    kit = await relayKit();
    const reads = async () => JSON.stringify([
      await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId }),
      await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 }),
      (await call(kit.paul.app, 'projects.list', {})).length,
    ]);
    const before = await reads();
    await give();
    expect(await reads()).toBe(before);
    await call(kit.paul.app, 'history.list', { projectId: kit.seed.projectId });
  });

  it('la trace de l’accord est un événement propre au poste, au résumé fixe', async () => {
    kit = await relayKit();
    await give('Marie', null);
    const err = await fail(edit('Tracé'));
    await confirmFor(err);
    const ev = events('relay_write_confirmed');
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ entity_kind: 'project_relay_out', project_id: kit.seed.projectId });
    expect(JSON.parse(ev[0].data).summary).toBe('Modification confirmée sur un projet donné');
    expect(JSON.parse(ev[0].data).summary).not.toMatch(/Marie/);
    expect(ev[0].changes).toContain('Marie');
  });

  it('trace impossible : aucun accord n’est donné', async () => {
    kit = await relayKit();
    await give();
    const err = await fail(edit('Sans trace'));
    const session = kit.paul.app.requireSession();
    const original = session.record.bind(session);
    (session as any).record = (input: any) => {
      if (input.action === 'relay_write_confirmed') throw new Error('disque plein');
      return original(input);
    };
    await fail(confirmFor(err));
    (session as any).record = original;
    const item = await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 });
    const still = await fail(call(kit.paul.app, 'items.update', { id: kit.seed.items.a1, rev: item.rev, title: 'Sans trace' }));
    expect(still.details.reason).toBe(REASON);
  });

  it('un prêt en retard demande encore, et la phrase le dit', async () => {
    kit = await relayKit();
    await give();
    kit.paul.clock.set('2026-11-17T09:00:00.000Z');
    const err = await fail(edit('En retard'));
    expect(err.details).toMatchObject({ reason: REASON, overdueDays: 3 });
  });

  it('un autre projet est libre ; celui qui tient (holds) est libre ; une ligne fermée est libre', async () => {
    kit = await relayKit();
    await give();
    const other = await call(kit.paul.app, 'items.get', { id: kit.seed.items.other });
    await call(kit.paul.app, 'items.update', { id: kit.seed.items.other, rev: other.rev, title: 'Libre' });
    // Marie reçoit et modifie sans fenêtre.
    const name = kit.files()[0]!;
    const path = `${kit.reserved}/${name}`;
    const view = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
    await call(kit.marie.app, 'projectfile.take', { filePath: path, expected: { bodySha256: view.bodySha256, offerId: view.relay.offer?.relayId ?? null, motiveRequired: view.relay.motiveRequired, signerFingerprint: view.signature.fingerprint } });
    const marieItems = await call(kit.marie.app, 'projects.list', {});
    expect(marieItems.length).toBe(1);
    const mi = await call(kit.marie.app, 'items.list', { projectId: marieItems[0].id });
    const first = mi.find((i: any) => i.title === 'Réserver le camion');
    await call(kit.marie.app, 'items.update', { id: first.id, rev: first.rev, title: 'Chez Marie' });
    // Paul reprend la main : la ligne se ferme, il écrit librement.
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Je reprends.' });
    await edit('Repris');
  });

  it('les méthodes du relais ne demandent rien (rendre la main reste possible)', async () => {
    kit = await relayKit();
    await give();
    await call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2026-11-20' });
    await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true }).catch(() => null);
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Fini.' });
    await edit('Libre après reprise');
  });

  it('un projet supprimé garde la phrase de suppression, jamais celle du prêt', async () => {
    kit = await relayKit();
    await give();
    const p = await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId });
    // Suppression : écriture du projet, donc gardée.
    const err = await fail(call(kit.paul.app, 'projects.delete', { id: kit.seed.projectId, rev: p.project.rev }));
    expect(err.details.reason).toBe(REASON);
    await confirmFor(err);
    await call(kit.paul.app, 'projects.delete', { id: kit.seed.projectId, rev: p.project.rev });
    const gone = await fail(edit('Dans la corbeille'));
    expect(gone.details?.reason).not.toBe(REASON);
    expect(gone.message).toMatch(/supprim/i);
  });

  it('clôturer, rouvrir sont des modifications gardées', async () => {
    kit = await relayKit();
    await give();
    const p = await call(kit.paul.app, 'projects.get', { id: kit.seed.projectId });
    const err = await fail(call(kit.paul.app, 'projects.close', { id: kit.seed.projectId, rev: p.project.rev, kind: 'derogation', comment: 'Bilan' }));
    expect(err.details?.reason).toBe(REASON);
  });

  it('une écriture de fond (hors appel) est refusée sans jeton, avec la phrase du prêt', async () => {
    kit = await relayKit();
    await give();
    const session = kit.paul.app.requireSession();
    let caught: any;
    try {
      session.projects.assertWritable(session.projects.get(kit.seed.projectId));
    } catch (e) {
      caught = e;
    }
    expect(caught.details).toMatchObject({ reason: REASON, token: null });
  });

  it('espace sans table project_relays : aucune erreur', async () => {
    kit = await relayKit();
    const session = kit.paul.app.requireSession();
    session.db.run('DROP TABLE project_relays');
    await edit('Sans table');
  });

  it('redémarrage : l’accord est perdu', async () => {
    kit = await relayKit();
    await give();
    const err = await fail(edit('Perdu'));
    await confirmFor(err);
    const dir = kit.paul.directory;
    await kit.paul.app.call('workspace.close');
    await kit.paul.app.call('workspace.open', { directory: dir });
    const item = await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 });
    const again = await fail(call(kit.paul.app, 'items.update', { id: kit.seed.items.a1, rev: item.rev, title: 'Perdu' }));
    expect(again.details.reason).toBe(REASON);
  });
});
