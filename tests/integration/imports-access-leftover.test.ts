/**
 * Dossier de travail resté de la lecture Access, de l'aperçu à l'exécution d'un import (UC-06), par l'API réelle
 * (`app.call`). Suite de la relecture du correctif cleanup-readonly (51a44e57), reproduite par un essai jetable :
 * l'avertissement `WORK_DIRECTORY_LEFT` entrait dans les diagnostics de la source, donc dans l'empreinte de l'aperçu ;
 * un retrait impossible à l'aperçu OU à l'exécution seulement faisait diverger l'empreinte, et l'exécution refusait
 * l'import pour une raison fausse (CONFLICT « le fichier… a changé »), sans avertissement, dossier laissé en place.
 * L'avertissement, avec le chemin du dossier temporaire du poste, était aussi inscrit dans l'historique de l'espace.
 *
 * Garanties éprouvées :
 * - l'empreinte ne porte que sur le contenu (fichier, correspondances, plan, objets du projet), jamais sur le retrait
 *   d'un dossier de travail : un retrait impossible à une seule étape ne change pas l'issue de l'import ;
 * - l'aperçu montre l'avertissement avec les autres avertissements de la base (ImportWizard), sans bloquer ;
 * - un refus (aperçu ou exécution) garde son code et son message, suivi de l'avertissement ;
 * - une exécution réussie dont le retrait échoue est rendue telle quelle, l'avertissement est consigné au journal du
 *   poste (le contrat `ImportBatchDetail` n'a pas de champ d'avertissement : point ouvert du chantier) ;
 * - l'historique de l'espace ne reçoit jamais cet avertissement ni le chemin temporaire du poste.
 *
 * Panne injectée à la frontière du système de fichiers, comme tests/integration/imports-access-cleanup.test.ts :
 * `remaining` (refus EPERM sur `rm`, dont `removeWorkDirectory` épuise les reprises) ; imitation permanente du
 * `rmSync` du processus principal sous Windows (`libcxx`), dont aucun parcours ne doit dépendre. Le premier essai
 * n'injecte rien d'autre : les fichiers privés du lecteur sont réellement écrits en 0o400. Rejoué par la recette Windows
 * sous le Node d'Electron (montage `tests/setup-rejeu-electron.ts` : sans lui, le produit se croit installé et cherche le
 * composant dans les ressources), il y vérifie le retrait réel (docs/chantiers/CORR-WIN-RETRAITS.md) ; non prouvé sous
 * Windows tant qu'une recette ne l'a pas rejoué.
 *
 * Lecteur Access FACULTATIF : même règle que tests/integration/imports-access.test.ts
 * (docs/formats/COMPOSANTS_FACULTATIFS.md). Composant non préparé sur ce poste (`component.json` absent de PROJECT_OS_ACCESS_DIR, sinon de build/access) : chaque
 * essai s'ignore avec motif, jamais compté comme réussi ; PROJECT_OS_REQUIRE_ACCESS=1 fait de cette absence un échec.
 * Préparé, il est toujours éprouvé (composant réel et Java 21) : altéré, ou sans Java 21 sur le poste, `beforeAll` échoue.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance, type TestContext } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const fault = vi.hoisted(() => ({ remaining: 0, calls: 0, libcxx: 0, pattern: /project-os-access-(?!probe-)/ }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const readOnlyInside = (path: string): boolean => {
    try { return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => (real.statSync(`${path}/${name}`).mode & 0o200) === 0); }
    catch { return false; }
  };
  // Imitation permanente du `rmSync` du processus principal sous Windows (Node d'Electron, libc++) : EPERM tant que le
  // dossier contient un fichier sans droit d'écriture. Aucun de ces parcours ne doit en dépendre.
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    if (/project-os-access-/.test(text) && readOnlyInside(text)) { fault.libcxx++; throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm' }); }
    return real.rmSync(path, options);
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    const text = String(path);
    if (fault.pattern.test(text) && fault.remaining > 0) { fault.remaining--; fault.calls++; throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${text}'`), { code: 'EPERM', syscall: 'unlink' }); }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessStatus } from '../../src/backend/modules/imports/access';
import { removeTreeSync } from '../../src/backend/util/files';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const READ = /^project-os-access-(?!probe-)/;
const left = () => readdirSync(tmpdir()).filter((name) => READ.test(name));
const READ_LEFTOVER = 'Le dossier de travail temporaire de la lecture Access n’a pas pu être supprimé : il contient une copie de la base.';
const isLeftover = (d: { code: string }) => d.code === 'WORK_DIRECTORY_LEFT';
/** Panne injectée : toutes les reprises de `removeWorkDirectory` échouent. */
const failRemoval = () => { fault.remaining = 1000; };
const allowRemoval = () => { fault.remaining = 0; };

