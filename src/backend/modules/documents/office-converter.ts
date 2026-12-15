/**
 * Convertisseur Microsoft Office du poste (D-341, audit US-040 / INT-02) : sous Windows, quand LibreOffice n'est pas
 * installé, Word, Excel et PowerPoint **déjà installés** produisent l'aperçu fidèle (PDF), les diapositives d'un `.pptx`,
 * l'export dans un format ancien et la conversion à l'import des formats binaires anciens. Rien n'est livré ni téléchargé :
 * le produit pilote les applications par automation (COM), au travers de Windows PowerShell 5.1 (programme du système,
 * pris par son chemin absolu, jamais par le `PATH`).
 *
 * - Détection sans lancer d'application : les identifiants `Word.Application`, `Excel.Application`,
 *   `PowerPoint.Application` sont cherchés dans le registre (`GetTypeFromProgID`), version lue dans `CurVer`.
 * - Conversion : copie privée de l'entrée (jamais l'original, voir `converter.ts`), ouverture en lecture seule, macros
 *   désactivées (`AutomationSecurity` = 3, msoAutomationSecurityForceDisable), alertes coupées, liens Excel non mis à
 *   jour (`UpdateLinks` = 0), mot de passe factice pour qu'un document protégé soit refusé au lieu d'ouvrir une fenêtre ;
 *   délai borné par l'appelant (processus arrêté au-delà). L'application n'est fermée que si elle n'a plus aucun
 *   document ouvert et (PowerPoint, qui n'a qu'une instance) si elle ne tournait pas avant : un document de la personne
 *   ouvert dans Word, Excel ou PowerPoint n'est jamais fermé.
 * - Les chemins et le format passent par des variables d'environnement du seul processus lancé, jamais dans le texte du
 *   script (`-EncodedCommand`, aucune interprétation d'un nom de fichier).
 *
 * Limites écrites, non vérifiées sous Windows à cette révision (aucun poste Windows avec Office dans les sessions) :
 * comportement réel de chaque application, contenu lié d'un document Word ou PowerPoint (images liées) que l'application
 * peut aller chercher, application restée ouverte si le délai est atteint (le processus PowerShell est arrêté, pas
 * l'application qu'il pilotait), stratégie de l'organisation qui interdit l'automation (refus expliqué).
 */
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';
import type { ConverterFamily, ConverterStatus } from '../../../core/contracts/api/documents';

/** Préfixe du chemin d'un convertisseur Office (`office:<chemin de powershell.exe>`), distinct d'un `soffice`. */
export const OFFICE_PREFIX = 'office:';
export const isOfficeConverter = (path: string): boolean => path.startsWith(OFFICE_PREFIX);
export const officeShell = (path: string): string => path.slice(OFFICE_PREFIX.length);

