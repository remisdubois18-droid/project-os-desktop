/**
 * D2B, étape 2 (UC-42) : commentaires d'une carte sur deux postes et un point réels, en processus (forme de
 * `checklists-deux-postes`). Postes : A (Camille), C (second poste de Camille), N (Nina), point réel. Preuves : un
 * commentaire arrive à l'identique (même identifiant, même texte, même auteur) ; ajouts simultanés rangés dans le même ordre
 * partout, sans conflit présenté ni opération reçue en échec ; modification et suppression suivies ; suppression suivie d'une
 * modification du même auteur sur l'autre poste (refusée, texte versé au dossier de récupération, trois bases identiques,
 * sans texte) ; opérations forgées (auteur, bornes) refusées au point ; droit retiré entre le geste et l'envoi ; poste ancien.
 * Les lignes sont comparées sans leurs colonnes d'heure (elles diffèrent de quelques millisecondes entre l'origine et le rejeu).
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { enteredValues } from '../../src/backend/modules/sync/recovery-fields';
import { COMMENT_MAX_PER_ITEM, COMMENT_TEXT_MAX } from '../../src/core/domain/card-notes';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
  env?.cleanup();
});

function app(name: string, modules: readonly BackendModule[] = BACKEND_MODULES): BackendApp {
  const wrapped: BackendModule[] = modules.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => m.createHandlers!(ctx) } : m));
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: wrapped });
}

interface Line { id: string; item_id: string; project_id: string; author_id: string; text: string; created_by: string; deleted_by: string | null; edited: number; deleted: number }
/** Lignes sans leurs colonnes d'heure. */
const LINES = (x: BackendApp): Line[] =>
  x.requireSession().db.all<Line>(
    `SELECT id, item_id, project_id, author_id, text, created_by, deleted_by, (edited_at IS NOT NULL) AS edited, (deleted_at IS NOT NULL) AS deleted FROM card_comments ORDER BY id`,
  );
