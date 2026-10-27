/**
 * DOC-0 — contrats additifs de la réplication des documents, modèles et packs
 * (`docs/conception/COLLAB_DOCUMENTS_2026-10-27.md` §3.2, §4 lignes 1 à 4) : cinq méthodes « enregistrer » (rejeu seul,
 * sans gestionnaire : « à venir »), leurs lignes du catalogue d'accès (`equivalentTo` en liste), `REPLAY_ONLY_METHODS`,
 * et les deux champs facultatifs de `modules/types.ts`. Aucun module ne change de comportement.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { CapabilityRule } from '../../src/core/access';
import { buildRules, selectorCovers } from '../../src/core/access';
import { API_MODULE_PARAMS, API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { DOCUMENT_RECORD_LIMITS, DOCUMENT_RECORD_METHODS_PENDING } from '../../src/core/contracts/api/documents';
import { PACK_RECORD_METHODS_PENDING } from '../../src/core/contracts/api/packs';
import { REPLAY_ONLY_METHODS, fileRefsOf, localPathKeys, matchesMethodPattern, secretKeys } from '../../src/core/contracts/capture';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { testEnv, type TestEnv } from '../helpers/backend';

const RECORD_METHODS = ['documents.recordCreation', 'documents.recordVersion', 'documents.recordTemplate', 'documents.recordTemplateVersion', 'packs.record'] as const;
const RULES = buildRules(API_MODULE_PARAMS);
const ID = '01a17d0b-2e67-74b2-84f0-e000e6a3d6cb';
const SHA = 'a'.repeat(64);
const REF = { sha256: SHA, size: 12, fileName: 'rapport.docx' };

const version = (over: Record<string, unknown> = {}) => ({ versionId: ID, number: 1, source: 'generated', fileName: 'rapport.docx', contentIndex: 0, ...over });
const templateVersion = (over: Record<string, unknown> = {}) => ({ versionId: ID, number: 1, fileName: 'modele.docx', contentIndex: 0, slots: [], problems: [], bindings: [], ...over });
const SAMPLES: Record<(typeof RECORD_METHODS)[number], unknown> = {
  'documents.recordCreation': { projectId: ID, documentId: ID, typeKey: 'note', title: 'Rapport', workingName: 'Rapport.docx', versions: [version()], fileRefs: [REF] },
  'documents.recordVersion': { projectId: ID, documentId: ID, baseVersionId: ID, versions: [version({ number: 2 })], fileRefs: [REF] },
  'documents.recordTemplate': { templateId: ID, name: 'Note', description: '', methodKey: 'm', typeKey: 'note', format: 'docx', origin: 'imported', scope: 'private', version: templateVersion(), fileRefs: [{ ...REF, fileName: 'modele.docx' }] },
  'documents.recordTemplateVersion': { templateId: ID, version: templateVersion({ number: 2 }), fileRefs: [{ ...REF, fileName: 'modele.docx' }] },
  'packs.record': {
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
    summary: 'Pack d’éléments « Pack » v1.0.0 créé',
  },
};

describe('DOC-0 : méthodes « enregistrer » (contrats posés, rien d’implémenté)', () => {
  it('chaque méthode a un schéma strict qui accepte un exemple valable et refuse un champ inconnu', () => {
    for (const m of RECORD_METHODS) {
      const schema = API_PARAM_SCHEMAS[m]!;
      expect(schema, m).toBeDefined();
      expect(schema.safeParse(SAMPLES[m]).success, m).toBe(true);
      expect(schema.safeParse({ ...(SAMPLES[m] as object), extra: 1 }).success, `${m} + champ inconnu`).toBe(false);
    }
  });

  it('aucun chemin local, aucun secret, aucun octet : un chemin ou des octets sont refusés (le récepteur dérive le chemin)', () => {
    for (const m of RECORD_METHODS) {
      const keys = Object.keys(SAMPLES[m] as object);
      expect(localPathKeys(SAMPLES[m]), m).toEqual([]);
      expect(secretKeys(SAMPLES[m]), m).toEqual([]);
      // `packs.record.content` est le JSON du pack (≤ 1 Mio, aucun fichier) : seul un nom de chemin ou d'octets est refusé.
      expect(keys.filter((k) => /relativePath|absolutePath|bytes|^content$/i.test(k) && m !== 'packs.record'), m).toEqual([]);
      expect(keys.filter((k) => /relativePath|absolutePath|bytes/i.test(k)), m).toEqual([]);
    }
    const creation = API_PARAM_SCHEMAS['documents.recordCreation']!;
    const base = SAMPLES['documents.recordCreation'] as { versions: object[] };
    for (const nasty of ['../evasion.docx', 'dossier/fichier.docx', 'C:\\x.docx', 'a:b.docx', 'CON', 'fin.']) {
      expect(creation.safeParse({ ...base, workingName: nasty }).success, nasty).toBe(false);
      expect(creation.safeParse({ ...base, versions: [version({ fileName: nasty })] }).success, nasty).toBe(false);
    }
    expect(creation.safeParse({ ...base, versions: [version({ relativePath: 'files/documents/x/v1.docx' })] }).success).toBe(false);
    expect(creation.safeParse({ ...base, relativePath: 'files/documents/x/v1.docx' }).success).toBe(false);
    expect(creation.safeParse({ ...base, versions: [version({ content: new Uint8Array(4) })] }).success).toBe(false);
  });

  it('une version porte soit son contenu (contentIndex), soit « sans contenu » (withoutContent), jamais les deux ni aucun', () => {
    const creation = API_PARAM_SCHEMAS['documents.recordCreation']!;
    const base = SAMPLES['documents.recordCreation'] as object;
    const without = { size: 200 * 1024 * 1024, sha256: SHA, reason: 'too-large' };
    expect(creation.safeParse({ ...base, versions: [version({ contentIndex: undefined, withoutContent: without })], fileRefs: [] }).success).toBe(true);
    expect(creation.safeParse({ ...base, versions: [version({ withoutContent: without })] }).success).toBe(false);
    expect(creation.safeParse({ ...base, versions: [version({ contentIndex: undefined })] }).success).toBe(false);
    expect(creation.safeParse({ ...base, versions: [version({ contentIndex: DOCUMENT_RECORD_LIMITS.versions })] }).success).toBe(false);
    expect(creation.safeParse({ ...base, versions: [] }).success).toBe(false);
    // Le rang désigné doit exister dans `fileRefs` (jamais un rang dans le vide).
    expect(creation.safeParse({ ...base, versions: [version({ contentIndex: 1 })] }).success).toBe(false);
    expect(creation.safeParse({ ...base, fileRefs: [] }).success).toBe(false);
    expect(API_PARAM_SCHEMAS['documents.recordVersion']!.safeParse({ ...(SAMPLES['documents.recordVersion'] as object), fileRefs: [] }).success).toBe(false);
    expect(API_PARAM_SCHEMAS['documents.recordTemplate']!.safeParse({ ...(SAMPLES['documents.recordTemplate'] as object), fileRefs: [] }).success).toBe(false);
    expect(API_PARAM_SCHEMAS['documents.recordTemplateVersion']!.safeParse({ ...(SAMPLES['documents.recordTemplateVersion'] as object), fileRefs: [] }).success).toBe(false);
  });

  it('les références de fichier sont au premier niveau (`fileRefs`) : la synchronisation les voit ; aucune n’est imbriquée', () => {
    for (const m of ['documents.recordCreation', 'documents.recordVersion'] as const) expect(fileRefsOf(SAMPLES[m]), m).toEqual([REF]);
    for (const m of ['documents.recordTemplate', 'documents.recordTemplateVersion'] as const) expect(fileRefsOf(SAMPLES[m]), m).toEqual([{ ...REF, fileName: 'modele.docx' }]);
    expect(fileRefsOf(SAMPLES['packs.record'])).toEqual([]);
    // Pas de clé `…FileRef(s)` ailleurs qu'au premier niveau (une référence imbriquée n'est pas vue : règle du contrat C5).
    const nested = JSON.stringify(SAMPLES['documents.recordCreation']).match(/FileRefs?"/g) ?? [];
    expect(nested).toEqual([]);
  });

  it('chaque méthode est « rejeu seul » : dans REPLAY_ONLY_METHODS, une fois chacune', () => {
    for (const m of RECORD_METHODS) {
      expect(REPLAY_ONLY_METHODS.filter((x) => x === m), m).toHaveLength(1);
      expect(matchesMethodPattern(m, REPLAY_ONLY_METHODS), m).toBe(true);
    }
    expect(REPLAY_ONLY_METHODS).toContain('imports.apply');
    expect(REPLAY_ONLY_METHODS).toContain('baselines.apply'); // S3 des conflits (A5) : référence de base portée
    expect(REPLAY_ONLY_METHODS).toHaveLength(2 + RECORD_METHODS.length);
  });

  it('« à venir » : les listes d’attente nomment les méthodes sans gestionnaire ; DOC-3 a livré `packs.record` (liste des packs vide)', () => {
    expect(PACK_RECORD_METHODS_PENDING).toEqual([]);
    // DOC-1a a livré `documents.recordCreation` et `documents.recordVersion` : restent « à venir » les deux méthodes de modèles (DOC-2).
    expect([...DOCUMENT_RECORD_METHODS_PENDING, ...PACK_RECORD_METHODS_PENDING].sort()).toEqual(['documents.recordTemplate', 'documents.recordTemplateVersion']);
    // `BackendModule.createHandlers` n'est pas appelable hors espace ouvert : le typage (`Handlers<keyof …Api>`) exclut ces
    // méthodes ; l'essai de comportement ci-dessous prouve la réponse du répartiteur.
    expect(BACKEND_MODULES.map((m) => m.id)).toEqual(expect.arrayContaining(['documents', 'packs']));
  });

  it('modules/types.ts : les deux champs facultatifs ne sont posés que par le module des documents (DOC-1a)', () => {
    for (const m of BACKEND_MODULES) {
      for (const d of m.replication?.managedFiles ?? []) if (m.id !== 'documents') expect(Object.keys(d), `${m.id}.${d.table}`).not.toContain('locate');
      for (const d of m.objectFileDirs ?? []) if (m.id !== 'documents') expect(Object.keys(d), `${m.id}.${d.table}`).not.toContain('servedSubdir');
    }
    const docs = BACKEND_MODULES.find((m) => m.id === 'documents')!;
    expect((docs.replication?.managedFiles ?? []).some((d) => 'locate' in d)).toBe(true);
    expect((docs.objectFileDirs ?? []).some((d) => 'servedSubdir' in d)).toBe(true);
  });
});

describe('DOC-0 : catalogue d’accès — `equivalentTo` accepte une liste, le type `string` reste accepté', () => {
  const EXPECTED: Record<(typeof RECORD_METHODS)[number], string[]> = {
    'documents.recordCreation': ['documents.importFile', 'documents.generate'],
    'documents.recordVersion': ['documents.generate', 'documents.importVersion', 'documents.syncExternal', 'documents.setArchived'],
    'documents.recordTemplate': ['documents.importTemplate', 'documents.addFromLibrary', 'documents.copyTemplate'],
    'documents.recordTemplateVersion': ['documents.importTemplateVersion'],
    'packs.record': ['packs.create', 'packs.import'],
  };

  it('chaque méthode « enregistrer » est une écriture, suit le droit des gestes qu’elle remplace, et seulement eux', () => {
    for (const m of RECORD_METHODS) {
      const rule = RULES.get(m)!;
      expect(rule, m).toBeDefined();
      expect(rule.nature, m).toBe('write');
      const eq = ([] as string[]).concat(rule.equivalentTo ?? []);
      expect(eq.sort(), m).toEqual([...EXPECTED[m]].sort());
      for (const original of eq) {
        expect(RULES.get(original), `${m} → ${original} existe`).toBeDefined();
        expect(selectorCovers({ kind: 'capability', method: original }, rule), `${original} couvre ${m}`).toBe(true);
        // Jamais l'inverse : accorder le rejeu n'ouvre pas le geste d'origine.
        expect(selectorCovers({ kind: 'capability', method: m }, RULES.get(original)!), `${m} ne couvre pas ${original}`).toBe(false);
      }
      expect(selectorCovers({ kind: 'capability', method: m }, rule), m).toBe(true);
      expect(selectorCovers({ kind: 'capability', method: 'documents.list' }, rule), `documents.list ne couvre pas ${m}`).toBe(false);
    }
  });

  it('une capacité voisine ne couvre pas une méthode « enregistrer » qu’elle ne remplace pas', () => {
    expect(selectorCovers({ kind: 'capability', method: 'documents.importVersion' }, RULES.get('documents.recordCreation')!)).toBe(false);
    expect(selectorCovers({ kind: 'capability', method: 'documents.importFile' }, RULES.get('documents.recordVersion')!)).toBe(false);
    expect(selectorCovers({ kind: 'capability', method: 'packs.export' }, RULES.get('packs.record')!)).toBe(false);
  });

  it('la forme `string` reste acceptée : imports.apply, et une règle construite à la main', () => {
    expect(RULES.get('imports.apply')!.equivalentTo).toBe('imports.execute');
    const byHand = { ...RULES.get('imports.apply')!, equivalentTo: 'x.autre' } as CapabilityRule;
    expect(selectorCovers({ kind: 'capability', method: 'x.autre' }, byHand)).toBe(true);
    expect(selectorCovers({ kind: 'capability', method: 'imports.execute' }, byHand)).toBe(false);
  });

  it('les équivalences du catalogue ne désignent que des méthodes existantes ; seules les méthodes de rejeu en ont', () => {
    const withEq = [...RULES.values()].filter((r) => r.equivalentTo !== undefined);
    expect(withEq.map((r) => r.method).sort()).toEqual(['baselines.apply', 'imports.apply', ...RECORD_METHODS].sort());
    for (const r of withEq) {
      expect(matchesMethodPattern(r.method, REPLAY_ONLY_METHODS), r.method).toBe(true);
      for (const e of ([] as string[]).concat(r.equivalentTo!)) expect(RULES.has(e), `${r.method} → ${e}`).toBe(true);
    }
  });
});

describe('DOC-0 : appel direct d’une méthode « à venir »', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  it('sans gestionnaire, le répartiteur répond « Opération inconnue » (UNSUPPORTED) ; `imports.apply` (gestionnaire présent) reste FORBIDDEN', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Espace' });
    for (const m of RECORD_METHODS.filter((x) => (DOCUMENT_RECORD_METHODS_PENDING as readonly string[]).includes(x))) {
      await expect(app.call(m as never, SAMPLES[m] as never), m).rejects.toMatchObject({ code: 'UNSUPPORTED', message: `Opération inconnue : ${m}.` });
    }
    // DOC-3 (packs) et DOC-1a (documents, versions) : gestionnaire livré, le répartiteur ne répond plus `UNSUPPORTED` mais `FORBIDDEN` (rejeu seul).
    for (const m of RECORD_METHODS.filter((x) => !(DOCUMENT_RECORD_METHODS_PENDING as readonly string[]).includes(x))) {
      await expect(app.call(m as never, SAMPLES[m] as never), m).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    await expect(app.call('imports.apply' as never, { batchId: 'x' } as never)).rejects.toMatchObject({ code: expect.stringMatching(/^(VALIDATION|FORBIDDEN)$/) });
  });
});
