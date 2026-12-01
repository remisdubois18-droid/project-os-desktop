/**
 * SD-LIAISONS-SANS-EMPLACEMENT (UC-24, UC-25, UC-28 ; passage CH-285) — une correspondance dont l'emplacement n'est pas
 * dans le fichier du modèle n'est ni comptée ni lue : génération, régénération, écarts, aperçu, reprise. API réelle, base
 * temporaire. Montage repris de `bao14-proces-verbal.test.ts` (copie version 1 du procès-verbal), **avec** la
 * correspondance `reserves_campagne` gardée alors que le fichier n'a plus cet emplacement (« ignorée » par
 * `validateBindings`, règle déjà écrite dans le noyau).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { writeLibraryPackage } from '../../src/backend/modules/documents/docx';
import { RESTRICTION_REPORT_KEY } from '../../src/backend/modules/documents/service';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { libraryTemplate } from '../../src/core/documents/library';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { campaignRestriction } from '../../src/core/quality/proces-verbal';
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
const ORPHAN = 'reserves_campagne';
const WARNING = `« ${ORPHAN} » : correspondance sans emplacement dans le modèle (ignorée).`;
const def = methodePV(KEY);
const config = resolveQualityConfig(def).config!;

async function create(typeKey: string, title: string, fields: Record<string, unknown> = {}): Promise<string> {
  return (await app.call('items.create', { projectId, typeKey, title, fields: fields as never })).id;
}
const restrictionOf = async (campaignId: string) => campaignRestriction(def, config, await app.call('items.list', { projectId }), campaignId);
const db = () => app.requireSession().db;
const NO_UPDATE = 'document_versions_no_update';
/** Réécriture d'une version rangée (simulation d'un document ancien) : déclencheur d'immuabilité levé puis remis à l'identique. */
function rewriteVersions(sql: string, ...args: unknown[]): void {
  const trigger = db().get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?", NO_UPDATE)!.sql;
  db().exec(`DROP TRIGGER ${NO_UPDATE}`);
  try {
    db().run(sql, ...args);
  } finally {
    db().exec(trigger);
  }
}
const storedVersion = (versionId: string) => db().get<{ bindings: string; report: string; template_version_id: string | null }>('SELECT bindings, report, template_version_id FROM document_versions WHERE id = ?', versionId)!;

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

/**
 * Copie version 1 du procès-verbal (fichier sans `reserves_campagne`) gardée avec **toutes** les correspondances de la
 * version 2, dont `reserves_campagne` : acceptée, avertie « (ignorée) », publiée.
 */
async function copieV1Orpheline(): Promise<{ templateId: string; versionId: string }> {
  const v2 = libraryTemplate('generique.pv_recette')!;
  const v1 = { ...v2, version: 1, blocks: v2.blocks.filter((b) => !('list' in b && b.list === ORPHAN)) };
  const path = join(env.root, 'pv-v1.docx');
  writeLibraryPackage(v1, path);
  const t = await app.call('documents.importTemplate', { sourcePath: path, name: 'PV v1', methodKey: KEY, typeKey: 'document' });
  db().run("UPDATE document_templates SET origin = 'library', origin_ref = 'generique.pv_recette v1' WHERE id = ?", t.id);
  const versionId = t.versions[0]!.id;
  expect(t.versions[0]!.slots.map((s) => s.slot)).not.toContain(ORPHAN);
  const saved = await app.call('documents.setBindings', { versionId, bindings: PV_BINDINGS as unknown as Binding[] });
  expect(saved.bindings.map((b) => b.slot)).toContain(ORPHAN);
  const v = await app.call('documents.validateBindings', { versionId });
  expect(v.issues).toContainEqual({ slot: ORPHAN, severity: 'warning', message: WARNING });
  await app.call('documents.publishTemplateVersion', { versionId });
  return { templateId: t.id, versionId };
}

/** Rôle de Nadia (essai « Nadia » de BAO-14) : lit document, exécution, cas de test, campagne ; écrit sur l'espace ; ne lit pas les réserves. */
async function asNadia(): Promise<string> {
  const st = await app.call('access.enableTeam', { confirm: true });
  const adminId = st.currentAccount!.id;
  const nadia = await app.call('access.createAccount', { name: 'Nadia' });
  const readType = (typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey } });
  const perms: AccessPermission[] = [
    { grant: { kind: 'capability', method: 'projects.get' }, scope: WS },
    ...['document', 'execution', 'cas_test', 'campagne'].map(readType),
    { grant: { kind: 'nature', nature: 'write' }, scope: WS },
  ];
  const role = await app.call('access.createRole', { name: 'Recette sans réserves', permissions: perms });
  await app.call('access.assign', { accountId: nadia.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: nadia.id });
  await expect(app.call('items.get', { id: ids.r1! })).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|NOT_FOUND/) });
  return adminId;
}

