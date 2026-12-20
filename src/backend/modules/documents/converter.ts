/**
 * Convertisseur facultatif du poste (mission 4 de L, FMT-4 et FMT-5 ; conception ADR-L3-2 de la fiche L) : LibreOffice
 * **déjà installé**, jamais obligatoire, jamais téléchargé ni redistribué (programme séparé : aucune obligation de
 * licence sur le code du produit). Sans convertisseur, les conversions restent « à faire » et le disent.
 *
 * - Détection : variable `PROJECT_OS_CONVERTER` (chemin de `soffice`, ou `none` pour n'en utiliser aucun ; choix
 *   réversible, à revoir : un réglage à l'écran pourra la remplacer ; ignorée dans l'application installée,
 *   SEC-A-2), sinon `soffice` du `PATH` (développement seulement, dossiers absolus : SEC-N12), sinon les chemins
 *   usuels de Windows, macOS et Linux. Version relevée par `--version`. Une **conversion témoin** par famille (texte,
 *   classeur, présentation, fichiers ODF à plat générés ici) dit ce que le convertisseur sait réellement faire : un
 *   LibreOffice installé sans Writer, Calc ou Impress est « incomplet », jamais « disponible ».
 * - Exécution isolée : copie de l'entrée dans un dossier temporaire (jamais l'original), profil jetable
 *   (`-env:UserInstallation`), macros désactivées et mise à jour des liens refusée dans ce profil, `--headless
 *   --norestore --nolockcheck`, délai borné (120 s, processus arrêté au-delà), taille de sortie bornée
 *   (`CONVERTER_OUTPUT_MAX_BYTES`, capacité du convertisseur, jamais celle d'un document : D-SD-5) ; le dossier
 *   temporaire est retiré avant de rendre la main (contrat commun de `util/files.ts`, jamais `rmSync`) ; s'il ne
 *   peut pas l'être, l'erreur en porte l'avertissement, ou le journal du poste la trace. Le résultat n'est jamais cru : l'appelant le contrôle (en-tête PDF, ou relecture par l'adaptateur du
 *   format produit, comme un fichier importé).
 */
import { spawn } from 'node:child_process';
import { runExternal, type ExternalProcessPort } from '../../util/external-process';
export { batchCommandLine, spawnPlan, type SpawnPlan } from '../../util/external-process';
import { accessSync, chmodSync, constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, extname, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ConverterFamily, ConverterStatus } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { appIsPackaged } from '../../app/packaged';
import { removeWorkDirectory, runInWorkDirectory } from '../../util/files';
import { isOfficeConverter, locateOffice, officeArgs, officeBaseEnv, officeConvertEnv, officeSaveFormat, officeShell, officeStatusFrom, protectedPresentation } from './office-converter';
import { openCfb } from '../../../core/documents/cfb';
import { activeContentOf, reachesOutside, unverifiable } from './origin-mark';

/** Variable d'environnement qui désigne le convertisseur (`none` : aucun) ; ignorée dans l'application installée (SEC-A-2). */
export const CONVERTER_ENV = 'PROJECT_OS_CONVERTER';

/**
 * Capacité du convertisseur : taille du fichier qu'il produit (50 Mio). C'est la borne d'un **outil** (D-SD-5 du
 * propriétaire : aucune limite de taille d'un document en usage individuel) : un aperçu ou un texte qu'elle empêche est
 * dit indisponible, le document n'est jamais refusé pour elle.
 */
export const CONVERTER_OUTPUT_MAX_BYTES = 50 * 1024 * 1024;

/**
 * Bornes de l'exécution : modifiables par un essai seulement (délai court pour prouver l'arrêt) ; le produit ne les
 * change jamais.
 */
export const converterLimits = { timeoutMs: 120_000, maxBytes: CONVERTER_OUTPUT_MAX_BYTES };

const FAMILIES: readonly ConverterFamily[] = ['text', 'spreadsheet', 'presentation', 'drawing'];

const FAMILY_LABELS: Record<ConverterFamily, string> = { text: 'textes', spreadsheet: 'classeurs', presentation: 'présentations', drawing: 'dessins, diagrammes et publications' };

/**
 * LibreOffice installé par l'installateur de Project OS pour le compte (D-341, `build/installer.nsh`) : extraction du MSI
 * officiel dans `%LOCALAPPDATA%\\Programs\\Project OS LibreOffice`, programme dans son dossier `program` (D-373 : l'extraction
 * ne crée pas de sous-dossier `LibreOffice`). Retenu avant un LibreOffice installé à part ou trouvé dans le PATH.
 */
