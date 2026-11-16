/**
 * D233-DISQUE-SANS-LETTRE (UC-42, UC-26), étape 1, session 1b-α : application réelle par le dispatcher, espace réel, dossier des
 * documents réglé. Point 14 de D-226, option (c), « en laissant le choix » : un dossier créé par Project OS dont le volume diffère de
 * celui de son dossier parent **et** dont le chemin réel ne se relève pas (sous Windows : une jonction vers un disque monté sans
 * lettre de lecteur ; hypothèse lue dans libuv, non éprouvée sous Windows) est refusé, pour ce dossier seulement ; la personne peut
 * l'autoriser sur ce poste (lecture d'ORCH, à confirmer par le propriétaire). Les relevés sont injectés (`COPY_PLACE`, `RESERVED_IO` :
 * paramètres d'essai, jamais une variable d'environnement) : le volume et le chemin réel d'un dossier ordinaire sont joués.
 * Non éprouvé sous Windows (voir `d233-disque-sans-lettre-windows.test.ts`).
 *
 * Session 1c, partie serveur (avenant D-234 ; décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste ») :
 * lecture d'ORCH, à confirmer : tout compte actif choisi sur ce poste voit la liste, autorise et retire (marque `anyAccount`, jamais
 * `always`) ; le titre d'un document ou le nom d'un modèle n'est rendu qu'au compte que la règle des fichiers sources du module des
 * droits laisse lire ce dossier ; les messages de refus ne disent plus « qui peut autoriser ».
 */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as fsp from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { COPY_PLACE, DocumentService } from '../../src/backend/modules/documents/service';
import { RESERVED_IO, reservedPathOf } from '../../src/backend/modules/projectfile/shared';
import { removeTreeSync } from '../../src/backend/util/files';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { journalActionText } from '../../src/core/journal/action-labels';
import { isStationEvent } from '../../src/core/sync/journal';
import { PROJECT_FILES_DIR } from '../../src/core/contracts/project-file';
import type { Binding, DocumentDetail } from '../../src/core/contracts/api/documents';
import { PosError } from '../../src/core/contracts/errors';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { motsInterdits } from '../e2e/helpers/w4-3-mots';
import { testEnv, type TestEnv } from '../helpers/backend';

