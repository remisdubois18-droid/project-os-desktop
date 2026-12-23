/**
 * SM-19 (§27, UC-13, ARB-R-16) — Le fichier de méthode transporte le lien modèle ↔ document attendu par empreinte et le vérifie à
 * l'import ; règle de l'empreinte qui fait foi (constat 2 de D-196), la même à l'export et à l'import. Vrais espaces ; les modèles
 * publiés sont écrits directement (le dépôt d'un fichier n'est pas l'objet de cet essai). Aucun modèle ni lien écrit par l'import.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { testEnv, type TestEnv } from '../helpers/backend';
import { appel, methodeV2 } from '../helpers/sm19-modeles';

const KEY = 'user.sm19_modeles';
const META = { author: 'Essai', exportedAt: '2026-11-11T08:00:00.000Z', software: { name: 'Project OS', version: '0.0.0' } };
const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const C = 'c'.repeat(64);
let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

async function poste(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp({ settingsDir: join(env.root, 'reglages'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille' });
  await app.call('workspace.create', { directory: join(env.root, 'espaces', 'camille'), name: 'Camille' });
  await app.call('methods.importDefinition', { definition: methodeV2(KEY) });
  return app;
}

/** Modèle (méthode KEY, sorte « note ») avec ses versions publiées : `[sha256, publiée le]`. */
function modele(app: BackendApp, id: string, versions: [string, string][]): void {
  const db = app.requireSession().db;
  const t = '2026-11-10T08:00:00.000Z';
  db.run(`INSERT INTO document_templates (id, name, description, method_key, type_key, format, created_at, created_by, updated_at, updated_by) VALUES (?, ?, '', ?, 'note', 'docx', ?, 'essai', ?, 'essai')`, id, `Modèle ${id}`, KEY, t, t);
  versions.forEach(([sha, publieLe], i) => {
    db.run(
      `INSERT INTO document_template_versions (id, template_id, version, status, file_name, relative_path, size, sha256, slots, problems, bindings, created_at, created_by, published_at, published_by)
       VALUES (?, ?, ?, 'published', 'm.docx', ?, 1, ?, '[]', '[]', '[]', ?, 'essai', ?, 'essai')`,
      `${id}-v${i + 1}`,
      id,
      i + 1,
      `modeles/${id}-${i + 1}.docx`,
      sha,
      t,
      publieLe,
    );
  });
}
const exporter = async (app: BackendApp): Promise<Record<string, any>> => {
  const p = join(env!.root, 'm.json');
  await app.call('studio.exportPack', { key: KEY, version: '1.0.0', path: p });
  return JSON.parse(readFileSync(p, 'utf8')) as Record<string, any>;
};
const uidOf = async (app: BackendApp): Promise<string> => (await app.call('methods.list', {})).find((m) => m.key === KEY)!.methodUid!;
const comptes = (app: BackendApp) => {
  const db = app.requireSession().db;
  const n = (sql: string) => db.all<{ n: number }>(sql)[0]!.n;
  return { modeles: n('SELECT count(*) n FROM document_templates'), versions: n('SELECT count(*) n FROM document_template_versions'), liens: (() => { try { return n('SELECT count(*) n FROM document_template_links'); } catch { return 0; } })() };
};

describe('SM-19 — export : dépendances et lien', () => {
  it('sans lien : une dépendance par sorte, comme SM-18, sans « deliverable »', async () => {
    const app = await poste();
    modele(app, 'tpl-a', [[A, '2026-11-10T09:00:00.000Z']]);
    expect((await exporter(app)).dependencies).toEqual([{ kind: 'document_template', typeKey: 'note', sha256: A }]);
  });

  it('avec lien : « deliverable » et la dernière version publiée du modèle relié', async () => {
    const app = await poste();
    modele(app, 'tpl-t', [[A, '2026-11-10T09:00:00.000Z'], [B, '2026-11-10T10:00:00.000Z']]);
    modele(app, 'tpl-u', [[C, '2026-11-10T11:00:00.000Z']]);
    await appel(app, 'documents.setDeliverableTemplate', { methodKey: KEY, deliverableId: 'doc_note', templateId: 'tpl-t' });
    expect((await exporter(app)).dependencies).toEqual([{ kind: 'document_template', typeKey: 'note', sha256: B, deliverable: 'doc_note' }]);
  });

  it('constat 2 : sans lien et plusieurs modèles d’une sorte, celui publié en dernier fait foi (ordre total)', async () => {
    const app = await poste();
    modele(app, 'tpl-t', [[A, '2026-11-10T09:00:00.000Z'], [B, '2026-11-10T10:00:00.000Z']]);
    modele(app, 'tpl-u', [[C, '2026-11-10T11:00:00.000Z']]);
    expect((await exporter(app)).dependencies).toEqual([{ kind: 'document_template', typeKey: 'note', sha256: C }]);
  });
});