describe('génération (Hugo)', () => {
  it('copie version 1 avec la correspondance orpheline, CP-1 : aucune liste des réserves comptée, écrite, rangée ou dite', async () => {
    const v1 = await copieV1Orpheline();
    const g = await app.call('documents.generate', { projectId, templateId: v1.templateId, title: 'PV v1', restrictLists: await restrictionOf(ids.c1!) });
    expect(g.report.lists).toEqual([{ slot: 'verifications', label: 'Exécutions', rows: 2 }]);
    expect(g.report.restricted?.find((r) => r.typeKey === 'reserve')).toEqual({ typeKey: 'reserve', label: 'Réserve', rows: 0 });
    expect((g.report.notices ?? []).join(' ')).not.toContain('La liste « Réserves » est limitée');
    expect(g.report.missing.filter((m) => m.slot === ORPHAN)).toEqual([]);
    const xml = readPart(g.version.absolutePath);
    expect(xml).toContain('Exécution C1 a');
    expect(xml).not.toContain('Réserve C1');
    const row = storedVersion(g.version.id);
    const kept = JSON.parse(row.report)[RESTRICTION_REPORT_KEY] as { typeKey: string; itemIds: string[] }[];
    expect(kept.find((r) => r.typeKey === 'reserve')).toEqual({ typeKey: 'reserve', itemIds: [] });
    const bindings = JSON.parse(row.bindings) as Binding[];
    expect(bindings.map((b) => b.slot)).not.toContain(ORPHAN);
    expect(bindings.map((b) => b.slot)).toContain('verifications');
  });

  it('écarts du document ci-dessus : aucun écart sur la liste orpheline, ni l’identifiant ni le titre de la réserve', async () => {
    const v1 = await copieV1Orpheline();
    const g = await app.call('documents.generate', { projectId, templateId: v1.templateId, title: 'PV v1', restrictLists: await restrictionOf(ids.c1!) });
    const d = await app.call('documents.divergences', { documentId: g.document.item.id });
    expect(d.unavailable).toBeNull();
    expect(d.divergences.filter((x) => x.slot === ORPHAN)).toEqual([]);
    const json = JSON.stringify(d);
    expect(json).not.toContain(ids.r1);
    expect(json).not.toContain('Réserve C1');
  });

  it('témoin Marc : modèle version 2 (emplacement présent), CP-1 : « Réserves » à 1 ligne, comme aujourd’hui', async () => {
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV CP-1', restrictLists: await restrictionOf(ids.c1!) });
    expect(g.report.lists.find((l) => l.slot === ORPHAN)).toEqual({ slot: ORPHAN, label: 'Réserves', rows: 1 });
    expect(readPart(g.version.absolutePath)).toContain('Réserve C1');
  });
});

describe('écarts d’un document ancien (Inès)', () => {
  /**
   * Document généré avant la tranche : ses correspondances rangées sont réécrites par SQL avec la liste complète
   * (correspondance orpheline comprise). Génération sans restriction : une restriction rangée vide pour les réserves
   * masquerait la liste à elle seule.
   */
  async function documentAncien(): Promise<string> {
    const v1 = await copieV1Orpheline();
    const g = await app.call('documents.generate', { projectId, templateId: v1.templateId, title: 'PV ancien' });
    rewriteVersions('UPDATE document_versions SET bindings = ? WHERE id = ?', JSON.stringify(PV_BINDINGS), g.version.id);
    ids.r2 = await create('reserve', 'Réserve C1 nouvelle', { campagne: ids.c1 });
    return g.document.item.id;
  }

  it('aucun écart sur la liste orpheline : ni identifiant ni titre d’une réserve', async () => {
    const documentId = await documentAncien();
    const d = await app.call('documents.divergences', { documentId });
    expect(d.unavailable).toBeNull();
    expect(d.divergences.filter((x) => x.slot === ORPHAN)).toEqual([]);
    const json = JSON.stringify(d);
    for (const s of [ids.r1!, ids.r2!, 'Réserve C1']) expect(json).not.toContain(s);
  });

  it('témoin : version de modèle introuvable (`template_version_id` nul) : la liste rangée est gardée telle quelle (comportement d’aujourd’hui)', async () => {
    const documentId = await documentAncien();
    rewriteVersions('UPDATE document_versions SET template_version_id = NULL WHERE document_id = ?', documentId);
    const d = await app.call('documents.divergences', { documentId });
    expect(d.unavailable).toBeNull();
    expect(d.divergences.filter((x) => x.slot === ORPHAN).length).toBeGreaterThan(0);
  });
});

