/**
 * Un export chiffré se rouvre avec Project OS (UC-03, UC-22, UC-30 ; REV-DE-2, D-302) : l'export des données, l'export du Journal et la page
 * « Tout ce qui la concerne » étaient écrits chiffrés, et aucun écran ne les relisait. `backup.openEncryptedExport` contrôle le mot de
 * passe et dit ce que le fichier contient ; avec une destination, il en enregistre une copie en clair. Un second poste sans Espace de
 * travail ouvert y suffit. Rien n'est écrit par un contrôle seul, un refus ou une annulation.
 */
import { mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { encryptPayload } from '../../src/backend/modules/backup/crypto';
import { readFileSync } from '../../src/backend/util/fs';
import { poste, seedDemenagement, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PASSWORD = 'Claire-dossier-2026';
type Call = (m: string, p?: unknown) => Promise<any>;
const OPEN = 'backup.openEncryptedExport';

const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string; details?: any }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('L’appel aurait dû être refusé.');
};

/** Poste A : Claire exporte. Poste B : Marie, profil neuf, aucun Espace de travail ouvert. */
async function twoStations() {
  env = testEnv();
  const a = await poste(env, 'Claire');
  const callA = a.app.call.bind(a.app) as Call;
  await seedDemenagement(a.app, env);
  const out = join(env.root, 'sorties-A');
  const desk = join(env.root, 'bureau-B');
  mkdirSync(out, { recursive: true });
  mkdirSync(desk, { recursive: true });
  const b = env.makeApp({ settingsDir: join(env.root, 'reglages-Marie'), defaultWorkspacesDir: join(env.root, 'espaces-B'), defaultUserName: 'Marie', secrets: new MemorySecretStore() });
  expect(b.currentSession).toBeNull();
  return { a, callA, callB: b.call.bind(b) as Call, out, desk, aDir: a.directory };
}

