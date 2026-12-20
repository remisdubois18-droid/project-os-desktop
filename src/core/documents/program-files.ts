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
 *
 * Audit du 18/12/2026 (FIC-01, chantier S2) : fichiers qui lancent du code ou montent un disque par un double-clic dans
 * l'Explorateur, refusés à l'ajout (pièce de carte, pièce de réunion, document) et jamais montrés dans leur dossier :
 * images disque (`.iso`, `.img`, `.vhd`, `.vhdx` : la marque « venu d'Internet » n'est pas reportée sur leur contenu, le
 * piège « image disque contenant un raccourci »), aide compilée `.chm`, compléments Office (`.xll`, `.xla`, `.xlam`, `.ppa`,
 * `.ppam`), paquets d'application (`.msix`, `.msixbundle`, `.appx`, `.appxbundle`), connexion à distance `.rdp` et
 * raccourcis du système (`.settingcontent-ms`, `.library-ms`, `.search-ms`) ; de même, relevés par l'audit du 16/12 :
 * installateur `.appinstaller`, dépanneur `.diagcab`, lanceur Java `.jnlp`, scriptlets `.wsc` et `.sct`. Un script de
 * langage (`.py`…) reste un livrable possible (D-377) : gardé, jamais ouvert ni montré sans marque.
 */
/** Liste d'avant D-464 : seule refusée au rejeu d'une pièce reçue d'un autre poste (`isReplayRefusedProgram`). */
const PROGRAM_EXTENSIONS_BEFORE_D464: readonly string[] = [
  '.exe', '.com', '.msi', '.scr', '.pif', '.cpl', '.dll', '.bat', '.cmd', '.ps1', '.psm1', '.vbs', '.vbe', '.js', '.jse',
  '.wsf', '.wsh', '.hta', '.lnk', '.reg', '.msc', '.jar', '.sh', '.command', '.app', '.desktop', '.appimage',
  '.url', '.msp', '.gadget', '.application', '.appref-ms', '.scf', '.inf', '.ws', '.mjs',
];

export const PROGRAM_EXTENSIONS: readonly string[] = [
  ...PROGRAM_EXTENSIONS_BEFORE_D464,
  '.iso', '.img', '.vhd', '.vhdx', '.chm', '.xll', '.xla', '.xlam', '.ppa', '.ppam', '.msix', '.msixbundle', '.appx',
  '.appxbundle', '.rdp', '.settingcontent-ms', '.library-ms', '.search-ms', '.appinstaller', '.diagcab', '.jnlp', '.wsc', '.sct',
];

/** Phrase de refus d'une ouverture. */
export const PROGRAM_OPEN_REFUSAL = 'Ce fichier est un programme : l’application ne l’ouvre pas. Pour le consulter, retrouvez-le dans son dossier.';
/** Phrase de refus d'un import (sans le conseil : rien n'est ajouté). */
export const PROGRAM_IMPORT_REFUSAL = 'Ce fichier est un programme : l’application ne l’ouvre pas.';

/**
 * Types ouverts directement par le logiciel du poste (audit du 16/12/2026, SEC-N18, D-377) : liste de types **autorisés**,
 * qui remplace, pour l'ouverture, la liste d'interdits ci-dessus (toujours incomplète : aide compilée `.chm`, complément
 * Excel `.xll`, paquet `.msix`, script `.py`, connexion `.rdp`, image disque `.iso`… lancent du code ou se connectent au
 * dehors). Tout autre fichier est gardé dans l'espace mais n'est jamais confié au système : l'écran propose « Afficher
 * dans le dossier ». Choix réversible : un type manquant s'ajoute ici, après examen de ce que son ouverture fait sous
 * Windows (jamais un type qui lance un programme, un installateur, un complément ou une connexion).
 * Exclus à dessein : pages web (`.html`, `.svg`, `.xhtml` : scripts dans le navigateur), `.xml` (ouvert par Word ou Excel
 * selon son contenu, ou transformé par le navigateur), compléments Office (`.xlam`, `.ppam`), bases Access (`.accdb`,
 * `.mdb`), archives autres que `.zip` (`.7z`, `.rar` : la marque « venu d'Internet » n'est pas reportée sur leur contenu).
 * Gardés en connaissance de cause : `.one` (documents OneNote gérés par l'application), `.pps`/`.ppsx` (diaporama ouvert
 * en mode protégé quand la marque est posée), `.mpp`, `.pub`, `.vsd` (macros non inspectées : limite écrite de D-377).
 */
