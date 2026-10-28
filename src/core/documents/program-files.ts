/**
 * Fichiers programmes (SEC-OUVERTURE-PROGRAMMES) : une seule liste fermée, partagée par l'ouverture d'un fichier
 * (`shell.openPath`), les imports du module des documents et la garde d'écran de « Ajouter un document… ».
 * Un document voyage entre postes : ouvert avec le programme par défaut du système, un fichier de cette liste LANCERAIT
 * un programme. Le stockage d'un script reste permis ailleurs (c'est un livrable possible) ; seule son ouverture est refusée.
 *
 * Normalisation faite ici pour que Windows ne contourne pas la liste : majuscules, points et espaces finaux (retirés par
 * le système : `rapport.exe.`, `rapport.exe `), flux alterné (`rapport.exe:Zone.Identifier`), double extension
 * (`facture.pdf.exe` : seule la dernière compte). Comportement de Windows déduit de sa documentation, jamais exécuté ici.
 */

/**
 * Extensions refusées (point compris, minuscules). Départ : liste d'A2. Ajouts justifiés par lecture : `.url`, `.scf`
 * (raccourcis exécutés ou ouvrant une adresse), `.msp` (correctif Windows Installer), `.gadget`, `.application`,
 * `.appref-ms` (ClickOnce), `.inf` (installation par clic droit), `.ws` (Windows Script Host) et `.mjs` (script Node).
 */
export const PROGRAM_EXTENSIONS: readonly string[] = [
  '.exe', '.com', '.msi', '.scr', '.pif', '.cpl', '.dll', '.bat', '.cmd', '.ps1', '.psm1', '.vbs', '.vbe', '.js', '.jse',
  '.wsf', '.wsh', '.hta', '.lnk', '.reg', '.msc', '.jar', '.sh', '.command', '.app', '.desktop', '.appimage',
  '.url', '.msp', '.gadget', '.application', '.appref-ms', '.scf', '.inf', '.ws', '.mjs',
];

/** Phrase de refus d'une ouverture. */
export const PROGRAM_OPEN_REFUSAL = 'Ce fichier est un programme : l’application ne l’ouvre pas. Pour le consulter, retrouvez-le dans son dossier.';
/** Phrase de refus d'un import (sans le conseil : rien n'est ajouté). */
export const PROGRAM_IMPORT_REFUSAL = 'Ce fichier est un programme : l’application ne l’ouvre pas.';

/** Dernière extension d'un nom (point compris, minuscules, points et espaces finaux retirés) ; vide si aucune. */
function lastExtension(name: string): string {
  const trimmed = name.replace(/[. ]+$/, '');
  const dot = trimmed.lastIndexOf('.');
  return dot > 0 ? trimmed.slice(dot).toLowerCase() : '';
}

/** Extension normalisée du fichier désigné par ce chemin (séparateurs Windows et autres), flux alterné écarté. */
export function normalizedExtension(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? '';
  const colon = name.indexOf(':');
  return lastExtension(colon > 0 ? name.slice(0, colon) : name);
}

/**
 * Vrai si ce chemin est un programme ou un script. Le nom entier est aussi examiné : sous Linux `a:b.exe` est un nom
 * ordinaire, que Windows lirait autrement ; dans le doute le fichier est refusé.
 */
export function isProgramFile(path: string): boolean {
  const name = path.split(/[\\/]/).pop() ?? '';
  return PROGRAM_EXTENSIONS.includes(normalizedExtension(path)) || PROGRAM_EXTENSIONS.includes(lastExtension(name));
}
