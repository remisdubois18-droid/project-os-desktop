/**
 * FSE-01 et RCD-02 (audit du 21/12/2026, chantier Fiabilité des données), par l'API réelle : reprise d'un espace ouvert sur un
 * autre poste.
 *
 * - Clé non gardée sur ce poste : le mot de passe est demandé AVANT de toucher au verrou de l'autre poste ; un mot de passe
 *   manquant ou faux laisse ce verrou intact et l'autre poste continue d'écrire.
 * - Ouverture qui échoue APRÈS la reprise (base illisible) : le verrou d'origine est remis tel qu'il était (avant : retiré,
 *   l'espace s'ouvrait ensuite sans panneau de reprise ni ligne au journal).
 * - Reprise réussie : le poste qui tenait le verrou ne peut plus écrire (message clair), il peut encore lire et fermer ; la
 *   reprise est inscrite au journal de l'espace.
 * - Le poste évincé le reste quand l'autre a fermé (V-09) ; une coupure du réseau n'évince personne.
 *
 * Les deux « postes » tournent dans le même processus : le verrou du premier est réécrit au nom d'un autre poste (même jeton),
 * comme l'essai de l'audit (« hôte distant simulé dans le fichier de verrou »).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmdirSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { hostname, userInfo } from 'node:os';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { removeTreeSync } from '../../src/backend/util/files';
import { DB_FILE } from '../../src/backend/workspace/layout';
import { LOCK_LOST_MESSAGE } from '../../src/backend/workspace/session';

const PW = 'mot-de-passe-essai-reprise';
const roots: string[] = [];
const apps: BackendApp[] = [];
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) removeTreeSync(r);
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-fse01-'));
  roots.push(r);
  return r;
}
function makeApp(r: string, poste: string): BackendApp {
  const app = new BackendApp({
    rememberWithoutProtection: true,
    settingsDir: join(r, `reglages-${poste}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: poste === 'a' ? 'Camille' : 'Dominique',
    codeRequirement: 'off',
  });
  apps.push(app);
  return app;
}
const lockDir = (dir: string) => join(dir, '.project-os.lock');
const lockTokens = (dir: string) => readdirSync(lockDir(dir));
/** Verrou posé par ce processus, réécrit au nom d'un autre poste (même jeton : son propriétaire le reconnaît toujours). */
function asOtherHost(dir: string, host = 'poste-bureau-2'): { host: string; since: string } {
  const [token] = lockTokens(dir);
  const path = join(lockDir(dir), token!);
  const info = JSON.parse(readFileSync(path, 'utf8')) as { host: string; since: string };
  writeFileSync(path, JSON.stringify({ ...info, host }));
  return { host, since: info.since };
}