export function bundledLibreOffice(env: NodeJS.ProcessEnv = process.env): string | null {
  return env['LOCALAPPDATA'] ? join(env['LOCALAPPDATA'], 'Programs', 'Project OS LibreOffice', 'program', 'soffice.exe') : null;
}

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
    // `office` : Word, Excel et PowerPoint du poste même si LibreOffice est installé ; `office:<programme>` : lanceur
    // désigné à la place de Windows PowerShell (essais). Sources seulement, comme le reste de la variable (D-341).
    if (env.toLowerCase() === 'office') return { path: locateOffice(converterProcess.platform, converterProcess.env), disabled: false, configured: true };
    if (isOfficeConverter(env)) return { path: executable(officeShell(env)) ? env : null, disabled: false, configured: true };
    return { path: executable(env) ? env : null, disabled: false, configured: true };
  }
  const libreOffice = locateLibreOffice();
  if (libreOffice) return { path: libreOffice, disabled: false, configured: false };
  // D-341 : sans LibreOffice, Word, Excel et PowerPoint du poste (Windows), pilotés par automation (office-converter.ts).
  return { path: locateOffice(converterProcess.platform, converterProcess.env), disabled: false, configured: false };
}

/** LibreOffice seul, jamais Office : celui de Project OS, puis un LibreOffice installé à part (ou du PATH en développement). */
export function locateLibreOffice(): string | null {
  // LibreOffice installé avec Project OS (D-341) : version connue, retenue avant tout autre.
  const bundled = converterProcess.platform === 'win32' ? bundledLibreOffice(converterProcess.env) : null;
  if (bundled && executable(bundled)) return bundled;
  // SEC-N12 : application installée, LibreOffice n'est pris qu'aux emplacements d'installation connus, jamais dans un
  // dossier du PATH (qu'un programme du compte pourrait garnir d'un faux « soffice ») ; en développement, le PATH passe
  // d'abord, mais seuls ses dossiers absolus comptent (jamais le dossier courant ni un chemin relatif).
  if (!appIsPackaged()) {
    const names = process.platform === 'win32' ? ['soffice.exe', 'soffice.com'] : ['soffice', 'libreoffice'];
    for (const dir of (process.env['PATH'] ?? '').split(delimiter).filter((d) => d && isAbsolute(d))) {
      for (const n of names) if (executable(join(dir, n))) return join(dir, n);
    }
  }
  for (const p of usualPaths()) if (executable(p)) return p;
  return null;
}

/** Port injectable conservé pour les essais historiques du convertisseur. */
export const converterProcess: ExternalProcessPort = { platform: process.platform, env: process.env, spawn };

