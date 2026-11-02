/**
 * T7b, étape 8 (UC-16 partiel, UC-37) : responsable et échéance d'une case, carte créée depuis une case. Valeurs absolues, refus clairs,
 * trace au Journal sans texte dans le résumé, `checklist.counts` (échéances des cases non cochées, jamais le jour courant dans le serveur),
 * droits. Aucune date du jour : dates fixes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { journalActionText } from '../../src/core/journal/action-labels';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const card = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Préparer la réunion' });
  const sibling = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Autre carte' });
  const foreign = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte de Bêta' });
  const two = await app.call('checklist.add', { itemId: card.id, text: 'Réserver la salle' });
  const three = await app.call('checklist.add', { itemId: card.id, text: 'Envoyer l’ordre du jour' });
  return { app, alpha, beta, card, sibling, foreign, cases: three.entries, two };
}
async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

describe('T7b : responsable et échéance', () => {
  it('poser, changer, effacer : valeurs absolues ; relues par `checklist.list` ; une case neuve n’en a pas', async () => {
    const { app, card, cases } = await setup();
    expect(cases[0]).toMatchObject({ assignee: null, dueOn: null, converted: false, convertedItemId: null });
    const set = await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: '  Camille  ', dueOn: '2026-03-10' });
    expect(set.entries[0]).toMatchObject({ assignee: 'Camille', dueOn: '2026-03-10' });
    // Valeurs absolues : redire la même chose ne change rien.
    const before = (await app.call('history.list', { entityId: card.id, limit: 200 })).filter((e) => e.action === 'checklist.detailsSet').length;
    await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'Camille', dueOn: '2026-03-10' });
    expect((await app.call('history.list', { entityId: card.id, limit: 200 })).filter((e) => e.action === 'checklist.detailsSet').length).toBe(before);
    const cleared = await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: '   ', dueOn: null });
    expect(cleared.entries[0]).toMatchObject({ assignee: null, dueOn: null });
    expect((await app.call('checklist.list', { itemId: card.id })).entries[1]).toMatchObject({ assignee: null, dueOn: null });
  });

  it('refus en français : date inexistante, forme hostile, nom trop long, caractère de contrôle ; rien n’est écrit', async () => {
    const { app, card, cases } = await setup();
    for (const dueOn of ['2026-02-31', '31/12/2026', '2026-03-10T08:00', '<script>alert(1)</script>']) {
      const e = await rejected(app.call('checklist.setDetails', { id: cases[0]!.id, assignee: null, dueOn }), 'VALIDATION');
      expect(e.message).toMatch(/date valide/);
    }
    await rejected(app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'x'.repeat(201), dueOn: null }), 'VALIDATION');
    await rejected(app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'a\u0000b', dueOn: null }), 'VALIDATION');
    await rejected(app.call('checklist.setDetails', { id: cases[0]!.id, assignee: null, dueOn: 'x'.repeat(100) }), 'VALIDATION');
    expect((await app.call('checklist.list', { itemId: card.id })).entries[0]).toMatchObject({ assignee: null, dueOn: null });
    await rejected(app.call('checklist.setDetails', { id: '01990000-0000-7000-8000-00000000000c', assignee: null, dueOn: null }), 'NOT_FOUND');
  });

  it('Journal : résumé sans texte (responsable, échéance ou les deux), détail dans « avant / après »', async () => {
    const { app, alpha, card, cases } = await setup();
    await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'RESPONSABLE-SECRET', dueOn: null });
    await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'RESPONSABLE-SECRET', dueOn: '2026-03-10' });
    await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: null, dueOn: '2026-04-01' });
    const events = (await app.call('history.list', { projectId: alpha.id, limit: 200 })).filter((e) => e.action === 'checklist.detailsSet');
    const summaries = events.map((e) => String((e.data as { summary: string }).summary)).sort();
    expect(summaries).toEqual([`Responsable de case changé sur ${card.ref}`, `Responsable et échéance de case changés sur ${card.ref}`, `Échéance de case changée sur ${card.ref}`].sort());
    for (const s of summaries) expect(s).not.toMatch(/SECRET|Réserver|2026/);
    expect(JSON.stringify(events.map((e) => e.data))).toContain('Responsable après');
    expect(journalActionText('checklist.detailsSet', 'checklist')).toBe('Responsable ou échéance de case changé');
  });

  it('counts : les échéances des cases non cochées, triées ; la plus proche ; cochée ou sans date : écartée ; aucun texte', async () => {
    const { app, alpha, card, cases } = await setup();
    const third = (await app.call('checklist.add', { itemId: card.id, text: 'Troisième' })).entries[2]!;
    await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: null, dueOn: '2026-05-01' });
    await app.call('checklist.setDetails', { id: cases[1]!.id, assignee: null, dueOn: '2026-03-01' });
    await app.call('checklist.setDetails', { id: third.id, assignee: null, dueOn: '2026-01-01' });
    await app.call('checklist.toggle', { id: third.id, done: true });
    const c = (await app.call('checklist.counts', { projectId: alpha.id })).counts[card.id]!;
    expect(c).toEqual({ done: 1, total: 3, nextDue: '2026-03-01', dues: ['2026-03-01', '2026-05-01'] });
    await app.call('checklist.toggle', { id: cases[1]!.id, done: true });
    expect((await app.call('checklist.counts', { projectId: alpha.id })).counts[card.id]).toMatchObject({ nextDue: '2026-05-01', dues: ['2026-05-01'] });
  });

  it('droits : un écrivain de la carte change les détails, un lecteur seul est refusé', async () => {
    const { app, alpha, cases } = await setup();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const ana = await app.call('access.createAccount', { name: 'Ana' });
    const lea = await app.call('access.createAccount', { name: 'Léa' });
    const ws = { kind: 'workspace' } as const;
    const readItem: AccessPermission = { grant: { kind: 'capability', method: 'items.get' }, scope: ws };
    const writer = await app.call('access.createRole', { name: 'Listes', permissions: [readItem, { grant: { kind: 'group', group: 'checklist' }, scope: ws }] });
    const reader = await app.call('access.createRole', { name: 'Lecture', permissions: [readItem, { grant: { kind: 'capability', method: 'checklist.list' }, scope: ws }] });
    await app.call('access.assign', { accountId: ana.id, roleId: writer.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.assign', { accountId: lea.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: ana.id });
    await app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'Ana', dueOn: '2026-03-10' });
    await app.call('access.selectAccount', { accountId: lea.id });
    await rejected(app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'Léa', dueOn: null }), 'FORBIDDEN');
    await rejected(app.call('checklist.markConverted', { id: cases[0]!.id, itemId: cases[0]!.itemId }), 'FORBIDDEN');
    expect((await app.call('checklist.list', { itemId: cases[0]!.itemId })).entries[0]).toMatchObject({ assignee: 'Ana' });
    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('carte supprimée : détails en lecture seule', async () => {
    const { app, card, cases } = await setup();
    const current = await app.call('items.get', { id: card.id });
    await app.call('items.delete', { id: card.id, rev: current.rev });
    await rejected(app.call('checklist.setDetails', { id: cases[0]!.id, assignee: 'X', dueOn: null }), 'IMMUTABLE');
    await rejected(app.call('checklist.markConverted', { id: cases[0]!.id, itemId: card.id }), 'IMMUTABLE');
  });
});

describe('T7b : noter la carte créée (markConverted)', () => {
  it('la case garde la référence ; elle n’est ni retirée ni cochée ; une seconde conversion est refusée clairement', async () => {
    const { app, alpha, card, sibling, cases } = await setup();
    const made = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Réserver la salle' });
    const r = await app.call('checklist.markConverted', { id: cases[0]!.id, itemId: made.id });
    expect(r.entries[0]).toMatchObject({ converted: true, convertedItemId: made.id, done: false, text: 'Réserver la salle' });
    expect(r.total).toBe(2);
    const e = await rejected(app.call('checklist.markConverted', { id: cases[0]!.id, itemId: sibling.id }), 'CONFLICT');
    expect(e.message).toBe('Cette case a déjà une carte.');
    expect((await app.call('checklist.list', { itemId: card.id })).entries[0]!.convertedItemId).toBe(made.id);
    const events = (await app.call('history.list', { projectId: alpha.id, limit: 200 })).filter((x) => x.action === 'checklist.converted');
    expect(events).toHaveLength(1);
    expect(String((events[0]!.data as { summary: string }).summary)).toBe(`Carte créée depuis une case de ${card.ref}`);
  });

  it('refus neutre identique : carte absente, d’un autre projet, supprimée', async () => {
    const { app, alpha, foreign, cases } = await setup();
    const gone = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'À supprimer' });
    await app.call('items.delete', { id: gone.id, rev: gone.rev });
    const messages = new Set<string>();
    for (const itemId of ['01990000-0000-7000-8000-00000000000c', foreign.id, gone.id]) {
      const e = await rejected(app.call('checklist.markConverted', { id: cases[0]!.id, itemId }), 'VALIDATION');
      messages.add(e.message);
    }
    expect([...messages]).toEqual(['Cette carte ne peut pas être liée à la case.']);
    expect((await app.call('checklist.list', { itemId: cases[0]!.itemId })).entries[0]).toMatchObject({ converted: false });
  });

  it('carte créée supprimée : la case affiche « converted » sans identifiant ; restaurée, la référence revient', async () => {
    const { app, alpha, card, cases } = await setup();
    const made = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Créée' });
    await app.call('checklist.markConverted', { id: cases[0]!.id, itemId: made.id });
    const current = await app.call('items.get', { id: made.id });
    const deleted = await app.call('items.delete', { id: made.id, rev: current.rev });
    expect((await app.call('checklist.list', { itemId: card.id })).entries[0]).toMatchObject({ converted: true, convertedItemId: null });
    await app.call('items.restore', { id: made.id, rev: deleted.rev });
    expect((await app.call('checklist.list', { itemId: card.id })).entries[0]).toMatchObject({ converted: true, convertedItemId: made.id });
  });
});
