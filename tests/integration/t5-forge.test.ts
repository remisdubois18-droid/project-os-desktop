/**
 * T5a, leçon 2 de l'audit croisé (D-60 (14)) : opérations **forgées** de `board.moveCards` et `label.setOnCards`, **au point** (l'API).
 * Une seule carte, colonne ou étiquette d'un autre projet, une forme hostile, une carte supprimée, 501 cartes ou une carte d'un type
 * hors de la vue refuse la liste **en entier** : rien n'est écrit, aucune ligne au Journal. Au rejeu chez un second poste :
 * `t5-deux-postes`. Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const VIEW = 'kanban';
const NIL = '00000000-0000-4000-8000-000000000000';

async function refused(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect(['VALIDATION', 'NOT_FOUND', 'IMMUTABLE', 'FORBIDDEN']).toContain((e as PosError).code);
    return e as PosError;
  }
  throw new Error('Refus attendu');
}

async function setup() {
  env = testEnv();
  const app: BackendApp = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  def.objectTypes.push({ ...structuredClone(def.objectTypes[0]!), key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N' });
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const libre = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre', methodKey: 'essai.libre' });
  const col = async (projectId: string, label: string, rank: string) => (await app.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label, rank }] })).columns.find((c) => c.label === label)!;
  const card = async (projectId: string, title: string, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title }))!;
  const mine = await col(libre.id, 'Mienne', '00000001V');
  const dest = await col(libre.id, 'Arrivée', '00000002V');
  const foreign = await col(autre.id, 'Étrangère', '00000001V');
  const other = await app.call('board.createColumns', { projectId: autre.id, viewKey: 'liste', columns: [{ label: 'Autre vue', rank: '00000009V' }] }).then(() => null, () => null);
  void other;
  const ok = await card(libre.id, 'Carte valable');
  await app.call('board.placeCard', { itemId: ok.id, viewKey: VIEW, columnId: mine.id, rank: 'a1' });
  const l1 = (await app.call('label.create', { projectId: libre.id, name: 'Mienne', color: 'rouge' })).labels[0]!;
  const l2 = (await app.call('label.create', { projectId: autre.id, name: 'Étrangère', color: 'rouge' })).labels[0]!;
  return { app, libre, autre, mine, dest, foreign, ok, foreignCard: await card(autre.id, 'Carte étrangère'), note: await card(libre.id, 'Note', 'note'), l1, l2 };
}
const state = (app: BackendApp) =>
  JSON.stringify([
    app.requireSession().db.all('SELECT item_id, column_id FROM board_placements ORDER BY item_id'),
    app.requireSession().db.all('SELECT id, rank, rev FROM items ORDER BY id'),
    app.requireSession().db.all('SELECT item_id, label_id FROM label_assignments'),
    app.requireSession().db.all(`SELECT action FROM events WHERE action IN ('board.cardMoved','label.attached','label.detached')`),
  ]);

describe('T5a : board.moveCards forgée au point', () => {
  it('refusée en entier : carte d’un autre projet (seule ou mêlée), colonne d’un autre projet, carte supprimée, type hors de la vue, 501 cartes, formes hostiles', async () => {
    const s = await setup();
    const { app, libre, dest, foreign, ok, foreignCard, note } = s;
    const before = state(app);
    const good = { itemId: ok.id, columnId: dest.id, rank: 'z1' };
    const cases: [string, unknown][] = [
      ['autre projet', [{ itemId: foreignCard.id, columnId: dest.id, rank: 'z1' }]],
      ['mêlée', [good, { itemId: foreignCard.id, columnId: dest.id, rank: 'z2' }]],
      ['mêlée inverse', [{ itemId: foreignCard.id, columnId: dest.id, rank: 'z2' }, good]],
      ['colonne d’un autre projet', [{ itemId: ok.id, columnId: foreign.id, rank: 'z1' }]],
      ['colonne d’un autre projet mêlée', [good, { itemId: ok.id, columnId: foreign.id, rank: 'z1' }]],
      ['colonne inexistante', [{ itemId: ok.id, columnId: NIL, rank: 'z1' }]],
      ['carte inexistante', [good, { itemId: NIL, columnId: dest.id, rank: 'z2' }]],
      ['type hors de la vue', [good, { itemId: note.id, columnId: dest.id, rank: 'z2' }]],
      ['501 cartes', Array.from({ length: 501 }, () => good)],
      ['doublon', [good, good]],
      ['identifiant vide', [{ itemId: '', columnId: dest.id, rank: 'z1' }]],
      ['__proto__', [{ itemId: '__proto__', columnId: dest.id, rank: 'z1' }]],
      ['10 000 signes', [{ itemId: 'x'.repeat(10_000), columnId: dest.id, rank: 'z1' }]],
      ['chemin', [{ itemId: '../x', columnId: dest.id, rank: 'z1' }]],
      ['octet nul', [{ itemId: 'a\u0000b', columnId: dest.id, rank: 'z1' }]],
      ['rang hostile', [{ itemId: ok.id, columnId: dest.id, rank: 'é!' }]],
      ['rang géant', [{ itemId: ok.id, columnId: dest.id, rank: 'z'.repeat(129) }]],
      ['objet au lieu d’un tableau', { itemId: ok.id, columnId: dest.id, rank: 'z1' }],
      ['clé en plus', [{ ...good, extra: true }]],
    ];
    for (const [name, cards] of cases) {
      let thrown: unknown = null;
      try {
        await app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards } as never);
      } catch (e) {
        thrown = e;
      }
      expect(thrown, `accepté : ${name}`).toBeInstanceOf(PosError);
      expect(state(app), name).toBe(before);
    }
    // vue inconnue, projet étranger
    await refused(app.call('board.moveCards', { projectId: libre.id, viewKey: 'liste', cards: [good] }));
    await refused(app.call('board.moveCards', { projectId: s.autre.id, viewKey: VIEW, cards: [good] }));
    expect(state(app)).toBe(before);
    const g = await app.call('items.get', { id: ok.id });
    await app.call('items.delete', { id: ok.id, rev: g.rev });
    await refused(app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [good] }));
  });
});

describe('T5a : label.setOnCards forgée au point', () => {
  it('refusée en entier : étiquette ou carte d’un autre projet (seule ou mêlée), formes hostiles, 501 cartes, valeur non booléenne', async () => {
    const { app, libre, ok, foreignCard, l1, l2 } = await setup();
    const before = state(app);
    const base = { projectId: libre.id, labelId: l1.id, itemIds: [ok.id], attached: true };
    const cases: [string, unknown][] = [
      ['étiquette étrangère', { ...base, labelId: l2.id }],
      ['carte étrangère', { ...base, itemIds: [foreignCard.id] }],
      ['mêlée', { ...base, itemIds: [ok.id, foreignCard.id] }],
      ['étiquette inconnue', { ...base, labelId: NIL }],
      ['carte inconnue', { ...base, itemIds: [ok.id, NIL] }],
      ['liste vide', { ...base, itemIds: [] }],
      ['501 cartes', { ...base, itemIds: Array.from({ length: 501 }, () => ok.id) }],
      ['doublon', { ...base, itemIds: [ok.id, ok.id] }],
      ['forme hostile', { ...base, itemIds: ['__proto__'] }],
      ['10 000 signes', { ...base, itemIds: ['x'.repeat(10_000)] }],
      ['objet au lieu d’une liste', { ...base, itemIds: ok.id }],
      ['valeur non booléenne', { ...base, attached: 'oui' }],
      ['clé en plus', { ...base, extra: 1 }],
      ['projet étranger', { ...base, projectId: s2(libre.id) }],
    ];
    for (const [name, params] of cases) {
      let thrown: unknown = null;
      try {
        await app.call('label.setOnCards', params as never);
      } catch (e) {
        thrown = e;
      }
      expect(thrown, `accepté : ${name}`).toBeInstanceOf(PosError);
      expect(state(app), name).toBe(before);
    }
  });
});
const s2 = (id: string): string => id.replace(/.$/, (c) => (c === '0' ? '1' : '0'));