let env: TestEnv | undefined, app: BackendApp, projectId: string, journal: MockInstance<typeof console.error>;
const params = () => ({ target: { projectId }, typeKey: 'action', sourcePath: resolve('tests/fixtures/imports/access/V2010.accdb'), settings: { sheet: 'Actions', mapping: ['title', '', '', '', '', '', ''] } });
/** Lignes du journal du poste (`console.error`) qui portent l'avertissement. */
const journalNotices = () => journal.mock.calls.map((args) => args.map(String).join(' ')).filter((line) => line.includes(READ_LEFTOVER));
/** Données de l'événement d'historique du lot. */
const history = (batchId: string) => app.requireSession().db.get<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'import' AND entity_id = ?", batchId)!.data;

/** Dossier où le produit cherche le composant hors paquet, comme `requireAccessComponent` d'imports-access.test.ts. */
const componentWhere = process.env.PROJECT_OS_ACCESS_DIR ? 'PROJECT_OS_ACCESS_DIR' : 'build/access';
const componentPrepared = existsSync(join(resolve(process.env.PROJECT_OS_ACCESS_DIR || 'build/access'), 'component.json'));
function requireAccessComponent(context: TestContext): void {
  if (componentPrepared) return;
  if (process.env.PROJECT_OS_REQUIRE_ACCESS === '1') throw new Error(`PROJECT_OS_REQUIRE_ACCESS=1 : composant Access exigé mais non préparé (component.json absent de ${componentWhere}). Lancez npm run prepare:access avec un JDK 21.`);
  context.skip(`Composant Access non préparé sur ce poste (component.json absent de ${componentWhere} ; npm run prepare:access, JDK 21) : essai Access non exécuté, rien n’est prouvé`);
}

