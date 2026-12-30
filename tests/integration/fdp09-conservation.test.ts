/**
 * FDP-09 (options A et B, D-469 ; audit du 21/12/2026) — durée de conservation des projets clos, sur l'API réelle, horloge avancée :
 * rien sans réglage ; annoncer seulement ; effacement à l'échéance ; projet rouvert, gelé, prêté ; durée raccourcie ; copie restaurée ;
 * effacement interrompu au milieu ; Journal encore vérifiable ; copie de sécurité obligatoire ; fiches des personnes plus citées.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readlinkSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { runRetentionTick } from '../../src/backend/modules/retention';
import { verifyEventChain } from '../../src/backend/workspace/event-chain';
import { TRASH_PORT, type TrashPort } from '../../src/core/trash/port';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let dir: string;
let secrets: MemorySecretStore;
const clock = { t: 0 };
const at = (day: string) => {
  clock.t = Date.parse(`${day}T10:00:00.000Z`);
};
const start = () => env.makeApp({ clock: () => new Date(clock.t), secrets });

beforeEach(async () => {
  env = testEnv();
  secrets = new MemorySecretStore();
  at('2024-01-10');
  app = start();
  dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'WS', password: 'essai-chiffrement', rememberOnStation: true });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
});
afterEach(() => {
  vi.restoreAllMocks();
  env.cleanup();
});

const db = () => app.requireSession().db;
const exists = (id: string) => db().get('SELECT 1 AS x FROM projects WHERE id = ?', id) !== undefined;
const state = () => app.call('retention.state');
const view = async (id: string) => (await state()).projects.find((p) => p.id === id);
const copies = () => readdirSync(join(dir, 'files', 'backup', 'auto')).filter((f) => f.startsWith('avant-effacement-') && f.endsWith('.posbackup'));
const integrity = () => verifyEventChain(db());

async function closedProject(name: string, person?: string) {
  const p = await app.call('projects.create', { name, methodKey: 'exemple.simple_pilotage' });
  const a = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action ${name}`, ...(person ? { fields: { responsable: person } } : {}) });
  mkdirSync(join(env.workspacesDir, 'sources'), { recursive: true });
  const src = join(env.workspacesDir, 'sources', `${name}.txt`);
  writeFileSync(src, `Pièce ${name}`);
  await app.call('cardfile.add', { itemId: a.id, sourcePath: src });
  const file = db().get<{ p: string }>('SELECT relative_path AS p FROM card_files WHERE item_id = ?', a.id)!.p;
  const cur = (await app.call('projects.get', { id: p.id })).project;
  await app.call('projects.close', { id: p.id, rev: cur.rev, kind: 'approved', comment: 'Terminé' });
  return { id: p.id, item: a.id, file: join(dir, ...file.split('/')) };
}

async function set(years: number, mode: 'announce' | 'erase') {
  const { fingerprint } = await app.call('retention.preview', { years, mode });
  return app.call('retention.setRule', { years, mode, fingerprint });
}
/** Durée d'un an, effacement activé le 10/02/2025 ; échéance du projet : 10/01/2025 ; effacement annoncé : 12/03/2025. */
async function activate() {
  at('2025-02-10');
  await set(1, 'announce');
  await set(1, 'erase');
}
async function remindAndReach() {
  at('2025-03-05');
  await app.call('retention.reminderShown');
  at('2025-03-12');
}

