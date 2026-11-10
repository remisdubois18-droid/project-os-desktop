/**
 * SM-18 (§27, UC-13) — Fichier de méthode v2 de bout en bout, sur de vrais espaces : export, aperçu « Ce qui change » avant toute
 * écriture, collisions, import invalide qui n'écrit rien, ligne (J) au journal technique, fichier v1 d'avant Studio, droits.
 * Postes simulés (deux applications, deux espaces), jamais deux PC.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { configureTechLog, readTechLog } from '../../src/backend/app/tech-log';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { testEnv, type TestEnv } from '../helpers/backend';
import { INJECTION, definitionV2Essai, expectNoSensitive, type DefinitionSouple } from '../helpers/journal-technique';

const ABIME = 'Le fichier est abîmé ou a été modifié : il n’est pas importé. Rien n’a été modifié.';
const FUTUR = 'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';
const KEY = 'user.sm18_atelier';
const META = { author: 'Essai', exportedAt: '2026-11-10T08:00:00.000Z', software: { name: 'Project OS', version: '0.0.0' } };
let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});
afterAll(() => configureTechLog(null));

type Refus = { code: string; message: string };
const refus = (p: Promise<unknown>): Promise<Refus> =>
  p.then(
    () => {
      throw new Error('appel accepté');
    },
    (e: Refus) => e,
  );
const journal = (): Record<string, unknown>[] =>
  readTechLog()
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);

async function poste(nom: string): Promise<BackendApp> {
  const app = env!.makeApp({ settingsDir: join(env!.root, `reglages-${nom}`), defaultWorkspacesDir: join(env!.root, 'espaces'), defaultUserName: nom });
  await app.call('workspace.create', { directory: join(env!.root, 'espaces', nom), name: nom });
  return app;
}
const rows = <T>(app: BackendApp, sql: string, ...a: unknown[]): T[] => app.requireSession().db.all<T>(sql, ...a);
const counts = (app: BackendApp) => ({
  versions: rows<{ n: number }>(app, 'SELECT count(*) n FROM method_versions')[0]!.n,
  events: rows<{ n: number }>(app, 'SELECT count(*) n FROM events')[0]!.n,
});
const rowOf = (app: BackendApp, key: string, version: string) =>
  rows<{ checksum: string; method_uid: string | null; release_note: string | null; applies_to: string | null; derived_from_key: string | null; origin: string; status: string }>(
    app,
    'SELECT checksum, method_uid, release_note, applies_to, derived_from_key, origin, status FROM method_versions WHERE method_key = ? AND version = ?',
    key,
    version,
  )[0];

/** Publie une version v2 dans l'espace d'un poste (identité attribuée à la création de la clé). */
async function publier(app: BackendApp, key: string, version: string, def: DefinitionSouple, note?: string, appliesTo?: string, depuis?: string): Promise<void> {
  // `depuis` : nouvelle version d'une clé existante (même identité) ; sinon méthode neuve.
  await app.call('methods.createDraft', {
    ...(depuis ? { from: { key, version: depuis } } : { key }),
    version,
    name: def.name,
    definition: { ...def, key, version },
    ...(appliesTo ? { appliesTo } : {}),
  });
  await app.call('methods.publish', { key, version, ...(note ? { releaseNote: note } : {}) });
}
const fichier = (nom: string): string => join(env!.root, nom);
const exporter = async (app: BackendApp, key: string, version: string, nom: string, anonymous = false): Promise<string> => {
  await app.call('studio.exportPack', { key, version, path: fichier(nom), ...(anonymous ? { anonymous: true } : {}) });
  return fichier(nom);
};
const lire = (p: string): Record<string, any> => JSON.parse(readFileSync(p, 'utf8')) as Record<string, any>;
const defA = (): DefinitionSouple => ({ ...definitionV2Essai(KEY), name: 'Atelier' });

