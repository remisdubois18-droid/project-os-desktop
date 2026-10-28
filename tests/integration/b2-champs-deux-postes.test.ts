/**
 * B2 (UC-25, UC-42) — deux postes sur un point réel : un document généré avec les valeurs de ses champs arrive sur B
 * avec les mêmes valeurs, la même référence et un fichier identique à l'octet. Montage commun `doc-versions-montage.ts`
 * (importé en lecture). Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import { existsSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { replaceDraft } from '../../src/renderer/features/documents/replace-draft';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { ACCENT_BINDINGS, ACCENT_FORMATS, writeAccentTemplate } from '../fixtures/modeles-champs/accents';
import { CHAMPS_BINDINGS, champsMethod, NOTE_METHOD_KEY } from '../fixtures/modeles-champs/method';
import { writeChampsDocx } from '../fixtures/modeles-champs/docx';
import { testEnv } from '../helpers/backend';
import { app, banc, BOOT, bytesOf, dirOf, identical, nettoyer, rows, settle, sync, versionsOf } from './doc-versions-montage';

afterEach(nettoyer);

/**
 * Montage du chantier : même séquence que `montage()` de `doc-versions-montage.ts` (point réel, poste A inscrit, poste B joint),
 * mais la méthode à champs obligatoires, le projet et le modèle existent **avant** l'activation de l'équipe, comme dans
 * `documents-replication-deux-postes.test.ts` (ce qui est créé après n'est pas versé à l'état initial du point).
 */
async function montageChamps() {
  banc.env = testEnv();
  banc.contexts.clear();
  const env = banc.env;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: champsMethod() });
  const projectId = (await a.call('projects.create', { name: 'Beta', code: 'BET', methodKey: NOTE_METHOD_KEY })).id;
  const t = await a.call('documents.importTemplate', { sourcePath: writeChampsDocx(join(env.root, 'Note champs.docx')), name: 'Note champs', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: CHAMPS_BINDINGS });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(env.root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  banc.authority = new PointAuthority(p, pointDir);
  banc.server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: banc.authority });
  await new Promise<void>((r) => banc.server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(banc.server!.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const tokA = await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
  await a.call('sync.setToken', { token: tokA.token });
  await a.call('sync.register');
  const b = app('Camille-2');
  await b.call('sync.join', { url, profile: 'poste', token: tokA.token, directory: join(env.root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: camille.id });
  return { a, b, p, projectId, templateId: t.id };
}

describe('B2 étape 1 — document généré avec ses champs, sur deux postes', () => {
  it('mêmes valeurs, même référence, fichier identique à l’octet ; trois espaces identiques', async () => {
    const { a, b, p, projectId, templateId } = await montageChamps();
    const fields = { nature: 'decision', confidentiel: false, montant: 0, echeance: '2026-12-01', redacteur: 'Camille' };
    const g = await a.call('documents.generate', { projectId, templateId, title: 'Décision', fields });
    await settle(a, b);
    const id = g.document.item.id;
    const itemA = rows<{ ref: string; fields: string }>(a as BackendApp, 'SELECT ref, fields FROM items WHERE id = ?', id);
    const itemB = rows<{ ref: string; fields: string }>(b as BackendApp, 'SELECT ref, fields FROM items WHERE id = ?', id);
    expect(itemB).toEqual(itemA);
    expect(JSON.parse(itemB[0]!.fields)).toMatchObject(fields);
    const va = versionsOf(a, id);
    const vb = versionsOf(b, id);
    expect(vb).toEqual(va);
    expect(bytesOf(b, vb[0]!.relative_path)).toEqual(bytesOf(a, va[0]!.relative_path));
    identical(p, a, b);
  });
});

/* ------------------------------------------------------------------ Étape 2 : noms d'emplacement accentués */

const docx = ACCENT_FORMATS.find((f) => f.ext === 'docx')!;
const REPLAYED = ['documents.setBindings', 'documents.recordTemplate', 'documents.recordTemplateVersion', 'documents.recordCreation', 'documents.recordVersion'] as const;

/** Contrat d'avant B2 : un nom d'emplacement ne contient que des lettres latines non accentuées, des chiffres et « _ ». */
const OLD_SLOT = /^[A-Za-z][A-Za-z0-9_]*$/;
function bindingsIn(value: unknown, found: unknown[] = []): unknown[] {
  if (Array.isArray(value)) value.forEach((v) => bindingsIn(v, found));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (k === 'bindings' && Array.isArray(v)) found.push(...v);
      else bindingsIn(v, found);
    }
  }
  return found;
}
const refusedByOldContract = (params: unknown): boolean =>
  (bindingsIn(params) as { slot: string; columns?: { column: string }[] }[]).some((b) => !OLD_SLOT.test(b.slot) || (b.columns ?? []).some((c) => !OLD_SLOT.test(c.column)));

