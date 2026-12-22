/**
 * DOC-0, DOC-2, DOC-3 — formes validées avant l'écriture d'un modèle, d'une version de modèle et d'une version de pack
 * (`templateRecordSchema`, `templateVersionRecordSchema`, `packRecordSchema`), et les deux champs facultatifs de
 * `modules/types.ts`. D-460 (suite de D-428) : les anciennes méthodes internes « enregistrer » (`documents.record*`,
 * `packs.record`) sont retirées de l'API ; les essais qui ne prouvaient que leur contrat de rejeu (création et version d'un
 * document reçues d'un autre poste, liste `REPLAY_ONLY_METHODS`, listes « à venir ») sont retirés avec elles.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { templateRecordSchema, templateVersionRecordSchema } from '../../src/core/contracts/api/documents';
import { packRecordSchema } from '../../src/core/contracts/api/packs';
import { fileRefsOf, localPathKeys, secretKeys } from '../../src/core/contracts/capture';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

const ID = '01a17d0b-2e67-74b2-84f0-e000e6a3d6cb';
const SHA = 'a'.repeat(64);
const REF = { sha256: SHA, size: 12, fileName: 'modele.docx' };

const templateVersion = (over: Record<string, unknown> = {}) => ({ versionId: ID, number: 1, fileName: 'modele.docx', contentIndex: 0, slots: [], problems: [], bindings: [], ...over });
const SCHEMAS = { template: templateRecordSchema, templateVersion: templateVersionRecordSchema, pack: packRecordSchema } as const;
const SAMPLES: Record<keyof typeof SCHEMAS, Record<string, unknown>> = {
  template: { templateId: ID, name: 'Note', description: '', methodKey: 'm', typeKey: 'note', format: 'docx', origin: 'imported', scope: 'private', version: templateVersion(), fileRefs: [REF] },
  templateVersion: { templateId: ID, version: templateVersion({ number: 2 }), fileRefs: [REF] },
  pack: {
    key: 'pack_note',
    version: '1.0.0',
    name: 'Pack',
    description: '',
    author: '',
    createdAt: '2026-10-27T10:00:00.000Z',
    software: { name: 'Project OS', version: '0.9.0' },
    checksum: SHA,
    content: { workflows: [], forms: [], templates: [] },
    origin: 'created',
    source: null,
    summary: 'Ensemble d’éléments réutilisables « Pack » v1.0.0 créé',
  },
};

describe('formes validées avant l’écriture (modèles, packs)', () => {
  it('chaque forme est stricte : elle accepte un exemple valable et refuse un champ inconnu', () => {
    for (const [k, schema] of Object.entries(SCHEMAS) as [keyof typeof SCHEMAS, (typeof SCHEMAS)[keyof typeof SCHEMAS]][]) {
      expect(schema.safeParse(SAMPLES[k]).success, k).toBe(true);
      expect(schema.safeParse({ ...SAMPLES[k], extra: 1 }).success, `${k} + champ inconnu`).toBe(false);
    }
  });

  it('aucun chemin local, aucun secret, aucun octet ; un nom de fichier non portable est refusé (le chemin est dérivé)', () => {
    for (const k of Object.keys(SCHEMAS) as (keyof typeof SCHEMAS)[]) {
      expect(localPathKeys(SAMPLES[k]), k).toEqual([]);
      expect(secretKeys(SAMPLES[k]), k).toEqual([]);
      expect(Object.keys(SAMPLES[k]).filter((x) => /relativePath|absolutePath|bytes/i.test(x)), k).toEqual([]);
    }
    for (const nasty of ['../evasion.docx', 'dossier/fichier.docx', 'C:\\x.docx', 'a:b.docx', 'CON', 'fin.']) {
      expect(templateRecordSchema.safeParse({ ...SAMPLES.template, version: templateVersion({ fileName: nasty }) }).success, nasty).toBe(false);
    }
    expect(templateRecordSchema.safeParse({ ...SAMPLES.template, version: templateVersion({ relativePath: 'files/x.docx' }) }).success).toBe(false);
  });

  it('une version de modèle porte toujours son contenu : `fileRefs` vide refusé', () => {
    expect(templateRecordSchema.safeParse({ ...SAMPLES.template, fileRefs: [] }).success).toBe(false);
    expect(templateVersionRecordSchema.safeParse({ ...SAMPLES.templateVersion, fileRefs: [] }).success).toBe(false);
    expect(templateRecordSchema.safeParse({ ...SAMPLES.template, version: templateVersion({ contentIndex: 1 }) }).success).toBe(false);
  });

  it('les références de fichier sont au premier niveau (`fileRefs`), aucune n’est imbriquée', () => {
    expect(fileRefsOf(SAMPLES.template)).toEqual([REF]);
    expect(fileRefsOf(SAMPLES.templateVersion)).toEqual([REF]);
    expect(fileRefsOf(SAMPLES.pack)).toEqual([]);
  });

  it('modules/types.ts : `locate` seulement par les modules dont un fichier peut être dans le dossier d’un projet (D-485), `servedSubdir` par les documents (DOC-1a)', () => {
    const outside = ['documents', 'cardfiles', 'meetings'];
    for (const m of BACKEND_MODULES) {
      for (const d of m.replication?.managedFiles ?? []) if (!outside.includes(m.id)) expect(Object.keys(d), `${m.id}.${d.table}`).not.toContain('locate');
      for (const d of m.objectFileDirs ?? []) if (m.id !== 'documents') expect(Object.keys(d), `${m.id}.${d.table}`).not.toContain('servedSubdir');
    }
    const docs = BACKEND_MODULES.find((m) => m.id === 'documents')!;
    expect((docs.replication?.managedFiles ?? []).some((d) => 'locate' in d)).toBe(true);
    expect((docs.objectFileDirs ?? []).some((d) => 'servedSubdir' in d)).toBe(true);
  });
});

describe('anciennes méthodes « enregistrer » : retirées de l’API (D-460)', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  it('aucun contrat ; un appel est refusé comme méthode inconnue (UNSUPPORTED)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Espace' });
    const former = ['documents.recordCreation', 'documents.recordVersion', 'documents.recordTemplate', 'documents.recordTemplateVersion', 'packs.record', 'imports.apply'];
    for (const m of former) {
      expect(API_PARAM_SCHEMAS[m], m).toBeUndefined();
      await expect(app.call(m as never, {} as never), m).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    }
  });
});
