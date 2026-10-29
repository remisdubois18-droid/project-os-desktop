/**
 * B4 étape 3 : la reprise depuis un autre projet ne casse pas la réplication des documents et une opération forgée qui se
 * déclare reprise d'une source illisible est refusée là où le serveur fait foi (UC-25 cas 3, UC-42). Un point réel, un poste
 * A (propriétaire), un poste B, un poste C (compte limité) — postes simulés dans un processus, sous Linux. Montage de
 * `doc-versions-montage.ts`, importé sans être modifié.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { differingTables, replicatedFingerprints } from '../../src/backend/modules/sync/concordance';
import { newId } from '../../src/core/domain/ids';
import { app as newApp, BOOT, dirOf, identical as identicalToPoint, montage, nettoyer, rows, settle, type Montage } from './doc-versions-montage';

afterEach(nettoyer);

const WS = { kind: 'workspace' } as const;
const SENTINEL_PROJECT = 'SENTINELLE-PROJET-SOURCE';
const SENTINEL_TITLE = 'SENTINELLE-TITRE-SOURCE';
const cap = (method: string, scope: AccessPermission['scope'] = WS): AccessPermission => ({ grant: { kind: 'capability', method }, scope });
const nature = (n: 'read' | 'write', scope: AccessPermission['scope']): AccessPermission => ({ grant: { kind: 'nature', nature: n }, scope });

/**
 * Espaces identiques à celui du point. Le poste A (propriétaire, mode équipe) garde, après la création d'un projet, une
 * différence de `projects`, `access_assignments` et `access_roles` avec le point **sans aucune reprise en jeu** (constatée
 * avec le seul montage commun et un `projects.create`, avant toute génération) : elle est écartée pour A seulement, et dite
 * aux Limites ; le poste B, lui, est comparé sans exception, comme toutes les tables de documents de A.
 */
const KNOWN_A_NOISE = new Set(['projects', 'access_assignments', 'access_roles', 'access_accounts']);
function identical(p: BackendApp, a: BackendApp, b: BackendApp): void {
  identicalToPoint(p, b);
  const fp = (x: BackendApp) => replicatedFingerprints(x.requireSession().db, x.modules);
  expect(differingTables(fp(a), fp(p)).filter((t) => !KNOWN_A_NOISE.has(t))).toEqual([]);
}

interface Banc {
  m: Montage;
  /** Projet source (même méthode) et son document. */
  sourceId: string;
  sourceDoc: string;
  /** Poste C, compte limité qui lit et écrit « Alpha », et ne lit pas le projet source. */
  c: BackendApp;
  limitedId: string;
}

async function banc(opts: { readsSource?: boolean } = {}): Promise<Banc> {
  const m = await montage();
  const { a, projectId, templateId } = m;
  const source = await a.call('projects.create', { name: SENTINEL_PROJECT, code: 'SRC', methodKey: 'test.documents' });
  const doc = await a.call('documents.generate', { projectId: source.id, templateId, title: SENTINEL_TITLE, fields: { redacteur: 'Rémi' } });
  const onAlpha = { kind: 'project', projectId } as const;
  const perms = [cap('documents.generate', onAlpha), cap('documents.reusePlan', onAlpha), cap('projects.get', onAlpha), nature('read', onAlpha), nature('write', onAlpha)];
  if (opts.readsSource) perms.push(nature('read', { kind: 'object', objectId: doc.document.item.id }));
  const acc = await a.call('access.createAccount', { name: 'Limité' });
  const role = await a.call('access.createRole', { name: 'Rôle limité', permissions: perms });
  await a.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await settle(a, m.b);
  const tok = await a.call('sync.issueAccountToken', { accountId: acc.id, bootstrapToken: BOOT });
  const c = newApp('Limite-C');
  await c.call('sync.join', { url: m.url, profile: 'poste', token: tok.token, directory: join(dirOf(a), '..', 'C') });
  await c.call('access.selectAccount', { accountId: acc.id });
  await settle(a, m.b, c);
  return { m, sourceId: source.id, sourceDoc: doc.document.item.id, c, limitedId: acc.id };
}

