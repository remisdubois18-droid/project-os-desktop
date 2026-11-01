/**
 * F3B partie B — non-effet (D-66, D-69 appliqués) et UC-02 : lire les messages, puis en fermer un, n'écrit **aucune ligne** de
 * l'espace (octet pour octet), ne crée aucun événement, ne change ni compteur, ni retard, ni rappel, ni le prêt (la ligne reste
 * ouverte) ; une personne qui ne partage rien ne fait aucune lecture du dossier ; l'espace d'équipe n'a ni message ni fermeture.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { endNotices } from '../../src/backend/modules/projectfile/end-notices';
import { call, relayKit, spaceFingerprint, tree, type RelayKit } from './f3-montage';
import { lend, marieGivesBack, notices, take } from './f3b-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const withoutActivity = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (/activity/i.test(k) ? undefined : x)));
const numbers = async () => ({
  portfolio: withoutActivity(await call(kit.paul.app, 'portfolio.overview', { today: '2026-11-20' })),
  items: (await call(kit.paul.app, 'items.list', { projectId: kit.seed.projectId })).map((i: any) => [i.id, i.status, i.rev]),
  relays: (await call(kit.paul.app, 'projectfile.relays', {})).map((r: any) => [r.id, r.state, r.role]),
});

describe('F3B partie B — sans effet', () => {
  it('lire puis fermer un message : espace octet pour octet inchangé, aucun événement, mêmes nombres, prêt toujours ouvert', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    const db = kit.paul.app.requireSession().db;
    const before = { space: spaceFingerprint(db), events: db.all('SELECT id FROM events').length, numbers: await numbers(), shared: tree(kit.shared) };
    const [n] = await notices(kit.paul);
    await call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id });
    await notices(kit.paul);
    expect(spaceFingerprint(db)).toBe(before.space);
    expect(db.all('SELECT id FROM events')).toHaveLength(before.events);
    expect(await numbers()).toEqual(before.numbers);
    expect(tree(kit.shared)).toEqual(before.shared);
    expect((await call(kit.paul.app, 'projectfile.relays', {})).find((r: any) => r.projectId === kit.seed.projectId).state).toBe('open');
  });

  it('UC-02 : une personne qui ne partage rien ne fait aucune lecture du dossier', async () => {
    kit = await relayKit();
    let reads = 0;
    const out = await endNotices(
      { session: kit.paul.app.requireSession(), settings: kit.paul.app.settings, profile: kit.paul.app.profile() },
      {
        readHeader: async () => {
          reads++;
          throw new Error('lecture interdite');
        },
      },
    );
    expect(out).toEqual({ notices: [] });
    expect(reads).toBe(0);
  });

  it('un prêt ouvert dont le dossier est vide : une lecture de la liste, aucun message, aucune erreur', async () => {
    kit = await relayKit();
    await lend(kit);
    expect(await notices(kit.paul)).toEqual([]);
  });

  it('espace d’équipe : ni message ni fermeture (refus team_space), rien écrit', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    const [n] = await notices(kit.paul);
    await call(kit.paul.app, 'access.enableTeam', { confirm: true });
    const before = JSON.stringify(kit.paul.app.settings.get().endNoticesClosed);
    // En équipe le prêt est inatteignable : ni lecture des messages, ni fermeture, et aucun nom ne sort.
    await expect(call(kit.paul.app, 'projectfile.endNotices', {})).rejects.toMatchObject({ details: { reason: 'team_space' } });
    await expect(call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id })).rejects.toMatchObject({ details: { reason: 'team_space' } });
    expect(JSON.stringify(kit.paul.app.settings.get().endNoticesClosed)).toBe(before);
  });
});
