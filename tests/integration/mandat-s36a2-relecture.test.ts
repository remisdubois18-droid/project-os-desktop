/**
 * Mandat D-288, tranche s36a2 (S36-a, suite ; UC-03, UC-22, UC-27 ; D-302, D-303) — « Ouvrir et vérifier un dossier exporté » par
 * l'appel public `backup.verifyProjectDossier`, sur deux applications backend réelles : poste A (Claire, espace ouvert) exporte ;
 * poste B (Marie, profil neuf, **aucun espace ouvert**) déchiffre vers un `.zip` ou un dossier, et contrôle chaque pièce contre
 * l'empreinte de `dossier.json`.
 *
 * Cas : chiffré (bon et mauvais mot de passe : rien d'écrit), en clair, sans sortie, pièce altérée et pièce manquante (archive
 * réécrite par un lecteur indépendant : Python `zipfile`), destination dans un espace refusée (ouvert ou non), lien jamais suivi,
 * fichier d'un autre genre refusé, annulation sans reste. S'il manque `python3`, l'essai le dit : « non joué ».
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKUP_MAX_TOTAL_BYTES } from '../../src/backend/modules/backup/archive';
import { encryptPayload } from '../../src/backend/modules/backup/crypto';
import { DOSSIER_CHECK_PHASES } from '../../src/core/backup/dossier';
import { poste, seedDemenagement, testEnv, type TestEnv } from './f1a-montage';
import { overwriteFile } from '../helpers/remplacer-fichier';
import { existsSync, readFileSync } from '../../src/backend/util/fs';
import { surDisque } from '../helpers/magasin';

// Python écrit en UTF-8 sous Windows aussi (sinon la console cp1252 refuse les lettres accentuées de dossier.json).
const PY_ENV = { ...process.env, PYTHONUTF8: '1' };

let env: TestEnv;
afterEach(() => env?.cleanup());

const PASSWORD = 'Claire-dossier-2026';
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
type Call = (m: string, p?: unknown) => Promise<any>;

const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('L’appel aurait dû être refusé.');
};

/** Réécrit une archive par un lecteur indépendant (Python `zipfile`) : `replace` change le contenu d'une entrée, `drop` la retire. */
function rewriteZip(from: string, to: string, opts: { replace?: [string, string]; drop?: string }): void {
  const script = [
    'import sys, zipfile, json',
    'src, dst, opts = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])',
    'zi = zipfile.ZipFile(src)',
    'zo = zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED)',
    'for i in zi.infolist():',
    '    if i.filename == opts.get("drop"): continue',
    '    data = zi.read(i.filename)',
    '    if opts.get("replace") and i.filename == opts["replace"][0]: data = opts["replace"][1].encode("utf-8")',
    '    zo.writestr(i.filename, data)',
    'zo.close()',
  ].join('\n');
  try {
    execFileSync('python3', ['-I', '-c', script, from, to, JSON.stringify(opts)]);
  } catch (e) {
    throw new Error(`Lecteur indépendant (python3 zipfile) indisponible ou en échec : essai NON JOUÉ. ${(e as Error).message}`);
  }
}

