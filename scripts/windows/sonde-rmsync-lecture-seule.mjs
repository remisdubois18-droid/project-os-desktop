// Sonde de recette (Windows) : le `rmSync` du Node qui l'exécute retire-t-il un dossier contenant un fichier à l'attribut
// lecture seule (0o400) ? Lancée sous `node` puis sous le Node d'Electron (ELECTRON_RUN_AS_NODE=1) par
// .github/workflows/recette-windows.yml. Sortie : codes fermés seulement (moteur, issue de rmSync, issue d'un retrait par
// unlinkSync/rmdirSync), jamais de chemin ni de valeur d'environnement. Ne change rien au produit.
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const engine = process.versions.electron ? `electron-${process.versions.electron}` : `node-${process.versions.node}`;
const prepare = () => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-sonde-rmsync-'));
  mkdirSync(join(dir, 'sous'));
  writeFileSync(join(dir, 'sous', 'contenu.bin'), 'x', { mode: 0o400 });
  writeFileSync(join(dir, 'version.txt'), 'y');
  chmodSync(join(dir, 'version.txt'), 0o444);
  return dir;
};
const removeTree = (path) => {
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) removeTree(child);
    else unlinkSync(child);
  }
  rmdirSync(path);
};
const code = (e) => (e && typeof e.code === 'string' && /^[A-Z_]{2,20}$/.test(e.code) ? e.code : 'UNKNOWN');

const first = prepare();
let rm = 'ok';
try { rmSync(first, { recursive: true, force: true }); } catch (e) { rm = code(e); }
const partial = rm !== 'ok' && existsSync(first);
let fallback = 'ok';
try { if (existsSync(first)) removeTree(first); } catch (e) { fallback = code(e); }
const second = prepare();
let tree = 'ok';
try { removeTree(second); } catch (e) { tree = code(e); }
console.log(`[sonde-rmsync] moteur=${engine} plateforme=${process.platform} rmSync=${rm} resteApresRmSync=${partial} retraitLibuv=${tree} repriseLibuv=${fallback}`);
