// Liste des fichiers posés par l'installateur Windows (audit du 30/12/2026, D-1300, D-1301) : crochet `artifactBuildStarted`
// d'electron-builder, lancé une fois l'application prête (ressources, fusibles et signature faits) et avant makensis.
// L'installateur s'en sert pour contrôler sa copie ; son désinstallateur n'efface que ce qu'elle nomme (build/installateur/commun.nsh).
// Sans elle, makensis s'arrête : aucun installateur ne peut être construit avec une liste d'une autre construction ou absente.
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LIST_DIR = 'build/installateur-genere';
const APP_EXE = 'Project OS.exe';
const MODEL = 'resources\\engine\\models\\';

/** Fichiers écrits par le script d'installation lui-même, hors du paquet : leur taille n'est pas contrôlée. */
const WRITTEN_BY_INSTALLER = ['Uninstall Project OS.exe', 'uninstallerIcon.ico'];
/** Une ligne et le chemin complet doivent tenir dans une chaîne de NSIS (1 024 caractères) ; un nom livré n'en approche pas. */
const MAX_PATH = 400;
/** Lettres simples seulement : la liste est relue par `FileRead`, dans la page de code du poste. Les signes que NSIS ou Windows refusent sont écartés. */
const PLAIN_NAME = /^[ !#%&'()+,\-.0-9;=@A-Z[\]^_`a-z{}~\\]+$/;

/** Noms que l'installateur reconnaît à la racine du programme (POS_ROOT_1 à 3, build/installateur/pose.nsh). */
function rootNames() {
  const script = readFileSync(fileURLToPath(new URL('../build/installateur/pose.nsh', import.meta.url)), 'utf8');
  const names = [...script.matchAll(/^!define POS_ROOT_\d "\|(.*)\|"$/gm)].flatMap((m) => m[1].split('|'));
  return new Set([...names.filter((n) => !n.startsWith('${')), APP_EXE, ...WRITTEN_BY_INSTALLER].map((n) => n.toLowerCase()));
}

/** Lignes de la liste pour l'application prête dans `dir` : fichiers, puis chaque dossier après ce qu'il contient. */
export function installedList(dir) {
  const files = [];
  const folders = [];
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      const windows = path.replaceAll('/', '\\');
      if (windows.length > MAX_PATH || !PLAIN_NAME.test(windows)) throw new Error(`Nom de fichier impossible dans l'installateur : ${path}`);
      if (e.isDirectory()) {
        walk(path);
        folders.push(windows);
      } else if (e.isFile()) files.push({ path: windows, size: statSync(join(dir, path)).size });
      else throw new Error(`Ni fichier ni dossier dans le paquet : ${path}`);
    }
  };
  walk('');
  if (!files.some((f) => f.path === APP_EXE)) throw new Error(`${APP_EXE} absent de ${dir} : liste de l'installateur non écrite.`);
  // Une montée d'Electron peut poser un nom nouveau : sans lui, la version suivante prendrait ce fichier pour celui de la personne.
  const known = rootNames();
  const unknown = readdirSync(dir).filter((n) => !known.has(n.toLowerCase()));
  if (unknown.length) throw new Error(`Nom nouveau à la racine du programme, à ajouter à POS_ROOT (build/installateur/pose.nsh) : ${unknown.join(', ')}`);
  const line = (type, size, path) => `${type}${String(size).padStart(12)}${path}\r\n`;
  return {
    text: [...files.map((f) => line('F', f.size, f.path)), ...WRITTEN_BY_INSTALLER.map((p) => line('F', '', p)), ...folders.map((p) => line('D', '', p))].join(''),
    complete: files.some((f) => f.path.startsWith(MODEL)),
    longest: Math.max(...files.map((f) => f.path.length), ...WRITTEN_BY_INSTALLER.map((p) => p.length)),
  };
}

/** Écrit la liste et son en-tête pour makensis. */
export function writeInstalledList(dir, out = LIST_DIR) {
  rmSync(out, { recursive: true, force: true });
  const { text, complete, longest } = installedList(dir);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'fichiers.txt'), text, 'latin1');
  writeFileSync(join(out, 'liste.nsh'), `; Écrit par scripts/liste-installateur.mjs, jamais à la main.\n!define POS_LISTE_ECRITE\n!define POS_PLUS_LONG ${longest} ; caractères du plus long chemin sous le dossier du programme\n${complete ? '!define POS_COMPLET ; édition complète : modèle de transcription livré\n' : ''}`);
}

/** Crochet d'electron-builder. L'application prête est à côté de l'installateur, ou nommée par POS_APP_PRETE (`--prepackaged`). */
export default function artifactBuildStarted({ file }) {
  if (!file.toLowerCase().endsWith('.exe')) return;
  writeInstalledList(resolve(process.env.POS_APP_PRETE || join(dirname(file), 'win-unpacked')));
}
