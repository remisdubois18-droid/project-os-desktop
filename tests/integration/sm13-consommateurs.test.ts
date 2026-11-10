/**
 * SM-13 — les consommateurs du schéma v1 passent par le lecteur (ARB-I-14 ; critères (9) et (10)).
 * (9) configuration des risques et du budget jugée contre une définition v2 ; une v2 porteuse des deux blocs se publie.
 * (10) copie partielle (L5-3) dont `methodPart` est une définition v2 : définition gardée, clé et version lues ; pointeur vers une
 *      version v2 du catalogue : résolu.
 * TÉMOINS : méthode d'essai des packs d'éléments en v1, assistant en v1, extension de méthodes v1 déclarant les formats 1,
 * extension porteuse d'une v1 et d'une v2 déclarant 2.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { projectDetailFromCopy, projectFromCopy } from '../../src/backend/modules/core/projects';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { phasesMethod } from '../../src/core/methods/builtin';
import { cinqTemps_1_0_0 } from '../../src/core/methods/library';
import { buildElementPack, contentFromMethod, parseElementPack, serializeElementPack } from '../../src/core/packs';
import { buildGuidedDraft, emptyAnswers } from '../../src/core/studio/guided';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
/** Définition d'essai : forme libre (membres neufs posés et lus sans contrainte de type) ; le contrat la juge à l'exécution. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Souple = any;
let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});
async function espace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  return app;
}
/** v2 porteuse d'un bloc risques et d'un bloc finance : la méthode prête à l'emploi « cinq temps », sous une clé de l'espace. */
function v2Blocs(): Souple {
  const d: Souple = { ...structuredClone(cinqTemps_1_0_0), key: 'user.sm13_blocs', version: '1.0.0', name: 'Blocs v2' };
  d.formatVersion = 2;
  d.durationUnit = 'work';
  d.deliverables = [{ id: 'doc_bilan', label: 'Bilan', phase: null, typeKey: d.objectTypes[0]!.key, obligation: 'optional' }];
  d.phases[0].points = [{ id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] }];
  return d;
}
function v2Simple(key = 'user.sm13_copie'): Souple {
  const d: Souple = { ...structuredClone(phasesMethod), key, version: '1.0.0', name: 'Méthode copiée' };
  d.formatVersion = 2;
  d.durationUnit = 'work';
  d.phases[0].color = 'blue';
  return d;
}

describe('SM-13 (9) : configuration des risques et du budget contre une définition v2', () => {
  it('`risks.validateConfig` et `finance.validateConfig` jugent le bloc contre la v2 ; une définition mal formée garde sa phrase', async () => {
    const app = await espace();
    const def = v2Blocs();
    expect(def.modules!.risks, 'la méthode d’essai porte un bloc risques').toBeDefined();
    expect(def.modules!.finance, 'la méthode d’essai porte un bloc finance').toBeDefined();
    expect((await app.call('risks.validateConfig', { block: def.modules!.risks as never, definition: def as never })).issues).toEqual([]);
    expect((await app.call('finance.validateConfig', { block: def.modules!.finance as never, definition: def as never })).issues).toEqual([]);
    // Le bloc est vraiment jugé contre la définition v2 : un type retiré de la méthode est signalé.
    const sansTypes = { ...def, objectTypes: [], views: [], deliverables: [] };
    for (const m of ['risks', 'finance'] as const) {
      const r = await app.call(`${m}.validateConfig`, { block: def.modules![m] as never, definition: sansTypes as never });
      expect(r.issues.length, m).toBeGreaterThan(0);
      expect(r.issues.map((i) => i.message)).not.toContain('La définition de méthode fournie est invalide.');
    }
    const invalide = [{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }];
    for (const mauvaise of [{ nimporte: 'quoi' }, { ...def, formatVersion: 3 }, { ...def, cleFuture: 1 }, { ...def, formatVersion: 1 }]) {
      expect((await app.call('risks.validateConfig', { block: {}, definition: mauvaise as never })).issues).toEqual(invalide);
      expect((await app.call('finance.validateConfig', { block: {}, definition: mauvaise as never })).issues).toEqual(invalide);
    }
  });

  it('une v2 porteuse d’un bloc risques et d’un bloc finance se publie ; un bloc fautif reste refusé à la publication', async () => {
    const app = await espace();
    const def = v2Blocs();
    const d = await app.call('methods.createDraft', { key: def.key, version: def.version, name: def.name, definition: def });
    expect(d.definition.formatVersion).toBe(2);
    expect((await app.call('methods.validate', { definition: def })).issues).toEqual([]);
    const pub = await app.call('methods.publish', { key: def.key, version: def.version });
    expect(pub.status).toBe('published');
    expect(pub.checksum).toBe(checksumOf(def));
    const p = await app.call('projects.create', { name: 'Projet à blocs', methodKey: def.key });
    expect((await app.call('risks.config', { projectId: p.id })).issues).toEqual([]);
    const fautive = { ...v2Blocs(), key: 'user.sm13_blocs_ko', modules: { ...def.modules, risks: { types: [], levels: [] } } };
    const k = await app.call('methods.createDraft', { key: fautive.key, version: '1.0.0', name: 'KO', definition: fautive as never });
    await expect(app.call('methods.publish', { key: k.key, version: k.version })).rejects.toMatchObject({ code: 'VALIDATION', message: 'La configuration d’un module contient des erreurs à corriger avant publication.' });
  }, 60_000);
});