const q = <T>(x: BackendApp, sql: string, ...args: unknown[]) => x.requireSession().db.all<T>(sql, ...args);
const failedHere = (x: BackendApp) => q<{ method: string; error: string }>(x, `SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

async function world(opts: { modulesC?: readonly BackendModule[] } = {}) {
  env = testEnv();
  const root = env.root;
  const a = app('A');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const nina = await a.call('access.createAccount', { name: 'Nina' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  authority = new PointAuthority(p, pointDir);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const camilleToken = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token;
  await a.call('sync.setToken', { token: camilleToken });
  await a.call('sync.register');
  const ninaToken = (await a.call('sync.issueAccountToken', { accountId: nina.id, bootstrapToken: BOOT })).token;
  const n = app('N');
  await n.call('sync.join', { url, profile: 'poste', token: ninaToken, directory: join(root, 'espaces', 'N') });
  await n.call('access.selectAccount', { accountId: nina.id });
  const c = app('C', opts.modulesC ?? BACKEND_MODULES);
  await c.call('sync.join', { url, profile: 'poste', token: camilleToken, directory: join(root, 'espaces', 'C') });
  await c.call('access.selectAccount', { accountId: camille.id });
  const project = await a.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
  await a.call('access.shareProject', { projectId: project.id, accountId: nina.id, level: 'write' });
  const card = await a.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Livrer la version' });
  const sync = async (x: BackendApp) => {
    const run = await x.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(failedHere(x)).toEqual([]);
    return run;
  };
  const settle = async (...xs: BackendApp[]) => {
    for (let i = 0; i < 3; i++) for (const x of xs) await sync(x);
  };
  await settle(a, n, c);
  expect(q(c, 'SELECT id FROM items WHERE id = ?', card.id)).toHaveLength(1);
  expect(q(n, 'SELECT id FROM items WHERE id = ?', card.id)).toHaveLength(1);
  return { a, c, n, p, camille, nina, project, card, sync, settle };
}

type World = Awaited<ReturnType<typeof world>>;
const identical = (w: World) => {
  const atPoint = LINES(w.p);
  expect(LINES(w.a)).toEqual(atPoint);
  expect(LINES(w.c)).toEqual(atPoint);
  expect(LINES(w.n)).toEqual(atPoint);
  return atPoint;
};

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => q<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
function forge(a: BackendApp, from: OpRow, id: string, params: unknown, createdIds: string[]): void {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, method, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id, JSON.stringify(params), JSON.stringify(createdIds), from.id,
  );
}
const stateOf = (x: BackendApp, id: string) => {
  const r = q<{ state: string; error: string | null }>(x, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
};
const recoveryText = (x: BackendApp) => q<{ payload: string | null }>(x, 'SELECT payload FROM sync_recovery_items').map((r) => r.payload ?? '').join('\n');

describe('D2B : commentaires sur deux postes et un point', () => {
  it('un commentaire ajouté sur A arrive sur C, N et au point à l’identique ; modifié puis supprimé, il suit partout (texte effacé partout)', async () => {
    const w = await world();
    const added = (await w.a.call('comment.add', { itemId: w.card.id, text: 'Premier commentaire\navec deux lignes' })).comments[0]!;
    await w.settle(w.a, w.n, w.c);
    const [row] = identical(w);
    expect(row).toMatchObject({ id: added.id, text: 'Premier commentaire\navec deux lignes', created_by: 'Camille', author_id: w.camille.id, edited: 0, deleted: 0 });
    const onN = (await w.n.call('comment.list', { itemId: w.card.id })).comments[0]!;
    expect(onN).toMatchObject({ id: added.id, text: 'Premier commentaire\navec deux lignes', authorName: 'Camille', mine: false });
    expect((await w.c.call('comment.list', { itemId: w.card.id })).comments[0]!.mine).toBe(true); // même compte, autre poste

    await w.a.call('comment.edit', { id: added.id, text: 'Commentaire corrigé' });
    await w.settle(w.a, w.n, w.c);
    expect(identical(w)[0]).toMatchObject({ text: 'Commentaire corrigé', edited: 1 });
    expect((await w.n.call('comment.list', { itemId: w.card.id })).comments[0]!.text).toBe('Commentaire corrigé');

    await w.c.call('comment.remove', { id: added.id });
    await w.settle(w.a, w.n, w.c);
    expect(identical(w)[0]).toMatchObject({ text: '', deleted: 1, deleted_by: 'Camille' });
    const seen = await w.n.call('comment.list', { itemId: w.card.id });
    expect(seen.count).toBe(0);
    expect(seen.comments[0]).toMatchObject({ text: '', deletedBy: 'Camille' });
    for (const x of [w.a, w.c, w.n, w.p]) expect(JSON.stringify(LINES(x))).not.toContain('Commentaire corrigé');
    expect(failedHere(w.p)).toEqual([]);
  }, 240_000);

  it('deux commentaires ajoutés en même temps sur A et N : les deux partout, même ordre, aucun conflit présenté, aucune opération reçue en échec', async () => {
    const w = await world();
    await w.a.call('comment.add', { itemId: w.card.id, text: 'De Camille, sur A' });
    await w.n.call('comment.add', { itemId: w.card.id, text: 'De Nina, sur N' });
    await w.c.call('comment.add', { itemId: w.card.id, text: 'De Camille, sur C' });
    await w.settle(w.a, w.n, w.c);
    const rows = identical(w);
    expect(rows.map((r) => r.text).sort()).toEqual(['De Camille, sur A', 'De Camille, sur C', 'De Nina, sur N']);
    const order = (x: BackendApp) => x.call('comment.list', { itemId: w.card.id }).then((t) => t.comments.map((c) => c.id));
    const ids = await order(w.a);
    expect(await order(w.n)).toEqual(ids);
    expect(await order(w.c)).toEqual(ids);
    expect(ids).toEqual([...ids].sort()); // l'ordre du fil est celui de l'identifiant
    for (const x of [w.a, w.c, w.n]) expect((await x.call('sync.journal')).divergences).toEqual([]);
    for (const x of [w.a, w.c, w.n, w.p]) expect(failedHere(x)).toEqual([]);
  }, 240_000);

  it('suppression sur A, modification du même auteur sur C avant la synchronisation : refusée au point et au rejeu, texte gardé au journal de synchronisation du poste, trois bases à la même ligne supprimée sans texte', async () => {
    const w = await world();
    const added = (await w.a.call('comment.add', { itemId: w.card.id, text: 'Avant tout' })).comments[0]!;
    await w.settle(w.a, w.n, w.c);
    await w.a.call('comment.remove', { id: added.id });
    await w.c.call('comment.edit', { id: added.id, text: 'TEXTE ECRIT SUR C APRES LA SUPPRESSION' });
    await w.settle(w.a, w.n, w.c);
    const rows = identical(w);
    expect(rows[0]).toMatchObject({ id: added.id, text: '', deleted: 1 });
    for (const x of [w.a, w.c, w.n, w.p]) expect(JSON.stringify(LINES(x))).not.toContain('TEXTE ECRIT SUR C');
    const op = opsOf(w.c, 'comment.edit').at(-1)!;
    expect(stateOf(w.c, op.id)).toMatchObject({ state: 'refused', error: { code: 'IMMUTABLE' } });
    // Constat de l'étape 2 : une écriture refusée pour une règle (et non par un conflit ni une perte de droit) reste au journal de
    // synchronisation du poste, texte compris (état « refusée ») ; le dossier de récupération n'est rempli qu'au réalignement
    // du poste (`recovery.ts`, `addOperations`), qui verse alors `text` puisque `comment.edit` est classé `whole`.
    expect(JSON.parse(op.params!)).toEqual({ id: added.id, text: 'TEXTE ECRIT SUR C APRES LA SUPPRESSION' });
    expect(enteredValues('comment.edit', JSON.parse(op.params!), { created: false, changes: null, transactions: 1 }).values).toEqual({ text: 'TEXTE ECRIT SUR C APRES LA SUPPRESSION' });
    // le texte refusé n'est jamais rendu aux autres postes
    expect(JSON.stringify(q(w.a, 'SELECT params FROM sync_ops'))).not.toContain('TEXTE ECRIT SUR C');
    expect(recoveryText(w.a)).not.toContain('TEXTE ECRIT SUR C');
  }, 240_000);

  it('modification puis retrait : le texte modifié est effacé comme l’ancien, partout', async () => {
    const w = await world();
    const added = (await w.a.call('comment.add', { itemId: w.card.id, text: 'ANCIEN TEXTE' })).comments[0]!;
    await w.a.call('comment.edit', { id: added.id, text: 'NOUVEAU TEXTE' });
    await w.a.call('comment.remove', { id: added.id });
    await w.settle(w.a, w.n, w.c);
    expect(identical(w)[0]).toMatchObject({ text: '', deleted: 1 });
    for (const x of [w.a, w.c, w.n, w.p]) {
      const all = JSON.stringify(LINES(x));
      expect(all).not.toContain('ANCIEN TEXTE');
      expect(all).not.toContain('NOUVEAU TEXTE');
    }
  }, 240_000);

  it('retraits doubles (A et C avant la synchronisation) : sans effet supplémentaire ni échec', async () => {
    const w = await world();
    const added = (await w.a.call('comment.add', { itemId: w.card.id, text: 'À supprimer deux fois' })).comments[0]!;
    await w.settle(w.a, w.n, w.c);
    await w.a.call('comment.remove', { id: added.id });
    await w.c.call('comment.remove', { id: added.id });
    await w.settle(w.a, w.n, w.c);
    expect(identical(w)[0]).toMatchObject({ text: '', deleted: 1 });
    for (const x of [w.a, w.c, w.n, w.p]) expect(failedHere(x)).toEqual([]);
  }, 240_000);

  it('N (autre compte) ne modifie ni ne supprime le commentaire de A ; opération forgée portant le commentaire d’un autre : refusée au rejeu, texte intact', async () => {
    const w = await world();
    const theirs = (await w.a.call('comment.add', { itemId: w.card.id, text: 'Texte de Camille' })).comments[0]!;
    const mine = (await w.n.call('comment.add', { itemId: w.card.id, text: 'Texte de Nina' })).comments[1] ?? (await w.n.call('comment.list', { itemId: w.card.id })).comments.at(-1)!;
    await w.n.call('comment.edit', { id: mine.id, text: 'Texte de Nina, corrigé' });
    await w.settle(w.a, w.n, w.c);
    await expect(w.n.call('comment.edit', { id: theirs.id, text: 'Piraté' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.n.call('comment.remove', { id: theirs.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Forge : l'opération de Nina vise le commentaire de Camille (le point la rejoue sous le compte de Nina).
    const template = opsOf(w.n, 'comment.edit').at(-1)!;
    forge(w.n, template, 'op-forgee-modif', { id: theirs.id, text: 'PIRATE FORGE' }, []);
    const removal = opsOf(w.n, 'comment.edit').at(-1)!;
    forge(w.n, removal, 'op-forgee-retrait', { id: theirs.id }, []);
    w.n.requireSession().db.run(`UPDATE sync_ops SET method = 'comment.remove' WHERE id = 'op-forgee-retrait'`);
    await w.n.call('sync.syncNow');
    await w.settle(w.a, w.n, w.c);
    expect(stateOf(w.n, 'op-forgee-modif')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    expect(stateOf(w.n, 'op-forgee-retrait')).toMatchObject({ state: 'refused', error: { code: 'FORBIDDEN' } });
    for (const x of [w.a, w.c, w.n, w.p]) {
      expect(LINES(x).find((r) => r.id === theirs.id)).toMatchObject({ text: 'Texte de Camille', deleted: 0 });
      expect(JSON.stringify(LINES(x))).not.toContain('PIRATE FORGE');
    }
    identical(w);
  }, 240_000);

  it('opérations forgées au-delà d’une borne : 501ᵉ commentaire et texte de 2 001 caractères refusés au point, jamais distribués', async () => {
    const w = await world();
    const seed = (await w.n.call('comment.add', { itemId: w.card.id, text: 'Modèle de l’opération' })).comments.at(-1)!;
    await w.settle(w.a, w.n, w.c);
    // 499 lignes de plus, posées à l'identique sur les quatre bases (état antérieur : 500 commentaires).
    for (const x of [w.a, w.c, w.n, w.p]) {
      for (let i = 1; i < COMMENT_MAX_PER_ITEM; i++) {
        x.requireSession().db.run(
          `INSERT INTO card_comments (id, item_id, project_id, author_id, text, edited_at, deleted_at, deleted_by, created_at, created_by, updated_at, updated_by)
           VALUES (?, ?, ?, 'x', ?, NULL, NULL, NULL, 'now', 'x', 'now', 'x')`,
          `01990000-0000-7000-8000-${String(i).padStart(12, '0')}`, w.card.id, w.project.id, `c${i}`,
        );
      }
    }
    expect(LINES(w.p)).toHaveLength(COMMENT_MAX_PER_ITEM);
    const template = opsOf(w.n, 'comment.add').at(-1)!;
    const extra = newId();
    forge(w.n, template, 'op-forgee-501', { itemId: w.card.id, text: 'Le 501ᵉ' }, [extra]);
    await w.n.call('sync.syncNow');
    expect(stateOf(w.n, 'op-forgee-501')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    // texte trop long : sur une carte de la même taille, la borne de longueur est aussi tenue par le point
    await w.p.requireSession().db.run('DELETE FROM card_comments WHERE id <> ?', seed.id);
    for (const x of [w.a, w.c, w.n]) x.requireSession().db.run('DELETE FROM card_comments WHERE id <> ?', seed.id);
    forge(w.n, template, 'op-forgee-longue', { itemId: w.card.id, text: 'a'.repeat(COMMENT_TEXT_MAX + 1) }, [newId()]);
    await w.n.call('sync.syncNow');
    expect(stateOf(w.n, 'op-forgee-longue')).toMatchObject({ state: 'refused', error: { code: 'VALIDATION' } });
    for (const x of [w.p, w.a, w.c]) await x.call('sync.syncNow').catch(() => undefined);
    for (const x of [w.a, w.c, w.p]) expect(q(x, `SELECT id FROM card_comments WHERE text IN ('Le 501ᵉ') OR length(text) > ?`, COMMENT_TEXT_MAX)).toEqual([]);
  }, 240_000);

  it('droit retiré entre le geste et l’envoi : refusé au point, le texte tapé est versé au dossier de récupération', async () => {
    const w = await world();
    await w.n.call('comment.add', { itemId: w.card.id, text: 'Avant la perte du droit' });
    await w.settle(w.a, w.n, w.c);
    await w.n.call('comment.add', { itemId: w.card.id, text: 'TEXTE TAPE SANS DROIT ENVOYABLE' });
    await w.a.call('access.shareProject', { projectId: w.project.id, accountId: w.nina.id, level: 'none' });
    await w.settle(w.a, w.c);
    await w.n.call('sync.syncNow');
    await w.settle(w.a, w.n, w.c);
    expect(recoveryText(w.n)).toContain('TEXTE TAPE SANS DROIT ENVOYABLE');
    for (const x of [w.a, w.c, w.p]) expect(JSON.stringify(LINES(x))).not.toContain('TEXTE TAPE SANS DROIT');
  }, 240_000);

  it('carte supprimée puis restaurée sur A : le fil revient sur N et C', async () => {
    const w = await world();
    await w.a.call('comment.add', { itemId: w.card.id, text: 'Gardé' });
    const cur = await w.a.call('items.get', { id: w.card.id });
    const deleted = await w.a.call('items.delete', { id: w.card.id, rev: cur.rev });
    await w.settle(w.a, w.n, w.c);
    await expect(w.n.call('comment.add', { itemId: w.card.id, text: 'Pendant la suppression' })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await w.a.call('items.restore', { id: w.card.id, rev: deleted.rev });
    await w.settle(w.a, w.n, w.c);
    expect((await w.n.call('comment.list', { itemId: w.card.id })).comments.map((c) => c.text)).toEqual(['Gardé']);
    expect((await w.c.call('comment.list', { itemId: w.card.id })).comments.map((c) => c.text)).toEqual(['Gardé']);
    identical(w);
  }, 240_000);

  it('poste plus ancien (sans comment.add) : l’opération est sautée et tracée, sans arrêt (R-ANCIEN)', async () => {
    const older = BACKEND_MODULES.map((m) =>
      m.id === 'comments'
        ? { ...m, createHandlers: (ctx: ModuleContext) => { const h = { ...m.createHandlers!(ctx) }; delete (h as Record<string, unknown>)['comment.add']; return h; } }
        : m,
    );
    const w = await world({ modulesC: older });
    await w.a.call('comment.add', { itemId: w.card.id, text: 'Reçu par un poste ancien' });
    const later = await w.a.call('items.create', { projectId: w.project.id, typeKey: 'action', title: 'Après' });
    for (let i = 0; i < 3; i++) for (const x of [w.a, w.c]) await x.call('sync.syncNow');
    const journal = await w.c.call('sync.journal');
    expect(journal.received.failed).toEqual([expect.objectContaining({ method: 'comment.add', error: { code: 'UNSUPPORTED', message: 'Opération inconnue : comment.add.' } })]);
    expect(journal.divergences).toEqual([]);
    expect(LINES(w.c)).toHaveLength(0);
    expect(q(w.c, 'SELECT id FROM items WHERE id = ?', later.id)).toHaveLength(1);
    expect(LINES(w.a)).toHaveLength(1);
  }, 240_000);

  it('limite constatée : deux postes qui modifient le même commentaire avant la synchronisation — état observé, puis une écriture suivante les rejoint', async () => {
    const w = await world();
    const added = (await w.a.call('comment.add', { itemId: w.card.id, text: 'Départ' })).comments[0]!;
    await w.settle(w.a, w.n, w.c);
    await w.a.call('comment.edit', { id: added.id, text: 'Version écrite sur A' });
    await w.c.call('comment.edit', { id: added.id, text: 'Version écrite sur C' });
    await w.settle(w.a, w.n, w.c);
    const texts = [w.a, w.c, w.n, w.p].map((x) => LINES(x)[0]!.text);
    // Résultat observé et fixé par l'essai (ordre de synchronisation A, N, C ; textes de A, C, N puis du point) : le point, A et
    // N gardent la dernière écriture reçue au point (celle de C) ; C, qui rejoue l'écriture de A reçue après la sienne, garde
    // celle de A. Les deux écritures sont acceptées (aucune refusée, aucun conflit présenté) : la divergence de C dure
    // jusqu'à la prochaine écriture de ce commentaire (limite connue de D1A, périmètre F1).
    expect(texts).toEqual(['Version écrite sur C', 'Version écrite sur A', 'Version écrite sur C', 'Version écrite sur C']);
    for (const x of [w.a, w.c, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    await w.a.call('comment.edit', { id: added.id, text: 'Version finale' });
    await w.settle(w.a, w.n, w.c);
    expect(identical(w)[0]).toMatchObject({ text: 'Version finale' });
  }, 240_000);
});
