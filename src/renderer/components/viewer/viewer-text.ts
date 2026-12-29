/** Textes et aides pures de la visionneuse (B1-VISIONNEUSE-DOCUMENTS) : français clair, aucun mot interne. */

export const VIEWER_WAIT = 'Préparation de l’aperçu…';
export const VIEWER_WAIT_CONVERTED = 'La première fois, cela peut prendre quelques secondes.';
/** Passé ce délai, une attente se raconte ; avant, elle paraîtrait inquiétante. */
const LONG_FROM_S = 8;
/** Phrase d'attente d'une conversion : les deux minutes sont le délai du convertisseur (`converterLimits`). */
export const conversionSaid = (seconds: number): string =>
  seconds < LONG_FROM_S ? VIEWER_WAIT_CONVERTED : seconds < 60 ? 'Un long document peut demander plus d’une minute. Vous pouvez continuer ailleurs dans Project OS.' : 'C’est un très long document. Au bout de deux minutes, la conversion s’arrête et votre document reste tel quel.';
/** Temps passé, une fois l'attente devenue longue. */
export const elapsedSaid = (seconds: number): string => (seconds < LONG_FROM_S ? '' : `Depuis ${seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`}`);
export const PDF_PASSWORD = 'Ce PDF est protégé par un mot de passe : l’application ne peut pas l’afficher. Ouvrez-le dans votre lecteur de PDF.';
export const FILE_UNREADABLE = 'Ce fichier n’a pas pu être lu : il est abîmé ou n’est pas du format annoncé.';
export const TEXT_PREVIEW_HINT = 'Pour lire le texte, essayez « Aperçu du texte ».';

/** Présentation ? (famille « présentation » du convertisseur, d'après l'extension). */
export const isPresentationName = (fileName: string): boolean => /\.(pptx|ppsx|pptm|potx|potm|ppt|pps|pot|odp|otp|fodp)$/i.test(fileName);

/** Mot employé pour une page : « Diapositive » pour une présentation, « Page » sinon. */
export const pageNoun = (presentation: boolean): 'Diapositive' | 'Page' => (presentation ? 'Diapositive' : 'Page');

/** Message à montrer pour une erreur d'ouverture ou de rendu d'un PDF (mot de passe, sinon fichier abîmé). */
export function pdfErrorMessage(e: unknown): string {
  const name = typeof e === 'object' && e !== null ? (e as { name?: unknown }).name : undefined;
  return name === 'PasswordException' ? PDF_PASSWORD : FILE_UNREADABLE;
}

/** Octets d'un contenu base64. */
export function bytesFromBase64(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

/** Titre du panneau : « Visionneuse — <nom>, version N ». */
export const viewerTitle = (name: string, version: number): string => `Visionneuse — ${name}, version ${version}`;

/** Note quand la copie de travail a des modifications non enregistrées (la visionneuse montre la version enregistrée). */
export const savedVersionNote = (version: number): string =>
  `Vous voyez la version ${version} enregistrée ; les modifications non enregistrées de votre copie de travail ne sont pas montrées.`;