describe('SM-18 (1) — un export importé dans un espace vide garde la même empreinte, l’identité, la note et « À quels projets »', () => {
  it('v2 : aller, retour, et le fichier relu porte les mêmes membres', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA(), 'Première version', 'Projets de moins de 50 000 €');
    const p = await exporter(a, KEY, '1.0.0', 'atelier.json');
    const json = lire(p);
    expect(json.formatVersion).toBe(2);
    expect(json.author).toBe('Camille');
    expect(json.release.note).toBe('Première version');
    expect(json.about.appliesTo).toBe('Projets de moins de 50 000 €');
    expect(json.lineage.uid).toBe(rowOf(a, KEY, '1.0.0')!.method_uid);
    expect(json.methodChecksum).toBe(rowOf(a, KEY, '1.0.0')!.checksum);

    const preview = await b.call('studio.readPack', { path: p });
    expect(preview).toMatchObject({ install: 'absent', collision: 'none', envelope: 2, note: 'Première version', appliesTo: 'Projets de moins de 50 000 €', changes: null, previous: null });
    const r = await b.call('studio.importPack', { path: p, checksum: preview.checksum });
    expect(r.created).toBe(true);
    const got = rowOf(b, KEY, '1.0.0')!;
    expect(got.checksum).toBe(rowOf(a, KEY, '1.0.0')!.checksum);
    expect(got).toMatchObject({ method_uid: json.lineage.uid, release_note: 'Première version', applies_to: 'Projets de moins de 50 000 €', origin: 'imported', status: 'published' });

    // Retour : le second poste exporte à son tour ; même identité, même empreinte de la méthode.
    const back = lire(await exporter(b, KEY, '1.0.0', 'retour.json'));
    expect(back.lineage.uid).toBe(json.lineage.uid);
    expect(back.methodChecksum).toBe(json.methodChecksum);
    expect(back.release.note).toBe('Première version');
    expect(back.about.appliesTo).toBe('Projets de moins de 50 000 €');
    // Relire le même fichier : rien à faire.
    const again = await b.call('studio.readPack', { path: p });
    expect(again.install).toBe('identical');
    expect((await b.call('studio.importPack', { path: p, checksum: again.checksum })).created).toBe(false);
  });

  it('le nom de la personne est inscrit, sauf « Exporter sans mon nom » (v1 comme v2)', async () => {
    env = testEnv();
    const a = await poste('Camille');
    await publier(a, KEY, '1.0.0', defA());
    expect(lire(await exporter(a, KEY, '1.0.0', 'avec.json')).author).toBe('Camille');
    expect(lire(await exporter(a, KEY, '1.0.0', 'sans.json', true)).author).toBe('');
  });

  it('les modèles publiés de la méthode voyagent par empreinte (dépendances)', async () => {
    env = testEnv();
    const a = await poste('Camille');
    await publier(a, KEY, '1.0.0', defA());
    modele(a, KEY, 'document', 'f'.repeat(64));
    const dependencies = lire(await exporter(a, KEY, '1.0.0', 'avec-modele.json')).dependencies;
    expect(dependencies).toEqual([{ kind: 'document_template', typeKey: 'document', sha256: 'f'.repeat(64) }]);
  });
});

/** Un modèle de document publié, écrit directement (l'API de dépôt d'un fichier n'est pas l'objet de cet essai). */
function modele(app: BackendApp, key: string, typeKey: string, sha256: string): void {
  const db = app.requireSession().db;
  const id = `tpl-${typeKey}-${sha256.slice(0, 4)}`;
  const now = '2026-11-10T08:00:00.000Z';
  if (!db.get('SELECT 1 FROM document_templates WHERE id = ?', id)) {
    db.run(
      `INSERT INTO document_templates (id, name, description, method_key, type_key, format, created_at, created_by, updated_at, updated_by) VALUES (?, ?, '', ?, ?, 'docx', ?, 'essai', ?, 'essai')`,
      id,
      'Modèle',
      key,
      typeKey,
      now,
      now,
    );
  }
  db.run(
    `INSERT INTO document_template_versions (id, template_id, version, status, file_name, relative_path, size, sha256, slots, problems, bindings, created_at, created_by, published_at, published_by)
     VALUES (?, ?, 1, 'published', 'm.docx', ?, 1, ?, '[]', '[]', '[]', ?, 'essai', ?, 'essai')`,
    `${id}-v1`,
    id,
    `modeles/${id}.docx`,
    sha256,
    now,
    now,
  );
}

