/**
 * F3B — non-effet (D-66, D-69 appliqués) : ni la présence d'un relais ni un accord ne changent les compteurs du portefeuille, les
 * éléments en retard, l'empreinte du corps d'un fichier fabriqué, ni l'historique (hors la trace d'accord). Écrit dans la même passe.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

/** Retire les champs d'activité (la trace d'accord devient la dernière activité, dit au guide) : les NOMBRES restent. */
const withoutActivity = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (/activity/i.test(k) ? undefined : x)));

async function observed(k: RelayKit, n: string) {
  const app = k.paul.app;
  return {
    portfolio: withoutActivity(await call(app, 'portfolio.overview', { today: '2026-11-20' })),
    items: (await call(app, 'items.list', { projectId: k.seed.projectId })).map((i: any) => [i.id, i.title === 'Sonde' ? 'S' : i.status, i.rev]),
    body: (await call(app, 'projectfile.build', { projectId: k.seed.projectId, filePath: join(k.env.root, `corps-${n}.posprojet`), plain: true })).bodySha256,
    head: (await call(app, 'projects.get', { id: k.seed.projectId })).project.rev,
  };
}

describe('F3B — sans effet sur les nombres, les retards, le corps du fichier', () => {
  it('relais ouvert, puis accord : mêmes compteurs, mêmes retards, même corps de fichier', async () => {
    kit = await relayKit();
    const before = await observed(kit, 'avant');
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const lent = await observed(kit, 'prete');
    expect(lent).toEqual(before);
    // Un accord sans modification (jeton d'un refus) : la trace est la seule différence, jamais un nombre.
    let err: any;
    try {
      const it = await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 });
      await call(kit.paul.app, 'items.update', { id: kit.seed.items.a1, rev: it.rev, title: it.title });
    } catch (e) {
      err = e;
    }
    await call(kit.paul.app, 'projectfile.confirmLentWrite', { projectId: kit.seed.projectId, token: err.details.token });
    const confirmed = await observed(kit, 'accord');
    expect(confirmed).toEqual(before);
    const traces = kit.paul.app.requireSession().db.all<any>("SELECT action FROM events WHERE action = 'relay_write_confirmed'");
    expect(traces).toHaveLength(1);
  });
});
