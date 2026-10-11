/**
 * Convertisseur facultatif du poste (mission 4 de L, FMT-4 et FMT-5 ; conception ADR-L3-2 de la fiche L) : LibreOffice
 * **déjà installé**, jamais obligatoire, jamais téléchargé ni redistribué (programme séparé : aucune obligation de
 * licence sur le code du produit). Sans convertisseur, les conversions restent « à faire » et le disent.
 *
 * - Détection : variable `PROJECT_OS_CONVERTER` (chemin de `soffice`, ou `none` pour n'en utiliser aucun ; choix
 *   réversible, à revoir : un réglage à l'écran pourra la remplacer ; ignorée dans l'application installée,
 *   SEC-A-2), sinon `soffice` du `PATH`, sinon les chemins
 *   usuels de Windows, macOS et Linux. Version relevée par `--version`. Une **conversion témoin** par famille (texte,
 *   classeur, présentation, fichiers ODF à plat générés ici) dit ce que le convertisseur sait réellement faire : un
 *   LibreOffice installé sans Writer, Calc ou Impress est « incomplet », jamais « disponible ».
 * - Exécution isolée : copie de l'entrée dans un dossier temporaire (jamais l'original), profil jetable
 *   (`-env:UserInstallation`), macros désactivées et mise à jour des liens refusée dans ce profil, `--headless
 *   --norestore --nolockcheck`, délai borné (120 s, processus arrêté au-delà), taille de sortie bornée
 *   (`MAX_DOCUMENT_BYTES`) ; le dossier temporaire est toujours supprimé. Le résultat n'est jamais cru : l'appelant le
 *   contrôle (en-tête PDF, ou relecture par l'adaptateur du format produit, comme un fichier importé).
 */
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import { accessSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, extname, join, win32 } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ConverterFamily, ConverterStatus } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { appIsPackaged } from '../../app/packaged';
import { MAX_DOCUMENT_BYTES } from './package';

/** Variable d'environnement qui désigne le convertisseur (`none` : aucun) ; ignorée dans l'application installée (SEC-A-2). */
export const CONVERTER_ENV = 'PROJECT_OS_CONVERTER';

/**
 * Bornes de l'exécution : modifiables par un essai seulement (délai court pour prouver l'arrêt) ; le produit ne les
 * change jamais.
 */
export const converterLimits = { timeoutMs: 120_000, maxBytes: MAX_DOCUMENT_BYTES };

const FAMILIES: readonly ConverterFamily[] = ['text', 'spreadsheet', 'presentation', 'drawing'];

const FAMILY_LABELS: Record<ConverterFamily, string> = { text: 'textes', spreadsheet: 'classeurs', presentation: 'présentations', drawing: 'dessins, diagrammes et publications' };

/** Chemins usuels, dans l'ordre (le premier exécutable trouvé est retenu). */
function usualPaths(): string[] {
  if (process.platform === 'win32') {
    const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], 'C:\\Program Files', 'C:\\Program Files (x86)'].filter((x): x is string => !!x);
    return [...new Set(roots)].map((r) => join(r, 'LibreOffice', 'program', 'soffice.exe'));
  }
  if (process.platform === 'darwin') return ['/Applications/LibreOffice.app/Contents/MacOS/soffice'];
  return ['/usr/bin/soffice', '/usr/local/bin/soffice', '/usr/lib/libreoffice/program/soffice', '/opt/libreoffice/program/soffice', '/snap/bin/libreoffice'];
}

