/**
 * F1B étape 6 — gardes d'usage au point : identifiants et opérations forgés (reconnaître, retirer, reprendre, appliquer, examiner) au
 * point et chez un second poste ; le sceau suit le poste (deux espaces d'un même poste), jamais la sauvegarde d'un espace ; balayages
 * statiques du module (aucune ouverture de programme, aucun processus, aucune variable d'environnement, `node:crypto` seulement).
 * Écrit dans la même passe que le code (le rouge n'a pas été constaté séparément).
 */
import { mkdirSync, readFileSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, failure, headerOf, ownFingerprint, plant, rewriteHeader, signKit, split, stationState, type SignKit } from './f1b-montage';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { demenagementMethod } from './f1a-montage';

let kit: SignKit;
let paulFile = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
  paulFile = join(kit.reserved, dep.fileName);
  await call(kit.marie.app, 'projectfile.recognize', { filePath: paulFile, name: 'Paul' });
}, 240_000);
afterAll(() => kit?.env.cleanup());

describe('F1B — identifiants et opérations forgés', () => {
  const FORGED = ['', 'a', 'abcde', 'a'.repeat(24), 'a'.repeat(63), 'a'.repeat(65), 'A'.repeat(64), 'g'.repeat(64), '__proto__', '../' + 'a'.repeat(61), '%s'.repeat(32), 'x'.repeat(10_000)];
  it('« Ne plus reconnaître » refuse toute identité forgée, en entier, sans rien écrire, au point comme chez le second poste', async () => {
    for (const station of [kit.marie, kit.lea!]) {
      const before = stationState(kit, station);
      for (const fingerprint of FORGED) {
        const e = await failure(call(station.app, 'projectfile.retire', { fingerprint }));
        expect(e.code === 'NOT_FOUND' || e.code === 'VALIDATION', `${fingerprint.slice(0, 12)} → ${e.code}`).toBe(true);
        expect(JSON.stringify([e.message, e.details])).not.toContain(fingerprint.slice(0, 12).replace(/\W/g, '_') + '#');
      }
      expect(stationState(kit, station)).toBe(before);
    }
  });
  it('« Ne plus reconnaître » une identité bien formée mais inconnue : refus clair, rien d’écrit', async () => {
    const before = stationState(kit, kit.marie);
    const e = await failure(call(kit.marie.app, 'projectfile.retire', { fingerprint: 'c'.repeat(64) }));
    expect(e.code).toBe('NOT_FOUND');
    expect(stationState(kit, kit.marie)).toBe(before);
  });
  it('le sceau de ce poste ne se retire pas (il n’a pas de ligne)', async () => {
    await call(kit.lea!.app, 'projectfile.createSigner', {});
    const e = await failure(call(kit.lea!.app, 'projectfile.retire', { fingerprint: ownFingerprint(kit.lea!) }));
    expect(e.details.reason).toBe('own_signer');
  });
  it('« C’est bien cette personne » avec un nom forgé : refusé, rien d’écrit', async () => {
    const before = stationState(kit, kit.lea!);
    for (const name of ['', '   ', 'x'.repeat(10_000), 'Paul\u0000', 'Paul‮evil', '0f1e2d3c-4b5a-4968-8776-655443322110', 'a'.repeat(32), '\ud800']) {
      const e = await failure(call(kit.lea!.app, 'projectfile.recognize', { filePath: paulFile, name }));
      expect(['name_invalid'].includes(e.details?.reason) || e.code === 'VALIDATION', `${JSON.stringify(name).slice(0, 20)}`).toBe(true);
    }
    expect(stationState(kit, kit.lea!)).toBe(before);
  });
  it('« C’est bien cette personne » sur un chemin forgé (dossier, lien, tube, absent, hors extension) : refusé, rien d’écrit', async () => {
    const before = stationState(kit, kit.lea!);
    const link = join(kit.env.root, 'lien.posprojet');
    symlinkSync(paulFile, link);
    const dir = join(kit.env.root, 'dossier.posprojet');
    mkdirSync(dir);
    const paths = [dir, link, join(kit.env.root, 'absent.posprojet'), kit.env.root, '', 'x'.repeat(5000)];
    try {
      const fifo = join(kit.env.root, 'tube.posprojet');
      execFileSync('mkfifo', [fifo]);
      paths.push(fifo);
    } catch {
      /* pas de mkfifo ici */
    }
    for (const filePath of paths) {
      const e = await failure(Promise.race([call(kit.lea!.app, 'projectfile.recognize', { filePath, name: 'Paul' }), new Promise((_, rej) => setTimeout(() => rej(new Error('bloqué')), 5000))]));
      expect(e.message, filePath.slice(0, 20)).not.toBe('bloqué');
    }
    expect(stationState(kit, kit.lea!)).toBe(before);
  });
  it('reprendre ou appliquer avec un signataire attendu forgé : « offer_changed », rien d’écrit ; avec des paramètres mal formés : refus', async () => {
    const before = stationState(kit, kit.marie);
    const sha = headerOf(paulFile).body.sha256;
    for (const signerFingerprint of ['f'.repeat(64), '0'.repeat(64)]) {
      const e = await failure(call(kit.marie.app, 'projectfile.apply', { filePath: paulFile, expected: { bodySha256: sha, signerFingerprint } }));
      expect(e.details.reason).toBe('offer_changed');
    }
    for (const bad of [undefined, '', 'a'.repeat(63), 'A'.repeat(64), '__proto__', 12, null]) {
      await failure(call(kit.marie.app, 'projectfile.apply', { filePath: paulFile, expected: { bodySha256: sha, signerFingerprint: bad } }));
      await failure(call(kit.marie.app, 'projectfile.take', { filePath: paulFile, expected: { bodySha256: sha, offerId: null, motiveRequired: true, signerFingerprint: bad }, motive: 'xxxx' }));
    }
    expect(stationState(kit, kit.marie)).toBe(before);
  });
  it('un fichier signé par une personne reconnue qui reprend l’identifiant d’un projet de ce poste : refusé, l’autre projet est intact', async () => {
    const mine = await call(kit.marie.app, 'projects.create', { name: 'Projet de Marie', code: 'MAR', methodKey: 'exemple.demenagement' });
    const path = plant(kit, '20261030-usurpation-aaaaaaaa.posprojet', readFileSync(paulFile));
    rewriteHeader(path, (h) => ({ ...h, project: { ...h.project, id: mine.id } }), kit.paul);
    const before = stationState(kit, kit.marie);
    const e = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: path }));
    expect(['altered', 'hostile']).toContain(e.details.reason);
    expect(stationState(kit, kit.marie)).toBe(before);
    expect((await call(kit.marie.app, 'projects.get', { id: mine.id })).project.name).toBe('Projet de Marie');
  });
});