describe('B4 — réplication de la reprise depuis un autre projet', () => {
  it('génération avec reprise sur A : tout identique sur B, trace et phrase sans nom, aucune valeur hors des champs', async () => {
    const { m, sourceDoc, c } = await banc();
    const { a, b, p, projectId, templateId } = m;
    const g = await a.call('documents.generate', {
      projectId, templateId, title: 'Reprise', fields: { redacteur: 'Rémi' }, carryOver: { fromDocumentId: sourceDoc, fields: ['redacteur'] },
    } as never);
    const documentId = g.document.item.id;
    expect(g.report.carryOver).toMatchObject({ kind: 'other_project', source: { documentId: sourceDoc } });
    await settle(a, b, c);
    identical(p, a, b);
    const report = JSON.parse(rows<{ report: string }>(b, 'SELECT report FROM document_versions WHERE document_id = ?', documentId)[0]!.report) as { carryOver: unknown; notices: string[] };
    expect(report.carryOver).toEqual(g.report.carryOver);
    expect(report.notices.join(' ')).toContain('1 valeur reprise d’un document d’un autre projet de la même méthode (version 1)');
    const summary = (x: BackendApp) => (JSON.parse(rows<{ data: string }>(x, `SELECT data FROM events WHERE entity_id = ? AND action = 'documents.generated'`, documentId)[0]!.data) as { summary: string }).summary;
    expect(summary(a)).toContain(' — 1 valeur reprise d’un document d’un autre projet de la même méthode (version 1)');
    // La phrase de reprise est la même à l'origine et au rejeu ; le reste de la phrase ne l'est pas (déjà vrai avant B3).
    expect(summary(b)).toContain(' — 1 valeur reprise d’un document d’un autre projet de la même méthode (version 1)');
    for (const x of [a, p, b]) {
      const everything = JSON.stringify([rows(x, 'SELECT report FROM document_versions WHERE document_id = ?', documentId), rows(x, 'SELECT data FROM events WHERE entity_id = ?', documentId)]);
      expect(everything).not.toContain(SENTINEL_PROJECT);
      expect(everything).not.toContain(SENTINEL_TITLE);
    }
  }, 180_000);
});

/** Un document légitime du compte limité sur C (opération en attente), dont le compte rendu est ensuite réécrit. */
async function forged(b: Banc, mutate: (carryOver: Record<string, unknown> | undefined) => unknown, title = 'Forgé') {
  const { c, m } = b;
  const g = await c.call('documents.generate', { projectId: m.projectId, templateId: m.templateId, title, fields: { redacteur: 'Rémi' } });
  const documentId = g.document.item.id;
  const op = rows<{ id: string; params: string }>(c, `SELECT id, params FROM sync_ops WHERE method = 'documents.recordCreation' AND params LIKE ? ORDER BY rowid DESC`, `%${documentId}%`)[0]!;
  const params = JSON.parse(op.params) as { versions: { report: Record<string, unknown> }[] };
  for (const v of params.versions) {
    const next = mutate(v.report.carryOver as Record<string, unknown> | undefined);
    if (next === undefined) delete v.report.carryOver;
    else v.report.carryOver = next;
  }
  c.requireSession().db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify(params), op.id);
  return { documentId, opId: op.id };
}

const declared = (b: Banc, over: Record<string, unknown> = {}) => () => ({
  kind: 'other_project', fromVersion: 1, values: [{ key: 'redacteur', label: 'Rédacteur', kind: 'field' }], source: { projectId: b.sourceId, documentId: b.sourceDoc }, ...over,
});

