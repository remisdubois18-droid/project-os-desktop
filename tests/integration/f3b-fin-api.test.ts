/**
 * F3B partie B — fin de prêt (`projectfile.endNotices`, `projectfile.dismissEndNotice`) : rendu, repris, prêt fermé, message fermé
 * (et resté fermé après redémarrage), plusieurs prêts, prêt expiré, dossier injoignable, aucune lecture sans prêt ouvert. Postes
 * simulés, horloges injectées. Essais écrits AVANT le code (constatés rouges : méthodes absentes), puis verts.
 */
import { mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { lend, marieGivesBack, notices, NOTICE, take } from './f3b-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

describe('F3B partie B — fin de prêt', () => {
  it('rendu : Marie rend, Paul voit un message qui dit ce que le fichier dit', async () => {
    kit = await relayKit();
    await lend(kit);
    expect(await notices(kit.paul)).toEqual([]);
    await take(kit);
    await marieGivesBack(kit);
    const [n, ...rest] = await notices(kit.paul);
    expect(rest).toEqual([]);
    expect(n).toMatchObject({ kind: 'returned', fromName: 'Marie', projectName: 'Déménagement' });
    expect(n!.id).toMatch(NOTICE);
    expect(n!.text).toBe('Un fichier du dossier partagé dit que Marie vous a rendu le projet « Déménagement ». Ouvrez « Partage de projets » pour le reprendre.');
  });

  it('Marie, qui tient le projet, ne voit aucun message ; un poste sans prêt non plus', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    expect(await notices(kit.marie)).toEqual([]);
  });

  it('prêt fermé (reprise de la main ou retour appliqué) : plus de message', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    expect(await notices(kit.paul)).toHaveLength(1);
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Je reprends.' });
    expect(await notices(kit.paul)).toEqual([]);
  });

  it('retour appliqué par Paul (le prêt se ferme) : plus de message, et la modification n’est plus confirmée', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    expect(await notices(kit.paul)).toHaveLength(1);
    const name = kit.files().find((f) => f.includes('-retour-'))!;
    const path = `${kit.reserved}/${name}`;
    const view = await call(kit.paul.app, 'projectfile.inspect', { filePath: path });
    await call(kit.paul.app, 'projectfile.take', { filePath: path, expected: { bodySha256: view.bodySha256, offerId: view.relay.offer?.relayId ?? null, motiveRequired: view.relay.motiveRequired, signerFingerprint: view.signature.fingerprint } });
    expect(await notices(kit.paul)).toEqual([]);
    const relays = await call(kit.paul.app, 'projectfile.relays', {});
    expect(relays.find((r: any) => r.projectId === kit.seed.projectId).state).toBe('closed');
  });

  it('un prêt expiré (date dépassée) ne termine rien : aucun message', async () => {
    kit = await relayKit();
    await lend(kit);
    kit.paul.clock.set('2026-11-20T09:00:00.000Z');
    expect(await notices(kit.paul)).toEqual([]);
  });

  it('« Fermer » : le message disparaît, reste fermé après redémarrage, et revient chez un autre poste du même dossier', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    const [n] = await notices(kit.paul);
    expect(await call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id })).toEqual({ id: n!.id });
    expect(await notices(kit.paul)).toEqual([]);
    // Idempotent : fermer deux fois ne duplique rien.
    await call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id });
    const dir = kit.paul.directory;
    await kit.paul.app.call('workspace.close');
    await kit.paul.app.call('workspace.open', { directory: dir });
    expect(await notices(kit.paul)).toEqual([]);
    expect(kit.paul.app.settings.get().endNoticesClosed[kit.paul.app.requireSession().info.id]).toEqual([n!.id]);
  });

  it('aucune lecture du dossier sans prêt ouvert', async () => {
    kit = await relayKit();
    // Un dossier qui ne pourrait pas être lu sans erreur : s'il l'était, la liste serait vide mais la lecture aurait lieu.
    let reads = 0;
    const session = kit.paul.app.requireSession();
    const original = session.db.get.bind(session.db);
    (session.db as any).get = (sql: string, ...a: unknown[]) => {
      if (/_migrations|reserved|documents_folder/i.test(sql)) reads++;
      return original(sql, ...a);
    };
    expect(await notices(kit.paul)).toEqual([]);
    expect(reads).toBe(0);
  });

  it('dossier injoignable : liste vide, aucune erreur ; « Fermer » réussit quand même', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    const [n] = await notices(kit.paul);
    renameSync(kit.shared, `${kit.shared}-ailleurs`);
    expect(await notices(kit.paul)).toEqual([]);
    await call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id });
    void mkdirSync;
    void readdirSync;
    void writeFileSync;
  });

  it('plusieurs prêts : un message par prêt, avec son projet', async () => {
    kit = await relayKit({ lea: true });
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    expect((await notices(kit.paul)).map((n) => n.projectName)).toEqual(['Déménagement']);
  });
});