describe('sans réglage, puis « annoncer seulement »', () => {
  it('sans durée choisie, un projet clos depuis dix ans reste, et rien n’est écrit', async () => {
    const p = await closedProject('Ancien');
    at('2034-01-10');
    const seq = db().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    expect(await runRetentionTick(app)).toBe('idle');
    await app.call('retention.reminderShown');
    expect(exists(p.id)).toBe(true);
    expect((await state()).rule).toBeNull();
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(seq);
    await expect(app.call('retention.eraseNow', { projectId: p.id, confirmName: 'Ancien' })).rejects.toThrow(/Aucune durée/);
  });

  it('le premier réglage annonce seulement ; il montre les projets, et rien ne part seul', async () => {
    const p = await closedProject('Ancien');
    at('2025-02-10');
    const erase = await app.call('retention.preview', { years: 1, mode: 'erase' });
    await expect(app.call('retention.setRule', { years: 1, mode: 'erase', fingerprint: erase.fingerprint })).rejects.toThrow(/Le premier réglage annonce seulement/);
    await expect(app.call('retention.preview', { years: 0, mode: 'announce' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await set(1, 'announce');
    expect(await view(p.id)).toMatchObject({ due: true, dueOn: '2025-01-10', eraseOn: null, items: 1, files: 1 });
    at('2030-01-01');
    expect(await runRetentionTick(app)).toBe('idle');
    await app.call('retention.reminderShown');
    expect(await runRetentionTick(app)).toBe('idle');
    expect(exists(p.id)).toBe(true);
  });

  it('un aperçu périmé est refusé ; chaque réglage est tracé avec l’ancienne et la nouvelle valeur', async () => {
    await closedProject('Ancien');
    at('2025-02-10');
    const old = await app.call('retention.preview', { years: 1, mode: 'announce' });
    at('2024-01-11');
    await closedProject('Autre');
    at('2025-02-11');
    await expect(app.call('retention.setRule', { years: 1, mode: 'announce', fingerprint: old.fingerprint })).rejects.toMatchObject({ code: 'CONFLICT' });
    await set(3, 'announce');
    await set(2, 'announce');
    const last = db().get<{ changes: string; actor_name: string }>("SELECT changes, actor_name FROM events WHERE action = 'retention.rule_set' ORDER BY seq DESC LIMIT 1")!;
    expect(JSON.parse(last.changes)[0]).toEqual({ field: 'retention.years', before: 3, after: 2 });
    expect(last.actor_name).toBe('Testeur');
  });
});

describe('effacement à l’échéance', () => {
  it('annonce, rappel, copie de sécurité, effacement entier ; Journal vérifiable, trace sans nom ; copie retirée après 30 jours', async () => {
    const old = await closedProject('Vieux chantier', 'Zoé Lambert');
    const open = await app.call('projects.create', { name: 'En cours', methodKey: 'exemple.simple_pilotage' });
    await app.call('items.create', { projectId: open.id, typeKey: 'action', title: 'Suite', fields: { responsable: 'Marc Petit' } });
    await activate();
    expect(await view(old.id)).toMatchObject({ eraseOn: '2025-03-12', reminder: false });

    at('2025-03-04');
    expect((await view(old.id))!.reminder).toBe(false);
    at('2025-03-05');
    expect((await view(old.id))!.reminder).toBe(true);
    await app.call('retention.reminderShown');
    at('2025-03-11');
    expect(await runRetentionTick(app)).toBe('idle');
    at('2025-03-12');
    expect(await runRetentionTick(app)).toBe('erased');

    expect(exists(old.id)).toBe(false);
    expect(existsSync(old.file)).toBe(false);
    expect(exists(open.id)).toBe(true);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM trash_pending_files')!.n).toBe(0);
    expect(copies()).toHaveLength(1);
    // La fiche de la personne citée seulement par ce projet part ; l'autre reste.
    expect((await app.call('people.list')).people.map((x) => x.name)).toEqual(['Marc Petit']);
    const st = await state();
    expect(st.report).toMatchObject({ automatic: true, projects: 1, items: 1, files: 1, people: 1, filesLeft: 0, copyName: copies()[0], copyUntil: '2025-04-11' });
    expect((await app.call('retention.reportSeen')).report).toBeNull();

    const trace = db().get<{ data: string }>("SELECT data FROM events WHERE action = 'project_purged'")!.data;
    expect(trace).toContain('Effacement à échéance (règle de conservation : projets clos, 1 an)');
    for (const word of ['Vieux chantier', 'Zoé', 'Lambert', old.id]) {
      for (const t of ['data', 'changes']) expect(db().get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE instr(${t}, ?) > 0`, word)!.n, `${word} ${t}`).toBe(0);
    }
    expect(integrity()).toMatchObject({ altered: 0, unchained: 0 });
    expect((await app.call('backup.auditIntegrity')).ok).toBe(true);

    at('2025-04-10');
    await runRetentionTick(app);
    // Horloge avancée d'un an par erreur, le temps de quelques passages : la copie de rattrapage reste.
    at('2026-04-10');
    await runRetentionTick(app);
    await runRetentionTick(app);
    expect(copies()).toHaveLength(1);
    at('2025-04-12');
    await runRetentionTick(app);
    expect(copies()).toHaveLength(1);
    at('2025-04-13');
    await runRetentionTick(app);
    expect(copies()).toHaveLength(0);
  });

  it('sans rappel montré à l’écran, rien ne part, même des mois après ; il laisse encore 7 jours', async () => {
    const p = await closedProject('Ancien');
    await activate();
    at('2025-09-01');
    expect(await runRetentionTick(app)).toBe('idle');
    expect(await view(p.id)).toMatchObject({ reminder: true, eraseOn: '2025-09-08' });
    await app.call('retention.reminderShown');
    at('2025-09-07');
    expect(await runRetentionTick(app)).toBe('idle');
    at('2025-09-08');
    expect(await runRetentionTick(app)).toBe('erased');
  });

  it('projet rouvert : le compte s’arrête, et reprend de la nouvelle clôture', async () => {
    const p = await closedProject('Ancien');
    await activate();
    await remindAndReach();
    await app.call('projects.reopen', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, reason: 'Reprise' });
    expect(await runRetentionTick(app)).toBe('idle');
    expect(await view(p.id)).toBeUndefined();
    await app.call('projects.close', { id: p.id, rev: (await app.call('projects.get', { id: p.id })).project.rev, kind: 'approved', comment: 'Fini' });
    expect(await view(p.id)).toMatchObject({ closedOn: '2025-03-12', dueOn: '2026-03-12', due: false, eraseOn: null });
    at('2026-03-12');
    expect(await runRetentionTick(app)).toBe('idle');
    expect(await view(p.id)).toMatchObject({ eraseOn: '2026-04-11' });
  });

  it('projet gelé : motif obligatoire, tracé ; jamais effacé ; dégelé, tout le délai recommence', async () => {
    const p = await closedProject('Ancien');
    await activate();
    await remindAndReach();
    await expect(app.call('retention.hold', { projectId: p.id, reason: '  ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('retention.hold', { projectId: p.id, reason: 'Contentieux en cours' });
    expect(await runRetentionTick(app)).toBe('idle');
    await expect(app.call('retention.eraseNow', { projectId: p.id, confirmName: 'Ancien' })).rejects.toThrow(/gelé/);
    expect(await view(p.id)).toMatchObject({ block: 'held', due: false, hold: { reason: 'Contentieux en cours', by: 'Testeur' } });
    expect(db().get<{ data: string }>("SELECT data FROM events WHERE action = 'retention.held'")!.data).toContain('Contentieux en cours');
    await app.call('retention.release', { projectId: p.id });
    expect(await view(p.id)).toMatchObject({ eraseOn: '2025-04-11', reminder: false });
  });

  it('projet gelé puis rouvert et supprimé : l’effacement à la main est refusé tant qu’il n’est pas dégelé', async () => {
    const p = await closedProject('Ancien');
    await app.call('retention.hold', { projectId: p.id, reason: 'Contentieux' });
    const rev = async () => (await app.call('projects.get', { id: p.id })).project.rev;
    await app.call('projects.reopen', { id: p.id, rev: await rev(), reason: 'Reprise' });
    await app.call('projects.delete', { id: p.id, rev: await rev() });
    await expect(app.call('trash.purgeProject', { projectId: p.id, confirmName: 'Ancien' })).rejects.toThrow(/gelé \(motif : Contentieux\)/);
    expect(await view(p.id)).toMatchObject({ status: 'active', block: 'held', due: false });
    await app.call('retention.release', { projectId: p.id });
    expect((await state()).projects).toEqual([]);
    await app.call('trash.purgeProject', { projectId: p.id, confirmName: 'Ancien' });
    expect(exists(p.id)).toBe(false);
  });

  it('une copie d’avant effacement est dite telle dans la liste des sauvegardes automatiques', async () => {
    await closedProject('Ancien');
    await activate();
    await remindAndReach();
    await runRetentionTick(app);
    expect((await app.call('backup.listAutomatic')).map((b) => [b.reason, b.valid])).toEqual([['erasure', true]]);
  });

  it('projet prêté : jamais annoncé ni effacé', async () => {
    const p = await closedProject('Ancien');
    await activate();
    db().run(
      "INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, opened_at) VALUES ('relais-1', ?, 'gave', 'lend', 'open', 'offre-1', '2024-02-01T00:00:00.000Z')",
      p.id,
    );
    await remindAndReach();
    expect(await runRetentionTick(app)).toBe('idle');
    expect(await view(p.id)).toMatchObject({ block: 'lent', due: false, eraseOn: null });
    await expect(app.call('retention.eraseNow', { projectId: p.id, confirmName: 'Ancien' })).rejects.toThrow(/prêté/);
    expect(exists(p.id)).toBe(true);
    // Reçu définitivement : le projet est à la personne, la durée s'applique.
    db().run("UPDATE project_relays SET role = 'holds', kind = 'transfer' WHERE id = 'relais-1'");
    expect(await view(p.id)).toMatchObject({ block: null, due: true });
  });

  it('durée raccourcie : l’aperçu dit ce qui partirait, et tout le délai recommence', async () => {
    const p = await closedProject('Ancien');
    at('2026-02-10');
    await set(2, 'announce');
    await set(2, 'erase');
    at('2026-03-05');
    await app.call('retention.reminderShown');
    const preview = await app.call('retention.preview', { years: 1, mode: 'erase' });
    expect(preview).toMatchObject({ restartsNotice: true, firstEraseOn: '2026-04-04', projects: [{ id: p.id }] });
    await set(1, 'erase');
    at('2026-03-12');
    expect(await runRetentionTick(app)).toBe('idle');
    expect(await view(p.id)).toMatchObject({ eraseOn: '2026-04-04' });
    // Allongée : le projet n'est plus concerné, son annonce tombe.
    await set(10, 'erase');
    expect(await view(p.id)).toMatchObject({ due: false, eraseOn: null });
  });

  it('copie restaurée : la règle s’applique, mais tout le délai recommence', async () => {
    const p = await closedProject('Ancien');
    await activate();
    at('2025-03-05');
    await app.call('retention.reminderShown');
    const out = join(env.workspacesDir, 'copie.posbackup');
    const password = ['copie', 'restauree', 'essai'].join('-');
    await app.call('backup.create', { destination: out, password });
    await app.call('workspace.close');
    at('2025-03-20');
    const again = join(env.workspacesDir, 'restaure');
    await app.call('backup.restore', { path: out, directory: again, password, workspacePassword: 'essai-chiffrement' });
    await app.call('workspace.open', { directory: again, password: 'essai-chiffrement' });
    expect(await runRetentionTick(app)).toBe('idle');
    expect(await view(p.id)).toMatchObject({ eraseOn: '2025-04-19', reminder: false });
  });

  it('dossier de l’espace remplacé par une copie plus ancienne : même délai entier', async () => {
    const p = await closedProject('Ancien');
    await activate();
    at('2025-03-05');
    await app.call('retention.reminderShown');
    await app.call('workspace.close');
    const saved = join(env.workspacesDir, 'copie-dossier');
    cpSync(dir, saved, { recursive: true });
    // Même espace rouvert sans autre geste : le délai continue.
    await app.call('workspace.open', { directory: dir });
    expect(await view(p.id)).toMatchObject({ eraseOn: '2025-03-12' });
    await app.call('workspace.close');
    // Relecture des fichiers à l'ouverture : arrêtée, et son fichier fermé, avant que la fermeture soit dite. Windows refuserait la suite.
    if (process.platform === 'linux') {
      const ouverts = readdirSync('/proc/self/fd').flatMap((fd) => (existsSync(`/proc/self/fd/${fd}`) ? [readlinkSync(`/proc/self/fd/${fd}`)] : []));
      expect(ouverts.filter((path) => path.startsWith(dir))).toEqual([]);
    }
    // Dossier remplacé en entier : recopier par-dessus échouerait hors compte administrateur (pièces en lecture seule).
    renameSync(dir, `${dir}-remplace`);
    renameSync(saved, dir);
    at('2025-03-20');
    await app.call('workspace.open', { directory: dir });
    expect(await runRetentionTick(app)).toBe('idle');
    expect(await view(p.id)).toMatchObject({ eraseOn: '2025-04-19' });
  });
});

describe('effacement empêché ou interrompu', () => {
  it('sans copie de sécurité possible, rien n’est effacé et l’écran dit pourquoi', async () => {
    const p = await closedProject('Ancien');
    await activate();
    await remindAndReach();
    vi.spyOn(secrets, 'available').mockReturnValue(false);
    expect(await runRetentionTick(app)).toBe('blocked');
    expect(exists(p.id)).toBe(true);
    expect((await state()).blocked!.message).toMatch(/coffre/);
    vi.restoreAllMocks();
    expect(await runRetentionTick(app)).toBe('erased');
    expect((await state()).blocked).toBeNull();
  });

  it('échec au milieu : le projet reste entier, l’autre part, et une seule copie est faite dans la journée', async () => {
    const a = await closedProject('Premier');
    const b = await closedProject('Second');
    await activate();
    await remindAndReach();
    const port = app.requireSession().service<TrashPort>(TRASH_PORT, () => {
      throw new Error('absent');
    });
    const real = port.eraseClosedProject;
    port.eraseClosedProject = (id, o) =>
      real(id, {
        ...o,
        afterRows: (purgeId) => {
          const extra = o.afterRows!(purgeId);
          if (id === a.id) throw new Error('panne simulée');
          return extra;
        },
      });
    expect(await runRetentionTick(app)).toBe('blocked');
    expect([exists(a.id), exists(b.id)]).toEqual([true, false]);
    expect(existsSync(a.file)).toBe(true);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE project_id = ?', a.id)!.n).toBe(1);
    expect((await state()).report).toMatchObject({ projects: 1, items: 1 });
    expect(integrity()).toMatchObject({ altered: 0, unchained: 0 });
    expect(await runRetentionTick(app)).toBe('idle');
    expect(copies()).toHaveLength(1);
    port.eraseClosedProject = real;
    at('2025-03-13');
    expect(await runRetentionTick(app)).toBe('erased');
    expect(exists(a.id)).toBe(false);
  });

  it('arrêt entre la base et les fichiers : l’ouverture suivante retire les fichiers oubliés', async () => {
    const p = await closedProject('Ancien');
    await activate();
    // État laissé par un arrêt juste après la validation : lignes parties, liste des fichiers notée, fichiers encore là.
    const keep = join(env.workspacesDir, 'garde.txt');
    cpSync(p.file, keep);
    await remindAndReach();
    expect(await runRetentionTick(app)).toBe('erased');
    mkdirSync(join(p.file, '..'), { recursive: true });
    cpSync(keep, p.file);
    db().run('INSERT INTO trash_pending_files (purge_id, erased_id, kind, path) VALUES (?, ?, ?, ?)', 'arret', p.id, 'file', p.file.slice(dir.length + 1).replaceAll('\\', '/'));
    db().run('INSERT INTO trash_pending_files (purge_id, erased_id, kind, path) VALUES (?, ?, ?, ?)', 'arret', p.id, 'dir', '../sources');
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(existsSync(p.file)).toBe(false);
    expect(existsSync(join(env.workspacesDir, 'sources'))).toBe(true);
    expect(db().get<{ n: number }>('SELECT COUNT(*) AS n FROM trash_pending_files')!.n).toBe(0);
  });

  it('incident après la validation : le projet est effacé, la copie de sécurité reste', async () => {
    const p = await closedProject('Ancien');
    await activate();
    await remindAndReach();
    const port = app.requireSession().service<TrashPort>(TRASH_PORT, () => {
      throw new Error('absent');
    });
    const real = port.eraseClosedProject;
    port.eraseClosedProject = (id, o) => {
      real(id, o);
      throw new Error('panne après la validation');
    };
    expect(await runRetentionTick(app)).toBe('blocked');
    expect(exists(p.id)).toBe(false);
    expect(copies()).toHaveLength(1);
  });

  it('capacité réglée à la main : la fiche part quand même, et la ligne du Journal qui la nommait perd son contenu', async () => {
    const p = await closedProject('Ancien', 'Zoé Lambert');
    const zoe = (await app.call('people.list')).people.find((x) => x.name === 'Zoé Lambert')!;
    await app.call('resources.setCapacity', { personId: zoe.id, unit: 'jours', period: 'week', capacity: 4 });
    await activate();
    await remindAndReach();
    expect(await runRetentionTick(app)).toBe('erased');
    expect(exists(p.id)).toBe(false);
    expect((await app.call('people.list')).people).toEqual([]);
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE instr(data, 'Lambert') > 0")!.n).toBe(0);
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'resource_capacity'")!.n).toBe(1);
    expect(integrity()).toMatchObject({ altered: 0, unchained: 0 });
    expect((await app.call('backup.auditIntegrity')).ok).toBe(true);
  });

  it('D-600 : une recherche enregistrée à son nom ne garde pas la fiche ; elle part avec elle, les autres recherches restent', async () => {
    await closedProject('Ancien', 'Zoé Lambert');
    const search = (n: number, name: string, more: object) => ({ id: `0190a0a0-0000-7000-8000-00000000000${n}`, name, query: '', sort: 'due', ...more });
    const searches = [search(1, 'Suivi', { person: { kind: 'named', name: 'Zoé Lambert' } }), search(2, 'Bloqués', { status: 'blocked' })];
    await app.call('ui.setPreferences', { scope: 'searches', data: { format: 'project-os/ui-searches', version: 1, searches } } as never);
    await activate();
    await remindAndReach();
    expect(await runRetentionTick(app)).toBe('erased');
    expect((await app.call('people.list')).people).toEqual([]);
    const kept = (await app.call('ui.getPreferences')).entries.find((e) => e.scope === 'searches');
    expect(kept?.data).toEqual({ format: 'project-os/ui-searches', version: 1, searches: [searches[1]] });
  });

  it('D-921 : une vue de liste qui la nomme part avec elle, les autres vues restent', async () => {
    await closedProject('Ancien', 'Zoé Lambert');
    const rules = (people: string[]) => ({ text: '', labelIds: [], noLabel: false, people: [], noPerson: false, due: [], done: 'all', mine: false, rules: { match: 'all', groups: [{ match: 'all', rules: [{ field: 'person', op: 'any', values: [], people }] }] } });
    const view = (name: string, people: string[]) => ({ name, display: { columns: null, groupBy: 'none', sort: { key: 'due', dir: 1 }, hideClosed: false, filter: rules(people) } });
    const doc = (saved: object[]) => ({ format: 'project-os/ui-lists', version: 1, projectId: 'all-tasks', lists: { list: { current: null, saved } } });
    await app.call('ui.setPreferences', { scope: 'lists:all-tasks', data: doc([view('Suivi', ['Zoé Lambert']), view('Autres', ['Noa'])]) } as never);
    await activate();
    await remindAndReach();
    expect(await runRetentionTick(app)).toBe('erased');
    expect((await app.call('ui.getPreferences')).entries.find((e) => e.scope === 'lists:all-tasks')?.data).toEqual(doc([view('Autres', ['Noa'])]));
  });

  it('fiche citée « NOM Prénom » dans un projet en cours : elle reste', async () => {
    await closedProject('Ancien', 'Marie Le Goff');
    const open = await app.call('projects.create', { name: 'En cours', methodKey: 'exemple.simple_pilotage' });
    await app.call('items.create', { projectId: open.id, typeKey: 'action', title: 'Voir LE GOFF Marie' });
    await activate();
    await remindAndReach();
    expect(await runRetentionTick(app)).toBe('erased');
    expect((await app.call('people.list')).people.map((x) => x.name)).toEqual(['Marie Le Goff']);
  });

  it('fichiers à retirer illisibles : l’espace s’ouvre quand même', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // Table abîmée : un déclencheur ajouté serait retiré à l'ouverture (D-843).
    db().exec('DROP TABLE trash_pending_files; CREATE TABLE trash_pending_files (abime TEXT)');
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: dir });
    expect(log.mock.calls.some((c) => String(c[0]).startsWith('[trash]'))).toBe(true);
  });

  it('lot ouvert pendant la copie : rien ne part, la copie inutile est retirée, le passage suivant reprend', async () => {
    const p = await closedProject('Ancien');
    await activate();
    await remindAndReach();
    for (let i = 0; i < 2; i++) {
      const passing = runRetentionTick(app);
      app.requireSession().beginBatch();
      expect(await passing).toBe('idle');
      app.requireSession().abortBatch();
      expect(exists(p.id)).toBe(true);
      expect(copies()).toHaveLength(0);
    }
    expect((await state()).blocked).toBeNull();
    expect(await runRetentionTick(app)).toBe('erased');
    expect(copies()).toHaveLength(1);
  });

  it('jamais pendant un lot ouvert', async () => {
    const p = await closedProject('Ancien');
    await activate();
    await remindAndReach();
    app.requireSession().beginBatch();
    expect(await runRetentionTick(app)).toBe('idle');
    app.requireSession().abortBatch();
    expect(exists(p.id)).toBe(true);
  });

  it('projet rouvert pendant la copie de sécurité : il ne part pas', async () => {
    const p = await closedProject('Ancien');
    await activate();
    await remindAndReach();
    const rev = (await app.call('projects.get', { id: p.id })).project.rev;
    const passing = runRetentionTick(app);
    await app.call('projects.reopen', { id: p.id, rev, reason: 'Reprise' });
    // Aucun projet effacé, et la copie (réussie, puis inutile) est retirée.
    expect(await passing).toBe('idle');
    expect(copies()).toHaveLength(0);
    expect(exists(p.id)).toBe(true);
  });
});

describe('« Effacer maintenant » et retrait de la règle', () => {
  it('seulement à l’échéance, avec le nom tapé et une copie de sécurité ; possible en « annoncer seulement »', async () => {
    const old = await closedProject('Ancien');
    at('2025-01-05');
    const recent = await closedProject('Récent');
    at('2025-02-10');
    await set(1, 'announce');
    await expect(app.call('retention.eraseNow', { projectId: recent.id, confirmName: 'Récent' })).rejects.toThrow(/pas arrivé à échéance/);
    await expect(app.call('retention.eraseNow', { projectId: old.id, confirmName: 'Ancie' })).rejects.toThrow(/Le nom saisi/);
    expect(copiesOrNone()).toBe(0);
    const st = await app.call('retention.eraseNow', { projectId: old.id, confirmName: 'Ancien' });
    expect(st.report).toMatchObject({ automatic: false, projects: 1 });
    expect([exists(old.id), exists(recent.id), copiesOrNone()]).toEqual([false, true, 1]);
  });

  it('règle retirée : annonces oubliées, projet gelé toujours gelé', async () => {
    const a = await closedProject('Ancien');
    const b = await closedProject('Gelé');
    await activate();
    await app.call('retention.hold', { projectId: b.id, reason: 'Contentieux' });
    const st = await app.call('retention.clearRule');
    expect(st.rule).toBeNull();
    at('2030-01-01');
    expect(await runRetentionTick(app)).toBe('idle');
    expect([exists(a.id), exists(b.id)]).toEqual([true, true]);
    expect((await view(b.id))!.hold).not.toBeNull();
  });
});

function copiesOrNone(): number {
  return existsSync(join(dir, 'files', 'backup', 'auto')) ? copies().length : 0;
}