const REAL_PLACE = { realpath: COPY_PLACE.realpath };
const REAL_RESERVED = { lstat: RESERVED_IO.lstat, realpath: RESERVED_IO.realpath };
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Sonde : sous Windows, une jonction se crée sans droit ; ailleurs un lien symbolique. Sans ce droit, les essais à lien sont sautés. */
const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-d233-sonde-'));
  try {
    mkdirSync(join(dir, 'cible'));
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'), 'junction');
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien (${linkRefusal})` : '';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let templateId: string;
let shared: string;
let reserved: string;

const ADVICE =
  'Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier)';
/** Phrase de la décision 14-b, retirée des messages par la session 1c (D-234 : tout compte du poste peut autoriser). */
const WHO_BEFORE_D234 = 'peut modifier l’espace';
/** Texte du partage (fiche, section 6), pour tous les comptes. */
const sharedRefusal = () =>
  `Le dossier partagé « ${shared} » est injoignable : « ${PROJECT_FILES_DIR} » est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) ; Project OS ne peut pas vérifier où il mène et ne le lit pas. ${ADVICE}.`;
/** Texte des documents (fiche, section 6), geste d'écriture. */
const documentRefusal = `Le dossier de ce document est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien écrit. ${ADVICE}, puis réessayez.`;
/** Texte des modèles (fiche, section 6), geste d'écriture : sans nom ni identifiant. */
const templateRefusal = `Un dossier des modèles est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien écrit. ${ADVICE}, puis réessayez.`;
const documentLinkRefusal = 'Le dossier de ce document a été remplacé par un lien : Project OS ne le suit pas et n’y a rien écrit. Remettez le dossier du document à sa place, puis réessayez.';

async function rejection(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    return e as PosError;
  }
  throw new Error('L’appel devait être refusé.');
}
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return null;
}
const under = (target: string) => (p: string) => p === target || p.startsWith(`${target}${sep}`);
/** Joue un disque monté sans lettre à chaque `targets` (et dessous) pour les dossiers des documents : autre volume, chemin réel illisible. */
function documentsMountAt(...targets: string[]): void {
  const inside = (p: string) => targets.some((target) => under(target)(p));
  COPY_PLACE.realpath = (p) => {
    if (inside(p)) throw new Error('EINVAL : chemin réel illisible');
    return REAL_PLACE.realpath(p);
  };
  COPY_PLACE.lstat = (p) => {
    const st = lstatSync(p, { bigint: true });
    return inside(p) ? (Object.assign(Object.create(Object.getPrototypeOf(st) as object) as typeof st, st, { dev: st.dev + 1000n }) as typeof st) : st;
  };
}
/** Joue un disque monté sans lettre au dossier réservé du partage. */
function reservedMountAt(target: string): void {
  RESERVED_IO.lstat = async (p) => {
    const st = await fsp.lstat(p, { bigint: true });
    return p === target ? (Object.assign(Object.create(Object.getPrototypeOf(st) as object) as typeof st, st, { dev: st.dev + 1000n }) as typeof st) : st;
  };
  RESERVED_IO.placeOf = async (p) => {
    if (p === target) throw new Error('EINVAL : chemin réel illisible');
    return fsp.realpath(p);
  };
}
const settings = () => new AppSettingsStore(env.settingsDir).get();
const mountsOf = () => app.call('workspace.mounts');
const traces = () =>
  app.requireSession().db.all<{ action: string; data: string; entity_kind: string; actor_id: string; actor_name: string }>(
    "SELECT action, data, entity_kind, actor_id, actor_name FROM events WHERE action LIKE 'workspace.mount_%' ORDER BY seq",
  );
const settingsFile = () => join(env.settingsDir, 'settings.json');
function service(): DocumentService {
  return (app as unknown as { session: WorkspaceSession }).session.service('documents', (s) => new DocumentService(s));
}
async function publishedTemplate(): Promise<string> {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note de lancement.docx')), name: 'Note de lancement', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  return t.id;
}
/** Un document à générer (créé hors du module) dont le dossier existe déjà sous la racine des documents. */
async function pendingDocument(title: string): Promise<{ id: string; dir: string }> {
  const item = await app.call('items.create', { projectId, typeKey: 'note', title });
  const dir = join(shared, item.id);
  mkdirSync(dir, { recursive: true });
  return { id: item.id, dir };
}
const generate = (documentId: string) => app.call('documents.generate', { projectId, templateId, documentId });
const importDocx = (title: string): Promise<DocumentDetail> => app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: writeDocx(join(env.root, `${title}.docx`)), title });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
  templateId = await publishedTemplate();
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  await app.call('documents.setFolder', { folderPath: shared });
  reserved = reservedPathOf(shared);
  mkdirSync(reserved);
});
afterEach(() => {
  COPY_PLACE.realpath = REAL_PLACE.realpath;
  delete COPY_PLACE.platform;
  delete COPY_PLACE.lstat;
  delete COPY_PLACE.stat;
  RESERVED_IO.lstat = REAL_RESERVED.lstat;
  RESERVED_IO.realpath = REAL_RESERVED.realpath;
  delete RESERVED_IO.placeOf;
  delete RESERVED_IO.parentStat;
  vi.restoreAllMocks();
  env.cleanup();
});

describe('partage de projets : le dossier réservé « projets-partages »', () => {
  it('disque monté sans lettre : état « injoignable » avec le nouveau texte (jamais une exception), noté dans les refus récents', async () => {
    reservedMountAt(reserved);
    const r = await app.call('projectfile.list', {});
    expect(r.folder).toEqual({ state: 'unreachable', path: reserved, message: sharedRefusal() });
    expect(r.entries).toEqual([]);
    expect(sharedRefusal()).not.toMatch(UUID);
    const m = await mountsOf();
    expect(m.allowed).toEqual([]);
    expect(m.refused).toMatchObject([{ place: 'partage', path: PROJECT_FILES_DIR, label: 'Dossier « projets-partages » du dossier partagé', seenIn: 'partage' }]);
    expect(Object.keys(m).sort()).toEqual(['allowed', 'refused']); // contrat : jamais de `canAllow` (tout compte actif peut autoriser)
  });

  it('le dépôt est refusé avec le même texte, rien n’est écrit', async () => {
    reservedMountAt(reserved);
    const e = await rejection(app.call('projectfile.deposit', { projectId, plain: true }));
    expect(e).toMatchObject({ code: 'VALIDATION' });
    expect(e.message).toContain(sharedRefusal());
    expect(readdirSync(reserved)).toEqual([]);
  });

  it('autorisation (case cochée) : l’état redevient prêt ; trace sans chemin absolu ; dossier remplacé : le refus revient ; oublier : le refus revient', async () => {
    reservedMountAt(reserved);
    expect((await app.call('projectfile.list', {})).folder.state).toBe('unreachable');
    const m = await app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: true });
    expect(m.refused).toEqual([]);
    expect(m.allowed).toMatchObject([{ place: 'partage', path: PROJECT_FILES_DIR, label: 'Dossier « projets-partages » du dossier partagé' }]);
    expect((await app.call('projectfile.list', {})).folder.state).toBe('ready');
    // Réglage du poste : dans settings.json, clé = identifiant de l'espace, volume et numéro en chiffres décimaux ; jamais dans l'espace.
    const id = app.requireSession().info.id;
    const permits = settings().mountPermits[id]!;
    expect(permits).toHaveLength(1);
    expect(permits[0]).toMatchObject({ place: 'partage', path: PROJECT_FILES_DIR });
    expect(permits[0]!.dev).toMatch(/^\d+$/);
    expect(permits[0]!.ino).toMatch(/^\d+$/);
    expect(JSON.stringify(permits)).not.toContain(env.root);
    // Trace : chemin dans l'espace seulement, propre au poste, résumé sans identifiant, jamais affiché.
    const t = traces();
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ action: 'workspace.mount_allowed', entity_kind: 'workspace' });
    expect(t[0]!.data).not.toContain(env.root);
    expect(JSON.parse(t[0]!.data)).toMatchObject({ place: 'partage', path: PROJECT_FILES_DIR });
    expect(isStationEvent(t[0]!.action)).toBe(true);
    // Dossier remplacé par un autre dossier (autre numéro) : l'autorisation ne vaut plus.
    renameSync(reserved, join(env.root, 'mis-de-cote'));
    mkdirSync(reserved);
    expect((await app.call('projectfile.list', {})).folder).toMatchObject({ state: 'unreachable', message: sharedRefusal() });
    expect((await mountsOf()).refused).toHaveLength(1);
    // Retrait de l'autorisation (dossier remis tel qu'il était : le refus revient quand même, il n'y a plus d'autorisation).
    removeTreeSync(reserved);
    renameSync(join(env.root, 'mis-de-cote'), reserved);
    expect((await app.call('projectfile.list', {})).folder.state).toBe('ready');
    const after = await app.call('workspace.forgetMount', { place: 'partage', path: PROJECT_FILES_DIR });
    expect(after.allowed).toEqual([]);
    expect(settings().mountPermits[id] ?? []).toEqual([]);
    expect((await app.call('projectfile.list', {})).folder).toMatchObject({ state: 'unreachable', message: sharedRefusal() });
    expect(traces().map((x) => x.action)).toEqual(['workspace.mount_allowed', 'workspace.mount_forgotten']);
    // Oublier ce qui n'est pas autorisé : rien, pas de trace de plus.
    await app.call('workspace.forgetMount', { place: 'partage', path: PROJECT_FILES_DIR });
    expect(traces()).toHaveLength(2);
  });

  it('l’autorisation tient après la fermeture et la réouverture de l’espace, et ne vaut pas pour un autre espace', async () => {
    reservedMountAt(reserved);
    await app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: true });
    const directory = app.requireSession().info.directory;
    await app.call('workspace.close');
    await app.call('workspace.open', { directory });
    expect((await app.call('projectfile.list', {})).folder.state).toBe('ready');
    expect((await mountsOf()).allowed).toHaveLength(1);
    // Un autre espace : aucune autorisation (celle de A ne vaut pas pour B).
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'autre'), name: 'Autre' });
    expect((await mountsOf()).allowed).toEqual([]);
  });

  it('le dossier choisi par la personne (dossier partagé) n’est jamais contrôlé, même sur un autre volume au chemin réel illisible', async () => {
    // Seul le dossier partagé lui-même paraît monté sans lettre : le dossier réservé, lui, est ordinaire.
    RESERVED_IO.parentStat = () => {
      throw new Error('EINVAL');
    };
    RESERVED_IO.placeOf = async (p) => {
      if (p === shared) throw new Error('EINVAL : chemin réel illisible');
      return fsp.realpath(p);
    };
    const r = await app.call('projectfile.list', {});
    expect(r.folder.state).toBe('ready');
    expect((await mountsOf()).refused).toEqual([]);
  });

  it('autre volume et chemin réel lisible et juste (disque ou NAS monté dans le dossier) : jamais refusé', async () => {
    RESERVED_IO.lstat = async (p) => {
      const st = await fsp.lstat(p, { bigint: true });
      return p === reserved ? (Object.assign(Object.create(Object.getPrototypeOf(st) as object) as typeof st, st, { dev: st.dev + 1000n }) as typeof st) : st;
    };
    expect((await app.call('projectfile.list', {})).folder.state).toBe('ready');
    expect((await mountsOf()).refused).toEqual([]);
  });

  it.skipIf(linkRefusal !== null)(`une autorisation n’aide ni un lien ni un dossier qui mène ailleurs : refus d’origine, jamais levable${IGNORE}`, async () => {
    reservedMountAt(reserved);
    await app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: true });
    expect((await app.call('projectfile.list', {})).folder.state).toBe('ready');
    // Lien (jonction) à la place du dossier réservé : vu par lstat, refusé comme avant.
    const ailleurs = join(env.root, 'ailleurs');
    mkdirSync(ailleurs);
    renameSync(reserved, join(env.root, 'mis-de-cote'));
    symlinkSync(ailleurs, reserved, 'junction');
    const linked = await app.call('projectfile.list', {});
    expect(linked.folder).toMatchObject({ state: 'unreachable' });
    expect((linked.folder as { message: string }).message).toContain('n’est pas un dossier ordinaire');
    expect(await rejection(app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: true }))).toMatchObject({ code: 'VALIDATION' });
    unlinkSync(reserved);
    renameSync(join(env.root, 'mis-de-cote'), reserved);
    // Dossier lisible qui mène ailleurs (jonction que Node suit) : `elsewhere`, refus dur.
    RESERVED_IO.placeOf = async (p) => (p === reserved ? join(env.root, 'ailleurs') : fsp.realpath(p));
    const elsewhere = await app.call('projectfile.list', {});
    expect((elsewhere.folder as { message: string }).message).toContain('n’est pas un dossier ordinaire');
    expect(await rejection(app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
  });
});

describe('documents : le dossier d’un document', () => {
  it('refus CONFLICT pour ce document seulement, avec details.mount et un libellé tiré du titre, sans identifiant ; le document B marche', async () => {
    const a = await pendingDocument('Compte rendu A');
    const b = await pendingDocument('Compte rendu B');
    documentsMountAt(a.dir);
    const e = await rejection(generate(a.id));
    expect(e).toMatchObject({ code: 'CONFLICT', message: documentRefusal, details: { path: a.dir, mount: { place: 'documents', path: `files/documents/${a.id}` } } });
    expect(documentRefusal).not.toMatch(UUID);
    expect(readdirSync(a.dir)).toEqual([]); // rien n'y a été écrit
    expect((await generate(b.id)).document.item.id).toBe(b.id);
    const m = await mountsOf();
    expect(m.refused).toEqual([expect.objectContaining({ place: 'documents', path: `files/documents/${a.id}`, label: 'Dossier du document « Compte rendu A »', seenIn: 'documents' })]);
    expect(m.refused[0]!.label).not.toMatch(UUID);
  });

  it('autorisation : le document A marche ; dossier remplacé (autre numéro) : refus de nouveau', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    const m = await app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true });
    expect(m.refused).toEqual([]);
    expect(m.allowed).toEqual([expect.objectContaining({ place: 'documents', path: `files/documents/${a.id}`, label: 'Dossier du document « Compte rendu A »' })]);
    expect((await generate(a.id)).document.item.id).toBe(a.id);
    // Dossier remplacé : on met l'ancien de côté et on en pose un neuf (autre numéro) qui paraît monté sans lettre, lui aussi.
    const b = await pendingDocument('Compte rendu B');
    renameSync(b.dir, join(env.root, 'mis-de-cote'));
    mkdirSync(b.dir);
    documentsMountAt(b.dir);
    expect(await rejection(generate(b.id))).toMatchObject({ code: 'CONFLICT', message: documentRefusal });
    // L'autorisation de A ne vaut pas pour B, ni pour un autre dossier du même nom sur un autre numéro.
    const id = app.requireSession().info.id;
    expect(settings().mountPermits[id]).toHaveLength(1);
    // Retrait : le refus revient pour A.
    documentsMountAt(a.dir);
    await app.call('workspace.forgetMount', { place: 'documents', path: `files/documents/${a.id}` });
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT', message: documentRefusal });
  });

  it.skipIf(linkRefusal !== null)(`une autorisation présente n’aide pas un dossier remplacé par un lien${IGNORE}`, async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    await app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true });
    expect((await generate(a.id)).document.item.id).toBe(a.id);
    // Le dossier du document est remplacé par un lien (jonction) : refus d'origine, jamais levable.
    const outside = join(env.root, 'dossier-ailleurs');
    mkdirSync(outside);
    removeTreeSync(a.dir);
    symlinkSync(outside, a.dir, 'junction');
    const refused = await rejection(app.call('documents.generate', { projectId, templateId, documentId: a.id }));
    expect(refused).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('un lien') });
    expect(refused.message).not.toContain('disque monté sans lettre');
    expect(refused.details).not.toHaveProperty('mount');
    expect(readdirSync(outside)).toEqual([]);
    expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
  });

  it('une autorisation présente n’aide pas un dossier dont le chemin réel se relève et mène ailleurs (elsewhere)', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    await app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true });
    // Le chemin réel se relève désormais, et ce n'est pas celui du dossier : refus dur.
    COPY_PLACE.realpath = (p) => (p === a.dir ? join(env.root, 'ailleurs') : REAL_PLACE.realpath(p));
    const e = await rejection(generate(a.id));
    expect(e).toMatchObject({ code: 'CONFLICT', message: documentLinkRefusal });
    expect(e.details).not.toHaveProperty('mount');
    expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
  });

  it('niveau demandé à l’autorisation : jugé sans consultation ni note (la mémoire des refus récents ne le reçoit pas) ; un niveau au-dessus, lui, est consulté et noté', async () => {
    const a = await pendingDocument('Compte rendu A');
    const versions = join(a.dir, 'versions');
    mkdirSync(versions);
    const path = `files/documents/${a.id}`;
    // Le dossier « versions » seul paraît monté sans lettre ; aucun geste ne l'a encore rencontré.
    documentsMountAt(versions);
    const asked = service().mountCandidate(`${path}/versions`);
    expect(asked).toMatchObject({ label: 'Dossier du document « Compte rendu A »' });
    expect((await mountsOf()).refused).toEqual([]); // demandé à l'autorisation : ni consulté ni noté
    // La marche ordinaire d'un geste (`copyLink`) qui le rencontre le consulte, elle, et le note.
    expect((service() as unknown as { copyLink(p: string): string | null }).copyLink(`${path}/versions/v1.docx`)).toBe(versions);
    expect((await mountsOf()).refused.map((r) => r.path)).toEqual([`${path}/versions`]);
    await app.call('workspace.allowMount', { place: 'documents', path: `${path}/versions`, acknowledged: true });
    expect((await mountsOf()).refused).toEqual([]);
    // Deux disques l'un sous l'autre : demander celui du dessous consulte et note celui du dessus (non autorisé), jamais le demandé.
    const b = await pendingDocument('Compte rendu B');
    const versionsB = join(b.dir, 'versions');
    mkdirSync(versionsB);
    const st = lstatSync(versionsB, { bigint: true });
    COPY_PLACE.realpath = (p) => {
      if (under(b.dir)(p)) throw new Error('EINVAL : chemin réel illisible');
      return REAL_PLACE.realpath(p);
    };
    COPY_PLACE.lstat = (p) => {
      const real = lstatSync(p, { bigint: true });
      const dev = under(versionsB)(p) ? st.dev + 2000n : under(b.dir)(p) ? st.dev + 1000n : real.dev;
      return Object.assign(Object.create(Object.getPrototypeOf(real) as object) as typeof real, real, { dev }) as typeof real;
    };
    expect(service().mountCandidate(`files/documents/${b.id}/versions`)).toBeNull(); // le niveau au-dessus n'est pas autorisé
    expect((await mountsOf()).refused.map((r) => r.path)).toEqual([`files/documents/${b.id}`]);
    expect(service().mountCandidate(`files/documents/${b.id}`)).not.toBeNull();
    await app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${b.id}`, acknowledged: true });
    expect(service().mountCandidate(`files/documents/${b.id}/versions`)).toMatchObject({ dev: st.dev + 2000n });
    expect((await mountsOf()).refused).toEqual([]); // le demandé n'est toujours pas noté
  });

  it('le dossier choisi (racine des documents) n’est jamais refusé : un autre volume au chemin réel illisible ne fait rien refuser', async () => {
    const a = await pendingDocument('Compte rendu A');
    COPY_PLACE.realpath = (p) => {
      if (p === shared) throw new Error('EINVAL : chemin réel illisible');
      return REAL_PLACE.realpath(p);
    };
    COPY_PLACE.lstat = (p) => {
      const st = lstatSync(p, { bigint: true });
      return p === shared ? (Object.assign(Object.create(Object.getPrototypeOf(st) as object) as typeof st, st, { dev: st.dev + 1000n }) as typeof st) : st;
    };
    COPY_PLACE.stat = () => {
      throw new Error('EINVAL');
    };
    expect((await generate(a.id)).document.item.id).toBe(a.id);
    expect((await mountsOf()).refused).toEqual([]);
  });

  it('racine des documents au chemin réel illisible : un dossier plus bas qui mène ailleurs est refusé (jamais levable) ; le dossier du document, premier niveau, ne l’est pas', async () => {
    const doc = await importDocx('Compte rendu sous racine illisible');
    const docDir = dirname(doc.workingPath!);
    const versions = join(docDir, 'versions');
    const elsewhere = join(env.root, 'ailleurs');
    /** La racine choisie ne se relève pas ; `moved` (et ce qu'il contient) a un chemin réel ailleurs. */
    const play = (moved: string | null) => {
      COPY_PLACE.realpath = (p) => {
        if (p === shared) throw new Error('EINVAL : chemin réel illisible');
        return moved !== null && under(moved)(p) ? join(elsewhere, p.slice(moved.length)) : REAL_PLACE.realpath(p);
      };
    };
    // Rien ne mène ailleurs : aucun refus sous une racine illisible (comme avant).
    play(null);
    await expect(app.call('documents.syncExternal', { documentId: doc.item.id })).resolves.toBeDefined();
    // Le dossier du document (premier niveau sous la racine) mène ailleurs : sans attente, jamais refusé pour cette cause (comme avant).
    play(docDir);
    await expect(app.call('documents.syncExternal', { documentId: doc.item.id })).resolves.toBeDefined();
    // Le dossier « versions » (second niveau) mène ailleurs : refus dur, celui d'un dossier remplacé par un lien ; rien à autoriser.
    play(versions);
    const e = await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('a été remplacé par un lien') });
    expect(e.message).not.toContain('disque monté sans lettre');
    expect(e.details).not.toHaveProperty('mount');
    expect((await mountsOf()).refused).toEqual([]);
    expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${doc.item.id}/versions`, acknowledged: true }))).toMatchObject({
      code: 'VALIDATION',
      message: expect.stringContaining('rien à autoriser'),
    });
    // Le dossier remis à sa place : le geste marche de nouveau.
    play(null);
    await expect(app.call('documents.syncExternal', { documentId: doc.item.id })).resolves.toBeDefined();
  });

  it('source choisie (garde, décision 9) : importer un modèle depuis un fichier sous un dossier « disque monté sans lettre » marche comme aujourd’hui, rien noté', async () => {
    const depot = join(shared, 'depot-source');
    mkdirSync(depot);
    const source = writeDocx(join(depot, 'Source.docx'));
    documentsMountAt(depot);
    const t = await app.call('documents.importTemplate', { sourcePath: source, name: 'Importé depuis le dépôt', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t.versions).toHaveLength(1);
    expect((await mountsOf()).refused).toEqual([]);
    expect(settings().mountPermits).toEqual({});
  });

  it('lectures : un dossier refusé n’est jamais lu, sans exception (état de la copie, relevé automatique faux et demandé vrai)', async () => {
    const doc = await importDocx('Compte rendu lu');
    const docDir = dirname(doc.workingPath!);
    documentsMountAt(docDir);
    const listed = await app.call('documents.list', { projectId });
    expect(listed.find((d) => d.item.id === doc.item.id)!.workingCopy).toBe('missing'); // copie montrée absente, jamais lue
    expect(service().needsRelease(doc.item.id, 'automatic')).toBe(false);
    expect(service().needsRelease(doc.item.id, 'explicit')).toBe(true); // demandé : le refus doit être dit
    // Relevé demandé : refusé avec le texte « disque sans lettre » ; relevé automatique du projet : passé, sans exception.
    expect(await rejection(app.call('documents.syncExternal', { documentId: doc.item.id }))).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('est un disque monté sans lettre de lecteur') });
    await expect(app.call('documents.syncExternal', { projectId, automatic: true })).resolves.toBeDefined();
    const m = await mountsOf();
    expect(m.refused.map((r) => r.path)).toContain(`files/documents/${doc.item.id}`);
  });

  it('réception d’une version cédée : jamais refusée, rien n’est lu ni retiré à travers le dossier refusé', async () => {
    const doc = await importDocx('Compte rendu reçu');
    const versions = join(dirname(doc.workingPath!), 'versions');
    documentsMountAt(versions);
    const svc = service() as unknown as {
      docContext(id: string): { project: unknown; item: unknown; details: unknown };
      displaceLocalVersions(project: unknown, item: unknown, details: unknown, fromNumber: number, keepIds: ReadonlySet<string>, cleanup: string[]): void;
    };
    const c = svc.docContext(doc.item.id);
    const session = app.requireSession() as unknown as { tx<T>(fn: () => T): T };
    const cleanup: string[] = [];
    expect(thrown(() => session.tx(() => svc.displaceLocalVersions(c.project, c.item, c.details, 1, new Set(), cleanup)))).toBeNull();
    expect(cleanup).toEqual([]); // le fichier de la version n'est pas retiré à travers le dossier refusé
    expect(existsSync(doc.versions[0]!.absolutePath)).toBe(true);
  });
});

describe('le reste du logiciel pendant le refus', () => {
  it('ouverture et fermeture de l’espace, un geste d’un autre module, la liste du partage et les messages au lancement restent sans erreur', async () => {
    reservedMountAt(reserved);
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    // Un geste d'un autre module marche.
    expect((await app.call('items.create', { projectId, typeKey: 'note', title: 'Autre geste' })).title).toBe('Autre geste');
    // La liste du partage dit « injoignable » sans lever.
    expect((await app.call('projectfile.list', {})).folder.state).toBe('unreachable');
    // Messages de fin de prêt au lancement : silencieux.
    expect(await app.call('projectfile.endNotices', {})).toMatchObject({ notices: [] });
    // Fermeture et ouverture de l'espace.
    const directory = app.requireSession().info.directory;
    await app.call('workspace.close');
    expect((await app.call('workspace.open', { directory })).directory).toBe(directory);
    expect((await app.call('projectfile.list', {})).folder.state).toBe('unreachable');
  });
});

describe('contrat : workspace.mounts, allowMount, forgetMount', () => {
  it('sans acknowledged : refus VALIDATION, rien n’est écrit ni tracé', async () => {
    reservedMountAt(reserved);
    const e = await rejection(app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR }));
    expect(e).toMatchObject({ code: 'VALIDATION', message: 'Cochez la case pour confirmer que vous avez monté ce disque vous-même.' });
    expect(await rejection(app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: false }))).toMatchObject({ code: 'VALIDATION' });
    expect(settings().mountPermits).toEqual({});
    expect(traces()).toEqual([]);
    expect((await app.call('projectfile.list', {})).folder.state).toBe('unreachable');
  });

  it('dossier non refusé (ordinaire) : refus VALIDATION et rien d’écrit', async () => {
    const a = await pendingDocument('Compte rendu A');
    const e = await rejection(app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true }));
    expect(e).toMatchObject({
      code: 'VALIDATION',
      message: 'Ce dossier n’est pas un disque monté sans lettre de lecteur : il n’y a rien à autoriser. Un lien, ou un dossier qui mène ailleurs, n’est jamais autorisé.',
    });
    expect(await rejection(app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: true }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('rien à autoriser') });
    // Dossier absent : rien à autoriser.
    expect(await rejection(app.call('workspace.allowMount', { place: 'documents', path: 'files/documents/absent', acknowledged: true }))).toMatchObject({ code: 'VALIDATION' });
    expect(settings().mountPermits).toEqual({});
    expect(traces()).toEqual([]);
  });

  it('chemin mal formé : refus VALIDATION, jamais de lecture hors de l’espace', async () => {
    for (const [place, path] of [
      ['documents', '/etc'],
      ['documents', 'files/documents/../../x'],
      ['documents', 'files/documents'],
      ['documents', 'files\\documents\\x'],
      ['documents', 'ailleurs/x'],
      ['partage', 'files/documents/x'],
      ['partage', 'projets-partages/sous'],
    ] as const) {
      expect(await rejection(app.call('workspace.allowMount', { place, path, acknowledged: true })), `${place} ${path}`).toMatchObject({ code: 'VALIDATION' });
    }
    expect(settings().mountPermits).toEqual({});
    expect(traces()).toEqual([]);
  });

  it('retrait d’un chemin mal formé : même refus VALIDATION (BAD_PATH) que l’autorisation, rien d’écrit ni de tracé', async () => {
    for (const [place, path] of [
      ['documents', '/etc'],
      ['documents', 'files/documents/../../x'],
      ['documents', 'files/documents'],
      ['documents', 'files\\documents\\x'],
      ['documents', 'ailleurs/x'],
      ['partage', 'files/documents/x'],
      ['partage', 'projets-partages/sous'],
    ] as const) {
      const allowed = await rejection(app.call('workspace.allowMount', { place, path, acknowledged: true }));
      const forgotten = await rejection(app.call('workspace.forgetMount', { place, path }));
      expect(forgotten, `${place} ${path}`).toMatchObject({ code: 'VALIDATION', details: { reason: 'bad_path' } });
      expect(forgotten.message, `${place} ${path}`).toBe(allowed.message);
    }
    expect(settings().mountPermits).toEqual({});
    expect(traces()).toEqual([]);
  });

  it('la trace est écrite sans chemin absolu, avec un résumé sans identifiant ; le chemin n’est jamais affiché dans l’historique rendu', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    await app.call('workspace.allowMount', { place: 'documents', path: `files/documents/${a.id}`, acknowledged: true });
    const t = traces()[0]!;
    expect(t.data).not.toContain(env.root);
    const data = JSON.parse(t.data) as { place: string; path: string; summary: string };
    expect(data.path).toBe(`files/documents/${a.id}`);
    expect(data.summary).not.toMatch(UUID);
    expect(data.summary).not.toContain(data.path);
    expect(data.summary).toContain('Dossier du document « Compte rendu A »');
    const events = await app.call('history.list', { limit: 50 });
    const e = events.find((x) => x.action === 'workspace.mount_allowed')!;
    const shown = `${journalActionText(e.action, e.entityKind, e.changes)} ${(e.data as { summary: string }).summary}`;
    expect(shown).toContain('Disque monté sans lettre autorisé sur ce poste');
    expect(shown).not.toContain(a.id);
    expect(shown).not.toContain('files/documents');
  });

  it('échec d’écriture de settings.json par allowMount : l’erreur est rendue, sans trace ni autre effet, et le dossier reste refusé au geste suivant', async () => {
    reservedMountAt(reserved);
    expect((await app.call('projectfile.list', {})).folder.state).toBe('unreachable');
    // Après la première écriture réussie (déjà faite à la création), settings.json devient un dossier non vide : le renommage échoue.
    removeTreeSync(settingsFile());
    mkdirSync(settingsFile());
    writeFileSync(join(settingsFile(), 'occupe.txt'), 'x');
    const before = app.settings.get();
    await expect(app.call('workspace.allowMount', { place: 'partage', path: PROJECT_FILES_DIR, acknowledged: true })).rejects.toBeDefined();
    expect(traces()).toEqual([]);
    expect(app.settings.get()).toEqual(before);
    expect((await mountsOf()).allowed).toEqual([]);
    expect((await app.call('projectfile.list', {})).folder.state).toBe('unreachable'); // rien n'a été autorisé, même en mémoire
  });

  it('ouverture d’un espace avec des réglages non inscriptibles : l’ouverture réussit, la liste des espaces récents reste celle d’avant', async () => {
    const directory = app.requireSession().info.directory;
    await app.call('workspace.close');
    const before = app.settings.get();
    removeTreeSync(settingsFile());
    mkdirSync(settingsFile());
    writeFileSync(join(settingsFile(), 'occupe.txt'), 'x');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await new Promise((r) => setTimeout(r, 5));
    expect((await app.call('workspace.open', { directory })).directory).toBe(directory);
    expect(app.settings.get().recent).toEqual(before.recent);
    expect(app.settings.get().lastWorkspace).toEqual(before.lastWorkspace);
  });

  it('les trois méthodes sont propres au poste : jamais captées', async () => {
    const { STATION_METHOD_PATTERNS } = await import('../../src/core/contracts/capture');
    for (const method of ['workspace.mounts', 'workspace.allowMount', 'workspace.forgetMount']) {
      expect(STATION_METHOD_PATTERNS.some((p) => p === method || (p.endsWith('.*') && method.startsWith(p.slice(0, -1)))), method).toBe(true);
    }
    expect(readFileSync(join(__dirname, '..', '..', 'src/core/contracts/capture.ts'), 'utf8')).toContain("'workspace.*'");
  });
});

/**
 * Session 1c (avenant D-234). Décision du propriétaire du 2026-11-16, point 17 (a) : « tout compte du poste » peut lever le refus.
 * Lecture d'ORCH, à confirmer : tout compte actif choisi sur ce poste (marque `anyAccount` sur les trois méthodes, jamais `always`),
 * même en lecture seule, limité à un projet ou sans attribution ; un poste sans compte choisi ou un compte désactivé ne le peut pas.
 * Le titre d'un document ou le nom d'un modèle n'est rendu qu'au compte que la règle des fichiers sources du module des droits
 * laisse lire ce dossier (choix A2) ; le chemin (`path`) reste rendu (il sert au geste, jamais à l'affichage).
 * Le partage de projets par fichier est pour les espaces individuels : en équipe, tout se joue sur les documents et les modèles.
 */
describe('D-234, « tout compte du poste » : en équipe, tout compte actif choisi voit la liste, autorise et retire', () => {
  type Scope = { kind: 'workspace' } | { kind: 'project'; projectId: string };
  const WS: Scope = { kind: 'workspace' };
  const read = (group: string) => ({ grant: { kind: 'group' as const, group, nature: 'read' as const }, scope: { kind: 'workspace' as const } });
  const LABEL_DOCUMENTS = 'Un dossier des documents';
  const LABEL_TEMPLATES = 'Un dossier des modèles';
  const TEMPLATE_LABEL = 'Dossier du modèle « Note de lancement »';
  const ACCESS_NO_ACCOUNT = /^Opération refusée : aucun compte n’est choisi sur ce poste pour cet espace d’équipe\./;

  let owner: { id: string; name: string };
  let templatePath: string;
  const select = (accountId: string) => app.call('access.selectAccount', { accountId });
  const pathOf = (documentId: string) => `files/documents/${documentId}`;
  const workspaceId = () => app.requireSession().info.id;
  const permits = () => settings().mountPermits[workspaceId()] ?? [];
  const labelsOf = (list: readonly { path: string; label: string }[]) => Object.fromEntries(list.map((m) => [m.path, m.label]));
  /** Un compte de plus, avec un rôle fait de `permissions` attribué sur `scope` (sans permission : aucune attribution). Le compte choisi ne change pas. */
  async function account(name: string, permissions: ReturnType<typeof read>[], scope: Scope = WS): Promise<{ id: string; name: string }> {
    const acc = await app.call('access.createAccount', { name });
    if (permissions.length > 0) {
      const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    }
    return acc;
  }
  /** Geste local sur le modèle (import d'une version) : refusé quand son dossier paraît monté sans lettre, et noté. */
  async function refusedTemplate(): Promise<PosError> {
    return rejection(app.call('documents.importTemplateVersion', { templateId, sourcePath: writeDocx(join(env.root, 'Nouvelle version.docx')) }));
  }

  beforeEach(async () => {
    templatePath = `files/documents/modeles/${templateId}`;
    owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  });

  it('compte en lecture seule : il voit le dossier refusé d’un document avec son titre et celui d’un modèle avec son nom, autorise, et la trace le nomme ; l’autorisation vaut pour tout le poste', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir, join(shared, 'modeles', templateId));
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT', message: documentRefusal });
    expect(await refusedTemplate()).toMatchObject({ code: 'CONFLICT', details: { mount: { place: 'documents', path: templatePath } } });
    const lou = await account('Lou', [read('projects'), read('documents')]);
    await select(lou.id);
    // Voir : le rôle lit les documents de tout l'espace, la règle des fichiers sources lui laisse lire ces deux dossiers.
    const seen = await app.call('workspace.mounts');
    expect(labelsOf(seen.refused)).toEqual({ [pathOf(a.id)]: 'Dossier du document « Compte rendu A »', [templatePath]: TEMPLATE_LABEL });
    expect(seen.allowed).toEqual([]);
    // Autoriser : réussi, écrit dans les réglages du poste, tracé au nom de ce compte, avec le libellé gardé.
    const m = await app.call('workspace.allowMount', { place: 'documents', path: pathOf(a.id), acknowledged: true });
    expect(labelsOf(m.allowed)).toEqual({ [pathOf(a.id)]: 'Dossier du document « Compte rendu A »' });
    expect(labelsOf(m.refused)).toEqual({ [templatePath]: TEMPLATE_LABEL });
    expect(permits()).toMatchObject([{ place: 'documents', path: pathOf(a.id), label: 'Dossier du document « Compte rendu A »' }]);
    const t = traces();
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ action: 'workspace.mount_allowed', actor_id: lou.id, actor_name: 'Lou' });
    expect((JSON.parse(t[0]!.data) as { summary: string }).summary).toBe('Disque monté sans lettre autorisé sur ce poste : Dossier du document « Compte rendu A »');
    // L'autorisation est un réglage du poste : le compte propriétaire génère le document sans nouvelle autorisation.
    await select(owner.id);
    expect((await generate(a.id)).document.item.id).toBe(a.id);
    expect(permits()).toHaveLength(1);
    expect(traces()).toHaveLength(1);
  });

  it('compte en lecture seule qui retire une autorisation posée par un autre compte : réussi, tracé à son nom, le refus revient au geste suivant', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    await app.call('workspace.allowMount', { place: 'documents', path: pathOf(a.id), acknowledged: true });
    expect(permits()).toHaveLength(1);
    const lou = await account('Lou', [read('projects'), read('documents')]);
    await select(lou.id);
    const after = await app.call('workspace.forgetMount', { place: 'documents', path: pathOf(a.id) });
    expect(after.allowed).toEqual([]);
    expect(permits()).toEqual([]);
    expect(traces().map((x) => [x.action, x.actor_name])).toEqual([
      ['workspace.mount_allowed', 'Camille'],
      ['workspace.mount_forgotten', 'Lou'],
    ]);
    expect(traces()[1]!.actor_id).toBe(lou.id);
    // Le refus revient au geste suivant, pour tout le poste.
    await select(owner.id);
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT', message: documentRefusal });
  });

  it('compte limité au projet Q : titre du document de Q seulement ; le document de P et le modèle gardent un libellé sans titre, dans les deux listes et dans le résultat des trois méthodes', async () => {
    const q = await app.call('projects.create', { name: 'Projet Q', code: 'PRQ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Autre projet' } });
    const docP = await pendingDocument('Bilan secret de P');
    const itemQ = await app.call('items.create', { projectId: q.id, typeKey: 'note', title: 'Synthèse de Q' });
    const dirQ = join(shared, itemQ.id);
    mkdirSync(dirQ, { recursive: true });
    documentsMountAt(docP.dir, dirQ, join(shared, 'modeles', templateId));
    expect(await rejection(generate(docP.id))).toMatchObject({ code: 'CONFLICT' });
    expect(await rejection(app.call('documents.generate', { projectId: q.id, templateId, documentId: itemQ.id }))).toMatchObject({ code: 'CONFLICT' });
    expect(await refusedTemplate()).toMatchObject({ code: 'CONFLICT' });
    const quentin = await account('Quentin', [read('documents')], { kind: 'project', projectId: q.id });
    await select(quentin.id);
    const secret = (value: unknown) => {
      const json = JSON.stringify(value);
      expect(json).not.toContain('Bilan secret de P');
      expect(json).not.toContain('Note de lancement');
    };
    // Voir.
    const seen = await app.call('workspace.mounts');
    expect(labelsOf(seen.refused)).toEqual({ [pathOf(docP.id)]: LABEL_DOCUMENTS, [pathOf(itemQ.id)]: 'Dossier du document « Synthèse de Q »', [templatePath]: LABEL_TEMPLATES });
    secret(seen);
    // Autoriser le dossier du document de P : réussi (tout compte du poste), résultat filtré de même.
    const allowedP = await app.call('workspace.allowMount', { place: 'documents', path: pathOf(docP.id), acknowledged: true });
    expect(labelsOf(allowedP.allowed)).toEqual({ [pathOf(docP.id)]: LABEL_DOCUMENTS });
    expect(labelsOf(allowedP.refused)).toEqual({ [pathOf(itemQ.id)]: 'Dossier du document « Synthèse de Q »', [templatePath]: LABEL_TEMPLATES });
    secret(allowedP);
    const allowedQ = await app.call('workspace.allowMount', { place: 'documents', path: pathOf(itemQ.id), acknowledged: true });
    expect(labelsOf(allowedQ.allowed)).toEqual({ [pathOf(docP.id)]: LABEL_DOCUMENTS, [pathOf(itemQ.id)]: 'Dossier du document « Synthèse de Q »' });
    secret(allowedQ);
    // Retirer celle de Q, P restant autorisé : « Autorisés » rend encore le libellé sans titre pour P.
    const forgotten = await app.call('workspace.forgetMount', { place: 'documents', path: pathOf(itemQ.id) });
    expect(labelsOf(forgotten.allowed)).toEqual({ [pathOf(docP.id)]: LABEL_DOCUMENTS });
    expect(labelsOf(forgotten.refused)).toEqual({ [templatePath]: LABEL_TEMPLATES });
    secret(forgotten);
    // La trace nomme ce compte ; elle garde le libellé (sans projet : rendue à un administrateur seul).
    expect(traces().map((x) => [x.action, x.actor_name])).toEqual([
      ['workspace.mount_allowed', 'Quentin'],
      ['workspace.mount_allowed', 'Quentin'],
      ['workspace.mount_forgotten', 'Quentin'],
    ]);
    expect(await rejection(app.call('history.list', { limit: 50 }))).toMatchObject({ code: 'FORBIDDEN' });
    // Le compte propriétaire, lui, voit le titre de P dans « Autorisés » et le nom du modèle dans « Refusés ».
    await select(owner.id);
    const full = await app.call('workspace.mounts');
    expect(labelsOf(full.allowed)).toEqual({ [pathOf(docP.id)]: 'Dossier du document « Bilan secret de P »' });
    expect(labelsOf(full.refused)).toEqual({ [templatePath]: TEMPLATE_LABEL });
  });

  it('compte qui n’a que la lecture des modèles : « Un dossier des modèles » (la règle des fichiers ne lit pas « Lire un modèle de document »)', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir, join(shared, 'modeles', templateId));
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    expect(await refusedTemplate()).toMatchObject({ code: 'CONFLICT' });
    const maud = await account('Maud', [read('templates')]);
    await select(maud.id);
    expect((await app.call('documents.getTemplate', { templateId })).name).toBe('Note de lancement'); // elle lit bien le modèle lui-même
    const seen = await app.call('workspace.mounts');
    expect(labelsOf(seen.refused)).toEqual({ [pathOf(a.id)]: LABEL_DOCUMENTS, [templatePath]: LABEL_TEMPLATES });
  });

  it('compte limité au projet Q avec la seule lecture des fichiers de l’espace : la règle commune des fichiers (« Ouvrir un fichier de l’espace », sur n’importe quelle portée) lui rend le nom du modèle et le titre de Q, jamais celui de P', async () => {
    const q = await app.call('projects.create', { name: 'Projet Q', code: 'PRQ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Autre projet' } });
    const docP = await pendingDocument('Bilan secret de P');
    const itemQ = await app.call('items.create', { projectId: q.id, typeKey: 'note', title: 'Synthèse de Q' });
    const dirQ = join(shared, itemQ.id);
    mkdirSync(dirQ, { recursive: true });
    documentsMountAt(docP.dir, dirQ, join(shared, 'modeles', templateId));
    expect(await rejection(generate(docP.id))).toMatchObject({ code: 'CONFLICT' });
    expect(await rejection(app.call('documents.generate', { projectId: q.id, templateId, documentId: itemQ.id }))).toMatchObject({ code: 'CONFLICT' });
    expect(await refusedTemplate()).toMatchObject({ code: 'CONFLICT' });
    const fanny = await account('Fanny', [read('files')], { kind: 'project', projectId: q.id });
    await select(fanny.id);
    // Réponse de la règle existante (confirmée par ORCH) : un modèle est un élément connu hors projet, sa cible est l'espace, et
    // « Ouvrir un fichier de l'espace » y vaut sur n'importe quelle portée ; un document de P reste hors de la portée de Q.
    const seen = await app.call('workspace.mounts');
    expect(labelsOf(seen.refused)).toEqual({ [pathOf(docP.id)]: LABEL_DOCUMENTS, [pathOf(itemQ.id)]: 'Dossier du document « Synthèse de Q »', [templatePath]: TEMPLATE_LABEL });
    expect(JSON.stringify(seen)).not.toContain('Bilan secret de P');
  });

  it('compte sans aucune attribution : la liste réussit avec des libellés sans titre, et il autorise', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir, join(shared, 'modeles', templateId));
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    expect(await refusedTemplate()).toMatchObject({ code: 'CONFLICT' });
    const eve = await account('Ève', []);
    await select(eve.id);
    const seen = await app.call('workspace.mounts');
    expect(labelsOf(seen.refused)).toEqual({ [pathOf(a.id)]: LABEL_DOCUMENTS, [templatePath]: LABEL_TEMPLATES });
    expect(JSON.stringify(seen)).not.toContain('Compte rendu A');
    expect(JSON.stringify(seen)).not.toContain('Note de lancement');
    const m = await app.call('workspace.allowMount', { place: 'documents', path: pathOf(a.id), acknowledged: true });
    expect(labelsOf(m.allowed)).toEqual({ [pathOf(a.id)]: LABEL_DOCUMENTS });
    expect(JSON.stringify(m)).not.toContain('Compte rendu A');
    expect(traces().map((x) => [x.action, x.actor_id, x.actor_name])).toEqual([['workspace.mount_allowed', eve.id, 'Ève']]);
    // Le réglage du poste garde le libellé avec le titre (limite écrite : fichier du poste ; la trace aussi, rendue à un administrateur seul).
    expect(permits()).toMatchObject([{ path: pathOf(a.id), label: 'Dossier du document « Compte rendu A »' }]);
    await select(owner.id);
    expect((await generate(a.id)).document.item.id).toBe(a.id);
  });

  it('aucun compte choisi sur ce poste : les trois méthodes rendent FORBIDDEN avec le texte du contrôle d’accès, rien n’est écrit', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    await app.call('access.leaveAccount');
    for (const call of [
      () => app.call('workspace.mounts'),
      () => app.call('workspace.allowMount', { place: 'documents', path: pathOf(a.id), acknowledged: true }),
      () => app.call('workspace.forgetMount', { place: 'documents', path: pathOf(a.id) }),
    ]) {
      const e = await rejection(call());
      expect(e).toMatchObject({ code: 'FORBIDDEN' });
      expect(e.message).toMatch(ACCESS_NO_ACCOUNT);
    }
    expect(settings().mountPermits).toEqual({});
    expect(traces()).toEqual([]);
  });

  it('compte désactivé resté choisi sur ce poste : les trois méthodes rendent FORBIDDEN (« est désactivé »), rien n’est écrit', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir);
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    // Un second administrateur se désactive lui-même (le premier reste actif) : son compte reste le compte choisi du poste.
    const adminRole = (await app.call('access.roles'))[0]!;
    const dan = await app.call('access.createAccount', { name: 'Dan' });
    await app.call('access.assign', { accountId: dan.id, roleId: adminRole.id, scope: WS });
    await select(dan.id);
    expect((await app.call('workspace.mounts')).refused).toHaveLength(1); // actif : il voit la liste
    const rev = (await app.call('access.accounts')).find((x) => x.id === dan.id)!.rev;
    await app.call('access.updateAccount', { id: dan.id, rev, active: false });
    // Le choix du poste reste sur ce compte, désormais inactif (l'état affiché ne montre plus de compte courant).
    const db = app.requireSession().db;
    expect(db.all<{ account_id: string }>('SELECT account_id FROM access_local_choices').map((c) => c.account_id)).toEqual([dan.id]);
    expect(db.get<{ active: number }>('SELECT active FROM access_accounts WHERE id = ?', dan.id)).toEqual({ active: 0 });
    expect((await app.call('access.status')).currentAccount).toBeNull();
    for (const call of [
      () => app.call('workspace.mounts'),
      () => app.call('workspace.allowMount', { place: 'documents', path: pathOf(a.id), acknowledged: true }),
      () => app.call('workspace.forgetMount', { place: 'documents', path: pathOf(a.id) }),
    ]) {
      const e = await rejection(call());
      expect(e).toMatchObject({ code: 'FORBIDDEN' });
      expect(e.message).toBe('Opération refusée : le compte « Dan » est désactivé.');
    }
    expect(settings().mountPermits).toEqual({});
    expect(traces()).toEqual([]);
  });
});

describe('D-234 : les messages de refus ne disent plus « qui peut autoriser » (tout compte du poste le peut)', () => {
  it('textes exacts du partage, d’un document et d’un modèle, sans la phrase de la décision 14-b ni identifiant', async () => {
    reservedMountAt(reserved);
    const partage = (await app.call('projectfile.list', {})).folder as { state: string; message: string };
    expect(partage).toMatchObject({ state: 'unreachable', message: sharedRefusal() });
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir, join(shared, 'modeles', templateId));
    const document = await rejection(generate(a.id));
    expect(document).toMatchObject({ code: 'CONFLICT', message: documentRefusal });
    const modele = await rejection(app.call('documents.importTemplateVersion', { templateId, sourcePath: writeDocx(join(env.root, 'Nouvelle version.docx')) }));
    expect(modele).toMatchObject({ code: 'CONFLICT', message: templateRefusal, details: { mount: { place: 'documents', path: `files/documents/modeles/${templateId}` } } });
    for (const text of [partage.message, document.message, modele.message]) {
      expect(text).not.toContain(WHO_BEFORE_D234);
      expect(text).not.toContain('Un compte qui');
      expect(text).toContain(ADVICE);
    }
    for (const text of [document.message, modele.message]) expect(text).not.toMatch(UUID);
    // Français simple, aucun mot proscrit (le chemin du dossier partagé, choisi par la personne, est mis de côté pour ce contrôle).
    for (const text of [document.message, modele.message, partage.message.replace(shared, 'X')]) expect(motsInterdits(text).map(([nom]) => nom)).toEqual([]);
    expect(document.message.endsWith(`${ADVICE}, puis réessayez.`)).toBe(true);
    expect(modele.message.endsWith(`${ADVICE}, puis réessayez.`)).toBe(true);
    expect(partage.message.endsWith(`${ADVICE}.`)).toBe(true);
  });

  it('mode « Personne seule » (témoin) : les titres et les noms sont rendus, rien n’est filtré', async () => {
    const a = await pendingDocument('Compte rendu A');
    documentsMountAt(a.dir, join(shared, 'modeles', templateId));
    expect(await rejection(generate(a.id))).toMatchObject({ code: 'CONFLICT' });
    expect(await rejection(app.call('documents.importTemplateVersion', { templateId, sourcePath: writeDocx(join(env.root, 'Nouvelle version.docx')) }))).toMatchObject({ code: 'CONFLICT' });
    expect(Object.fromEntries((await mountsOf()).refused.map((m) => [m.path, m.label]))).toEqual({
      [`files/documents/${a.id}`]: 'Dossier du document « Compte rendu A »',
      [`files/documents/modeles/${templateId}`]: 'Dossier du modèle « Note de lancement »',
    });
  });
});