describe('Ouvrir un export chiffré', () => {
  it('l’export des données : contenu annoncé sans rien écrire, puis copie en clair identique à l’export en clair', async () => {
    const { callA, callB, out, desk } = await twoStations();
    const enc = join(out, 'espace.posexport');
    await callA('backup.exportData', { destination: enc, password: PASSWORD });

    const seen = await callB(OPEN, { path: enc, password: PASSWORD });
    expect(seen).toMatchObject({ path: enc, content: 'data', output: null });
    expect(seen.size).toBeGreaterThan(1000);
    expect(readdirSync(desk)).toEqual([]);

    const clear = join(desk, 'espace.json');
    const r = await callB(OPEN, { path: enc, password: PASSWORD, destination: clear });
    expect(r).toMatchObject({ content: 'data', output: { path: clear, replaced: false } });
    const doc = JSON.parse(readFileSync(clear, 'utf8'));
    expect(doc.format).toBe('project-os/export');
    expect(JSON.stringify(doc)).toContain('Déménagement');
    expect(readFileSync(clear).length).toBe(seen.size);
    // Le fichier chiffré reste tel quel, et rien d'autre n'est laissé à côté.
    expect(readdirSync(desk)).toEqual(['espace.json']);
  });

  it('l’export du Journal, sous son nouveau nom comme sous l’ancien (« .csv ») : lignes lisibles dans un tableur', async () => {
    const { callA, callB, out, desk } = await twoStations();
    for (const name of ['journal.posexport', 'journal.csv']) {
      const enc = join(out, name);
      const { rows } = await callA('backup.auditExportCsv', { destination: enc, password: PASSWORD });
      expect(await callB(OPEN, { path: enc, password: PASSWORD })).toMatchObject({ content: 'journal', output: null });
      const clear = join(desk, `lisible-${name.replace('.posexport', '')}.csv`);
      await callB(OPEN, { path: enc, password: PASSWORD, destination: clear });
      const text = readFileSync(clear, 'utf8');
      expect(text.split('\r\n')[0]).toContain('Élément');
      expect(text.trim().split('\r\n').length).toBeGreaterThan(rows);
    }
  });

  it('la page « Tout ce qui la concerne » est reconnue, et sa fenêtre dit où ouvrir un autre export', async () => {
    const { callA, callB, out, desk } = await twoStations();
    const person = (await callA('people.list')).people[0];
    const enc = join(out, 'demande.posexport');
    await callA('people.exportEverything', { id: person.id, destination: enc, password: PASSWORD });
    const page = join(desk, 'demande.html');
    expect(await callB(OPEN, { path: enc, password: PASSWORD, destination: page })).toMatchObject({ content: 'person' });
    expect(readFileSync(page, 'utf8')).toMatch(/^<!DOCTYPE html>/);

    const data = join(out, 'espace.posexport');
    await callA('backup.exportData', { destination: data, password: PASSWORD });
    const refused = await failure(callA('people.openEverything', { path: data, password: PASSWORD, destination: join(desk, 'non.html') }));
    expect(refused).toMatchObject({ code: 'VALIDATION' });
    expect(refused.message).toContain('« Ouvrir un export chiffré »');
  });

  it('refus sans rien écrire : mot de passe faux, autre genre de fichier, fichier en clair, lien, fichier abîmé', async () => {
    const { callA, callB, out, desk } = await twoStations();
    const enc = join(out, 'espace.posexport');
    await callA('backup.exportData', { destination: enc, password: PASSWORD });
    const to = join(desk, 'copie.json');

    expect(await failure(callB(OPEN, { path: enc, password: 'pas-le-bon-mot', destination: to }))).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('ot de passe') });

    const backup = join(out, 'espace.posbackup');
    await callA('backup.create', { destination: backup, password: PASSWORD });
    expect((await failure(callB(OPEN, { path: backup, password: PASSWORD }))).message).toContain('« Vérifier une sauvegarde »');
    const archive = join(out, 'projet.posdossier');
    writeFileSync(archive, encryptPayload('dossier', PASSWORD, Buffer.from('archive')));
    expect((await failure(callB(OPEN, { path: archive, password: PASSWORD }))).message).toContain('« Ouvrir une archive de projet »');
    const vault = join(out, 'coffre.bin');
    writeFileSync(vault, encryptPayload('vault', PASSWORD, Buffer.from('coffre')));
    expect((await failure(callB(OPEN, { path: vault, password: PASSWORD }))).message).toContain('n’est pas un export');
    const other = join(out, 'autre.posexport');
    writeFileSync(other, encryptPayload('export', PASSWORD, Buffer.from('contenu inconnu')));
    expect((await failure(callB(OPEN, { path: other, password: PASSWORD, destination: to }))).message).toContain('n’est pas un export');

    const plain = join(out, 'en-clair.json');
    await callA('backup.exportData', { destination: plain, plain: true });
    expect((await failure(callB(OPEN, { path: plain, password: PASSWORD }))).message).toContain('déjà lisible');

    const link = join(out, 'lien.posexport');
    symlinkSync(enc, link);
    expect((await failure(callB(OPEN, { path: link, password: PASSWORD }))).message).toContain('lien');
    expect((await failure(callB(OPEN, { path: join(out, 'absent.posexport'), password: PASSWORD }))).code).toBe('NOT_FOUND');

    // Dernier octet changé : le premier bloc s'ouvre, la fin ne s'authentifie pas ; aucune copie, même partielle.
    const bytes = readFileSync(enc);
    bytes[bytes.length - 1]! ^= 1;
    const damaged = join(out, 'abime.posexport');
    writeFileSync(damaged, bytes);
    await failure(callB(OPEN, { path: damaged, password: PASSWORD, destination: to }));
    expect(readdirSync(desk)).toEqual([]);
  });

  it('la copie en clair ne va ni dans un Espace de travail, ni sous un nom de fichier chiffré, ni sur un fichier sans accord', async () => {
    const { callA, callB, out, desk, aDir } = await twoStations();
    const enc = join(out, 'journal.posexport');
    await callA('backup.auditExportCsv', { destination: enc, password: PASSWORD });
    const before = readFileSync(enc);

    for (const call of [callA, callB]) {
      const inside = await failure(call(OPEN, { path: enc, password: PASSWORD, destination: join(aDir, 'journal.csv') }));
      expect(inside).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Espace de travail') });
    }
    for (const name of ['j.posexport', 'j.posbackup', 'j.posdossier']) {
      expect((await failure(callB(OPEN, { path: enc, password: PASSWORD, destination: join(desk, name) }))).message).toContain('extension d’un fichier chiffré');
    }
    // Un export enregistré sous « .csv » par une version antérieure : jamais écrasé par sa propre copie.
    const old = join(out, 'journal.csv');
    writeFileSync(old, before);
    expect((await failure(callB(OPEN, { path: old, password: PASSWORD, destination: old, overwrite: true }))).message).toContain('ne peut pas remplacer');
    expect(readFileSync(old).equals(before)).toBe(true);

    const taken = join(desk, 'pris.csv');
    writeFileSync(taken, 'gardé');
    expect((await failure(callB(OPEN, { path: enc, password: PASSWORD, destination: taken }))).code).toBe('CONFLICT');
    expect(readFileSync(taken, 'utf8')).toBe('gardé');
    expect(await callB(OPEN, { path: enc, password: PASSWORD, destination: taken, overwrite: true })).toMatchObject({ output: { replaced: true } });
    expect(readdirSync(desk)).toEqual(['pris.csv']);
  });

  it('l’annulation ne laisse rien', async () => {
    const { a, callA, out, desk } = await twoStations();
    const enc = join(out, 'espace.posexport');
    await callA('backup.exportData', { destination: enc, password: PASSWORD });
    const running = callA(OPEN, { path: enc, password: PASSWORD, destination: join(desk, 'copie.json') });
    expect(await a.app.call('backup.cancel')).toEqual({ cancelled: true });
    expect((await failure(running)).code).toBe('CANCELLED');
    expect(readdirSync(desk)).toEqual([]);
  });
});
