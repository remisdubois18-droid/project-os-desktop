/**
 * CAL-j étape 1a — Demande 5 : « aujourd'hui » d'un prêt est le jour LOCAL du poste (l'horloge de la session), jamais le jour
 * UTC. À Paris, de minuit à 1 h (hiver) ou 2 h (été), le jour UTC est encore celui d'hier : une date de fin d'hier était
 * acceptée, « À rendre aujourd’hui » et « En retard » étaient dits un jour trop tard, et la fenêtre de confirmation de celui
 * qui a prêté disait « jusqu’au … » au lieu de « il devait être rendu le … ».
 *
 * Vrais modules, deux postes (Paul, Marie), horloge injectée par poste, fuseau fixé à Paris dans ce processus (précédent
 * `backup-schedule-echeances.test.ts`). Chaque essai est marqué : « rouge attendu » (ce qu'il rend avant le correctif) ou
 * « témoin » (vert avant et après).
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { todayOf } from '../../src/backend/modules/projectfile/relay';
import { lentWindowText } from '../../src/core/domain/relay-text';
import { call, relayKit, type RelayKit } from './f3-montage';

const INITIAL_TZ = process.env.TZ;
process.env.TZ = 'Europe/Paris';
beforeAll(() => {
  process.env.TZ = 'Europe/Paris';
});
afterAll(() => {
  if (INITIAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = INITIAL_TZ;
});

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const give = (until: string | null) => call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until });
async function take(path: string) {
  const insp = await call(kit.marie.app, 'projectfile.inspect', { filePath: path });
  return call(kit.marie.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint } });
}
const fail = async (p: Promise<unknown>): Promise<any> => {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('un refus était attendu');
};
const dueOf = async (s = kit.paul) => (await call(s.app, 'projectfile.relays', {}))[0].due;

describe('CAL-j 1a — le jour du poste est le jour local', () => {
  it('0. précondition : le processus compte à l’heure de Paris [témoin : vert avant et après]', () => {
    expect(new Date('2026-07-01T22:30:00.000Z').getDate()).toBe(2);
    expect(new Date('2026-12-01T23:30:00.000Z').getDate()).toBe(2);
  });

  it('1. à 00:30 heure de Paris le 2 juillet 2026, le jour du poste est le 2 juillet [rouge attendu : rend 2026-07-01]', async () => {
    kit = await relayKit({ start: '2026-07-01T22:30:00.000Z' });
    expect(todayOf(kit.paul.app.requireSession())).toBe('2026-07-02');
  });

  it('2. à 00:30 heure de Paris le 2 décembre 2026 (heure d’hiver), le jour du poste est le 2 décembre [rouge attendu : rend 2026-12-01]', async () => {
    kit = await relayKit({ start: '2026-12-01T23:30:00.000Z' });
    expect(todayOf(kit.paul.app.requireSession())).toBe('2026-12-02');
  });

  it('3. à 23:30 heure de Paris le 1er juillet, le jour du poste reste le 1er juillet [témoin : vert avant et après]', async () => {
    kit = await relayKit({ start: '2026-07-01T21:30:00.000Z' });
    expect(todayOf(kit.paul.app.requireSession())).toBe('2026-07-01');
  });

  it('4. à 00:30 le 2 juillet, une date de fin d’hier est refusée par le don, et rien n’est écrit [rouge attendu : accepté]', async () => {
    kit = await relayKit({ start: '2026-07-01T22:30:00.000Z' });
    const before = kit.state();
    await expect(give('2026-07-01')).rejects.toMatchObject({ details: { reason: 'date_invalid' } });
    expect(kit.state()).toBe(before);
    expect(kit.files()).toEqual([]);
  });

  it('5. à 00:30 le 2 juillet, une date de fin d’aujourd’hui est acceptée et la liste dit « À rendre aujourd’hui » [rouge attendu : upcoming, « À rendre le 02/07/2026 »]', async () => {
    kit = await relayKit({ start: '2026-07-01T22:30:00.000Z' });
    await give('2026-07-02');
    expect(await dueOf()).toMatchObject({ state: 'today', text: 'À rendre aujourd’hui' });
  });

  it('6. le lendemain de l’échéance à 00:30, la liste dit le retard [rouge attendu : today]', async () => {
    kit = await relayKit({ start: '2026-07-01T08:00:00.000Z' });
    await give('2026-07-01');
    kit.paul.clock.set('2026-07-01T22:30:00.000Z');
    expect(await dueOf()).toMatchObject({ state: 'overdue', days: 1 });
  });

  it('7. à 00:30 le 2 juillet, « Prolonger » refuse une date d’hier [rouge attendu : accepté]', async () => {
    kit = await relayKit({ start: '2026-07-01T08:00:00.000Z' });
    await give('2026-07-03');
    kit.paul.clock.set('2026-07-01T22:30:00.000Z');
    await expect(call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: '2026-07-01' })).rejects.toMatchObject({ details: { reason: 'date_invalid' } });
  });

  it('8. le lendemain de l’échéance à 00:30, la confirmation de celui qui a prêté dit le retard [rouge attendu : overdueDays 0, « jusqu’au 01/07/2026 »]', async () => {
    kit = await relayKit({ start: '2026-07-01T08:00:00.000Z' });
    await give('2026-07-01');
    kit.paul.clock.set('2026-07-01T22:30:00.000Z');
    const item = await call(kit.paul.app, 'items.get', { id: kit.seed.items.a1 });
    const err = await fail(call(kit.paul.app, 'items.update', { id: kit.seed.items.a1, rev: item.rev, title: 'Après minuit' }));
    expect(err.details).toMatchObject({ reason: 'lent_confirmation_required', overdueDays: 1 });
    const text = lentWindowText(err.details);
    expect(text.body).toContain('il devait être rendu le 01/07/2026');
  });

  it('9. chez Marie aussi : le lendemain de l’échéance à 00:30, sa ligne dit le retard [rouge attendu : today]', async () => {
    kit = await relayKit({ start: '2026-07-01T08:00:00.000Z' });
    const g = await give('2026-07-01');
    await take(join(kit.reserved, g.fileName));
    kit.marie.clock.set('2026-07-01T22:30:00.000Z');
    expect((await dueOf(kit.marie)).state).toBe('overdue');
  });
});