/** Poste A : modèle accentué importé, relié, publié, copié ; document généré puis régénéré ; version de modèle ajoutée. */
async function travailAccentue(a: BackendApp, projectId: string) {
  const source = writeAccentTemplate(docx, banc.env.root);
  const t = await a.call('documents.importTemplate', { sourcePath: source, name: 'Note accentuée', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: ACCENT_BINDINGS });
  await a.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const g = await a.call('documents.generate', { projectId, templateId: t.id, title: 'Accentuée', fields: { nature: 'info', confidentiel: true } });
  await a.call('documents.generate', { projectId, templateId: t.id, documentId: g.document.item.id });
  const copy = await a.call('documents.copyTemplate', { templateId: t.id, name: 'Copie accentuée' });
  const v2 = await a.call('documents.importTemplateVersion', { templateId: t.id, sourcePath: source, note: 'Seconde' });
  return { templateId: t.id, documentId: g.document.item.id, copyId: copy.id, draftVersionId: v2.versions.find((v) => v.status === 'draft')!.id };
}

describe('B2 étape 2 — noms accentués sur deux postes', () => {
  it('contrat à jour : setBindings, recordTemplate, recordTemplateVersion, recordCreation et recordVersion rejouées sur B, lignes identiques', async () => {
    const { a, b, p, projectId } = await montageChamps();
    const w = await travailAccentue(a, projectId);
    await settle(a, b);
    const ops = rows<{ method: string }>(a, `SELECT DISTINCT method FROM sync_ops WHERE method LIKE 'documents.%'`).map((o) => o.method);
    for (const m of REPLAYED) expect(ops, m).toContain(m);
    for (const table of ['document_templates', 'document_template_versions', 'document_versions', 'document_details']) {
      expect(rows(b, `SELECT * FROM ${table} ORDER BY 1`), table).toEqual(rows(a, `SELECT * FROM ${table} ORDER BY 1`));
    }
    const bound = rows<{ bindings: string }>(b, 'SELECT bindings FROM document_template_versions WHERE template_id = ? AND version = 1', w.templateId)[0]!;
    expect(JSON.parse(bound.bindings).map((x: { slot: string }) => x.slot)).toContain('échéance');
    expect(rows(b, 'SELECT id FROM document_templates WHERE id = ?', w.copyId)).toHaveLength(1);
    identical(p, a, b);
  });

  it('récepteur à contrat ancien (simulé) : chaque opération qui porte une correspondance accentuée est refusée ; le constat du rejeu', async () => {
    const { a, b, projectId } = await montageChamps();
    await travailAccentue(a, projectId);
    await sync(a);
    // Les opérations réellement journalisées par A : celles qui portent un nom accentué sont refusées par le schéma d'avant.
    const sent = rows<{ id: string; method: string; params: string }>(a, `SELECT id, method, params FROM sync_ops WHERE method LIKE 'documents.%'`);
    const refused = new Set(sent.filter((o) => refusedByOldContract(JSON.parse(o.params))).map((o) => o.method));
    expect([...refused].sort()).toEqual([...REPLAYED].sort());
    // Récepteur B dont le contrat est celui d'avant : mêmes opérations, mêmes schémas, plus le refus de l'ancien nom.
    const saved = new Map(REPLAYED.map((m) => [m, API_PARAM_SCHEMAS[m]!]));
    try {
      for (const m of REPLAYED) {
        API_PARAM_SCHEMAS[m] = saved.get(m)!.superRefine((params, ctx) => {
          if (refusedByOldContract(params)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Nom d’emplacement invalide.' });
        });
      }
      await sync(b);
    } finally {
      for (const [m, schema] of saved) API_PARAM_SCHEMAS[m] = schema;
    }
    const received = new Map(rows<{ id: string; outcome: string }>(b, `SELECT id, outcome FROM sync_received WHERE method LIKE 'documents.%'`).map((r) => [r.id, r.outcome]));
    for (const m of REPLAYED) {
      const ofMethod = sent.filter((o) => o.method === m);
      const carrying = ofMethod.filter((o) => refusedByOldContract(JSON.parse(o.params)));
      expect(carrying.length, m).toBeGreaterThan(0);
      // Refusée par le contrat ancien, l'opération est « reçue non appliquée » (échec consigné) ; les autres sont appliquées.
      for (const o of ofMethod) expect(received.get(o.id), `${m} ${o.id}`).toBe(carrying.includes(o) ? 'failed' : 'applied');
    }
    expect(rows(b, 'SELECT id FROM document_versions')).toEqual(rows(b, 'SELECT id FROM document_versions WHERE 0'));
    // Le rejeu ne s'arrête pas : une écriture ordinaire de A, après coup, arrive sur B.
    await a.call('items.create', { projectId, typeKey: 'action', title: 'Après les refus' });
    await settle(a);
    await sync(b);
    expect(rows(b, `SELECT id FROM items WHERE title = 'Après les refus'`)).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------ Étape 5 : le fichier d'un modèle */

describe('B2 étape 5 — corriger un brouillon et renommer, sur deux postes', () => {
  it('A remplace le brouillon v1 : B n’a qu’un modèle de ce nom, au nouveau contenu, avec les liens repris ; l’ancien a disparu de B, fichier compris', async () => {
    const { a, b, p } = await montageChamps();
    const t = await a.call('documents.importTemplate', { sourcePath: writeChampsDocx(join(banc.env.root, 'Brouillon.docx')), name: 'Brouillon à corriger', description: 'v1', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await a.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: CHAMPS_BINDINGS });
    await settle(a, b);
    const old = (await a.call('documents.getTemplate', { templateId: t.id })).versions[0]!;
    expect(rows(b, 'SELECT id FROM document_templates WHERE id = ?', t.id)).toHaveLength(1);
    expect(existsSync(join(dirOf(b), ...old.relativePath.split('/')))).toBe(true);

    const fixed = writeDocx(join(banc.env.root, 'Corrigé.docx'), '<w:p><w:r><w:t>{{projet}} {{nature}} {{nouveau}}</w:t></w:r></w:p>', 'x');
    const call = ((m: string, params: unknown) => a.call(m as never, params as never)) as never;
    const r = await replaceDraft(call, { template: { ...t, scope: 'private' }, draft: old, sourcePath: fixed, acceptActiveContent: false });
    expect(r).toMatchObject({ ok: true });
    await settle(a, b);

    const named = rows<{ id: string; description: string }>(b, `SELECT id, description FROM document_templates WHERE name = 'Brouillon à corriger'`);
    expect(named).toHaveLength(1);
    expect(named[0]!.id).not.toBe(t.id);
    expect(named[0]!.description).toBe('v1');
    const fresh = rows<{ bindings: string; relative_path: string; sha256: string }>(b, 'SELECT bindings, relative_path, sha256 FROM document_template_versions WHERE template_id = ?', named[0]!.id);
    expect(JSON.parse(fresh[0]!.bindings).map((x: { slot: string }) => x.slot).sort()).toEqual(['nature', 'projet']);
    expect(bytesOf(b, fresh[0]!.relative_path)).toEqual(bytesOf(a, fresh[0]!.relative_path));
    expect(rows(b, 'SELECT id FROM document_templates WHERE id = ?', t.id)).toHaveLength(0);
    expect(rows(b, 'SELECT id FROM document_template_versions WHERE id = ?', old.id)).toHaveLength(0);
    expect(existsSync(join(dirOf(b), ...old.relativePath.split('/')))).toBe(false);
    identical(p, a, b);
  });

  it('renommer sur A arrive sur B (écriture captée telle quelle)', async () => {
    const { a, b, templateId } = await montageChamps();
    await a.call('documents.updateTemplate', { templateId, name: 'Nom corrigé', description: 'Description corrigée' });
    await settle(a, b);
    expect(rows(b, 'SELECT name, description FROM document_templates WHERE id = ?', templateId)).toEqual([{ name: 'Nom corrigé', description: 'Description corrigée' }]);
  });
});
