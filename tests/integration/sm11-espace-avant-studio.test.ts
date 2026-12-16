/**
 * SM-11, critère (9) — Mise à jour de l'espace « avant Studio » (D-145, ARB-R-09 ; jamais d'une version installée) : la
 * sauvegarde automatique `before-migration` est faite avant `core.0014`, les données restent les mêmes, un brouillon reste un
 * brouillon ; un poste « avant Studio » (registre sans `core.0014`) refuse ensuite le fichier du projet d'un poste à jour par le
 * message de `verify.ts` (côté `file-newer`), jamais le refus « hostile » ; un brouillon local de même clé et version bloque le
 * fichier du projet (message « publiez-la ou archivez-la »), puis le fichier est accepté après archivage (critère (3)).
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checksumOf } from '../../src/backend/util/hash';
import { emptyDefinition } from '../../src/backend/modules/core/methods';
import type { ContenuEspace } from '../fixtures/espace-reference/construire';
import { NOM_ARCHIVE, NOM_CONTENU } from '../fixtures/espace-reference/construire';
import { poste, recognizes, signerOf, testEnv, type TestEnv } from './f1a-montage';
import { readFileSync } from 'node:fs';
import { avecSorte, brouillon } from '../helpers/sm24-non-vide';
import { methodesAttendues } from '../helpers/fournies-depuis-archive';

const DOSSIER = join(__dirname, '..', 'fixtures', 'espace-reference');
const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

const contenu = (): ContenuEspace => JSON.parse(readFileSync(join(DOSSIER, NOM_CONTENU), 'utf8')) as ContenuEspace;
const sansStudio = BACKEND_MODULES.map((m) => (m.id === 'core' ? { ...m, migrations: m.migrations.filter((x) => !/^core\.0014_/.test(x.id)) } : m));

describe('(9) l’espace « avant Studio » est mis à jour par core.0014, copie faite avant', () => {
  it('copie before-migration, mêmes projets, méthodes et empreintes ; le brouillon reste un brouillon', async () => {
    const app = env.makeApp();
    const dir = join(env.root, 'restaure');
    await app.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await app.call('workspace.open', { directory: dir, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    const autos = await app.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]!.valid).toBe(true);
    expect(autos[0]!.pendingMigrations.some((m) => m.startsWith('core.0014_'))).toBe(true);
    const inspected = await app.call('backup.inspect', { path: autos[0]!.path });
    expect(inspected.reason).toBe('before-migration');
    expect(inspected.migrations.some((m) => m.startsWith('core.0014_'))).toBe(false);
    const c = contenu();
    const methodes = [];
    for (const m of await app.call('methods.list', { includeDrafts: true })) {
      const rec = await app.call('methods.get', { key: m.key, version: m.version });
      methodes.push({ cle: m.key, version: m.version, statut: m.status, origine: m.origin, empreinte: checksumOf(rec.definition) });
    }
    methodes.sort((a, b) => `${a.cle}@${a.version}`.localeCompare(`${b.cle}@${b.version}`));
    // Versions fournies d'office ajoutées depuis l'archive, installées à l'ouverture : `fournies-depuis-archive` (CH-342).
    const attendu = methodesAttendues(c).map((x) => ({ ...x }));
    expect(methodes.filter((m) => m.statut !== 'draft')).toEqual(attendu.filter((m) => m.statut !== 'draft'));
    const projets = (await app.call('projects.list', {})).map((p) => p.name).sort((a, b) => a.localeCompare(b, 'fr'));
    expect(projets).toEqual(c.projets.map((p) => p.nom));
    // Le brouillon de référence (hors de contenu.json, qui ne liste que les versions diffusées) reste un brouillon, jamais archivé.
    expect(methodes.filter((m) => m.statut === 'draft')).toHaveLength(1);
    expect(await app.call('methods.archivedDrafts', {})).toEqual([]);
    // Colonnes neuves nulles pour l'existant.
    const rows = app.requireSession().db.all<Record<string, unknown>>('SELECT release_note, applies_to, method_uid, derived_from_version FROM method_versions');
    for (const r of rows) expect(Object.values(r).every((v) => v === null)).toBe(true);
  });
});

describe('(9) un poste « avant Studio » refuse le fichier du projet d’un poste à jour', () => {
  it('VALIDATION schema_differs, côté file-newer, message de verify.ts, jamais « hostile »', async () => {
    const neuf = (await poste(env, 'Neuf')).app;
    const projet = await neuf.call('projects.create', { name: 'Projet partagé', methodKey: 'builtin.simple' });
    const fichier = join(env.root, 'echanges', 'projet.posprojet');
    mkdirSync(join(env.root, 'echanges'), { recursive: true });
    await neuf.call('projectfile.build', { projectId: projet.id, filePath: fichier, plain: true });
    // Poste « avant Studio » : l'espace de référence, ouvert avec un registre sans core.0014.
    const ancien = env.makeApp({ settingsDir: join(env.root, 'reglages-ancien'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ancien', modules: sansStudio });
    const dir = join(env.root, 'ancien');
    await ancien.call('backup.restore', { path: join(DOSSIER, NOM_ARCHIVE), directory: dir });
    await ancien.call('workspace.open', { directory: dir, protectWithPassword: 'mot-de-passe-essai', rememberOnStation: true });
    expect(ancien.requireSession().db.all<{ id: string }>('SELECT id FROM _migrations').some((m) => m.id.startsWith('core.0014_'))).toBe(false);
    await recognizes(ancien, fichier).catch(() => undefined);
    const err = await call(ancien, 'projectfile.inspect', { filePath: fichier })
      .then(() => call(ancien, 'projectfile.apply', { filePath: fichier, expected: { bodySha256: 'a'.repeat(64), signerFingerprint: 'x' } }))
      .then(() => null, (e) => e as { code: string; message: string; details?: { reason?: string; side?: string } });
    expect(err, 'le fichier doit être refusé').not.toBeNull();
    expect(err).toMatchObject({ code: 'VALIDATION', details: { reason: 'schema_differs', side: 'file-newer' } });
    expect(err!.message).toBe('Ce fichier a été fabriqué avec une version plus récente de Project OS que la vôtre : mettez le logiciel à jour ici, puis recommencez. Rien n’a été modifié.');
    expect(err!.details?.reason).not.toBe('hostile');
    void signerOf;
  });
});

describe('(3) fichier du projet bloqué par un brouillon local de même clé et version', () => {
  it('message « publiez-la ou archivez-la », puis accepté après archivage', async () => {
    const a = (await poste(env, 'Auteur')).app;
    const m = await brouillon(a, { name: 'Méthode partagée' });
    await a.call('methods.publish', { key: m.key, version: '1.0.0' });
    const projet = await a.call('projects.create', { name: 'Projet X', methodKey: m.key });
    const fichier = join(env.root, 'echanges', 'x.posprojet');
    mkdirSync(join(env.root, 'echanges'), { recursive: true });
    await a.call('projectfile.build', { projectId: projet.id, filePath: fichier, plain: true });
    const b = (await poste(env, 'Receveur')).app;
    const def = avecSorte(emptyDefinition(m.key, '1.0.0', 'Méthode partagée'));
    const draft = await b.call('methods.createDraft', { name: 'Méthode partagée', key: m.key, definition: def });
    expect(draft.version).toBe('1.0.0');
    const insp = await call(b, 'projectfile.inspect', { filePath: fichier });
    const blocker = (insp.blockers ?? []).find((x: { reason: string }) => x.reason === 'method_unavailable');
    expect(blocker?.message).toBe('Une version de cette méthode existe ici en brouillon : publiez-la ou archivez-la, puis recommencez. Rien n’a été modifié.');
    await b.call('methods.archiveDraft', { key: m.key, version: '1.0.0', checksum: draft.checksum });
    const after = await call(b, 'projectfile.inspect', { filePath: fichier });
    expect((after.blockers ?? []).filter((x: { reason: string }) => x.reason === 'method_unavailable')).toEqual([]);
    await recognizes(b, fichier);
    const applied = await call(b, 'projectfile.apply', { filePath: fichier, expected: { bodySha256: after.bodySha256, signerFingerprint: await signerOf(b, fichier) } });
    expect(applied.projectId).toBe(projet.id);
  });
});