describe('F1B — le sceau suit le poste, pas l’espace ni la sauvegarde', () => {
  it('un second espace du même poste : le fichier de ce poste y est « mine » sans aucune reconnaissance', async () => {
    const second = join(kit.env.root, 'espaces', 'Second');
    await kit.paul.app.call('workspace.create', { directory: second, name: 'Second espace de Paul' });
    await call(kit.paul.app, 'documents.setFolder', { folderPath: kit.shared });
    const list = await call(kit.paul.app, 'projectfile.list', {});
    expect(list.entries.find((e: any) => paulFile.endsWith(e.fileName)).signature.state).toBe('mine');
    expect(await call(kit.paul.app, 'projectfile.signers', {})).toEqual([]); // aucune ligne : la clé de ce poste n'a jamais de ligne
  });
  it('une sauvegarde de l’espace restaurée sur un poste neuf : ses fichiers n’y sont PAS « mine », aucune clé ne revient', async () => {
    const dest = join(kit.env.root, 'sauvegarde.posbackup');
    await call(kit.paul.app, 'backup.create', { destination: dest, password: 'un-mot-de-passe-long' });
    const restored = join(kit.env.root, 'restaure');
    const fresh = new MemorySecretStore();
    const app = kit.env.makeApp({ settingsDir: join(kit.env.root, 'reglages-neuf'), defaultWorkspacesDir: join(kit.env.root, 'espaces'), defaultUserName: 'Poste neuf', secrets: fresh });
    await call(app, 'backup.restore', { path: dest, directory: restored, password: 'un-mot-de-passe-long' });
    await call(app, 'workspace.open', { directory: restored });
    await call(app, 'methods.importDefinition', { definition: demenagementMethod() }).catch(() => undefined);
    await call(app, 'documents.setFolder', { folderPath: kit.shared });
    const list = await call(app, 'projectfile.list', {});
    const entry = list.entries.find((e: any) => paulFile.endsWith(e.fileName));
    expect(entry.signature.state).toBe('unknown');
    expect(fresh.keys()).toEqual([]);
    expect(await call(app, 'projectfile.signers', {})).toEqual([]);
  });
  it('coffre vidé puis nouvelle clé : nouveau repère, les anciens fichiers de ce poste deviennent « inconnus » (à reconnaître par son ancien repère)', async () => {
    const old = ownFingerprint(kit.paul)!;
    kit.paul.vault.inner.delete('projectfile/signing-key');
    await call(kit.paul.app, 'projectfile.createSigner', {});
    expect(ownFingerprint(kit.paul)).not.toBe(old);
    const list = await call(kit.paul.app, 'projectfile.list', {});
    expect(list.entries.find((e: any) => paulFile.endsWith(e.fileName)).signature.state).toBe('unknown');
    expect(readdirSync(kit.reserved).length).toBeGreaterThan(0);
  });
});