/** Poste A : Claire exporte « Déménagement » chiffré et en clair. Poste B : Marie, profil neuf, aucun espace ouvert. */
async function twoStations() {
  env = testEnv();
  const a = await poste(env, 'Claire');
  const callA = a.app.call.bind(a.app) as Call;
  const seed = await seedDemenagement(a.app, env);
  const out = join(env.root, 'sorties-A');
  mkdirSync(out, { recursive: true });
  const enc = await callA('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'demenagement.posdossier'), password: PASSWORD });
  const clear = await callA('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'demenagement.zip'), plain: true });
  const b = env.makeApp({ settingsDir: join(env.root, 'reglages-Marie'), defaultWorkspacesDir: join(env.root, 'espaces-B'), defaultUserName: 'Marie', secrets: new MemorySecretStore() });
  const callB = b.call.bind(b) as Call;
  expect(b.currentSession).toBeNull();
  const desk = join(env.root, 'bureau-B');
  mkdirSync(desk, { recursive: true });
  return { a, callA, seed, enc, clear, b, callB, desk, aDir: a.directory };
}

describe('s36a2 : ouvrir et vérifier un dossier exporté, sur un second poste sans espace ouvert', () => {
  it('chiffré : mauvais mot de passe refusé sans rien écrire ; bon mot de passe → dossier extrait et pièces conformes ; vers un .zip', async () => {
    const { enc, callB, b, desk } = await twoStations();
    // Pièces de l'archive : versions des documents et pièces jointes (le jeu a une pièce jointe de carte).
    const total = enc.counts.pieces + enc.counts.attachments;
    expect([enc.counts.pieces, enc.counts.attachments]).toEqual([2, 1]);

    const wrongDir = join(desk, 'mauvais');
    const wrong = await failure(callB('backup.verifyProjectDossier', { path: enc.path, password: 'pas-le-bon-mot', output: 'directory', destination: wrongDir }));
    expect(wrong.code).toBe('VALIDATION');
    expect(wrong.message).toMatch(/Mot de passe incorrect/);
    expect(existsSync(wrongDir)).toBe(false);
    expect(readdirSync(desk)).toEqual([]);
    const none = await failure(callB('backup.verifyProjectDossier', { path: enc.path }));
    expect(none.message).toMatch(/indiquez son mot de passe/);

    const dir = join(desk, 'Dossier Déménagement');
    const r = await callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'directory', destination: dir });
    expect(b.currentSession).toBeNull();
    expect(r).toMatchObject({ encrypted: true, project: { name: 'Déménagement', code: 'DEM' }, generatedBy: 'Claire', output: { kind: 'directory', path: dir } });
    expect(r.counts).toMatchObject({ conforming: total, altered: 0, missing: 0, unexpected: 0 });
    expect(r.summary).toBe('3 pièces conformes, 0 altérée, 0 manquante');
    expect(r.index).toBe(join(dir, 'index.html'));
    for (const name of ['index.html', 'LISEZMOI.txt', 'dossier.json', 'journal.csv']) expect(existsSync(join(dir, name)), name).toBe(true);
    const data = JSON.parse(readFileSync(join(dir, 'dossier.json'), 'utf8'));
    for (const p of data.pieces.filter((x: { entry: string | null }) => x.entry)) expect(sha(readFileSync(join(dir, ...p.entry.split('/'))))).toBe(p.sha256);
    // Aucun temporaire laissé à côté.
    expect(readdirSync(desk)).toEqual(['Dossier Déménagement']);

    // Vers un .zip : le texte déchiffré de l'enveloppe, octet pour octet ; un nom chiffré ou un dossier existant non vide sont refusés.
    const zip = join(desk, 'demenagement.zip');
    const rz = await callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'zip', destination: zip });
    expect(rz.output).toEqual({ kind: 'zip', path: zip });
    expect(rz.counts.conforming).toBe(total);
    const again = await callB('backup.verifyProjectDossier', { path: zip });
    expect(again).toMatchObject({ encrypted: false, counts: { conforming: total, altered: 0, missing: 0 } });
    expect((await failure(callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'zip', destination: join(desk, 'x.posdossier') }))).code).toBe('VALIDATION');
    expect((await failure(callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'directory', destination: dir }))).code).toBe('CONFLICT');
    expect((await failure(callB('backup.verifyProjectDossier', { path: zip, output: 'zip', destination: join(desk, 'y.zip') }))).code).toBe('VALIDATION');
  }, 180_000);

  it('en clair : contrôle sans sortie ; pièce altérée et pièce manquante dites ; inattendue comptée, jamais extraite', async () => {
    const { clear, callB, desk } = await twoStations();
    const total = clear.counts.pieces + clear.counts.attachments;
    const plain = await callB('backup.verifyProjectDossier', { path: clear.path });
    expect(plain).toMatchObject({ encrypted: false, output: null, index: null, counts: { conforming: total, altered: 0, missing: 0 } });
    expect(readdirSync(desk)).toEqual([]);

    const data = JSON.parse(execFileSync('python3', ['-I', '-c', 'import sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("dossier.json"))', clear.path], { encoding: 'utf8', env: PY_ENV }));
    const [first, second] = data.pieces.filter((p: { entry: string | null }) => p.entry) as { entry: string; fileName: string; version: number }[];
    const altered = join(desk, 'altere.zip');
    rewriteZip(clear.path, altered, { replace: [first!.entry, 'Contenu remplacé après l’export\n'] });
    const ra = await callB('backup.verifyProjectDossier', { path: altered });
    expect(ra.counts).toMatchObject({ conforming: total - 1, altered: 1, missing: 0 });
    expect(total).toBe(3);
    expect(ra.summary).toBe('2 pièces conformes, 1 altérée, 0 manquante');
    expect(ra.problems).toEqual([expect.objectContaining({ entry: first!.entry, state: 'altered' })]);
    expect(ra.problems[0].label).toContain(first!.fileName);

    const dropped = join(desk, 'manquante.zip');
    rewriteZip(clear.path, dropped, { drop: second!.entry });
    const out = join(desk, 'extrait-manquante');
    const rm = await callB('backup.verifyProjectDossier', { path: dropped, output: 'directory', destination: out });
    expect(rm.counts).toMatchObject({ altered: 0, missing: 1 });
    expect(existsSync(join(out, 'index.html'))).toBe(true);

    // Entrée inattendue (ni fixe, ni attendue) : comptée, jamais extraite.
    const extra = join(desk, 'inattendue.zip');
    execFileSync('python3', ['-I', '-c', 'import sys,shutil,zipfile;shutil.copy(sys.argv[1],sys.argv[2]);z=zipfile.ZipFile(sys.argv[2],"a");z.writestr("documents/X/v9.txt","intrus");z.close()', clear.path, extra]);
    const outExtra = join(desk, 'extrait-inattendue');
    const re = await callB('backup.verifyProjectDossier', { path: extra, output: 'directory', destination: outExtra });
    expect(re.counts.unexpected).toBe(1);
    expect(existsSync(join(outExtra, 'documents', 'X'))).toBe(false);
  }, 180_000);

  it('refus : destination dans un espace (ouvert ou non), lien jamais suivi, autre genre de fichier, nom d’entrée hostile', async () => {
    const { enc, clear, callA, callB, desk, aDir } = await twoStations();
    // Poste A, espace ouvert : destination dans l'espace refusée.
    const inA = join(aDir, 'extrait');
    const r1 = await failure(callA('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'directory', destination: inA }));
    expect(r1.code).toBe('VALIDATION');
    expect(existsSync(inA)).toBe(false);
    // Poste B, aucun espace ouvert : un dossier d'espace (manifeste) reste refusé, même plus bas dans l'arborescence.
    const deep = join(aDir, 'files', 'sous-dossier');
    const r2 = await failure(callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'directory', destination: deep }));
    expect(r2.code).toBe('VALIDATION');
    expect(r2.message).toMatch(/Espace de travail Project OS/);
    expect(existsSync(deep)).toBe(false);
    const r3 = await failure(callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'zip', destination: join(aDir, 'd.zip') }));
    expect(r3.code).toBe('VALIDATION');
    expect(existsSync(join(aDir, 'd.zip'))).toBe(false);

    // Lien vers le dossier : jamais suivi.
    const link = join(desk, 'lien.posdossier');
    symlinkSync(enc.path, link);
    const r4 = await failure(callB('backup.verifyProjectDossier', { path: link, password: PASSWORD }));
    expect(r4.code).toBe('VALIDATION');
    expect(r4.message).toMatch(/lien/);
    // Lien à la place du dossier de destination : jamais suivi.
    const target = join(desk, 'cible');
    mkdirSync(target);
    symlinkSync(target, join(desk, 'dest-lien'));
    expect((await failure(callB('backup.verifyProjectDossier', { path: clear.path, output: 'directory', destination: join(desk, 'dest-lien') }))).code).toBe('VALIDATION');
    expect(readdirSync(target)).toEqual([]);

    // Autre genre : une sauvegarde chiffrée, un ZIP qui n'est pas un dossier.
    const backup = join(env.root, 'sauvegarde.posbackup');
    await callA('backup.create', { destination: backup, password: PASSWORD });
    expect((await failure(callB('backup.verifyProjectDossier', { path: backup, password: PASSWORD }))).message).toMatch(/n’est pas l’archive d’un projet/);
    const other = join(desk, 'autre.zip');
    execFileSync('python3', ['-I', '-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1],"w");z.writestr("a.txt","x");z.close()', other]);
    expect((await failure(callB('backup.verifyProjectDossier', { path: other }))).message).toMatch(/n’est pas une archive de projet/);
    // Nom d'entrée hostile : jamais extrait, compté comme inattendu ; entrées de dossier d'un outil qui recompresse : ignorées.
    const hostile = join(desk, 'hostile.zip');
    execFileSync('python3', ['-I', '-c', 'import sys,shutil,zipfile;shutil.copy(sys.argv[1],sys.argv[2]);z=zipfile.ZipFile(sys.argv[2],"a");z.writestr("../evade.txt","x");z.writestr("documents/","");z.close()', clear.path, hostile]);
    const hostileOut = join(desk, 'extrait-hostile');
    const rh = await callB('backup.verifyProjectDossier', { path: hostile, output: 'directory', destination: hostileOut });
    expect(rh.counts).toMatchObject({ unexpected: 1, altered: 0, missing: 0 });
    expect(existsSync(join(desk, 'evade.txt'))).toBe(false);
    expect(existsSync(join(hostileOut, '..', 'evade.txt'))).toBe(false);
    // Deux noms qui se confondent sous Windows (casse) : refus, rien d'écrit.
    const twin = join(desk, 'jumeaux.zip');
    execFileSync('python3', ['-I', '-c', 'import sys,shutil,zipfile;shutil.copy(sys.argv[1],sys.argv[2]);z=zipfile.ZipFile(sys.argv[2],"a");z.writestr("INDEX.HTML","x");z.close()', clear.path, twin]);
    const twinOut = join(desk, 'extrait-jumeaux');
    expect((await failure(callB('backup.verifyProjectDossier', { path: twin, output: 'directory', destination: twinOut }))).message).toMatch(/portent le même nom/);
    expect(existsSync(twinOut)).toBe(false);

    // Examiner un dossier comme une sauvegarde : le message dit que c'est le dossier d'un projet.
    expect((await failure(callB('backup.inspect', { path: enc.path, password: PASSWORD }))).message).toMatch(/archive d’un projet/);
  }, 180_000);

  it('somme de contrôle fausse : pièce altérée, sa copie retirée ; pièce « autre contenu » dès l’export : conforme à l’archive ; dossier vide existant accepté', async () => {
    const { a, callA, seed, callB, desk } = await twoStations();
    // Archive stockée sans compression, puis un octet du contenu d'une pièce changé : la somme de contrôle ne correspond plus.
    const out = join(env.root, 'sorties-A');
    const clear = await callA('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'stocke.zip'), plain: true });
    const stored = join(desk, 'stocke.zip');
    execFileSync('python3', ['-I', '-c', 'import sys,zipfile\nzi=zipfile.ZipFile(sys.argv[1]);zo=zipfile.ZipFile(sys.argv[2],"w",zipfile.ZIP_STORED)\nfor i in zi.infolist(): zo.writestr(i.filename, zi.read(i.filename))\nzo.close()', clear.path, stored]);
    const bytes = readFileSync(stored);
    const at = bytes.indexOf(Buffer.from('Plan version deux'));
    expect(at).toBeGreaterThan(0);
    bytes.write('Plan version DEUX', at, 'utf8');
    writeFileSync(stored, bytes);
    const empty = join(desk, 'vide');
    mkdirSync(empty);
    const rc = await callB('backup.verifyProjectDossier', { path: stored, output: 'directory', destination: empty });
    expect(rc.counts).toMatchObject({ altered: 1, missing: 0 });
    const bad = rc.problems[0].entry as string;
    expect(existsSync(join(empty, ...bad.split('/')))).toBe(false);
    expect(existsSync(join(empty, 'index.html'))).toBe(true);
    const rcCheck = await callB('backup.verifyProjectDossier', { path: stored });
    expect(rcCheck.counts).toMatchObject({ altered: 1 });

    // Pièce abîmée dans l'espace avant l'export : gardée chiffrée, elle ne se lit plus ; dite à l'export, jamais copiée ; l'archive intacte est conforme.
    const plan = await callA('documents.get', { documentId: seed.items.document });
    const v1 = plan.versions[0];
    overwriteFile(surDisque(a.app, v1.absolutePath), 'Plan version UN\n');
    const marked = await callA('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'marque.zip'), plain: true });
    expect(marked.counts.altered).toBe(1);
    const rm = await callB('backup.verifyProjectDossier', { path: marked.path });
    expect(rm.counts).toMatchObject({ conforming: marked.counts.pieces + marked.counts.attachments, altered: 0, missing: 0 });
  }, 180_000);

  it('relance 1 : taille d’abord, dossier.json trop volumineux, archive .zip refusée avec des entrées hors structure, pannes et messages', async () => {
    const { clear, enc, callB, desk } = await twoStations();
    // Taille différente de dossier.json : altérée sans être extraite.
    const data = JSON.parse(execFileSync('python3', ['-I', '-c', 'import sys,zipfile;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("dossier.json"))', clear.path], { encoding: 'utf8', env: PY_ENV }));
    const first = data.pieces.find((p: { entry: string | null }) => p.entry) as { entry: string };
    const other = join(desk, 'autre-taille.zip');
    rewriteZip(clear.path, other, { replace: [first.entry, 'Contenu nettement plus long que la pièce exportée, remplacé après l’export\n'] });
    const out = join(desk, 'extrait-taille');
    const rs = await callB('backup.verifyProjectDossier', { path: other, output: 'directory', destination: out });
    expect(rs.counts).toMatchObject({ altered: 1, missing: 0 });
    expect(existsSync(join(out, ...first.entry.split('/')))).toBe(false);

    // dossier.json qui se déclare au-delà de 64 Mo (répertoire central forgé) : « trop volumineuses », rien d'écrit.
    const big = join(desk, 'gros.zip');
    execFileSync('python3', ['-I', '-c', [
      'import sys, struct, zipfile, shutil',
      'shutil.copy(sys.argv[1], sys.argv[2])',
      'b = bytearray(open(sys.argv[2], "rb").read())',
      'name = b"dossier.json"',
      'i = b.find(b"PK\\x01\\x02")',
      'while i >= 0:',
      '    n = struct.unpack_from("<H", b, i + 28)[0]',
      '    if bytes(b[i + 46:i + 46 + n]) == name: struct.pack_into("<I", b, i + 24, 100 * 1024 * 1024)',
      '    i = b.find(b"PK\\x01\\x02", i + 4)',
      'open(sys.argv[2], "wb").write(b)',
    ].join('\n'), clear.path, big]);
    const bigOut = join(desk, 'extrait-gros');
    const rb = await failure(callB('backup.verifyProjectDossier', { path: big, output: 'directory', destination: bigOut }));
    expect(rb.message).toMatch(/trop volumineuses/);
    expect(existsSync(bigOut)).toBe(false);

    // Copie déchiffrée en .zip d'un dossier qui porte une entrée hors structure : refus dit, rien d'écrit.
    const hostile = join(desk, 'hostile-clair.zip');
    execFileSync('python3', ['-I', '-c', 'import sys,shutil,zipfile;shutil.copy(sys.argv[1],sys.argv[2]);z=zipfile.ZipFile(sys.argv[2],"a");z.writestr("../evade.txt","x");z.close()', clear.path, hostile]);
    const hostileEnc = join(desk, 'hostile.posdossier');
    writeFileSync(hostileEnc, encryptPayload('dossier', PASSWORD, readFileSync(hostile)));
    const hz = join(desk, 'hostile-copie.zip');
    expect((await failure(callB('backup.verifyProjectDossier', { path: hostileEnc, password: PASSWORD, output: 'zip', destination: hz }))).message).toMatch(/hors de sa structure/);
    expect(existsSync(hz)).toBe(false);
    // Destination .zip égale au fichier lu (dossier chiffré nommé .zip) : refus.
    const renamed = join(desk, 'renomme.zip');
    writeFileSync(renamed, readFileSync(enc.path));
    expect((await failure(callB('backup.verifyProjectDossier', { path: renamed, password: PASSWORD, output: 'zip', destination: renamed, overwrite: true }))).message).toMatch(/ne peut pas remplacer l’archive lue/);
    expect(readFileSync(renamed).equals(readFileSync(enc.path))).toBe(true);

    // Messages justes : chemin relatif d'un dossier ; dossier parent qui est un lien.
    expect((await failure(callB('backup.verifyProjectDossier', { path: clear.path, output: 'directory', destination: 'relatif' }))).message).toMatch(/chemin complet du dossier/);
    const real = join(desk, 'vrai');
    mkdirSync(real);
    symlinkSync(real, join(desk, 'parent-lien'));
    expect((await failure(callB('backup.verifyProjectDossier', { path: clear.path, output: 'directory', destination: join(desk, 'parent-lien', 'x') }))).message).toMatch(/est un lien/);
    expect(readdirSync(real)).toEqual([]);
    // Paramètres : forme sans emplacement refusée.
    expect((await failure(callB('backup.verifyProjectDossier', { path: clear.path, output: 'directory' }))).code).toBe('VALIDATION');
  }, 180_000);

  it('relance 2 (R1) : entrées de dossier hostiles (../evade/, /abs/, C:/x/) : copie .zip refusée, jamais créées à l’extraction', async () => {
    const { clear, callB, desk } = await twoStations();
    for (const bad of ['../evade/', '/abs/', 'C:/x/']) {
      const plain = join(desk, 'dir-hostile.zip');
      execFileSync('python3', ['-I', '-c', 'import sys,shutil,zipfile;shutil.copy(sys.argv[1],sys.argv[2]);z=zipfile.ZipFile(sys.argv[2],"a");z.writestr(zipfile.ZipInfo(sys.argv[3]),"");z.close()', clear.path, plain, bad]);
      const names = execFileSync('python3', ['-X', 'utf8', '-I', '-c', 'import sys,zipfile;print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', plain], { encoding: 'utf8', env: PY_ENV });
      expect(names.split(/\r?\n/), bad).toContain(bad);
      const encPath = join(desk, 'dir-hostile.posdossier');
      writeFileSync(encPath, encryptPayload('dossier', PASSWORD, readFileSync(plain)));
      const copy = join(desk, 'dir-hostile-copie.zip');
      expect((await failure(callB('backup.verifyProjectDossier', { path: encPath, password: PASSWORD, output: 'zip', destination: copy }))).message, bad).toMatch(/hors de sa structure/);
      expect(existsSync(copy)).toBe(false);
      const out = join(desk, 'extrait-dir-hostile');
      const r = await callB('backup.verifyProjectDossier', { path: encPath, password: PASSWORD, output: 'directory', destination: out });
      expect(r.counts.unexpected, bad).toBe(1);
      expect(readdirSync(out).sort()).toEqual(['LISEZMOI.txt', 'cartes', 'documents', 'dossier.json', 'index.html', 'journal.csv']);
      expect(existsSync(join(desk, 'evade'))).toBe(false);
      for (const f of [plain, encPath]) rmSync(f);
      rmSync(out, { recursive: true });
    }
    expect(existsSync('/abs')).toBe(false);
  }, 180_000);

  it('relance 2 (R2) : total déclaré au-delà de la borne, place libre insuffisante : refus avant toute écriture, rien laissé', async (context) => {
    const { clear, callB, desk } = await twoStations();
    /**
     * Répertoire central forgé : `index.html` se déclare de `size` octets (champ ZIP64), sans changer ses données. Le contrôle des
     * tailles a lieu avant toute lecture : l'archive n'est jamais lue au-delà.
     */
    const forge = (size: number, to: string) =>
      execFileSync('python3', ['-I', '-c', [
        'import sys, struct',
        'b = bytearray(open(sys.argv[1], "rb").read()); size = int(sys.argv[3])',
        'e = b.rfind(b"PK\\x05\\x06"); cd = struct.unpack_from("<I", b, e + 16)[0]; i = cd',
        'while b[i:i + 4] == b"PK\\x01\\x02":',
        '    n, x, c = struct.unpack_from("<HHH", b, i + 28)',
        '    if bytes(b[i + 46:i + 46 + n]) == b"index.html":',
        '        struct.pack_into("<I", b, i + 24, 0xFFFFFFFF); struct.pack_into("<H", b, i + 30, x + 12)',
        '        b[i + 46 + n + x:i + 46 + n + x] = struct.pack("<HHQ", 1, 8, size)',
        '        e += 12; struct.pack_into("<I", b, e + 12, struct.unpack_from("<I", b, e + 12)[0] + 12); break',
        '    i += 46 + n + x + c',
        'open(sys.argv[2], "wb").write(b)',
      ].join('\n'), clear.path, to, String(size)]);
    const huge = join(desk, 'demesure.zip');
    forge(300 * 1024 ** 3, huge);
    const out = join(desk, 'extrait-demesure');
    expect((await failure(callB('backup.verifyProjectDossier', { path: huge, output: 'directory', destination: out }))).message).toMatch(/au-delà de la taille maximale admise/);
    // Sans copie aussi : la borne vaut pour la lecture.
    expect((await failure(callB('backup.verifyProjectDossier', { path: huge }))).message).toMatch(/au-delà de la taille maximale admise/);
    // Juste au-delà de la place libre réelle du disque d'essai (sous la borne) : refus de la copie ; le contrôle seul passe.
    const free = Number(statfsSync(desk).bavail) * Number(statfsSync(desk).bsize);
    // D-373 (poste de rémis, 318 Go libres) : au-delà de la borne de taille (256 Go), c'est elle qui refuse ; le cas de la
    // place insuffisante ne peut être posé que sur un disque qui a moins de place libre que la borne.
    if (free + 1024 ** 3 > BACKUP_MAX_TOTAL_BYTES) context.skip('place libre du disque d’essai au-delà de la borne de 256 Go : cas « Espace disque insuffisant » non posable ici (borne vérifiée ci-dessus)');
    const tight = join(desk, 'trop-grand.zip');
    forge(free + 1024 ** 3, tight);
    expect((await failure(callB('backup.verifyProjectDossier', { path: tight, output: 'directory', destination: out }))).message).toMatch(/Espace disque insuffisant/);
    expect(existsSync(out)).toBe(false);
    expect(readdirSync(desk).sort()).toEqual(['demesure.zip', 'trop-grand.zip']);
  }, 180_000);

  it('annulation pendant l’extraction : rien à la destination, aucun temporaire', async () => {
    env = testEnv();
    const a = await poste(env, 'Claire');
    const callA = a.app.call.bind(a.app) as Call;
    const project = await callA('projects.create', { name: 'Intranet', methodKey: 'exemple.demenagement' });
    const src = join(env.root, 'src');
    mkdirSync(src, { recursive: true });
    for (const n of [1, 2, 3]) {
      const f = join(src, `gros-${n}.txt`);
      writeFileSync(f, Buffer.alloc(3 * 1024 * 1024, `bloc ${n} `));
      await callA('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: f, title: `Gros document ${n}` });
    }
    const enc = await callA('backup.exportProjectDossier', { projectId: project.id, destination: join(env.root, 'intranet.posdossier'), password: PASSWORD });
    const b = env.makeApp({ settingsDir: join(env.root, 'reglages-Marie'), defaultWorkspacesDir: join(env.root, 'espaces-B'), defaultUserName: 'Marie', secrets: new MemorySecretStore() });
    const callB = b.call.bind(b) as Call;
    const desk = join(env.root, 'bureau-B');
    mkdirSync(desk, { recursive: true });
    const running = callB('backup.verifyProjectDossier', { path: enc.path, password: PASSWORD, output: 'directory', destination: join(desk, 'extrait') }).then(
      () => null,
      (e: { code: string }) => e,
    );
    for (let i = 0; i < 5000; i++) {
      const p = await callB('backup.progress');
      if (p?.phase === DOSSIER_CHECK_PHASES.pieces && p.doneBytes > 0) break;
      await new Promise((r) => setImmediate(r));
    }
    expect((await callB('backup.cancel')).cancelled).toBe(true);
    expect(await running).toMatchObject({ code: 'CANCELLED' });
    expect(readdirSync(desk)).toEqual([]);
  }, 180_000);
});