describe('FSE-01 — reprise d’un espace verrouillé par un autre poste', () => {
  it('mot de passe demandé avant de toucher au verrou ; reprise réussie : l’autre poste ne peut plus écrire, tracé au journal', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'partage');
    const a = makeApp(r, 'a');
    await a.call('workspace.create', { directory: dir, name: 'Espace partagé', password: PW });
    const shown = asOtherHost(dir);
    const tokenA = lockTokens(dir);

    const b = makeApp(r, 'b');
    await expect(b.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED', details: { otherHost: true, host: 'poste-bureau-2' } });
    // Reprise confirmée sans mot de passe, puis avec un faux : refus, verrou de l'autre poste intact, l'autre poste écrit encore.
    await expect(b.call('workspace.open', { directory: dir, takeOverLock: shown })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { passwordSet: true, wrongPassword: false } });
    expect(lockTokens(dir)).toEqual(tokenA);
    await expect(b.call('workspace.open', { directory: dir, takeOverLock: shown, password: 'pas le bon' })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED', details: { wrongPassword: true } });
    expect(lockTokens(dir)).toEqual(tokenA);
    await a.call('projects.create', { name: 'Écrit par A avant la reprise', methodKey: 'builtin.simple' });

    // Bon mot de passe : reprise faite et tracée.
    await b.call('workspace.open', { directory: dir, takeOverLock: shown, password: PW });
    expect(lockTokens(dir)).not.toEqual(tokenA);
    const journal = await b.call('history.list', { limit: 20 });
    expect(journal.find((e) => e.action === 'lock_taken_over')).toMatchObject({ data: { previousUser: userInfo().username } });

    // RCD-02 : A ne peut plus écrire (message clair), lit encore, et peut fermer sans toucher au verrou de B.
    await expect(a.call('projects.create', { name: 'Écrit par A après la reprise', methodKey: 'builtin.simple' })).rejects.toMatchObject({
      code: 'WORKSPACE_LOCKED',
      message: LOCK_LOST_MESSAGE,
      details: { lockLost: true },
    });
    expect((await a.call('projects.list', {})).map((p) => p.name)).toContain('Écrit par A avant la reprise');
    const tokenB = lockTokens(dir);
    await a.call('workspace.close');
    expect(lockTokens(dir)).toEqual(tokenB);
    // B écrit normalement ; ce que A a tenté après la reprise n'existe pas.
    await b.call('projects.create', { name: 'Écrit par B', methodKey: 'builtin.simple' });
    const names = (await b.call('projects.list', {})).map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Écrit par A avant la reprise', 'Écrit par B']));
    expect(names).not.toContain('Écrit par A après la reprise');
  });

  it('ouverture qui échoue après la reprise (base illisible) : le verrou de l’autre poste est remis tel qu’il était', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'abime');
    const b = makeApp(r, 'b');
    await b.call('workspace.create', { directory: dir, name: 'Espace abîmé' });
    await b.call('workspace.close');
    // Verrou d'un autre poste, puis base remplacée par des octets sans sens (même taille de page) : la clé est bonne, la base non.
    const foreign = { nonce: '01234567-89ab-cdef-0123-456789abcdef', pid: 4242, host: 'poste-bureau-2', since: '2026-12-21T08:00:00.000Z', appVersion: '0.9.1' };
    mkdirSync(lockDir(dir));
    writeFileSync(join(lockDir(dir), `${foreign.nonce}.json`), JSON.stringify(foreign));
    writeFileSync(join(dir, DB_FILE), Buffer.alloc(8192, 7));
    await expect(b.call('workspace.open', { directory: dir, takeOverLock: { host: foreign.host, since: foreign.since } })).rejects.toMatchObject({ code: 'WORKSPACE_INVALID' });
    expect(lockTokens(dir)).toEqual([`${foreign.nonce}.json`]);
    expect(JSON.parse(readFileSync(join(lockDir(dir), `${foreign.nonce}.json`), 'utf8'))).toEqual(foreign);
    // Un second essai sans confirmation présente de nouveau le verrou de l'autre poste (avant : ouverture directe, sans trace).
    await expect(b.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED', details: { otherHost: true } });
  });

  it('verrou remis à notre numéro de processus mais que nous ne tenons plus : périmé, la réouverture passe (relecture, point 2)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'fantome');
    const a = makeApp(r, 'a');
    await a.call('workspace.create', { directory: dir, name: 'Espace' });
    await a.call('workspace.close');
    // Jeton « de ce processus » posé par une reprise échouée ailleurs après notre fermeture.
    const nonce = randomUUID();
    mkdirSync(lockDir(dir));
    writeFileSync(join(lockDir(dir), `${nonce}.json`), JSON.stringify({ pid: process.pid, host: hostname(), since: '2026-12-21T09:00:00.000Z', appVersion: '0.9.1', nonce }));
    await a.call('workspace.open', { directory: dir });
    await a.call('projects.create', { name: 'Écrit après réouverture', methodKey: 'builtin.simple' });
  });

  it('V-22 : verrou repris pendant un geste en plusieurs étapes : le geste entier est annulé, rien n’est écrit', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'lot');
    const a = makeApp(r, 'a');
    await a.call('workspace.create', { directory: dir, name: 'Espace partagé', password: PW });
    const lot = (await a.invoke('batch.begin', {})) as { ok: true; data: { id: string } };
    expect(await a.invoke('projects.create', { name: 'Écrit dans le lot', methodKey: 'builtin.simple' }, { batch: lot.data.id })).toMatchObject({ ok: true });
    // Un autre poste prend le verrou entre la dernière étape et la fin du geste.
    const [token] = lockTokens(dir);
    renameSync(join(lockDir(dir), token!), join(lockDir(dir), '01234567-89ab-cdef-0123-456789abcdef.json'));
    expect(await a.invoke('batch.commit', { id: lot.data.id }, { batch: lot.data.id })).toMatchObject({ ok: false, error: { code: 'WORKSPACE_LOCKED', message: LOCK_LOST_MESSAGE, details: { lockLost: true } } });
    expect(await a.call('projects.list', {})).toEqual([]);
  });

  it('mot de passe manquant ou faux : le verrou de l’autre poste n’est pas touché, pas même retiré puis remis (V-22)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'intact');
    const a = makeApp(r, 'a');
    await a.call('workspace.create', { directory: dir, name: 'Espace', password: PW });
    const shown = asOtherHost(dir);
    // Une remise réécrit le verrou : même jeton, mais ni les mêmes octets (mise en page) ni la même date de fichier.
    const token = join(lockDir(dir), lockTokens(dir)[0]!);
    const bytes = JSON.stringify(JSON.parse(readFileSync(token, 'utf8')), null, 4);
    writeFileSync(token, bytes);
    const old = new Date('2026-01-02T03:04:05.000Z');
    utimesSync(token, old, old);

    const b = makeApp(r, 'b');
    for (const password of [undefined, `${PW}-faux`]) {
      await expect(b.call('workspace.open', { directory: dir, takeOverLock: shown, ...(password ? { password } : {}) })).rejects.toMatchObject({ code: 'WORKSPACE_KEY_NEEDED' });
      expect(readFileSync(token, 'utf8')).toBe(bytes);
      expect(statSync(token).mtimeMs).toBe(old.getTime());
    }
  });

  it('l’autre poste a repris, travaillé puis fermé : le poste évincé reste évincé jusqu’à la réouverture (V-09)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'ferme');
    const a = makeApp(r, 'a');
    await a.call('workspace.create', { directory: dir, name: 'Espace partagé', password: PW });
    const shown = asOtherHost(dir);
    const b = makeApp(r, 'b');
    await b.call('workspace.open', { directory: dir, takeOverLock: shown, password: PW });
    await b.call('projects.create', { name: 'Écrit par B', methodKey: 'builtin.simple' });
    await b.call('workspace.close');
    expect(existsSync(lockDir(dir))).toBe(false);

    // A n'a rien vu passer : sa première écriture depuis la reprise est refusée, sans verrou d'un autre poste sous les yeux.
    const refus = { code: 'WORKSPACE_LOCKED', message: LOCK_LOST_MESSAGE, details: { lockLost: true } };
    await expect(a.call('projects.create', { name: 'Écrit par A, évincé', methodKey: 'builtin.simple' })).rejects.toMatchObject(refus);

    // Un troisième poste ouvre et écrit librement ; A reste évincé pendant, puis après sa fermeture.
    const c = makeApp(r, 'c');
    await c.call('workspace.open', { directory: dir, password: PW });
    await expect(a.call('projects.create', { name: 'Écrit par A, évincé', methodKey: 'builtin.simple' })).rejects.toMatchObject(refus);
    await c.call('projects.create', { name: 'Écrit par C', methodKey: 'builtin.simple' });
    await c.call('workspace.close');
    await expect(a.call('projects.create', { name: 'Écrit par A, évincé', methodKey: 'builtin.simple' })).rejects.toMatchObject(refus);

    // Fermer puis rouvrir rend l'écriture, avec le travail des deux autres.
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dir, password: PW });
    await a.call('projects.create', { name: 'Écrit par A, rouvert', methodKey: 'builtin.simple' });
    const names = (await a.call('projects.list', {})).map((p) => p.name).sort();
    expect(names).toEqual(['Écrit par A, rouvert', 'Écrit par B', 'Écrit par C']);
  });

  // Windows ne renomme pas un dossier dont la base est ouverte : le même cas y est couvert par tests/unit/verrou-evince-coupure.test.ts.
  it.skipIf(process.platform === 'win32')('dossier de l’espace momentanément introuvable (lecteur réseau coupé) : personne n’est évincé, l’écriture reprend au retour', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'reseau');
    const a = makeApp(r, 'a');
    await a.call('workspace.create', { directory: dir, name: 'Espace' });
    const dejaRepris = async (name: string) => a.call('projects.create', { name, methodKey: 'builtin.simple' }).then(() => null, (e: unknown) => (e as { details?: { lockLost?: boolean } }).details?.lockLost ?? null);
    // Coupure franche : tout le dossier répond « introuvable ». L'écriture dit elle-même son résultat, jamais « repris ailleurs ».
    renameSync(dir, `${dir}-ailleurs`);
    expect(await dejaRepris('Pendant la coupure')).toBeNull();
    // Point de montage resté vide.
    mkdirSync(dir);
    expect(await dejaRepris('Dossier vide')).toBeNull();
    rmdirSync(dir);
    renameSync(`${dir}-ailleurs`, dir);
    await a.call('projects.create', { name: 'Après la coupure', methodKey: 'builtin.simple' });
  });

  it('FDP-15 : verrou au nouvel identifiant de poste ; après un arrêt brutal sur ce poste, reprise sans question (D-379 gardée)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'arret');
    const a = makeApp(r, 'a');
    await a.call('workspace.create', { directory: dir, name: 'Espace' });
    const [token] = lockTokens(dir);
    const info = JSON.parse(readFileSync(join(lockDir(dir), token!), 'utf8')) as { host: string; pid: number; user: string };
    expect(info.host).not.toBe(hostname());
    expect(info.user).toBe(userInfo().username);
    a.dispose();
    // Arrêt brutal simulé : le verrou reste, au numéro d'un programme terminé.
    mkdirSync(lockDir(dir), { recursive: true });
    writeFileSync(join(lockDir(dir), token!), JSON.stringify({ ...info, pid: 2 ** 22 + 4321, procStart: undefined }));
    const again = makeApp(r, 'a');
    await again.call('workspace.open', { directory: dir });
    expect(lockTokens(dir)).not.toEqual([token]);
  });
});