describe('SM-19 — import : dépendances vérifiées', () => {
  /** Nouvelle version 1.1.0 de la même méthode, avec ces dépendances. */
  const fichier = async (app: BackendApp, dependencies: { typeKey: string; sha256: string; deliverable?: string }[]): Promise<string> => {
    const def = { ...methodeV2(KEY, '1.1.0') } as MethodDefinition;
    const p = join(env!.root, `dep-${dependencies.map((d) => d.sha256.slice(0, 2) + (d.deliverable ?? '')).join('-')}.json`);
    writeFileSync(p, serializePack(buildPack(def, { ...META, v2: { uid: await uidOf(app), dependencies: dependencies.map((d) => ({ kind: 'document_template' as const, ...d })) } }, checksumOf)));
    return p;
  };

  it('empreinte égale à la dernière version publiée : rien à dire ; aucun modèle ni lien écrit', async () => {
    const app = await poste();
    modele(app, 'tpl-t', [[A, '2026-11-10T09:00:00.000Z'], [B, '2026-11-10T10:00:00.000Z']]);
    const avant = comptes(app);
    const p = await fichier(app, [{ typeKey: 'note', sha256: B, deliverable: 'doc_note' }]);
    const preview = await app.call('studio.readPack', { path: p });
    expect(preview.issues).toEqual([]);
    expect(preview.warnings ?? []).toEqual([]);
    expect((await app.call('studio.importPack', { path: p, checksum: preview.checksum })).created).toBe(true);
    expect(comptes(app)).toEqual(avant);
  });

  it('empreinte d’une version publiée plus ancienne : « à vérifier », la méthode s’importe', async () => {
    const app = await poste();
    modele(app, 'tpl-t', [[A, '2026-11-10T09:00:00.000Z'], [B, '2026-11-10T10:00:00.000Z']]);
    const p = await fichier(app, [{ typeKey: 'note', sha256: A }]);
    const preview = await app.call('studio.readPack', { path: p });
    expect(preview.issues).toEqual([]);
    expect(preview.warnings).toContain('Une version plus récente du modèle de document « Note » existe dans cet Espace de travail : la méthode est importée, à vérifier après l’import.');
  });

  it('empreinte d’aucune version publiée : bloquant, comme avant', async () => {
    const app = await poste();
    modele(app, 'tpl-t', [[A, '2026-11-10T09:00:00.000Z']]);
    const preview = await app.call('studio.readPack', { path: await fichier(app, [{ typeKey: 'note', sha256: C }]) });
    expect(preview.issues.length).toBeGreaterThan(0);
  });

  it('document cité absent du fichier, ou d’une autre sorte : bloquant, rien d’écrit', async () => {
    const app = await poste();
    modele(app, 'tpl-t', [[A, '2026-11-10T09:00:00.000Z']]);
    const avant = comptes(app);
    for (const deliverable of ['inconnu', 'doc_action']) {
      const p = await fichier(app, [{ typeKey: 'note', sha256: A, deliverable }]);
      const preview = await app.call('studio.readPack', { path: p });
      expect(preview.issues.map((i) => i.message).join(' ')).toContain('Le fichier est incohérent');
      await expect(app.call('studio.importPack', { path: p, checksum: preview.checksum })).rejects.toMatchObject({ code: expect.stringMatching(/VALIDATION|CONFLICT/) });
    }
    expect(comptes(app)).toEqual(avant);
  });
});
