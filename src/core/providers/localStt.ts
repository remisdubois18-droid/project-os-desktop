/**
 * Moteur de transcription local (R-34, chantier M — CH-T ; conception `docs/conception/FOURNISSEURS.md` §moteur
 * local) : sherpa-onnx (Apache-2.0) + modèle Whisper « small » int8 (MIT) + VAD Silero (MIT), tous embarqués dans
 * l'installateur. Le moteur tourne dans un processus de travail isolé (`src/backend/stt-worker.ts`), jamais dans le
 * processus principal ; aucune donnée ne quitte le poste — le réseau n'est pas utilisé.
 *
 * Fonctions et constantes pures partagées entre `providers` (adaptateur), `recordings` (remise de l'audio décodé) et
 * les scripts de construction/téléchargement du modèle.
 */

/** Protocole d'un moteur de transcription embarqué (sans point d'accès). */
export const LOCAL_STT_PROTOCOL = 'local-sherpa';

/** Destination lisible du moteur embarqué : aucune donnée ne quitte le poste. */
export const LOCAL_STT_DESTINATION = 'ce poste (moteur embarqué, aucune donnée envoyée)';

/** Identifiant du modèle embarqué (affiché et tracé comme « modèle » de la transcription). */
export const LOCAL_STT_MODEL_ID = 'whisper-small-int8';

/** Libellé du modèle embarqué. */
export const LOCAL_STT_MODEL_LABEL = 'Whisper « small » int8 — sherpa-onnx';

/** Noms des fichiers du modèle embarqué (dossier `engine/models/whisper-small/`). */
export const LOCAL_STT_MODEL_FILES = {
  encoder: 'small-encoder.int8.onnx',
  decoder: 'small-decoder.int8.onnx',
  tokens: 'small-tokens.txt',
} as const;

/** Nom du fichier VAD Silero (dossier `engine/vad/`). */
export const LOCAL_STT_VAD_FILE = 'silero_vad.onnx';

/** Fréquence attendue par le moteur (l'audio décodé est toujours converti en WAV 16 kHz mono). */
export const LOCAL_STT_SAMPLE_RATE = 16000;

/**
 * Durée maximale d'une transcription locale (secondes ; 4 h par défaut, réglable par `POS_STT_MAX_SECONDS` à
 * l'exécution). Borne technique, pas une règle de conservation.
 */
export const LOCAL_STT_MAX_SECONDS = 4 * 60 * 60;

/**
 * Taille maximale du WAV décodé remis au moteur (PCM signé 16 bits mono 16 kHz = 32 000 octets/s + en-tête, marge
 * incluse). Le paramètre `decodedWav` de `recordings.transcribe` et le fichier temporaire sont bornés par elle.
 */
export const LOCAL_STT_MAX_WAV_BYTES = 44 + LOCAL_STT_SAMPLE_RATE * 2 * LOCAL_STT_MAX_SECONDS + 1024;

/**
 * Délai maximal d'une transcription locale (millisecondes ; 1 h par défaut, réglable par le « délai maximal » de la
 * connexion — `timeoutSeconds`). Passé ce délai le processus de travail est arrêté et l'échec est tracé.
 */
export const LOCAL_STT_DEFAULT_TIMEOUT_MS = 60 * 60 * 1000;

/** Problème d'en-tête d'un WAV remis au moteur (`null` si conforme : RIFF/WAVE, PCM 16 bits, mono, 16 kHz). */
export function localWavHeaderProblem(head: Uint8Array): string | null {
  const b16 = (at: number) => head[at]! | (head[at + 1]! << 8);
  const ascii = (at: number, s: string) => s.split('').every((c, i) => head[at + i] === c.charCodeAt(0));
  if (head.length < 44 || !ascii(0, 'RIFF') || !ascii(8, 'WAVE') || !ascii(12, 'fmt ')) return 'pas un fichier WAV (RIFF/WAVE attendu)';
  if (b16(20) !== 1 || b16(22) !== 1 || b16(24) !== LOCAL_STT_SAMPLE_RATE || b16(34) !== 16) return 'le WAV décodé doit être PCM 16 bits, mono, 16 kHz';
  return null;
}

/** En-tête complet + bloc « data » du WAV en mémoire (`null` si conforme ; durée bornée par `LOCAL_STT_MAX_SECONDS`). */
export function localWavProblem(wav: Uint8Array): string | null {
  const head = localWavHeaderProblem(wav);
  if (head) return head;
  const b32 = (at: number) => (wav[at]! | (wav[at + 1]! << 8) | (wav[at + 2]! << 16) | (wav[at + 3]! << 24)) >>> 0;
  const ascii = (at: number, s: string) => s.split('').every((c, i) => wav[at + i] === c.charCodeAt(0));
  // Bloc « data » : l'en-tête peut être plus long que 44 octets ; la taille utile doit tenir dans le fichier.
  const dataAt = 12 + 8 + b32(16);
  if (!ascii(dataAt, 'data') || dataAt + 8 + b32(dataAt + 4) > wav.length) return 'bloc de données WAV illisible';
  if (b32(dataAt + 4) / 2 / LOCAL_STT_SAMPLE_RATE > LOCAL_STT_MAX_SECONDS) return `durée au-delà de la borne locale (${LOCAL_STT_MAX_SECONDS / 3600} h)`;
  return null;
}

/** Durée d'un WAV PCM conforme (secondes, d'après l'en-tête ; `null` si illisible). */
export function localWavSeconds(wav: Uint8Array): number | null {
  if (localWavProblem(wav)) return null;
  const b32 = (at: number) => (wav[at]! | (wav[at + 1]! << 8) | (wav[at + 2]! << 16) | (wav[at + 3]! << 24)) >>> 0;
  return b32(12 + 8 + b32(16) + 4) / 2 / LOCAL_STT_SAMPLE_RATE;
}