/** Windows PowerShell 5.1, présent sur tout Windows 10 et 11, par son chemin absolu. */
export function windowsPowerShell(env: NodeJS.ProcessEnv): string {
  return win32.join(env['SystemRoot'] ?? env['windir'] ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

/** Convertisseur Office possible sur ce poste (Windows seulement) : chemin préfixé, ou `null`. */
export function locateOffice(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, exists: (path: string) => boolean = existsSync): string | null {
  if (platform !== 'win32') return null;
  const shell = windowsPowerShell(env);
  return exists(shell) ? `${OFFICE_PREFIX}${shell}` : null;
}

type OfficeFamily = Exclude<ConverterFamily, 'drawing'>;
const OFFICE_FAMILIES: readonly OfficeFamily[] = ['text', 'spreadsheet', 'presentation'];

/**
 * Format de sortie demandé (extension, ou filtre LibreOffice `ext:filtre` dont seule l'extension compte) → constante
 * d'enregistrement de l'application. PDF : `ExportAsFixedFormat` (Word 17, Excel 0) ou `SaveAs` 32 (PowerPoint).
 * Valeurs des énumérations WdSaveFormat, XlFileFormat, PpSaveAsFileType de Microsoft Office.
 */
const SAVE_FORMATS: Record<OfficeFamily, Record<string, number>> = {
  text: { pdf: 17, docx: 16, doc: 0, dot: 1 },
  spreadsheet: { pdf: 0, xlsx: 51, xls: 56, xlt: 17 },
  presentation: { pdf: 32, pptx: 24, ppt: 1, pot: 5, pps: 7 },
};

/** Constante d'enregistrement d'une famille et d'un format, ou `null` si Office ne sait pas le produire ici. */
export function officeSaveFormat(family: ConverterFamily, target: string): { ext: string; code: number } | null {
  if (family === 'drawing') return null;
  const ext = target.split(':')[0]!.toLowerCase();
  const code = SAVE_FORMATS[family][ext];
  return code === undefined ? null : { ext, code };
}

/**
 * Script PowerShell (mode `detect` ou `convert`), passé par `-EncodedCommand`. Les données viennent de variables
 * d'environnement `POS_OFFICE_*` ; la sortie est une ligne JSON.
 */
export const OFFICE_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
$mode = $env:POS_OFFICE_MODE
function Out-Json($value) { [Console]::Out.WriteLine(($value | ConvertTo-Json -Compress)) }
if ($mode -eq 'detect') {
  $found = @{}
  foreach ($pair in @(@('text','Word.Application'), @('spreadsheet','Excel.Application'), @('presentation','PowerPoint.Application'))) {
    $type = [type]::GetTypeFromProgID($pair[1])
    $version = $null
    if ($type -ne $null) {
      try { $version = (Get-ItemProperty -LiteralPath ('Registry::HKEY_CLASSES_ROOT\' + $pair[1] + '\CurVer') -ErrorAction Stop).'(default)' } catch { $version = $null }
    }
    $found[$pair[0]] = @{ present = ($type -ne $null); version = $version }
  }
  Out-Json $found
  exit 0
}
if ($mode -ne 'convert') { exit 2 }
$in = $env:POS_OFFICE_IN; $out = $env:POS_OFFICE_OUT; $family = $env:POS_OFFICE_FAMILY; $code = [int]$env:POS_OFFICE_FORMAT
$pdf = $env:POS_OFFICE_PDF -eq '1'
$app = $null; $doc = $null; $quit = $true
try {
  if ($family -eq 'text') {
    $app = New-Object -ComObject Word.Application
    $app.Visible = $false; $app.DisplayAlerts = 0; $app.AutomationSecurity = 3
    # FileName, ConfirmConversions, ReadOnly, AddToRecentFiles, PasswordDocument (factice : un document protégé est refusé)
    $doc = $app.Documents.Open($in, $false, $true, $false, 'project-os-sans-mot-de-passe')
    if ($pdf) { $doc.ExportAsFixedFormat($out, $code) } else { $doc.SaveAs2($out, $code) }
    $doc.Close($false); $doc = $null
    $quit = ($app.Documents.Count -eq 0)
  } elseif ($family -eq 'spreadsheet') {
    $app = New-Object -ComObject Excel.Application
    $app.Visible = $false; $app.DisplayAlerts = $false; $app.AutomationSecurity = 3; $app.AskToUpdateLinks = $false
    # Filename, UpdateLinks (0 : jamais), ReadOnly, Format, Password (factice)
    $doc = $app.Workbooks.Open($in, 0, $true, [Type]::Missing, 'project-os-sans-mot-de-passe')
    if ($pdf) { $doc.ExportAsFixedFormat(0, $out) } else { $doc.SaveAs($out, $code) }
    $doc.Close($false); $doc = $null
    $quit = ($app.Workbooks.Count -eq 0)
  } elseif ($family -eq 'presentation') {
    # PowerPoint n'a qu'une instance : jamais fermée si elle tournait avant (présentations de la personne).
    $running = @(Get-Process -Name POWERPNT -ErrorAction SilentlyContinue).Count -gt 0
    $app = New-Object -ComObject PowerPoint.Application
    $app.DisplayAlerts = 1; $app.AutomationSecurity = 3
    # FileName, ReadOnly (msoTrue), Untitled (msoFalse), WithWindow (msoFalse : aucune fenêtre)
    $doc = $app.Presentations.Open($in, -1, 0, 0)
    $doc.SaveAs($out, $code)
    $doc.Close(); $doc = $null
    $quit = (-not $running) -and ($app.Presentations.Count -eq 0)
  } else { exit 2 }
  Out-Json @{ ok = $true }
} catch {
  Out-Json @{ ok = $false; error = ($_.Exception.Message -replace '\s+', ' ').Substring(0, [Math]::Min(300, ($_.Exception.Message -replace '\s+', ' ').Length)) }
  exit 1
} finally {
  if ($doc -ne $null) { try { $doc.Close($false) } catch { try { $doc.Close() } catch {} } }
  if ($app -ne $null) {
    if ($quit) { try { $app.Quit() } catch {} }
    [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($app)
  }
}
`;

/** Arguments de Windows PowerShell : aucun profil, aucune question, script encodé (UTF-16LE, base64). */
export function officeArgs(script = OFFICE_SCRIPT): string[] {
  return ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
}

/** Variables d'environnement d'une conversion (seul le processus lancé les reçoit). */
export function officeConvertEnv(base: NodeJS.ProcessEnv, input: string, output: string, family: ConverterFamily, format: { ext: string; code: number }): NodeJS.ProcessEnv {
  return { ...base, POS_OFFICE_MODE: 'convert', POS_OFFICE_IN: input, POS_OFFICE_OUT: output, POS_OFFICE_FAMILY: family, POS_OFFICE_FORMAT: String(format.code), POS_OFFICE_PDF: format.ext === 'pdf' ? '1' : '0' };
}

const APP_NAMES: Record<OfficeFamily, string> = { text: 'Word', spreadsheet: 'Excel', presentation: 'PowerPoint' };

/** État du convertisseur Office d'après la sortie du mode `detect` (fonction pure). */
export function officeStatusFrom(path: string, stdout: string): ConverterStatus {
  const families: Record<ConverterFamily, boolean> = { text: false, spreadsheet: false, presentation: false, drawing: false };
  let versions: string[] = [];
  try {
    const line = stdout.split(/\r?\n/).find((l) => l.trim().startsWith('{')) ?? '';
    const found = JSON.parse(line) as Partial<Record<OfficeFamily, { present?: unknown; version?: unknown }>>;
    for (const f of OFFICE_FAMILIES) families[f] = found[f]?.present === true;
    versions = OFFICE_FAMILIES.map((f) => found[f]?.version).filter((v): v is string => typeof v === 'string').map((v) => /(\d+)$/.exec(v)?.[1] ?? '').filter(Boolean);
  } catch {
    /* sortie illisible : aucune application retenue */
  }
  const present = OFFICE_FAMILIES.filter((f) => families[f]);
  const version = versions.length ? `${versions[0]}.0` : null;
  const name = 'Microsoft Office';
  if (!present.length) {
    return { state: 'absent', name: null, version: null, path: null, families, detail: 'Aucun convertisseur n’a été trouvé sur ce poste (ni LibreOffice, ni Word, Excel ou PowerPoint) : l’aperçu fidèle, l’export PDF et l’import des formats binaires anciens sont à faire.' };
  }
  const apps = present.map((f) => APP_NAMES[f]).join(', ');
  const missing = OFFICE_FAMILIES.filter((f) => !families[f]).map((f) => APP_NAMES[f]);
  return {
    state: missing.length ? 'incomplete' : 'available',
    name,
    version,
    path,
    families,
    detail: `Convertisseur : ${name} du poste (${apps}) ; les dessins, diagrammes et publications restent à faire sans LibreOffice${missing.length ? ` ; ${missing.join(', ')} absent${missing.length > 1 ? 's' : ''} : ces conversions sont à faire` : ''}.`,
  };
}
