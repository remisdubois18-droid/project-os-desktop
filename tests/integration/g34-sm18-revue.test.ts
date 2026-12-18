/**
 * Revue adverse de g34 (D-196) sur SM-18 : l'aperçu dit ce que l'import fera. Constats 1, 3 et 4 ; essais écrits rouges avant le
 * correctif d'ORCH. Postes simulés (deux applications, deux espaces), jamais deux PC.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { configureTechLog } from '../../src/backend/app/tech-log';
import { checksumOf } from '../../src/backend/util/hash';
import { testEnv, type TestEnv } from '../helpers/backend';
import { definitionV2Essai, type DefinitionSouple } from '../helpers/journal-technique';

const KEY = 'user.sm18_atelier';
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
const defA = (): DefinitionSouple => ({ ...definitionV2Essai(KEY), name: 'Atelier' });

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

describe('g34 — l’aperçu d’un fichier de méthode dit ce que l’import fera', () => {
  it('constat 1 : méthode déjà présente à l’identique, modèle de document local d’une autre empreinte : l’import ne change rien, sans refus', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA(), 'N1');
    const p0 = await exporter(a, KEY, '1.0.0', 'x.json');
    const pv0 = await b.call('studio.readPack', { path: p0 });
    await b.call('studio.importPack', { path: p0, checksum: pv0.checksum });
    modele(b, KEY, 'document', 'b'.repeat(64));
    modele(a, KEY, 'document', 'a'.repeat(64));
    const p = await exporter(a, KEY, '1.0.0', 'y.json');
    const pv = await b.call('studio.readPack', { path: p });
    expect(pv.install).toBe('identical');
    expect(pv.issues).toEqual([]);
    const avant = counts(b);
    const r = await b.call('studio.importPack', { path: p, checksum: pv.checksum });
    expect(r.created).toBe(false);
    expect(counts(b)).toEqual(avant);
  });

  it('constat 3 : même clé, même version, même origine, contenu différent : aucune clé de remplacement proposée, l’import est bloqué dès l’aperçu', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA(), 'N1');
    const p0 = await exporter(a, KEY, '1.0.0', 'x.json');
    const pv0 = await b.call('studio.readPack', { path: p0 });
    await b.call('studio.importPack', { path: p0, checksum: pv0.checksum });
    const j = JSON.parse(readFileSync(p0, 'utf8')) as Record<string, any>;
    j.method.description = 'Autre';
    j.methodChecksum = checksumOf(j.method);
    const { checksum: _c, ...body } = j;
    j.checksum = checksumOf(body);
    const p1 = fichier('alt.json');
    writeFileSync(p1, JSON.stringify(j));
    const pv = await b.call('studio.readPack', { path: p1 });
    expect(pv.install).toBe('conflict');
    expect(pv.suggestedKey).toBeNull();
    expect(pv.collision).toBe('other_key');
    expect(pv.installMessage).toMatch(/même origine/);
  });

  it('constat 4 : une identité portée seulement par un brouillon archivé sous une autre clé compte comme une collision', async () => {
    env = testEnv();
    const a = await poste('Camille');
    const b = await poste('Lou');
    await publier(a, KEY, '1.0.0', defA(), 'N1');
    const p = await exporter(a, KEY, '1.0.0', 'x.json');
    const uid = (JSON.parse(readFileSync(p, 'utf8')) as Record<string, any>).lineage.uid as string;
    b.requireSession().db.run(
      `INSERT INTO method_draft_archive (id, method_key, version, origin, name, definition, checksum, created_at, created_by, method_uid, archived_at, archived_by)
       VALUES ('arch-1', 'user.autre_cle', '0.1.0', 'user', 'Autre', '{}', 'x', '2026-11-10T08:00:00.000Z', 'Lou', ?, '2026-11-10T08:00:00.000Z', 'Lou')`,
      uid,
    );
    const pv = await b.call('studio.readPack', { path: p });
    expect(pv.collision).toBe('other_key');
    const avant = counts(b);
    const r = await refus(b.call('studio.importPack', { path: p, checksum: pv.checksum }));
    expect(r.code).toBe('CONFLICT');
    expect(counts(b)).toEqual(avant);
  });
});