describe('B4 — opération forgée, là où le serveur fait foi', () => {
  it('le point refuse en entier une opération qui déclare une source que son auteur ne lit pas ; la file continue ; rien n’est distribué', async () => {
    const bn = await banc();
    const { a, b, p } = bn.m;
    const bad = await forged(bn, declared(bn));
    const good = await bn.c.call('documents.generate', { projectId: bn.m.projectId, templateId: bn.m.templateId, title: 'Légitime après', fields: { redacteur: 'Rémi' } });
    await settle(a, b, bn.c);
    const state = rows<{ state: string }>(bn.c, 'SELECT state FROM sync_ops WHERE id = ?', bad.opId)[0]!.state;
    expect(state).toBe('refused');
    for (const x of [p, a, b]) {
      expect(rows(x, 'SELECT 1 FROM items WHERE id = ?', bad.documentId), 'items').toHaveLength(0);
      expect(rows(x, 'SELECT 1 FROM document_versions WHERE document_id = ?', bad.documentId), 'versions').toHaveLength(0);
      expect(rows(x, 'SELECT 1 FROM document_details WHERE document_id = ?', bad.documentId), 'détails').toHaveLength(0);
      expect(rows(x, 'SELECT 1 FROM events WHERE entity_id = ?', bad.documentId), 'événements').toHaveLength(0);
      expect(rows(x, 'SELECT 1 FROM items WHERE id = ?', good.document.item.id), 'la file continue').toHaveLength(1);
    }
    identical(p, a, b);
    const reason = JSON.stringify(rows(bn.c, 'SELECT reason, error FROM sync_ops WHERE id = ?', bad.opId));
    expect(reason).not.toContain(SENTINEL_PROJECT);
    expect(reason).not.toContain(SENTINEL_TITLE);
  }, 240_000);

  it('rejeu local (origine) : le même refus, avant toute écriture', async () => {
    const bn = await banc();
    const documentId = newId();
    const versionId = newId();
    const res = await bn.c.call('documents.recordCreation', {
      projectId: bn.m.projectId, documentId, typeKey: 'note', title: 'Rejeu forgé', fields: {}, templateId: bn.m.templateId, workingName: 'x.docx',
      versions: [{ versionId, number: 1, source: 'generated', fileName: 'v1-x.docx', report: { carryOver: declared(bn)() }, withoutContent: { size: 1, sha256: 'a'.repeat(64), reason: 'too-large' } }],
      fileRefs: [],
    } as never).then(() => 'ok', (e: { code: string; message: string }) => `${e.code} ${e.message}`);
    expect(res).toMatch(/^FORBIDDEN/);
    expect(rows(bn.c, 'SELECT 1 FROM items WHERE id = ?', documentId)).toHaveLength(0);
  }, 120_000);

  it('variantes au point : projet qui ne correspond pas, méthode différente → refus ; source absente du nœud → acceptée, phrase sans nom', async () => {
    const bn = await banc({ readsSource: true });
    const { a, b, p } = bn.m;
    const mismatch = await forged(bn, declared(bn, { source: { projectId: newId(), documentId: bn.sourceDoc } }), 'Projet discordant');
    const absent = await forged(bn, declared(bn, { source: { projectId: newId(), documentId: newId() } }), 'Source absente');
    const legit = await forged(bn, declared(bn), 'Source lue');
    await settle(a, b, bn.c);
    const stateOf = (id: string) => rows<{ state: string }>(bn.c, 'SELECT state FROM sync_ops WHERE id = ?', id)[0]!.state;
    expect(stateOf(mismatch.opId)).toBe('refused');
    expect(rows(p, 'SELECT 1 FROM items WHERE id = ?', mismatch.documentId)).toHaveLength(0);
    for (const ok of [absent, legit]) {
      expect(stateOf(ok.opId), ok.documentId).not.toBe('refused');
      expect(rows(p, 'SELECT 1 FROM items WHERE id = ?', ok.documentId)).toHaveLength(1);
    }
    const phrase = (x: BackendApp, id: string) => (JSON.parse(rows<{ data: string }>(x, `SELECT data FROM events WHERE entity_id = ? AND action = 'documents.generated'`, id)[0]!.data) as { summary: string }).summary;
    expect(phrase(p, absent.documentId)).toContain('d’un document d’un autre projet de la même méthode');
    expect(phrase(p, absent.documentId)).not.toMatch(/SENTINELLE|SRC|N-\d/);
    identical(p, a, b);
  }, 240_000);

  it('rejeu reçu : ce que le point a accepté est appliqué par un autre poste, aucun refus, aucune divergence', async () => {
    const bn = await banc({ readsSource: true });
    const { a, b, p } = bn.m;
    const legit = await forged(bn, declared(bn), 'Acceptée par le point');
    await settle(a, b, bn.c);
    expect(rows(p, 'SELECT 1 FROM items WHERE id = ?', legit.documentId)).toHaveLength(1);
    expect(rows(b, 'SELECT 1 FROM items WHERE id = ?', legit.documentId), 'poste B').toHaveLength(1);
    expect(rows(a, 'SELECT 1 FROM items WHERE id = ?', legit.documentId), 'poste A').toHaveLength(1);
    identical(p, a, b);
  }, 240_000);

  it('compte rendu hostile (types faux, texte d’un Mo, 10 000 entrées, identifiants hors forme) : phrase fixe, aucune exception', async () => {
    const bn = await banc({ readsSource: true });
    const { a, b, p } = bn.m;
    const shapes: unknown[] = [
      { kind: 'other_project', fromVersion: 'x', values: [], source: 1 },
      { kind: 'other_project', fromVersion: 1, values: [{ key: 'a', label: 'x'.repeat(1_000_000), kind: 'field' }], source: { projectId: bn.sourceId, documentId: bn.sourceDoc } },
      { kind: 'other_project', fromVersion: 1, values: Array.from({ length: 10_000 }, (_, i) => ({ key: `k${i}`, label: 'x', kind: 'field' })), source: { projectId: bn.sourceId, documentId: bn.sourceDoc } },
      { kind: 'other_project', fromVersion: 1, values: [{ key: 'a', label: 'A', kind: 'field' }], source: { projectId: '../x', documentId: bn.sourceDoc } },
    ];
    const made = [];
    for (const [i, shape] of shapes.entries()) made.push(await forged(bn, () => shape, `Hostile ${i}`));
    await settle(a, b, bn.c);
    for (const f of made) {
      const ev = rows<{ data: string }>(p, `SELECT data FROM events WHERE entity_id = ? AND action = 'documents.generated'`, f.documentId)[0];
      if (!ev) continue; // refusé : issue sûre
      const summary = (JSON.parse(ev.data) as { summary: string }).summary;
      expect(summary).toBe('Version 1 générée depuis un modèle');
    }
    identical(p, a, b);
  }, 300_000);
});