describe('SM-18 (2) (8) — fichier abîmé ou modifié : la phrase, rien d’écrit, une ligne (J) sans rien de sensible', () => {
  it('note retouchée à la main, puis fichier coupé : aperçu et import refusés', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', { ...defA(), name: INJECTION.personne }, 'Première version', INJECTION.titre);
    const dir = fichier('dossier');
    mkdirSync(dir);
    const p = await exporter(a, KEY, '1.0.0', 'dossier/secret.docx.json');
    const modifie = join(dir, 'modifie.json');
    writeFileSync(modifie, readFileSync(p, 'utf8').replace('Première version', 'Version retouchée'));
    const coupe = join(dir, 'coupe.json');
    writeFileSync(coupe, readFileSync(p, 'utf8').slice(0, 400));
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm18-')));
    const avant = counts(b);
    for (const f of [modifie, coupe]) {
      expect(await refus(b.call('studio.readPack', { path: f }))).toMatchObject({ code: 'VALIDATION', message: ABIME });
      expect(await refus(b.call('studio.importPack', { path: f, checksum: 'a'.repeat(64) }))).toMatchObject({ code: 'VALIDATION', message: ABIME });
    }
    expect(counts(b)).toEqual(avant);
    const lignes = journal().filter((l) => l.code === 'METHOD_IMPORT_REFUSED');
    expect(lignes.map((l) => l.method)).toEqual(['studio.readPack', 'studio.importPack', 'studio.readPack', 'studio.importPack']);
    expect(journal().filter((l) => l.code === 'METHOD_FORMAT_UNKNOWN')).toEqual([]);
    expectNoSensitive(readTechLog());
    for (const piece of ['secret.docx.json', 'modifie', 'coupe', 'sm18_atelier']) expect(readTechLog()).not.toContain(piece);
  });

  it('témoin : un fichier valide ne laisse aucune ligne de refus', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA());
    const p = await exporter(a, KEY, '1.0.0', 'ok.json');
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm18-')));
    const pv = await b.call('studio.readPack', { path: p });
    await b.call('studio.importPack', { path: p, checksum: pv.checksum });
    expect(journal().filter((l) => l.code === 'METHOD_IMPORT_REFUSED' || l.code === 'METHOD_FORMAT_UNKNOWN')).toEqual([]);
  });
});

describe('SM-18 (3) — fichier d’une version plus récente : la phrase d’ARB-I-24, une seule ligne par refus', () => {
  it('enveloppe 3 : aperçu et import', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA());
    const json = lire(await exporter(a, KEY, '1.0.0', 'v2.json'));
    const futur = fichier('futur.json');
    writeFileSync(futur, JSON.stringify({ ...json, formatVersion: 3 }));
    configureTechLog(mkdtempSync(join(tmpdir(), 'sm18-')));
    const avant = counts(b);
    expect(await refus(b.call('studio.readPack', { path: futur }))).toMatchObject({ code: 'VALIDATION', message: FUTUR });
    expect(await refus(b.call('studio.importPack', { path: futur, checksum: 'a'.repeat(64) }))).toMatchObject({ code: 'VALIDATION', message: FUTUR });
    expect(counts(b)).toEqual(avant);
    expect(journal().filter((l) => l.code === 'METHOD_FORMAT_UNKNOWN').map((l) => l.method)).toEqual(['studio.readPack', 'studio.importPack']);
    expect(journal().filter((l) => l.code === 'METHOD_IMPORT_REFUSED')).toEqual([]);
    expect(readTechLog()).not.toContain('futur.json');
  });
});