describe('droits (Nadia : lit les exécutions, pas les réserves)', () => {
  it('la copie version 1 orpheline se génère puis se régénère, sans aucune réserve ; le modèle version 2 reste refusé', async () => {
    const v1 = await copieV1Orpheline();
    const restriction = await restrictionOf(ids.c1!);
    const adminId = await asNadia();
    const g = await app.call('documents.generate', { projectId, templateId: v1.templateId, title: 'PV CP-1 v1', restrictLists: restriction });
    expect(readPart(g.version.absolutePath)).not.toContain('Réserve C1');
    const r = await app.call('documents.generate', { projectId, templateId: v1.templateId, documentId: g.document.item.id });
    expect(r.version.version).toBe(2);
    expect(readPart(r.version.absolutePath)).not.toContain('Réserve C1');
    expect(JSON.stringify(r)).not.toContain(ids.r1);
    // Témoin : règle d'aujourd'hui inchangée pour le modèle version 2.
    await expect(app.call('documents.generate', { projectId, templateId, title: 'PV CP-1', restrictLists: restriction })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Génération refusée : le modèle reprend des éléments que le compte « Nadia » ne peut pas lire ; celui qui génère un document complet doit pouvoir lire tout ce qu’il reprend. Demandez cette lecture à une personne qui gère les droits de l’espace.',
      details: { capability: 'documents.generate', reason: 'generation_unread' },
    });
    await app.call('access.selectAccount', { accountId: adminId });
  });
});

describe('reprise (Yanis)', () => {
  it('plan de reprise vers la copie version 1 orpheline : aucune ligne pour la liste orpheline', async () => {
    const v1 = await copieV1Orpheline();
    const prev = await app.call('documents.generate', { projectId, templateId, title: 'PV précédent', restrictLists: await restrictionOf(ids.c1!) });
    const plan = await app.call('documents.reusePlan', { projectId, templateId: v1.templateId, fromDocumentId: prev.document.item.id });
    expect(plan.slots.length).toBeGreaterThan(0);
    expect(plan.slots.filter((l) => l.key.includes(ORPHAN))).toEqual([]);
  });

  /**
   * `planSlots` ne lit que les valeurs simples du modèle cible : la liste orpheline n'y donne jamais de ligne. Seule la
   * vérification des lectures (mêmes droits que la génération) la lit : sous le rôle de Nadia, le plan vers la copie
   * orpheline est rendu ; vers le modèle version 2, refusé (règle d'aujourd'hui).
   */
  it('sous le rôle de Nadia (ne lit pas les réserves) : plan vers la copie orpheline rendu, sans ligne orpheline ; vers la version 2, refusé', async () => {
    const v1 = await copieV1Orpheline();
    const prev = await app.call('documents.generate', { projectId, templateId: v1.templateId, title: 'PV précédent', restrictLists: await restrictionOf(ids.c1!) });
    const adminId = await asNadia();
    const documentId = prev.document.item.id;
    const plan = await app.call('documents.reusePlan', { projectId, templateId: v1.templateId, fromDocumentId: documentId, documentId });
    expect(plan.mode).toBe('previous');
    expect(plan.slots.filter((l) => l.key.includes(ORPHAN))).toEqual([]);
    expect(JSON.stringify(plan)).not.toContain(ids.r1);
    await expect(app.call('documents.reusePlan', { projectId, templateId, fromDocumentId: documentId, documentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: adminId });
  });
});

describe('aperçu (Rose)', () => {
  it('aperçu de la version orpheline avec un projet : aucune liste des réserves comptée', async () => {
    const v1 = await copieV1Orpheline();
    const p = await app.call('documents.previewTemplate', { versionId: v1.versionId, projectId });
    expect(p.mode).toBe('project');
    expect(p.report.lists.map((l) => l.slot)).toEqual(['verifications']);
  });
});

describe('source (CH-12) : une seule règle de filtre', () => {
  it('le service n’écrit aucun filtre à la main ; `keptBindings` n’est déclarée qu’une fois', () => {
    const service = readFileSync(join(__dirname, '../../src/backend/modules/documents/service.ts'), 'utf8');
    expect(service).not.toMatch(/slots\.some\(\(s\) => s\.slot === b\.slot/);
    expect(service).not.toMatch(/function keptBindings/);
    const helper = readFileSync(join(__dirname, '../../src/core/documents/auto-bindings.ts'), 'utf8');
    expect(helper.match(/export function keptBindings/g)).toHaveLength(1);
  });
});
