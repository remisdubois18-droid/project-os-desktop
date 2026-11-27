/**
 * BAO-14 étape 4 (UC-25) — procès-verbal de recette généré depuis une campagne, API réelle (base temporaire) :
 * `documents.generate` avec `restrictLists` (paramètre facultatif ajouté par BAO-14, jeton CH-131/CH-250/CH-251).
 *
 * Preuves : seules les lignes de la campagne dans le fichier ; aucune décision écrite par le produit ; refus avec
 * `documentId` ; régénération qui garde la restriction (et le dit) ; écarts sans ligne hors campagne ; identifiants
 * rangés = ceux des lignes écrites seulement, sous une clé interne jamais rendue (lecture du document, de ses versions,
 * compte rendu, écarts), y compris sous un compte qui ne lit pas les exécutions (D-267) ; export anonymisé : nom d'un
 * signataire relié à un champ « personne » remplacé.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { RESTRICTION_REPORT_KEY } from '../../src/backend/modules/documents/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { readPart } from '../fixtures/documents/docx-builder';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
const ids: Record<string, string> = {};

const KEY = 'test.recette';
const WS = { kind: 'workspace' } as const;

async function create(typeKey: string, title: string, fields: Record<string, unknown> = {}): Promise<string> {
  return (await app.call('items.create', { projectId, typeKey, title, fields: fields as never })).id;
}

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methodePV(KEY) });
  projectId = (await app.call('projects.create', { name: 'Recette Paie', code: 'PAI', methodKey: KEY })).id;
  const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await app.call('documents.associateTemplate', { templateId: t.id, methodKey: KEY, typeKey: 'document' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: PV_BINDINGS as unknown as Binding[] });
  templateId = (await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id })).id;
  ids.c1 = await create('campagne', 'Campagne 1');
  ids.c2 = await create('campagne', 'Campagne 2');
  ids.t1 = await create('cas_test', 'Cas 1', { niveau: 'validation' });
  ids.t2 = await create('cas_test', 'Cas 2', { niveau: 'validation' });
  ids.e1 = await create('execution', 'Exécution C1 a', { cas_test: ids.t1, campagne: ids.c1 });
  ids.e2 = await create('execution', 'Exécution C2 a', { cas_test: ids.t1, campagne: ids.c2 });
  ids.e3 = await create('execution', 'Exécution C1 b', { cas_test: ids.t2, campagne: ids.c1 });
  ids.r1 = await create('reserve', 'Réserve C1', { campagne: ids.c1 });
});
afterEach(() => env.cleanup());

const restrictC1 = () => [
  { typeKey: 'execution', itemIds: [ids.e1!, ids.e3!] },
  { typeKey: 'reserve', itemIds: [ids.r1!] },
];

const storedReport = (versionId: string): Record<string, unknown> =>
  JSON.parse(app.requireSession().db.get<{ report: string }>('SELECT report FROM document_versions WHERE id = ?', versionId)!.report);

describe('documents.generate avec restrictLists', () => {
  it('procès-verbal de la campagne 1 : seules ses exécutions dans le fichier ; nombre par type au compte rendu ; aucune décision écrite', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV campagne 1', restrictLists: restrictC1() });
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('Exécution C1 a');
    expect(xml).toContain('Exécution C1 b');
    expect(xml).not.toContain('Exécution C2 a');
    expect(g.report.lists).toEqual([{ slot: 'verifications', label: 'Exécutions', rows: 2 }]);
    expect(g.report.restricted).toEqual([
      { typeKey: 'execution', label: 'Exécution', rows: 2 },
      { typeKey: 'reserve', label: 'Réserve', rows: 0 },
    ]);
    // Aucune décision, aucun signataire, aucune date de décision écrits par le produit : valeurs absentes signalées.
    expect(g.report.missing.map((m) => m.slot)).toEqual(expect.arrayContaining(['decision', 'date_decision', 'signataires']));
    expect(xml).not.toMatch(/prononcée avec réserves<|>prononcée<|>refusée</);
    expect(g.document.item.fields.decision ?? null).toBeNull();
  });

  it('sans restrictLists : toutes les exécutions, comme avant ; aucun champ « restricted » ni clé interne', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV complet' });
    const xml = readPart(g.version.absolutePath);
    for (const t of ['Exécution C1 a', 'Exécution C2 a', 'Exécution C1 b']) expect(xml).toContain(t);
    expect(g.report.restricted).toBeUndefined();
    expect(storedReport(g.version.id)[RESTRICTION_REPORT_KEY]).toBeUndefined();
  });

  it('rangés : identifiants des lignes écrites seulement (jamais la liste reçue) ; jamais rendus par une réponse', async () => {
    const autre = await create('reserve', 'Réserve d’ailleurs', { campagne: ids.c2 });
    const g = await app.call('documents.generate', {
      projectId,
      templateId,
      title: 'PV',
      restrictLists: [
        // Identifiants d'un autre type, inconnu : ignorés sans le dire.
        { typeKey: 'execution', itemIds: [ids.e1!, ids.e3!, ids.r1!, autre, '00000000-0000-4000-8000-000000000000'] },
        { typeKey: 'reserve', itemIds: [ids.r1!] },
      ],
    });
    expect(storedReport(g.version.id)[RESTRICTION_REPORT_KEY]).toEqual([
      { typeKey: 'execution', itemIds: [ids.e1, ids.e3] },
      { typeKey: 'reserve', itemIds: [] },
    ]);
    const responses = [g, await app.call('documents.get', { documentId: g.document.item.id }), await app.call('documents.list', { projectId }), await app.call('documents.divergences', { documentId: g.document.item.id })];
    for (const r of responses) {
      const json = JSON.stringify(r);
      expect(json).not.toContain(RESTRICTION_REPORT_KEY);
      expect(json).not.toContain(ids.r1);
      expect(json).not.toContain(autre);
    }
  });

  it('avec documentId : refus VALIDATION, rien écrit', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV', restrictLists: restrictC1() });
    const before = (await app.call('documents.get', { documentId: g.document.item.id })).versions.length;
    await expect(app.call('documents.generate', { projectId, templateId, documentId: g.document.item.id, restrictLists: restrictC1() })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('Une génération restreinte crée toujours un nouveau document.'),
    });
    expect((await app.call('documents.get', { documentId: g.document.item.id })).versions.length).toBe(before);
  });

  it('bornes du paramètre : type en double, plus de 20 types : refus VALIDATION', async () => {
    await expect(app.call('documents.generate', { projectId, templateId, title: 'PV', restrictLists: [{ typeKey: 'execution', itemIds: [ids.e1!] }, { typeKey: 'execution', itemIds: [ids.e3!] }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const many = Array.from({ length: 21 }, (_, i) => ({ typeKey: `type_${i}`, itemIds: [ids.e1!] }));
    await expect(app.call('documents.generate', { projectId, templateId, title: 'PV', restrictLists: many })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('régénération (documentId) : la restriction de la dernière version générée est réappliquée et dite ; la liste ne s’élargit pas', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV', restrictLists: restrictC1() });
    await create('execution', 'Exécution C2 nouvelle', { cas_test: ids.t2, campagne: ids.c2 });
    const r = await app.call('documents.generate', { projectId, templateId, documentId: g.document.item.id });
    const xml = readPart(r.version.absolutePath);
    expect(xml).toContain('Exécution C1 a');
    expect(xml).not.toContain('Exécution C2 a');
    expect(xml).not.toContain('Exécution C2 nouvelle');
    expect(r.report.restricted).toEqual([
      { typeKey: 'execution', label: 'Exécution', rows: 2 },
      { typeKey: 'reserve', label: 'Réserve', rows: 0 },
    ]);
    expect(r.report.notices?.join(' ')).toMatch(/limitées comme à la version 1/);
    expect(storedReport(r.version.id)[RESTRICTION_REPORT_KEY]).toEqual([
      { typeKey: 'execution', itemIds: [ids.e1, ids.e3] },
      { typeKey: 'reserve', itemIds: [] },
    ]);
  });

  it('écarts : une exécution ajoutée hors de la campagne n’est jamais une ligne « ajoutée »', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV', restrictLists: restrictC1() });
    await create('execution', 'Exécution C2 nouvelle', { cas_test: ids.t2, campagne: ids.c2 });
    const d = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(d.unavailable).toBeNull();
    expect(d.divergences.filter((x) => x.kind === 'row_added')).toEqual([]);
    expect(JSON.stringify(d)).not.toContain('Exécution C2');
  });

  it('un procès-verbal précédent avec une décision ne préremplit rien : le second est un nouveau document, décision absente', async () => {
    await app.call('documents.generate', { projectId, templateId, title: 'PV 1', restrictLists: restrictC1(), fields: { decision: 'Prononcée', signataires: 'Sandrine Visa', date_decision: '2026-11-20' } });
    const g2 = await app.call('documents.generate', { projectId, templateId, title: 'PV 2', restrictLists: restrictC1() });
    expect(g2.document.versions).toHaveLength(1);
    expect(g2.report.missing.map((m) => m.slot)).toEqual(expect.arrayContaining(['decision', 'date_decision', 'signataires']));
    expect(readPart(g2.version.absolutePath)).not.toContain('Prononcée');
  });
});

describe('sous un compte qui ne lit pas les exécutions (D-267)', () => {
  it('lecture du document, de ses versions et de ses écarts : aucun identifiant rangé, seulement le nombre par type', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV', restrictLists: restrictC1() });
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const perms: AccessPermission[] = [
      { grant: { kind: 'capability', method: 'projects.get' }, scope: WS },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'document' } },
    ];
    const role = await app.call('access.createRole', { name: 'Lecteur des documents', permissions: perms });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: lou.id });
    await expect(app.call('items.get', { id: ids.e1! })).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) });

    const doc = await app.call('documents.get', { documentId: g.document.item.id });
    expect(doc.versions[0]!.report!.restricted).toEqual([
      { typeKey: 'execution', label: 'Exécution', rows: 2 },
      { typeKey: 'reserve', label: 'Réserve', rows: 0 },
    ]);
    // Réponse ou refus : ni l'une ni l'autre ne rend un identifiant rangé.
    const attempt = (r: Promise<unknown>) => r.catch((e: unknown) => e);
    const seen: unknown[] = [doc, await attempt(app.call('documents.list', { projectId })), await attempt(app.call('documents.divergences', { documentId: g.document.item.id }))];
    for (const r of seen) {
      const json = JSON.stringify(r);
      expect(json).not.toContain(RESTRICTION_REPORT_KEY);
      for (const id of [ids.e1!, ids.e2!, ids.e3!, ids.r1!]) expect(json).not.toContain(id);
    }
  });
});

describe('export anonymisé', () => {
  it('le nom d’un signataire relié à un champ « personne » du type Document est remplacé', async () => {
    await app.call('documents.generate', { projectId, templateId, title: 'PV', restrictLists: restrictC1(), fields: { signataires: 'Sandrine Visa' } });
    const dest = join(env.root, 'anonyme.json');
    await app.call('backup.exportData', { destination: dest, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(dest, 'utf8');
    expect(text).not.toContain('Sandrine Visa');
  });
});