/** Diagnostic LibreOffice borné ; comportement historique de troncature conservé. */
function run(exe: string, args: string[], timeoutMs: number) {
  return runExternal({ executable: exe, args, timeoutMs, maxStdoutBytes: 64_000, maxStderrBytes: 64_000, stopOnOutputLimit: false }, converterProcess);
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
 * Dossiers de travail d'une conversion (profil jetable, entrée, sortie), dans le dossier temporaire du système. Retirés
 * par le contrat commun (`removeWorkDirectory`, `runInWorkDirectory` de `util/files.ts`), jamais par `rmSync` ni en
 * silence (audit du 2026-10-16, M3 : l'échec du retrait était avalé, le dossier restait sans trace avec une copie du
 * document, à chaque export ou aperçu) :
 * - lu dans les sources, non exécuté sous Windows : le `rmSync` du processus principal (Node d'Electron, lié à libc++)
 *   refuse un fichier à l'attribut lecture seule ; hypothèse (documentation Win32, non exécutée) : la copie d'entrée
 *   d'une version (0o444) par `copyFileSync` (`CopyFileW`) en reprenait l'attribut ;
 * - un fichier encore tenu par un processus arrêté (convertisseur au délai, antivirus) est un refus passager, repris
 *   (reprises bornées du contrat) ; s'il dure : avertissement dans l'erreur, ou trace au journal du poste ; il ne masque
 *   jamais le message de la conversion (délai, résultat refusé).
 */
const WORK_PREFIX = 'project-os-conversion-';

/** Avertissement d'un dossier resté après une conversion : il contient une copie du document ; chemin exact à supprimer. */
const conversionLeftover = (directory: string): string =>
  `Le dossier de travail temporaire de la conversion n’a pas pu être supprimé : il contient une copie du document et le profil jetable de LibreOffice, supprimez-le (${directory}).`;

/** Disposition du dossier de travail, créée dans le dossier déjà créé (retirée avec lui si elle échoue). */
function workLayout(root: string): { profile: string; input: string; output: string } {
  const profile = join(root, 'profil');
  mkdirSync(join(profile, 'user'), { recursive: true });
  writeFileSync(join(profile, 'user', 'registrymodifications.xcu'), PROFILE_XCU);
  const input = join(root, 'entree');
  const output = join(root, 'sortie');
  mkdirSync(input);
  mkdirSync(output);
  return { profile, input, output };
}

/**
 * Copie d'entrée rendue privée et inscriptible (0o600) : `copyFileSync` reporte la protection de la source, version de
 * l'espace (0o444) ou fichier de la personne protégé en écriture.
 * - Vérifié sous Linux (exécuté, `documents-readonly-real.test.ts`) : le mode 0o444 de la source était repris.
 * - Hypothèse forte, non exécutée sous Windows : `CopyFileW` copie l'attribut lecture seule (documentation Win32), et
 *   un `chmod` avec le droit d'écriture le retire (libuv, lu dans les sources).
 * Précaution sans effet sur les garanties : le retrait du dossier n'en dépend pas (le contrat passe outre la
 * protection) ; elle évite qu'un dossier resté résiste à sa suppression à la main. Impossible : copie laissée telle.
 */
function makeInputWritable(input: string): void {
  try {
    chmodSync(input, 0o600);
  } catch {
    /* le retrait par le contrat commun ne dépend pas de cette précaution */
  }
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
      key += `|${statSync(isOfficeConverter(found.path) ? officeShell(found.path) : found.path).mtimeMs}`;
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
    status = isOfficeConverter(found.path) ? await probeOffice(found.path) : await probe(found.path);
  }
  // Office injoignable (PowerShell bloqué, délai) : pas mémorisé, la détection est refaite au prochain appel.
  if (!(found.path && isOfficeConverter(found.path) && status.state === 'absent')) cache = { key, status };
  return status;
}

/** Office (D-341) : applications cherchées dans le registre, sans en lancer aucune (`office-converter.ts`). */
async function probeOffice(path: string): Promise<ConverterStatus> {
  const r = await runExternal({ executable: officeShell(path), args: officeArgs(), env: { ...officeBaseEnv(converterProcess.env), POS_OFFICE_MODE: 'detect' }, timeoutMs: 30_000, maxStdoutBytes: 16_384, maxStderrBytes: 65_536 }, converterProcess);
  return officeStatusFrom(path, r.code === 0 && !r.timedOut ? r.stdout : '');
}

/**
 * Programme qui dit la version. Sous Windows, `soffice.exe` est un programme à fenêtres : `--version` n'y écrit rien et
 * ne rend pas la main, la lecture s'arrêtait au délai de 30 s à chaque première détection (mesuré au run 50257576979 :
 * 33 s avant le premier aperçu d'un .docx, puis 2 s par conversion ; recette Windows du 18/12/2026 : 30 à 90 s). La
 * console `soffice.com`, installée à côté, l'écrit aussitôt ; sans elle, la version n'est pas lue (rien n'attend).
 */
export function versionProgram(exe: string, platform: NodeJS.Platform = converterProcess.platform): string | null {
  if (platform !== 'win32' || !/\.exe$/i.test(exe)) return exe;
  const consoleProgram = exe.replace(/\.exe$/i, '.com');
  return existsSync(consoleProgram) ? consoleProgram : null;
}

/** Délai de lecture de la version (la console rend la main en moins d'une seconde). */
const VERSION_TIMEOUT_MS = 10_000;

async function probe(exe: string): Promise<ConverterStatus> {
  const program = versionProgram(exe);
  const version = program ? await run(program, ['--version'], VERSION_TIMEOUT_MS) : { stdout: '' };
  const line = version.stdout.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const m = /^(\S+(?: \S+)*?) (\d+(?:\.\d+)+)/.exec(line.trim());
  const name = m ? m[1]! : 'LibreOffice';
  const ver = m ? m[2]! : null;
  const root = mkdtempSync(join(tmpdir(), WORK_PREFIX));
  const families: Record<ConverterFamily, boolean> = { text: false, spreadsheet: false, presentation: false, drawing: false };
  let failure = '';
  try {
    const w = workLayout(root);
    for (const f of FAMILIES) writeFileSync(join(w.input, PROBES[f].name), PROBES[f].xml);
    const r = await run(exe, conversionArgs(w.profile, 'pdf', w.output, FAMILIES.map((f) => join(w.input, PROBES[f].name))), converterLimits.timeoutMs);
    if (r.timedOut) failure = 'conversion témoin arrêtée au délai';
    for (const f of FAMILIES) families[f] = isPdf(join(w.output, PROBES[f].name.replace(/\.[^.]+$/, '.pdf')));
    if (!failure && !FAMILIES.some((f) => families[f])) failure = (r.stderr || r.stdout).trim().split(/\r?\n/).pop() ?? '';
  } finally {
    // Ne lève jamais : l'état établi (ou l'erreur de la conversion témoin) prime. Aucune donnée de l'espace dans ce
    // dossier : l'état mémorisé reste sans avertissement, le dossier resté est tracé au journal du poste.
    const removal = await removeWorkDirectory(root);
    if (!removal.removed) {
      console.warn(`[documents:nettoyage] Conversion témoin : le dossier de travail temporaire n’a pas pu être supprimé (fichiers témoins et profil jetable de LibreOffice, aucune donnée de l’espace ; ${removal.code}) : supprimez-le (${root}).`);
    }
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
  // Office sans l'application de cette famille (ou dessin) : la conduite est d'installer LibreOffice (« absent »), jamais
  // « module de LibreOffice manquant ».
  const state = s.path && isOfficeConverter(s.path) ? 'absent' : s.state;
  throw new PosError('UNSUPPORTED', `${what} : à faire sur ce poste, faute de convertisseur pour les ${FAMILY_LABELS[family]}. ${s.detail}`, { converter: state, family });
}

/**
 * Convertit une **copie** de `source` au format `target` (`pdf`, `docx`, `xlsx`, `pptx`…) et rend le contenu produit.
 * Rien n'est écrit hors du dossier temporaire, retiré avant de rendre la main (`runInWorkDirectory`). Retrait
 * impossible : le contenu produit est rendu et le dossier resté tracé au journal du poste (les résultats de l'export et
 * de l'aperçu PDF n'ont pas de champ d'avertissement) ; un refus d'origine garde son code et ses détails, suivi de
 * l'avertissement.
 */
export async function convertFile(exe: string, source: string, target: string, what: string, opts: ConversionOrigin = {}): Promise<Buffer> {
  if (isOfficeConverter(exe)) {
    if (opts.received) return convertReceivedWithoutOffice(source, target, what);
    return convertWithOffice(exe, source, target, what);
  }
  const { value, leftover } = await runInWorkDirectory(
    mkdtempSync(join(tmpdir(), WORK_PREFIX)),
    async (root) => {
      const w = workLayout(root);
      const ext = extname(source).toLowerCase();
      const input = join(w.input, `source${ext}`);
      copyFileSync(source, input);
      makeInputWritable(input);
      const r = await run(exe, conversionArgs(w.profile, target, w.output, [input]), converterLimits.timeoutMs);
      if (r.timedOut) throw new PosError('INTERNAL', `${what} : la conversion n’a pas abouti dans le délai de ${Math.round(converterLimits.timeoutMs / 1000)} s ; elle a été arrêtée.`);
      const expected = join(w.output, `source.${target.split(':')[0]}`);
      if (!existsSync(expected)) {
        const produced = readdirSync(w.output).map((x) => basename(x));
        const tail = (r.stderr || r.stdout).trim().split(/\r?\n/).pop() ?? '';
        throw new PosError('VALIDATION', `${what} : le convertisseur n’a produit aucun fichier${tail ? ` (${tail})` : ''}.`, { exitCode: r.code, produced });
      }
      const size = statSync(expected).size;
      if (size > converterLimits.maxBytes) throw new PosError('VALIDATION', `${what} : le fichier converti dépasse la taille maximale de ${Math.round(converterLimits.maxBytes / 1024 / 1024)} Mo ; il n’a pas été gardé.`, { size, toolCapacity: true, maxBytes: converterLimits.maxBytes });
      return readFileSync(expected);
    },
    conversionLeftover,
  );
  if (leftover) console.warn(`[documents:nettoyage] ${what} : ${leftover}`);
  return value;
}

/** Origine du fichier à convertir : `received`, fichier « venu d'Internet » (zone 3 ou 4 relevée, ou pièce reçue). */
export interface ConversionOrigin {
  received?: boolean;
}

/** Recherche de LibreOffice pour un fichier reçu (remplaçable dans les essais, dont le poste a LibreOffice). */
export const receivedConversion = { locateLibreOffice: (): string | null => locateLibreOffice() };

/** Phrase du refus d'Office pour un fichier reçu (FIC-03), sans le nom de l'opération. */
export const RECEIVED_NOT_TO_OFFICE =
  'ce fichier vient de l’extérieur (Internet, courriel) : Project OS ne le confie pas à Word, Excel ou PowerPoint en arrière-plan, qui le liraient sans leur mode protégé. Installez LibreOffice (proposé par l’installateur de Project OS) pour le voir ou le convertir ici';

/**
 * FIC-03 (audit du 18/12/2026, chantier S2 ; suite de SEC-N07, D-377) : Office piloté en arrière-plan lit le fichier hors de
 * son mode protégé (une copie marquée ferait échouer l'automation, D-373). Un fichier reçu ne lui est donc **jamais** confié,
 * quel que soit son contenu (l'ancien format binaire n'est pas inspectable) : LibreOffice s'il est sur le poste (profil
 * jetable, macros et liens coupés), sinon refus `UNSUPPORTED` (`details.received`) ; l'écran montre alors l'aperçu du texte
 * et propose d'ouvrir le fichier dans l'éditeur du poste, qui l'ouvre en mode protégé (marque posée à l'ouverture).
 */
async function convertReceivedWithoutOffice(source: string, target: string, what: string): Promise<Buffer> {
  const libreOffice = receivedConversion.locateLibreOffice();
  if (libreOffice) return convertFile(libreOffice, source, target, what);
  throw new PosError('UNSUPPORTED', `${what} : ${RECEIVED_NOT_TO_OFFICE}.`, { converter: 'absent', family: converterFamilyOf(source), refusedForSafety: true, received: true });
}

/**
 * Conversion par Word, Excel ou PowerPoint du poste (D-341) : même contrat que la conversion LibreOffice (copie privée de
 * l'entrée, dossier de travail retiré avant de rendre la main, délai et taille bornés, résultat contrôlé par l'appelant).
 */
async function convertWithOffice(path: string, source: string, target: string, what: string): Promise<Buffer> {
  const run = officeQueue.then(() => convertWithOfficeNow(path, source, target, what));
  officeQueue = run.catch(() => undefined);
  try {
    return await run;
  } catch (e) {
    // Repli (souhait du propriétaire, recette du 18/12/2026 : PowerPoint refusait une présentation, « HRESULT E_FAIL ») :
    // Office n'a pas su convertir, ou le produit ne lui a pas confié le fichier (contenu actif) ; si LibreOffice est sur le
    // poste, il fait la conversion. Jamais pour une présentation protégée (LibreOffice demanderait le mot de passe), une
    // taille dépassée (même résultat attendu) ni quand la variable de développement impose Office.
    const details = (e instanceof PosError ? e.details : undefined) as { protected?: boolean; toolCapacity?: boolean } | undefined;
    if (details?.protected || details?.toolCapacity) throw e;
    if (!appIsPackaged() && process.env[CONVERTER_ENV]?.trim()) throw e;
    const libreOffice = locateLibreOffice();
    if (!libreOffice) throw e;
    console.warn(`[documents:conversion] ${what} : Microsoft Office n’a pas converti ce fichier (${e instanceof Error ? e.message : String(e)}) ; conversion confiée à LibreOffice (${libreOffice}).`);
    return convertFile(libreOffice, source, target, what);
  }
}

/** Conversions Office une à la fois : PowerPoint n'a qu'une instance, deux conversions s'y gêneraient. */
let officeQueue: Promise<unknown> = Promise.resolve();

async function convertWithOfficeNow(path: string, source: string, target: string, what: string): Promise<Buffer> {
  const family = converterFamilyOf(source);
  const format = family ? officeSaveFormat(family, target) : null;
  if (!family || !format) throw new PosError('UNSUPPORTED', `${what} : Microsoft Office ne sait pas produire ce format sur ce poste ; installez LibreOffice pour cette conversion.`, { converter: 'absent', family });
  const ext = extname(source).toLowerCase();
  if (family === 'presentation') {
    let streams: string[] | null = null;
    try {
      const bytes = readFileSync(source);
      if (bytes.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) streams = openCfb(bytes).children.map((c) => c.name);
    } catch { /* conteneur illisible : PowerPoint en jugera */ }
    if (protectedPresentation(ext, streams)) throw new PosError('VALIDATION', `${what} : cette présentation est protégée par un mot de passe ; Project OS ne l’ouvre pas. Ouvrez-la dans PowerPoint.`, { protected: true });
  }
  // SEC-N07 (D-377) : Office ouvre la copie hors de son mode protégé ; un document qui va chercher un modèle, une image ou
  // une liaison hors du poste à l'ouverture (inspection du contenu actif) ne lui est jamais confié. Format sans inspection
  // (ancien format binaire) : confié, liens de Word non mis à jour (limite écrite).
  const active = activeContentOf(source);
  if (reachesOutside(active)) {
    const cited = active.find((a) => reachesOutside([a]))!;
    const why = unverifiable(cited)
      ? `Project OS n’a pas pu vérifier ce que ce document va chercher à son ouverture (${cited.replace(/ : son contenu actif.*$/, '')})`
      : `ce document va chercher un élément hors du poste à son ouverture : ${cited.replace(/^Ressource externe chargée à l’ouverture \((.*)\)\.$/, '$1').replace(/\.$/, '')}`;
    throw new PosError(
      'UNSUPPORTED',
      `${what} : ${why}. Project OS ne le confie pas à Microsoft Office, qui l’ouvrirait hors de son mode protégé. Installez LibreOffice (proposé par l’installateur de Project OS) : il fait cette conversion sans rien aller chercher.`,
      { converter: 'absent', family, refusedForSafety: true, activeContent: active },
    );
  }
  const { value, leftover } = await runInWorkDirectory(
    mkdtempSync(join(tmpdir(), WORK_PREFIX)),
    async (root) => {
      const inputDir = join(root, 'entree');
      const outputDir = join(root, 'sortie');
      mkdirSync(inputDir);
      mkdirSync(outputDir);
      const input = join(inputDir, `source${ext}`);
      // D-373 : copie par les octets, pas par copyFileSync : sous Windows, CopyFile reprend les flux secondaires, dont la
      // « marque du web » (Zone.Identifier) d'un fichier téléchargé ; PowerPoint ouvre alors la copie en mode protégé et
      // l'automation échoue. Une copie neuve n'a aucune marque.
      writeFileSync(input, readFileSync(source), { mode: 0o600 });
      const expected = join(outputDir, `source.${format.ext}`);
      const pidFile = join(root, 'application.pid');
      const r = await runExternal({ executable: officeShell(path), args: officeArgs(), env: officeConvertEnv(converterProcess.env, input, expected, family, format, pidFile), timeoutMs: converterLimits.timeoutMs, maxStdoutBytes: 16_384, maxStderrBytes: 65_536 }, converterProcess);
      if (r.timedOut) {
        // L'application lancée pour cette conversion (jamais une application qui tournait avant) est arrêtée : sinon
        // elle resterait cachée avec la copie du document ouverte.
        try {
          const pid = Number(readFileSync(pidFile, 'utf8').trim());
          if (Number.isInteger(pid) && pid > 0) process.kill(pid);
        } catch { /* aucun programme relevé, ou déjà arrêté */ }
        throw new PosError('INTERNAL', `${what} : la conversion par Microsoft Office n’a pas abouti dans le délai de ${Math.round(converterLimits.timeoutMs / 1000)} s ; elle a été arrêtée.`);
      }
      if (r.code !== 0 || !existsSync(expected)) {
        let reason = '';
        try {
          const error = (JSON.parse(r.stdout.split(/\r?\n/).find((l) => l.trim().startsWith('{')) ?? '{}') as { error?: unknown }).error;
          if (typeof error === 'string') reason = error.slice(0, 500);
        } catch { /* sortie illisible */ }
        throw new PosError('VALIDATION', `${what} : Microsoft Office n’a produit aucun fichier${reason ? ` (${reason})` : ''}.`, { exitCode: r.code, ...(reason ? { officeReason: reason } : {}) });
      }
      const size = statSync(expected).size;
      if (size > converterLimits.maxBytes) throw new PosError('VALIDATION', `${what} : le fichier converti dépasse la taille maximale de ${Math.round(converterLimits.maxBytes / 1024 / 1024)} Mo ; il n’a pas été gardé.`, { size, toolCapacity: true, maxBytes: converterLimits.maxBytes });
      return readFileSync(expected);
    },
    (directory) => `Le dossier de travail temporaire de la conversion n’a pas pu être supprimé : il contient une copie du document, supprimez-le (${directory}).`,
  );
  if (leftover) console.warn(`[documents:nettoyage] ${what} : ${leftover}`);
  return value;
}