describe('SM-18 (4) (5) — collisions sur de vrais espaces, aperçu « Ce qui change » avant toute écriture', () => {
  it('même identité : nouvelle version, avec ce qui change ; l’aperçu n’écrit rien', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA(), 'Première version');
    const p1 = await exporter(a, KEY, '1.0.0', 'v1.json');
    const pv1 = await b.call('studio.readPack', { path: p1 });
    await b.call('studio.importPack', { path: p1, checksum: pv1.checksum });
    const def11 = defA();
    def11.deliverables = [...def11.deliverables, { id: 'doc_plan', label: 'Plan de charge', phase: 'cadrage', category: 'cat_etudes', typeKey: 'document', obligation: 'optional' }];
    await publier(a, KEY, '1.1.0', def11, 'Ajout du plan de charge', undefined, '1.0.0');
    const p2 = await exporter(a, KEY, '1.1.0', 'v11.json');
    const avant = counts(b);
    const preview = await b.call('studio.readPack', { path: p2 });
    expect(counts(b)).toEqual(avant); // (5) aucune écriture avant l'import
    expect(preview).toMatchObject({ install: 'absent', collision: 'new_version', previous: '1.0.0' });
    expect(preview.changes?.changes.map((c) => `${c.kind}:${c.change}:${c.name}`)).toContain('document:added:Plan de charge');
    const r = await b.call('studio.importPack', { path: p2, checksum: preview.checksum });
    expect(r.created).toBe(true);
    expect(rowOf(b, KEY, '1.1.0')).toMatchObject({ method_uid: rowOf(b, KEY, '1.0.0')!.method_uid, release_note: 'Ajout du plan de charge' });
    expect(counts(b).versions).toBe(avant.versions + 1);
  });

  it('autre identité sous la même clé : autre méthode, rien d’importé sans une autre clé ; l’existante ne change pas', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.1.0', defA(), 'Version de Camille');
    await publier(b, KEY, '1.0.0', { ...defA(), name: 'Atelier de Lou' }, 'Version de Lou');
    const avant = counts(b);
    const existante = rowOf(b, KEY, '1.0.0')!;
    const p = await exporter(a, KEY, '1.1.0', 'autre.json');
    const preview = await b.call('studio.readPack', { path: p });
    expect(preview).toMatchObject({ install: 'conflict', collision: 'other_method' });
    expect(preview.suggestedKey).toBeTruthy();
    expect(await refus(b.call('studio.importPack', { path: p, checksum: preview.checksum }))).toMatchObject({ code: expect.stringMatching(/CONFLICT|VALIDATION/) });
    expect(counts(b)).toEqual(avant);
    const r = await b.call('studio.importPack', { path: p, checksum: preview.checksum, targetKey: preview.suggestedKey! });
    expect(r.created).toBe(true);
    expect(r.record.key).toBe(preview.suggestedKey);
    expect(rowOf(b, KEY, '1.0.0')).toEqual(existante);
    expect(rowOf(b, preview.suggestedKey!, '1.1.0')!.method_uid).toBe(lire(p).lineage.uid);
  });

  it('identité absente de l’espace : règle actuelle, par clé et version ; l’identité du fichier n’est pas posée', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.1.0', defA());
    await b.call('methods.importDefinition', { definition: { ...defA(), key: KEY, version: '1.0.0' } });
    const p = await exporter(a, KEY, '1.1.0', 'sans-identite.json');
    const preview = await b.call('studio.readPack', { path: p });
    expect(preview).toMatchObject({ install: 'absent', collision: 'unknown' });
    await b.call('studio.importPack', { path: p, checksum: preview.checksum });
    expect(rowOf(b, KEY, '1.1.0')!.method_uid).toBeNull();
  });

  it('même identité sous une autre clé de l’espace : refus', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA());
    const p = await exporter(a, KEY, '1.0.0', 'x.json');
    const pv = await b.call('studio.readPack', { path: p });
    await b.call('studio.importPack', { path: p, checksum: pv.checksum, targetKey: 'user.sm18_copie' });
    // Le même fichier, sous sa clé d'origine : l'identité est déjà portée par la clé « copie ».
    const second = await b.call('studio.readPack', { path: p });
    expect(second).toMatchObject({ install: 'conflict', collision: 'other_key' });
    expect(await refus(b.call('studio.importPack', { path: p, checksum: second.checksum }))).toMatchObject({ code: expect.stringMatching(/CONFLICT|VALIDATION/) });
    expect(rowOf(b, KEY, '1.0.0')).toBeUndefined();
  });

  it('même clé, même version, autre contenu : refus comme avant, la version existante intacte', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA());
    await publier(b, KEY, '1.0.0', { ...defA(), description: 'Autre contenu' });
    const p = await exporter(a, KEY, '1.0.0', 'm.json');
    const preview = await b.call('studio.readPack', { path: p });
    expect(preview.install).toBe('conflict');
    const avant = rowOf(b, KEY, '1.0.0');
    expect(await refus(b.call('studio.importPack', { path: p, checksum: preview.checksum }))).toMatchObject({ code: expect.stringMatching(/CONFLICT|VALIDATION/) });
    expect(rowOf(b, KEY, '1.0.0')).toEqual(avant);
  });

  it('clé réservée « builtin. » : refusée comme avant', async () => {
    env = testEnv();
    const b = await poste('Lou');
    const def = { ...structuredClone(phasesMethod), key: 'builtin.phases', version: '9.9.9', name: 'Faux' } as MethodDefinition;
    const p = fichier('builtin.json');
    writeFileSync(p, serializePack(buildPack(def, META, checksumOf)));
    expect((await b.call('studio.readPack', { path: p })).install).toBe('reserved');
  });
});