describe('F1B — balayages statiques déclarés du module projectfile', () => {
  const dir = join(process.cwd(), 'src/backend/modules/projectfile');
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
  const text = (f: string) => readFileSync(join(dir, f), 'utf8');
  it('(déclaré) aucun fichier du module n’ouvre un programme ni ne lance un processus', () => {
    for (const f of files) expect(text(f), f).not.toMatch(/child_process|shell\.openPath|openExternal|\bspawn\(|\bexecFile\(|\bexecSync\(|(?<![.\w])exec\(/);
  });
  it('(déclaré) aucune variable d’environnement n’est lue par le module', () => {
    for (const f of files) expect(text(f), f).not.toMatch(/process\.env/);
  });
  it('(déclaré) la cryptographie est `node:crypto` seulement : aucun paquet de signature, aucun import réseau', () => {
    for (const f of files) {
      const imports = [...text(f).matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
      for (const i of imports) expect(i.startsWith('.') || i.startsWith('node:') || i === 'zod', `${f} importe ${i}`).toBe(true);
      expect(text(f), f).not.toMatch(/\bfetch\(|node:https?|node:net|node:dgram/);
    }
  });
  it('(déclaré) la clé privée n’est jamais écrite dans un message, une trace ou un événement du module', () => {
    for (const f of files) expect(text(f), f).not.toMatch(/console\.(log|info|warn|error)|logger\./);
    expect(text('signers.ts')).not.toMatch(/privateKey|pkcs8/);
    expect(text('judge.ts')).not.toMatch(/privateKey|pkcs8/);
  });
  it('(déclaré) un seul endroit décide de l’état d’un fichier : `signerState` (aucun autre calcul de « mine »/« recognized » dans le module)', () => {
    const decisions = files.filter((f) => /state:\s*'(mine|recognized)'/.test(text(f)));
    expect(decisions.filter((f) => f !== 'refresh.ts')).toEqual([]);
  });
  void headerOf;
  void split;
});
