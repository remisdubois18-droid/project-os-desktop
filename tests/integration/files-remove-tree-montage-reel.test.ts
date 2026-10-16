/**
 * `removeTreeSync` (util/files.ts) face à un VRAI montage placé dans l'arbre retiré (Linux) : relecture croisée du
 * 2026-10-16, constat « retraits ». Avant correction, le parcours descendait dans le système de fichiers monté et en
 * effaçait les fichiers (puis butait sur le `rmdir` du point de montage, EBUSY).
 *
 * Un tmpfs est monté dans un espace de noms de montage privé (`unshare --mount`, ou `--user --map-root-user` sans droits
 * d'administrateur) : le montage n'existe que pour le processus enfant et disparaît avec lui, rien ne fuit sur le poste.
 * L'enfant exécute le vrai `removeTreeSync` (regroupé par esbuild). Poste sans `unshare`, ou qui refuse l'espace de noms
 * (espaces de noms d'utilisateur restreints, conteneur sans droit de montage) : essai ignoré avec son motif, rien n'est
 * prouvé. Le cas Windows (jonction `\??\Volume{GUID}\`) n'est pas exécuté ici : la décision du parcours est éprouvée par
 * imitation des appareils (tests/unit/files-remove-tree-montage.test.ts).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { removeTreeSync } from '../../src/backend/util/files';

const LINUX = process.platform === 'linux';
const dir = mkdtempSync(join(tmpdir(), 'pos-montage-reel-'));
const script = join(dir, 'essai.cjs');

beforeAll(() => {
  if (!LINUX) return;
  const entry = join(dir, 'entree.ts');
  writeFileSync(
    entry,
    `import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { removeTreeSync } from ${JSON.stringify(resolve('src/backend/util/files.ts'))};
const [tree, mount] = process.argv.slice(2);
// Données du système de fichiers monté, écrites après le montage (visibles seulement dans cet espace de noms).
mkdirSync(join(mount, 'dossier'));
writeFileSync(join(mount, 'dossier', 'temoin.txt'), 'données du volume monté');
writeFileSync(join(mount, 'racine.txt'), 'racine du volume');
const devices = { tree: String(statSync(tree).dev), mount: String(statSync(mount).dev) };
let error = null;
try { removeTreeSync(tree); } catch (e) { error = { code: e.code ?? null, message: String(e.message) }; }
const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null);
console.log(JSON.stringify({ devices, error, witness: read(join(mount, 'dossier', 'temoin.txt')), root: read(join(mount, 'racine.txt')), mountDir: existsSync(mount) }));
`,
  );
  buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error', external: ['electron'] });
});

afterAll(() => removeTreeSync(dir));

/** Montage tmpfs dans un espace de noms privé, puis l'essai ; `null` si le poste refuse le montage (motif en second). */
function inPrivateMount(mount: string, tree: string): [{ devices: { tree: string; mount: string }; error: { code: string | null; message: string } | null; witness: string | null; root: string | null; mountDir: boolean } | null, string] {
  const asRoot = process.getuid?.() === 0;
  const args = [...(asRoot ? [] : ['--user', '--map-root-user']), '--mount', '--propagation', 'private', '--', 'sh', '-c', 'mount -t tmpfs pos-essai "$1" || exit 77; echo MONTAGE_PRET; exec "$2" "$3" "$4" "$1"', 'sh', mount, process.execPath, script, tree];
  const r = spawnSync('unshare', args, { encoding: 'utf8', timeout: 30_000, killSignal: 'SIGKILL' });
  if (r.error) return [null, `unshare indisponible (${(r.error as NodeJS.ErrnoException).code ?? r.error.message})`];
  const lines = (r.stdout ?? '').trim().split('\n');
  if (lines[0] !== 'MONTAGE_PRET') return [null, `montage refusé par le poste (statut ${r.status}) : ${(r.stderr ?? '').trim().slice(0, 300)}`];
  expect(r.status, `essai enfant : ${r.stderr}`).toBe(0);
  return [JSON.parse(lines.at(-1)!), ''];
}

describe.skipIf(!LINUX)('removeTreeSync — vrai système de fichiers monté dans l’arbre (Linux, tmpfs)', () => {
  it('tmpfs monté sous files/ : EXDEV qui nomme le montage, les fichiers du montage restent intacts', (context) => {
    const tree = join(dir, '.espace.realign-ancien');
    const mount = join(tree, 'files', 'volume');
    mkdirSync(mount, { recursive: true });
    writeFileSync(join(tree, 'project.db'), 'base');
    writeFileSync(join(tree, 'files', 'a.txt'), 'a', { mode: 0o400 });
    const [out, reason] = inPrivateMount(mount, tree);
    if (!out) {
      context.skip(`Montage impossible sur ce poste (${reason}) : essai réel non exécuté, rien n’est prouvé`);
      return;
    }
    expect(out.devices.mount, 'le montage est bien un autre appareil').not.toBe(out.devices.tree);
    expect({ witness: out.witness, root: out.root }, 'fichiers du système de fichiers monté conservés').toEqual({ witness: 'données du volume monté', root: 'racine du volume' });
    expect(out.error).toMatchObject({ code: 'EXDEV', message: expect.stringContaining(mount) });
    expect(out.mountDir).toBe(true);
    // Hors de l'espace de noms, le point de montage et ses parents restent (le retrait s'est arrêté sur lui).
    expect(existsSync(mount)).toBe(true);
  });
});