describe('SM-18 — dépendances de modèle : autre empreinte bloquante, absente « à vérifier »', () => {
  const avecDependance = (def: DefinitionSouple, sha256: string): string => {
    const p = fichier(`dep-${sha256.slice(0, 4)}.json`);
    const pack = buildPack(def, { ...META, v2: { uid: '8f3c2f0e-1b7a-4d55-9a0e-2f6f6c1d7a10', dependencies: [{ kind: 'document_template', typeKey: 'document', sha256 }] } }, checksumOf);
    writeFileSync(p, serializePack(pack));
    return p;
  };
  it('modèle absent : l’import est possible, une mention « à vérifier » le dit', async () => {
    env = testEnv();
    const b = await poste('Lou');
    const p = avecDependance(defA(), 'a'.repeat(64));
    const preview = await b.call('studio.readPack', { path: p });
    expect(preview.issues).toEqual([]);
    expect(preview.warnings?.length).toBe(1);
    expect((await b.call('studio.importPack', { path: p, checksum: preview.checksum })).created).toBe(true);
  });
  it('modèle présent avec une autre empreinte : bloquant, rien d’écrit', async () => {
    env = testEnv();
    const b = await poste('Lou');
    await b.call('methods.importDefinition', { definition: { ...structuredClone(phasesMethod), key: KEY, version: '0.9.0', name: 'Atelier' } });
    modele(b, KEY, 'document', 'b'.repeat(64));
    const p = avecDependance(defA(), 'a'.repeat(64));
    const avant = counts(b);
    const preview = await b.call('studio.readPack', { path: p });
    expect(preview.issues.length).toBeGreaterThan(0);
    expect(await refus(b.call('studio.importPack', { path: p, checksum: preview.checksum }))).toMatchObject({ code: expect.stringMatching(/CONFLICT|VALIDATION/) });
    expect(counts(b)).toEqual(avant);
  });
  it('modèle présent avec la même empreinte : aucune mention', async () => {
    env = testEnv();
    const b = await poste('Lou');
    await b.call('methods.importDefinition', { definition: { ...structuredClone(phasesMethod), key: KEY, version: '0.9.0', name: 'Atelier' } });
    modele(b, KEY, 'document', 'a'.repeat(64));
    const preview = await b.call('studio.readPack', { path: avecDependance(defA(), 'a'.repeat(64)) });
    expect(preview.issues).toEqual([]);
    expect(preview.warnings ?? []).toEqual([]);
  });
});

describe('SM-18 (6) — un fichier v1 d’un poste « avant Studio » est importé à l’identique', () => {
  /** Copie figée de la fabrication d'avant Studio (`e70d7d68`) : membres, ordre, empreinte de la définition seule. */
  const ancien = (def: MethodDefinition): string =>
    `${JSON.stringify({ format: 'project-os/method-pack', formatVersion: 1, exportedAt: '2026-09-26T10:00:00.000Z', author: 'Ancien poste', software: { name: 'Project OS', version: '0.1.0' }, checksum: checksumOf(def), method: def, dependencies: [] }, null, 2)}\n`;
  it('même empreinte, aucune identité inventée, relu : déjà présent', async () => {
    env = testEnv();
    const b = await poste('Lou');
    const def = { ...structuredClone(phasesMethod), key: 'user.avant_studio', version: '1.0.0', name: 'Méthode d’avant Studio' } as MethodDefinition;
    const p = fichier('avant-studio.json');
    writeFileSync(p, ancien(def));
    const preview = await b.call('studio.readPack', { path: p });
    expect(preview).toMatchObject({ install: 'absent', envelope: 1, author: 'Ancien poste' });
    const r = await b.call('studio.importPack', { path: p, checksum: preview.checksum });
    expect(r.created).toBe(true);
    const got = rowOf(b, 'user.avant_studio', '1.0.0')!;
    expect(got.checksum).toBe(checksumOf(def));
    expect(got).toMatchObject({ method_uid: null, release_note: null, applies_to: null, derived_from_key: null });
    expect((await b.call('studio.importPack', { path: p, checksum: preview.checksum })).created).toBe(false);
  });
});

describe('SM-18 (7) — droits d’import de SM-12 (3)', () => {
  it('un compte « Lecture seule » exporte et lit, n’importe pas', async () => {
    env = testEnv();
    const a = await poste('Camille');
    await publier(a, KEY, '1.0.0', defA());
    const p = await exporter(a, KEY, '1.0.0', 'droits.json');
    await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: lou.id });
    const preview = await a.call('studio.readPack', { path: p });
    expect(preview.envelope).toBe(2);
    await a.call('studio.exportPack', { key: KEY, version: '1.0.0', path: fichier('droits-2.json') });
    // Un fichier qui s'importerait sans le refus : une méthode neuve, sous une autre clé.
    const neuve = { ...structuredClone(phasesMethod), key: 'user.sm18_refuse', version: '1.0.0', name: 'Neuve' } as MethodDefinition;
    const f = fichier('neuve.json');
    writeFileSync(f, serializePack(buildPack(neuve, META, checksumOf)));
    const avant = counts(a);
    expect(await refus(a.call('studio.importPack', { path: f, checksum: checksumOf(neuve) }))).toMatchObject({ code: 'FORBIDDEN' });
    // Le refus de droit peut laisser sa propre ligne d'historique ; aucune version n'est écrite.
    expect(counts(a).versions).toBe(avant.versions);
    expect(rowOf(a, 'user.sm18_refuse', '1.0.0')).toBeUndefined();
  });
});