export const DIRECT_OPEN_EXTENSIONS: readonly string[] = [
  // Traitement de texte
  '.doc', '.docx', '.docm', '.dot', '.dotx', '.dotm', '.odt', '.ott', '.fodt', '.rtf',
  // Tableurs
  '.xls', '.xlsx', '.xlsm', '.xlsb', '.xlt', '.xltx', '.xltm', '.ods', '.ots', '.fods', '.csv', '.tsv',
  // Présentations
  '.ppt', '.pptx', '.pptm', '.pps', '.ppsx', '.pot', '.potx', '.odp', '.otp', '.fodp',
  // Dessins, schémas, publications, OneNote
  '.odg', '.otg', '.fodg', '.vsd', '.vsdx', '.pub', '.one', '.drawio',
  // PDF et images
  '.pdf', '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tif', '.tiff', '.webp', '.heic',
  // Texte
  '.txt', '.md', '.log', '.json', '.yaml', '.yml',
  // Plannings, messages, agendas
  '.mpp', '.mpx', '.mpt', '.eml', '.msg', '.ics',
  // Son et vidéo (réunions, transcriptions)
  '.mp3', '.wav', '.m4a', '.ogg', '.opus', '.flac', '.webm', '.mp4', '.mov', '.avi', '.mkv', '.wma', '.wmv',
  // Archives
  '.zip',
];

/** Phrase d'un fichier gardé mais jamais ouvert par l'application (SEC-N18). */
export const NOT_OPENABLE_REFUSAL =
  'Project OS n’ouvre pas ce type de fichier, pour ne jamais lancer un programme par un clic. Le fichier est gardé : utilisez « Afficher dans le dossier » pour le retrouver.';

/** Phrase d'état quand un type non ouvrable est montré dans son dossier (SEC-N18). */
export const NOT_OPENABLE_SHOWN = 'Fichier montré dans son dossier : Project OS n’ouvre pas ce type de fichier, pour ne jamais lancer un programme par un clic.';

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

/**
 * Refus gardé au **rejeu** d'une pièce acceptée ailleurs (D-464) : la liste d'avant l'audit du 18/12/2026. Une pièce `.iso`,
 * `.chm`… jointe sur un poste plus ancien (ou avant la mise à jour) doit toujours se rejouer : elle est gardée, signalée
 * comme programme (`isProgramFile`), jamais ouverte. Le geste local, lui, applique la liste entière.
 */
export function isReplayRefusedProgram(path: string): boolean {
  const name = path.split(/[\\/]/).pop() ?? '';
  return PROGRAM_EXTENSIONS_BEFORE_D464.includes(normalizedExtension(path)) || PROGRAM_EXTENSIONS_BEFORE_D464.includes(lastExtension(name));
}

/**
 * Vrai si ce chemin peut être confié au logiciel du poste par « Ouvrir » (SEC-N18) : type de la liste autorisée, et jamais
 * un programme (le nom entier aussi, comme `isProgramFile`).
 */
export function canOpenDirectly(path: string): boolean {
  if (isProgramFile(path)) return false;
  const name = path.split(/[\\/]/).pop() ?? '';
  return DIRECT_OPEN_EXTENSIONS.includes(normalizedExtension(path)) && DIRECT_OPEN_EXTENSIONS.includes(lastExtension(name));
}