function executable(path: string): boolean {
  try {
    if (!statSync(path).isFile()) return false;
    accessSync(path, process.platform === 'win32' ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/** Chemin du convertisseur retenu, `null` s'il n'y en a aucun ; `disabled` si la variable vaut `none`. */
export function locateConverter(): { path: string | null; disabled: boolean; configured: boolean } {
  const env = appIsPackaged() ? undefined : process.env[CONVERTER_ENV]?.trim();
  if (env) {
    if (env.toLowerCase() === 'none') return { path: null, disabled: true, configured: true };
    return { path: executable(env) ? env : null, disabled: false, configured: true };
  }
  const names = process.platform === 'win32' ? ['soffice.exe', 'soffice.com'] : ['soffice', 'libreoffice'];
  for (const dir of (process.env['PATH'] ?? '').split(delimiter).filter(Boolean)) {
    for (const n of names) if (executable(join(dir, n))) return { path: join(dir, n), disabled: false, configured: false };
  }
  for (const p of usualPaths()) if (executable(p)) return { path: p, disabled: false, configured: false };
  return { path: null, disabled: false, configured: false };
}

interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

/**
 * Programme du système Windows par son chemin absolu (jamais le `PATH`) ; `systemRoot` toujours fourni (aucune valeur
 * par défaut lue dans le processus, MC35-L-1).
 */
function system32(name: string, systemRoot: string | undefined): string {
  return win32.join(systemRoot ?? 'C:\\Windows', 'System32', name);
}

/** Métacaractères de `cmd.exe`, échappés par `^`. */
const CMD_META = /([()\][%!^"`<>&|;, *?])/g;

/**
 * Ligne passée à `cmd.exe /d /s /c` pour un lanceur `.cmd` ou `.bat` (voir `spawnPlan`). Chaque argument est mis entre
 * guillemets selon les règles de Windows (barres obliques inverses doublées devant un guillemet et en fin d'argument ;
 * parcours linéaire, sans expression à retour arrière, MC33-L-5 : les expressions de `cross-spawn` 7.0.6 qui l'évitent
 * comptent mal deux barres ou plus, essai du 2026-10-02), puis tous les métacaractères sont
 * échappés deux fois : une pour `cmd.exe /c`, une pour la reprise des arguments par `%*` dans le lanceur ; aucun
 * argument n'est donc interprété (`%VAR%`, `!VAR!`, `&`, `|`…). Ce double échappement suppose un lanceur **qui reprend
 * `%*`** (comme le faux convertisseur des essais) : un lanceur qui lirait `%1` directement recevrait des `^` littéraux
 * et la conversion échouerait, sans rien interpréter (MC33-L-4). Même méthode que `cross-spawn` (MIT), réécrite ici
 * sans dépendance ; non vérifié sous Windows (recette, section F du prompt).
 */
export function batchCommandLine(file: string, args: readonly string[]): string {
  const windowsQuoted = (a: string) => {
    let out = '"';
    let slashes = 0;
    for (const c of a) {
      if (c === '\\') slashes++;
      else {
        out += c === '"' ? `${'\\'.repeat(2 * slashes + 1)}"` : `${'\\'.repeat(slashes)}${c}`;
        slashes = 0;
      }
    }
    return `${out}${'\\'.repeat(2 * slashes)}"`;
  };
  const quoted = (a: string) => windowsQuoted(a).replace(CMD_META, '^$1').replace(CMD_META, '^$1');
  return `"${[file.replace(CMD_META, '^$1'), ...args.map(quoted)].join(' ')}"`;
}

/** Programme, arguments et options du lancement du convertisseur (fonction pure, MC33-L-1). */
export interface SpawnPlan {
  file: string;
  args: string[];
  options: { windowsHide: true; detached: boolean; windowsVerbatimArguments: boolean };
}

/**
 * Plan de lancement, pour une plateforme et un environnement fournis explicitement (jamais lus ici dans le processus,
 * MC35-L-1 : le résultat ne dépend que des arguments ; en production, `converterProcess` fournit ceux du processus). Cas général : le convertisseur lui-même, sans interpréteur (`detached` hors Windows, pour arrêter
 * tout le groupe de processus au délai).
 *
 * **Lanceur `.cmd` ou `.bat` sous Windows** (LIV-20261002-1400-L ; portée fixée par la coordination, MC33-L-3, R-42) :
 * Node refuse de lancer un tel fichier sans interpréteur (`spawn` : `EINVAL`, correctif CVE-2024-27980) ; il est donc
 * lancé par `%SystemRoot%\System32\cmd.exe /d /s /c "<ligne>"` (chemin absolu, jamais le `PATH`), la ligne étant
 * passée telle quelle (`windowsVerbatimArguments` : sans lui, Node remettrait des guillemets autour de la ligne déjà
 * échappée). Portée : seulement un chemin **désigné explicitement** par `PROJECT_OS_CONVERTER` (la recherche
 * automatique, `locateConverter`, ne retient que `soffice.exe` et `soffice.com`, jamais un `.cmd` ni un `.bat`) ; il
 * sert au faux convertisseur des essais sur l'application installée (`tests/e2e/documents-pdf.spec.ts`). Seuls des
 * chemins du poste atteignent `cmd.exe` (dossier temporaire, profil jetable, sortie, extension), jamais un nom de
 * document : l'entrée est copiée en `source<ext>`. Voir `docs/formats/CONVERTISSEUR.md`.
 */
export function spawnPlan(exe: string, args: readonly string[], platform: NodeJS.Platform, env: NodeJS.ProcessEnv): SpawnPlan {
  if (platform === 'win32' && /\.(?:cmd|bat)$/i.test(exe)) {
    return { file: system32('cmd.exe', env['SystemRoot']), args: ['/d', '/s', '/c', batchCommandLine(exe, args)], options: { windowsHide: true, detached: false, windowsVerbatimArguments: true } };
  }
  return { file: exe, args: [...args], options: { windowsHide: true, detached: platform !== 'win32', windowsVerbatimArguments: false } };
}

/**
 * Lancement du convertisseur : plateforme, environnement et fonction de lancement, lus par `run()` pour le plan
 * (`spawnPlan`) et pour l'arrêt au délai (`taskkill` sous Windows). En production : ceux du processus (`process.env`
 * lui-même), jamais changés ; un essai les remplace pour vérifier ce que `run()` transmet réellement (MC35-L-2,
 * MC36-L-5), puis les rétablit.
 */
export const converterProcess: { platform: NodeJS.Platform; env: NodeJS.ProcessEnv; spawn: typeof spawn } = { platform: process.platform, env: process.env, spawn };

/** Lance le convertisseur ; arrête tout son groupe de processus au-delà du délai. */
function run(exe: string, args: string[], timeoutMs: number): Promise<RunResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let child: ChildProcessByStdio<null, Readable, Readable>;
    try {
      const plan = spawnPlan(exe, args, converterProcess.platform, converterProcess.env);
      child = converterProcess.spawn(plan.file, plan.args, { ...plan.options, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      resolve({ code: null, stdout: '', stderr: e instanceof Error ? e.message : String(e), timedOut: false });
      return;
    }
    // Arrêt de tout l'arbre de processus (`soffice` lance `soffice.bin`) : groupe de processus sous Linux et macOS,
    // `taskkill /T /F` sous Windows (MC10-L-2 ; arrêt sous Windows non vérifié : recette).
    const kill = () => {
      try {
        if (converterProcess.platform === 'win32' && child.pid) {
          // Chemin absolu (jamais le `PATH`) ; un échec du lancement de `taskkill` n'est jamais une exception non
          // rattrapée (MC11-L-1) : repli sur l'arrêt du seul processus lancé.
          converterProcess.spawn(system32('taskkill.exe', converterProcess.env['SystemRoot']), ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => child.kill('SIGKILL'));
        }
        else if (child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch {
        /* déjà terminé */
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, timeoutMs);
    child.stdout.on('data', (d: Buffer) => {
      if (stdout.length < 64_000) stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d: Buffer) => {
      if (stderr.length < 64_000) stderr += d.toString('utf8');
    });
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr: stderr + e.message, timedOut });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
  });
}

/**
 * Profil jetable : macros désactivées (niveau de sécurité le plus haut), liens non mis à jour au chargement (Writer :
 * 0 = jamais, constantes `NEVER` 0, `MANUAL` 1, `AUTOMATIC` 2 de LibreOffice ; Calc : 1 = jamais, `LM_ALWAYS` 0,
 * `LM_NEVER` 1, `LM_ON_DEMAND` 2 ; MC10-L-3), liens d'origine non approuvée bloqués. Valeurs lues dans le schéma de LibreOffice
 * 24.2 (`main.xcd`). Vérifié avec LibreOffice 24.2.7 sous Linux : image liée par HTTP, aucune requête avec ce profil
 * (deux sans lui ; `tests/integration/formats-libreoffice.test.ts`) ; non vérifié sous Windows.
 */
const PROFILE_XCU = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="DisableMacrosExecution" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="BlockUntrustedRefererLinks" oor:op="fuse"><value>true</value></prop></item>
<item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item>
<item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>1</value></prop></item>
</oor:items>
`;

/** Arguments communs d'une conversion (exportés pour les essais). */
export function conversionArgs(profileDir: string, target: string, outDir: string, inputs: string[]): string[] {
  return [
    `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
    '--headless',
    '--invisible',
    '--norestore',
    '--nolockcheck',
    '--nologo',
    '--nodefault',
    '--nofirststartwizard',
    '--convert-to',
    target,
    '--outdir',
    outDir,
    ...inputs,
  ];
}

/**
 * Suppression du dossier de travail : une erreur (fichier encore tenu par un processus arrêté, sous Windows) ne masque
 * jamais le message de la conversion (délai, résultat refusé) ; le dossier reste alors dans le dossier temporaire.
 */
function removeWorkDir(root: string): void {
  try {
    rmSync(root, { recursive: true, force: true });
  } catch {
    /* laissé au nettoyage du dossier temporaire du système */
  }
}

function workDir(): { root: string; profile: string; input: string; output: string } {
  const root = mkdtempSync(join(tmpdir(), 'project-os-conversion-'));
  const profile = join(root, 'profil');
  mkdirSync(join(profile, 'user'), { recursive: true });
  writeFileSync(join(profile, 'user', 'registrymodifications.xcu'), PROFILE_XCU);
  const input = join(root, 'entree');
  const output = join(root, 'sortie');
  mkdirSync(input);
  mkdirSync(output);
  return { root, profile, input, output };
}

const NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.3"';

/** Fichiers témoins (ODF à plat), un par famille. */
const PROBES: Record<ConverterFamily, { name: string; xml: string }> = {
  text: { name: 'temoin-texte.fodt', xml: `<?xml version="1.0" encoding="UTF-8"?><office:document ${NS} office:mimetype="application/vnd.oasis.opendocument.text"><office:body><office:text><text:p>Témoin</text:p></office:text></office:body></office:document>` },
  spreadsheet: {
    name: 'temoin-classeur.fods',
    xml: `<?xml version="1.0" encoding="UTF-8"?><office:document ${NS} office:mimetype="application/vnd.oasis.opendocument.spreadsheet"><office:body><office:spreadsheet><table:table table:name="T"><table:table-row><table:table-cell><text:p>Témoin</text:p></table:table-cell></table:table-row></table:table></office:spreadsheet></office:body></office:document>`,
  },
  presentation: {
    name: 'temoin-presentation.fodp',
    xml: `<?xml version="1.0" encoding="UTF-8"?><office:document ${NS} office:mimetype="application/vnd.oasis.opendocument.presentation"><office:body><office:presentation><draw:page draw:name="P"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="10cm" svg:height="2cm"><draw:text-box><text:p>Témoin</text:p></draw:text-box></draw:frame></draw:page></office:presentation></office:body></office:document>`,
  },
  drawing: {
    name: 'temoin-dessin.fodg',
    xml: `<?xml version="1.0" encoding="UTF-8"?><office:document ${NS} office:mimetype="application/vnd.oasis.opendocument.graphics"><office:body><office:drawing><draw:page draw:name="P"><draw:frame svg:x="1cm" svg:y="1cm" svg:width="10cm" svg:height="2cm"><draw:text-box><text:p>Témoin</text:p></draw:text-box></draw:frame></draw:page></office:drawing></office:body></office:document>`,
  },
};

function isPdf(path: string): boolean {
  try {
    return readFileSync(path).subarray(0, 5).toString('latin1') === '%PDF-';
  } catch {
    return false;
  }
}

let cache: { key: string; status: ConverterStatus } | undefined;

/** Oublie l'état mémorisé (nouvelle détection au prochain appel). */
export function resetConverterCache(): void {
  cache = undefined;
}

/** État du convertisseur du poste : détection, version, conversion témoin par famille (résultat mémorisé). */
export async function converterStatus(refresh = false): Promise<ConverterStatus> {
  const found = locateConverter();
  let key = `${found.disabled}|${found.path ?? ''}`;
  if (found.path) {
    try {
      key += `|${statSync(found.path).mtimeMs}`;
    } catch {
      /* chemin disparu : clé sans date */
    }
  }
  if (!refresh && cache?.key === key) return cache.status;
  const none: Record<ConverterFamily, boolean> = { text: false, spreadsheet: false, presentation: false, drawing: false };
  let status: ConverterStatus;
  if (found.disabled) {
    status = { state: 'absent', name: null, version: null, path: null, families: none, detail: `Aucun convertisseur n’est utilisé (${CONVERTER_ENV}=none) : l’export PDF et l’import des formats binaires anciens sont à faire.` };
  } else if (!found.path) {
    status = {
      state: 'absent',
      name: null,
      version: null,
      path: null,
      families: none,
      detail: found.configured
        ? `Le convertisseur désigné par ${CONVERTER_ENV} est introuvable ou n’est pas exécutable : l’export PDF et l’import des formats binaires anciens sont à faire.`
        : 'Aucun convertisseur n’a été trouvé sur ce poste (LibreOffice, facultatif) : l’export PDF et l’import des formats binaires anciens sont à faire.',
    };
  } else {
    status = await probe(found.path);
  }
  cache = { key, status };
  return status;
}

async function probe(exe: string): Promise<ConverterStatus> {
  const version = await run(exe, ['--version'], 30_000);
  const line = version.stdout.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const m = /^(\S+(?: \S+)*?) (\d+(?:\.\d+)+)/.exec(line.trim());
  const name = m ? m[1]! : 'LibreOffice';
  const ver = m ? m[2]! : null;
  const w = workDir();
  const families: Record<ConverterFamily, boolean> = { text: false, spreadsheet: false, presentation: false, drawing: false };
  let failure = '';
  try {
    for (const f of FAMILIES) writeFileSync(join(w.input, PROBES[f].name), PROBES[f].xml);
    const r = await run(exe, conversionArgs(w.profile, 'pdf', w.output, FAMILIES.map((f) => join(w.input, PROBES[f].name))), converterLimits.timeoutMs);
    if (r.timedOut) failure = 'conversion témoin arrêtée au délai';
    for (const f of FAMILIES) families[f] = isPdf(join(w.output, PROBES[f].name.replace(/\.[^.]+$/, '.pdf')));
    if (!failure && !FAMILIES.some((f) => families[f])) failure = (r.stderr || r.stdout).trim().split(/\r?\n/).pop() ?? '';
  } finally {
    removeWorkDir(w.root);
  }
  const ok = FAMILIES.filter((f) => families[f]);
  const missing = FAMILIES.filter((f) => !families[f]);
  const title = `${name}${ver ? ` ${ver}` : ''}`;
  if (missing.length === 0) {
    return { state: 'available', name, version: ver, path: exe, families, detail: `Convertisseur : ${title} détecté (${exe}) ; conversion témoin réussie pour les textes, les classeurs, les présentations et les dessins.` };
  }
  return {
    state: 'incomplete',
    name,
    version: ver,
    path: exe,
    families,
    detail: `Convertisseur : ${title} trouvé (${exe}), mais la conversion témoin a échoué pour les ${missing.map((f) => FAMILY_LABELS[f]).join(', ')}${ok.length ? ` (réussie pour les ${ok.map((f) => FAMILY_LABELS[f]).join(', ')})` : ''}${failure ? ` : ${failure}` : ''}. Ces conversions sont à faire (composant de LibreOffice probablement absent).`,
  };
}

/** Famille d'un fichier pour le convertisseur, d'après son extension. */
export function converterFamilyOf(fileName: string): ConverterFamily | null {
  const ext = extname(fileName).toLowerCase();
  if (['.docx', '.dotx', '.docm', '.dotm', '.odt', '.ott', '.fodt', '.doc', '.dot', '.rtf'].includes(ext)) return 'text';
  if (['.xlsx', '.xltx', '.xlsm', '.xltm', '.ods', '.ots', '.fods', '.xls', '.xlt', '.xlsb'].includes(ext)) return 'spreadsheet';
  if (['.pptx', '.potx', '.ppsx', '.pptm', '.potm', '.odp', '.otp', '.fodp', '.ppt', '.pot', '.pps'].includes(ext)) return 'presentation';
  // Dessins, diagrammes et publications : module Draw de LibreOffice (mission 4, FMT-6).
  if (['.odg', '.otg', '.fodg', '.vsdx', '.vsd', '.pub'].includes(ext)) return 'drawing';
  return null;
}

/** Refus expliqué quand le convertisseur ne sait pas traiter cette famille ; rend le chemin du convertisseur. */
export async function requireConverter(family: ConverterFamily, what: string): Promise<{ path: string; title: string }> {
  const s = await converterStatus();
  if (s.path && s.families[family]) return { path: s.path, title: `${s.name ?? 'LibreOffice'}${s.version ? ` ${s.version}` : ''}` };
  throw new PosError('UNSUPPORTED', `${what} : à faire sur ce poste, faute de convertisseur pour les ${FAMILY_LABELS[family]}. ${s.detail}`, { converter: s.state, family });
}

/**
 * Convertit une **copie** de `source` au format `target` (`pdf`, `docx`, `xlsx`, `pptx`…) et rend le contenu produit.
 * Rien n'est écrit hors du dossier temporaire, toujours supprimé.
 */
export async function convertFile(exe: string, source: string, target: string, what: string): Promise<Buffer> {
  const w = workDir();
  try {
    const ext = extname(source).toLowerCase();
    const input = join(w.input, `source${ext}`);
    copyFileSync(source, input);
    const r = await run(exe, conversionArgs(w.profile, target, w.output, [input]), converterLimits.timeoutMs);
    if (r.timedOut) throw new PosError('INTERNAL', `${what} : la conversion n’a pas abouti dans le délai de ${Math.round(converterLimits.timeoutMs / 1000)} s ; elle a été arrêtée.`);
    const expected = join(w.output, `source.${target.split(':')[0]}`);
    if (!existsSync(expected)) {
      const produced = readdirSync(w.output).map((x) => basename(x));
      const tail = (r.stderr || r.stdout).trim().split(/\r?\n/).pop() ?? '';
      throw new PosError('VALIDATION', `${what} : le convertisseur n’a produit aucun fichier${tail ? ` (${tail})` : ''}.`, { exitCode: r.code, produced });
    }
    const size = statSync(expected).size;
    if (size > converterLimits.maxBytes) throw new PosError('VALIDATION', `${what} : le fichier converti dépasse la taille maximale de ${Math.round(converterLimits.maxBytes / 1024 / 1024)} Mo ; il n’a pas été gardé.`, { size });
    return readFileSync(expected);
  } finally {
    removeWorkDir(w.root);
  }
}