describe('SM-13 (10) : copie partielle (L5-3)', () => {
  it('`methodPart` = définition v2 embarquée : définition gardée, clé et version lues', async () => {
    const app = await espace();
    const def = v2Simple();
    const doc = { projectId: 'p-copie', name: 'Projet copié', methodPart: def };
    expect(projectFromCopy(doc as never)).toMatchObject({ methodKey: 'user.sm13_copie', methodVersion: '1.0.0', copy: true });
    const detail = projectDetailFromCopy(app.requireSession(), doc as never);
    expect(detail.method.key).toBe('user.sm13_copie');
    expect(detail.method.definition).toEqual(def);
    expect((detail.method.definition as Json).durationUnit).toBe('work');
  });

  it('pointeur vers une version v2 du catalogue : résolu', async () => {
    const app = await espace();
    const def = v2Simple('user.sm13_catalogue');
    const r = await app.call('methods.importDefinition', { definition: def });
    const detail = projectDetailFromCopy(app.requireSession(), { projectId: 'p-copie', name: 'Projet copié', methodPart: { key: def.key, version: '1.0.0' } } as never);
    expect(detail.method.checksum).toBe(r.record.checksum);
    expect(detail.method.definition).toEqual(def);
  });

  it('LIMITE constatée — définition embarquée d’un format inconnu (3, ou clé inconnue) : comme aujourd’hui, pointeur clé et version, aucune définition', async () => {
    const app = await espace();
    for (const part of [{ ...v2Simple(), formatVersion: 3 }, { ...v2Simple(), cleFuture: 1 }]) {
      const doc = { projectId: 'p-copie', name: 'Projet copié', methodPart: part };
      expect(projectFromCopy(doc as never)).toMatchObject({ methodKey: 'user.sm13_copie', methodVersion: '1.0.0' });
      const detail = projectDetailFromCopy(app.requireSession(), doc as never);
      expect(detail.method.definition.objectTypes).toEqual([]);
    }
  });
});

describe('SM-13 : TÉMOINS — ce qui reste en v1', () => {
  const sha = (v: unknown) => createHash('sha256').update(canonicalJson(v)).digest('hex');

  it('la méthode d’essai d’un élément de pack reste v1 : un élément extrait d’une méthode v2 se fabrique et se relit', () => {
    const def = v2Blocs();
    const wf = def.workflows[0]!.key;
    const content = contentFromMethod(def, { workflows: [wf], forms: [] }, []);
    const pack = buildElementPack({ key: 'elements_sm13', version: '1.0.0', name: 'Éléments', description: '', author: '', createdAt: '2026-11-10T10:00:00.000Z', software: { name: 'Project OS', version: '0.9.0' } }, content, sha);
    const relu = parseElementPack(serializeElementPack(pack), sha);
    expect(relu.content.workflows.map((w) => w.workflow.key)).toEqual([wf]);
    expect(JSON.stringify(pack)).not.toContain('"formatVersion":2');
  });

  it('l’assistant écrit toujours une v1', () => {
    const def = buildGuidedDraft({ ...emptyAnswers(), name: 'Méthode guidée' });
    expect(def.formatVersion).toBe(1);
    for (const m of ['durationUnit', 'deliverables', 'expectedMeetings', 'conditionalRules', 'projectCriticality', 'deliverableCategories']) expect(m in def, m).toBe(false);
  });

  it('extension de méthodes v1 : formats 1 déclarés ; extension porteuse d’une v1 et d’une v2 : formats 2', async () => {
    const app = await espace();
    await app.call('methods.importDefinition', { definition: { ...structuredClone(phasesMethod), key: 'partage.v1', version: '1.0.0' } });
    await app.call('methods.importDefinition', { definition: v2Simple('partage.v2') });
    const seule = await app.call('extensions.create', { targetPath: join(env!.root, 'v1.posext'), id: 'partage.v1seule', name: 'Méthodes v1', version: '1.0.0', methods: [{ key: 'partage.v1', version: '1.0.0' }], templates: [] });
    expect(seule.manifest.compatibility.formats).toEqual({ 'project-os/method-pack': 1, 'project-os/method': 1 });
    const mixte = await app.call('extensions.create', { targetPath: join(env!.root, 'mixte.posext'), id: 'partage.mixte', name: 'Méthodes v1 et v2', version: '1.0.0', methods: [{ key: 'partage.v1', version: '1.0.0' }, { key: 'partage.v2', version: '1.0.0' }], templates: [] });
    expect(mixte.manifest.compatibility.formats).toEqual({ 'project-os/method-pack': 2, 'project-os/method': 2 });
    // L'extension mixte s'inspecte et s'installe dans un espace vide : les deux méthodes y arrivent avec leur empreinte.
    const autre = env!.makeApp({ settingsDir: join(env!.root, 'reglages-autre') });
    await autre.call('workspace.create', { directory: join(env!.root, 'autre'), name: 'Autre' });
    const vue = await autre.call('extensions.inspect', { path: mixte.path });
    expect(vue.findings.filter((f) => f.severity === 'blocking')).toEqual([]);
  }, 60_000);
});
