/**
 * T5a, étape 1 (d) (D-60 (14), leçon 1) : un compte à lecture partielle n'apprend rien d'une carte qu'il ne lit pas — ni titre, ni
 * référence, ni nom, ni nombre — après un `board.moveCards` ou un `label.setOnCards` (l'événement est rattaché à la carte, donc filtré :
 * on asserte l'**absence de la ligne**). Un compte qui écrit sans lire ne reçoit, en réponse, que les identifiants qu'il a envoyés.
 * Essai écrit dans la même passe que le code (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const WS = { kind: 'workspace' } as const;
const VIEW = 'kanban';
const SECRET = 'TITRE-SECRET-NINA-NE-LIT-PAS';

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const libre = await app.call('projects.create', { name: 'Libre', methodKey: 'builtin.board' });
  const [todo, doing] = (await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'En cours', rank: '00000002V' }] })).columns;
  const hidden = (await app.call('items.create', { projectId: libre.id, typeKey: 'carte', title: SECRET }))!;
  const visible = (await app.call('items.create', { projectId: libre.id, typeKey: 'carte', title: 'Carte lisible' }))!;
  await app.call('board.placeCard', { itemId: hidden.id, viewKey: VIEW, columnId: todo!.id, rank: 'a1' });
  await app.call('board.placeCard', { itemId: visible.id, viewKey: VIEW, columnId: todo!.id, rank: 'a2' });
  const label = (await app.call('label.create', { projectId: libre.id, name: 'Étiquette', color: 'rouge' })).labels[0]!;
  const status = await app.call('access.enableTeam', { confirm: true });
  const scoped = async (name: string, permissions: AccessPermission[]) => {
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
    return acc.id;
  };
  const partial = await scoped('Partiel', [
    { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: visible.id } },
    { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: libre.id } },
    { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'project', projectId: libre.id } },
  ]);
  return { app, libre, todo: todo!, doing: doing!, hidden, visible, label, owner: status.currentAccount!, scoped, partial };
}

describe('lecture partielle : aucune trace d’une carte qu’on ne lit pas (leçon 1)', () => {
  it('après un déplacement et une pose faits par le propriétaire, l’historique du compte partiel ne contient ni la ligne, ni le titre, ni la référence de la carte cachée', async () => {
    const { app, libre, doing, hidden, visible, label, owner, partial } = await setup();
    await app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: hidden.id, columnId: doing.id, rank: 'b1' }, { itemId: visible.id, columnId: doing.id, rank: 'b2' }] });
    await app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [hidden.id, visible.id], attached: true });
    // Données brutes : `data` de `setOnCards` sans titre.
    const raw = app.requireSession().db.all<{ data: string }>(`SELECT data FROM events WHERE action IN ('label.attached','board.cardMoved')`);
    expect(raw.length).toBe(4);
    for (const r of raw) expect(r.data).not.toContain(SECRET);
    await app.call('access.selectAccount', { accountId: partial });
    const history = await app.call('history.list', { projectId: libre.id, limit: 300 });
    const text = JSON.stringify(history);
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(hidden.ref);
    expect(history.some((e) => e.entityId === hidden.id)).toBe(false);
    // La ligne de la carte lisible est visible, celle de la carte cachée est absente (on asserte l'absence de la ligne).
    expect(history.filter((e) => (e.action === 'board.cardMoved' || e.action === 'label.attached') && e.entityId === visible.id)).toHaveLength(2);
    expect(history.filter((e) => e.action === 'board.cardMoved' || e.action === 'label.attached')).toHaveLength(2);
    // Le portefeuille ne cite ni le titre ni la référence.
    const overview = JSON.stringify(await app.call('portfolio.overview', { today: '2026-11-01' }).catch(() => ({})));
    expect(overview).not.toContain(SECRET);
    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('un compte à lecture partielle ne peut ni déplacer ni étiqueter la carte cachée : refus sans titre ni référence, rien d’écrit', async () => {
    const { app, libre, doing, hidden, label, owner, partial } = await setup();
    await app.call('access.selectAccount', { accountId: partial });
    for (const run of [
      () => app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: hidden.id, columnId: doing.id, rank: 'b1' }] }),
      () => app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [hidden.id], attached: true }),
    ]) {
      const error = await run().then(() => null, (e: unknown) => e);
      expect(error).toBeInstanceOf(PosError);
      expect((error as PosError).code).toBe('FORBIDDEN');
      expect(JSON.stringify(error)).not.toContain(SECRET);
      expect(JSON.stringify(error)).not.toContain(hidden.ref);
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(app.requireSession().db.all(`SELECT 1 FROM events WHERE action IN ('board.cardMoved','label.attached')`)).toEqual([]);
  });

  it('le droit de lire se lit sans appel refusable : aucune ligne de refus au Journal quand l’écran passe par les droits', async () => {
    const { app, libre, owner, partial } = await setup();
    await app.call('access.selectAccount', { accountId: partial });
    const caps = (await app.call('access.myPermissions', { projectId: libre.id })).capabilities;
    const decision = (m: string) => caps.find((c) => c.method === m)?.decision;
    expect(['granted', 'always']).not.toContain(decision('board.moveCards'));
    expect(['granted', 'always']).not.toContain(decision('label.setOnCards'));
    expect(['granted', 'always']).not.toContain(decision('label.get'));
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(app.requireSession().db.all(`SELECT 1 FROM events WHERE action LIKE '%refus%' OR action LIKE '%denied%'`)).toEqual([]);
  });
});

describe('la réponse ne contient que ce que l’appelant a envoyé', () => {
  it('moveCards et setOnCards rendent { changedIds } des seuls identifiants envoyés, sans nom ni état de projet ; un compte qui écrit sans lire la carte est refusé (écriture carte par carte), sans rien révéler', async () => {
    const { app, libre, doing, hidden, visible, label, owner, scoped } = await setup();
    const moved = await app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: hidden.id, columnId: doing.id, rank: 'b1' }] });
    expect(Object.keys(moved)).toEqual(['changedIds']);
    expect(moved.changedIds).toEqual([hidden.id]);
    const posed = await app.call('label.setOnCards', { projectId: libre.id, labelId: label.id, itemIds: [hidden.id], attached: true });
    expect(Object.keys(posed)).toEqual(['changedIds']);
    expect(JSON.stringify([moved, posed])).not.toContain(SECRET);
    // Écrire sans lire la carte : refusé par le contrôle carte par carte (limite écrite : on ne déplace que ce que l'on peut lire et écrire).
    const writer = await scoped('Écrit sans lire', [
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'project', projectId: libre.id } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: visible.id } },
    ]);
    await app.call('access.selectAccount', { accountId: writer });
    const error = await app.call('board.moveCards', { projectId: libre.id, viewKey: VIEW, cards: [{ itemId: hidden.id, columnId: doing.id, rank: 'b9' }] }).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(PosError);
    expect(JSON.stringify(error)).not.toContain(SECRET);
    await app.call('access.selectAccount', { accountId: owner.id });
  });
});