beforeAll(async () => {
  // Composant absent : chaque essai s'ignore avec motif, ou échoue s'il est exigé (`requireAccessComponent`).
  if (!componentPrepared) return;
  const status = await accessStatus(true);
  expect(status.state, `Composant Access préparé (${componentWhere}) mais lecteur indisponible : ${status.message}`).toBe('available');
}, 120_000);
/** Dossiers laissés par la panne injectée (fichiers en 0o400) : retirés sans `rmSync`, rejouable avec le Node d'Electron. */
const removeLeftovers = () => { for (const name of left()) removeTreeSync(join(tmpdir(), name)); };
// Contrôle du composant d'abord : un essai ignoré n'ouvre pas d'espace.
beforeEach((context) => requireAccessComponent(context));
beforeEach(async () => {
  Object.assign(fault, { remaining: 0, calls: 0, libcxx: 0 });
  removeLeftovers();
  const opened = testEnv(); env = opened; app = opened.makeApp();
  await app.call('workspace.create', { directory: join(opened.workspacesDir, 'ws'), name: 'Access fictif' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Tables Access', methodKey: pilotageSimpleMethod().key })).id;
  journal = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
// Essai ignoré (composant absent) : aucun espace ouvert, rien à fermer.
afterEach(() => { vi.restoreAllMocks(); env?.cleanup(); env = undefined; });
afterAll(removeLeftovers);

describe('import Access par l’API : dossier de travail resté, empreinte et exécution', () => {
  it('sans panne (fichiers privés réellement en 0o400) : aperçu puis exécution, aucun avertissement, rien ne reste', async () => {
    const preview = await app.call('imports.preview', params());
    expect(preview.problems).toEqual([]);
    expect(preview.source.access!.diagnostics.filter(isLeftover)).toEqual([]);
    const batch = await app.call('imports.execute', { ...params(), fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 3, error: 0 });
    expect(left()).toEqual([]);
    expect(journalNotices()).toEqual([]);
    expect(fault.libcxx).toBe(0); // aucun `rmSync` tenté sur ces dossiers
  }, 90_000);

  it('retrait impossible à l’aperçu seulement : avertissement montré, empreinte d’un aperçu sans panne, exécution acceptée', async () => {
    const clean = await app.call('imports.preview', params());
    failRemoval();
    const preview = await app.call('imports.preview', params());
    expect(preview.problems).toEqual([]);
    expect(preview.source.access!.diagnostics).toContainEqual({ code: 'WORK_DIRECTORY_LEFT', severity: 'warning', table: 'Actions', message: expect.stringContaining(READ_LEFTOVER) });
    expect(left()).toHaveLength(1);
    // L'empreinte ne porte que sur le contenu : identique à celle de l'aperçu sans panne.
    expect(preview.fingerprint).toBe(clean.fingerprint);
    allowRemoval();
    const batch = await app.call('imports.execute', { ...params(), fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 3, error: 0 });
    expect(left()).toHaveLength(1); // celui de l'aperçu, annoncé à la personne ; celui de l'exécution est retiré
    expect(JSON.parse(history(batch.id)).access.diagnostics.filter(isLeftover)).toEqual([]);
  }, 90_000);

  it('retrait impossible à l’exécution seulement : import exécuté (jamais refusé pour cette raison), avertissement au journal du poste', async () => {
    const preview = await app.call('imports.preview', params());
    expect(preview.source.access!.diagnostics.filter(isLeftover)).toEqual([]);
    failRemoval();
    const batch = await app.call('imports.execute', { ...params(), fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 3, error: 0 });
    expect(await app.call('items.list', { projectId })).toHaveLength(3);
    expect(left()).toHaveLength(1);
    expect(journalNotices()).toHaveLength(1);
    expect(journalNotices()[0]).toContain(batch.id);
    // L'historique de l'espace ne reçoit ni l'avertissement ni le chemin temporaire du poste.
    const data = history(batch.id);
    expect(JSON.parse(data).access.diagnostics.filter(isLeftover)).toEqual([]);
    expect(data).not.toContain(tmpdir());
    expect(data).not.toContain(JSON.stringify(tmpdir()).slice(1, -1)); // JSON : les « \ » d'un chemin Windows y sont doublés
  }, 90_000);

  it('retrait impossible aux deux étapes : même empreinte, import exécuté ; avertissement montré à l’aperçu, consigné à l’exécution', async () => {
    const clean = await app.call('imports.preview', params());
    failRemoval();
    const preview = await app.call('imports.preview', params());
    expect(preview.source.access!.diagnostics.filter(isLeftover)).toHaveLength(1);
    expect(preview.fingerprint).toBe(clean.fingerprint);
    const batch = await app.call('imports.execute', { ...params(), fingerprint: preview.fingerprint });
    expect(batch.counts).toMatchObject({ created: 3, error: 0 });
    expect(left()).toHaveLength(2);
    expect(journalNotices()).toHaveLength(1);
    expect(history(batch.id)).not.toContain(tmpdir());
    expect(history(batch.id)).not.toContain(JSON.stringify(tmpdir()).slice(1, -1)); // idem (JSON)
  }, 90_000);

  it('refus réel de l’exécution (projet modifié depuis l’aperçu) et retrait impossible : CONFLICT d’origine suivi de l’avertissement', async () => {
    const preview = await app.call('imports.preview', params());
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Ajouté après l’aperçu' });
    failRemoval();
    const error = await app.call('imports.execute', { ...params(), fingerprint: preview.fingerprint }).then(() => null, (e: unknown) => e);
    expect(error).toMatchObject({ code: 'CONFLICT' });
    const message = (error as { message: string }).message;
    expect(message.startsWith('Le fichier, les correspondances ou les éléments du projet ont changé depuis l’aperçu : rien n’a été importé. Vérifiez le nouvel aperçu puis confirmez à nouveau. ')).toBe(true);
    expect(message).toContain(READ_LEFTOVER);
    expect(await app.call('items.list', { projectId })).toHaveLength(1);
    expect(left()).toHaveLength(1);
  }, 90_000);

  it('refus de l’aperçu après la lecture (type inconnu) et retrait impossible : VALIDATION d’origine suivie de l’avertissement', async () => {
    failRemoval();
    const error = await app.call('imports.preview', { ...params(), typeKey: 'inconnu' }).then(() => null, (e: unknown) => e);
    expect(error).toMatchObject({ code: 'VALIDATION' });
    const message = (error as { message: string }).message;
    expect(message.startsWith('Le type « inconnu » n’existe pas dans la méthode du projet. ')).toBe(true);
    expect(message).toContain(READ_LEFTOVER);
    expect(left()).toHaveLength(1);
  }, 90_000);
});
