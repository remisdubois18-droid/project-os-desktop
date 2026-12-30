/**
 * Moteur de transcription local (R-34, chantier M — CH-T ; conception `docs/conception/FOURNISSEURS.md` §moteur
 * local) : sherpa-onnx (Apache-2.0) + modèle Whisper « small » int8 (MIT) + VAD Silero (MIT). Le moteur et le VAD sont
 * embarqués dans l'installateur ; le modèle (≈ 358 Mio) ne l'est plus (D-334) : il est téléchargé une fois par poste au
 * premier usage, ou copié depuis un dossier (poste sans internet), et toujours vérifié par empreinte sha256
 * (`LOCAL_STT_MODEL_MANIFEST`). Le moteur tourne dans un processus de travail isolé (`src/backend/stt-worker.ts`), jamais
 * dans le processus principal ; aucune donnée ne quitte le poste — la transcription n'utilise pas le réseau.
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

/** Un fichier du modèle : nom, taille et empreinte sha256 épinglées, adresse de téléchargement officielle. */
export interface LocalSttModelFile {
  name: string;
  bytes: number;
  sha256: string;
  url: string;
}

/**
 * Fichiers du modèle, empreintes épinglées (D-334) : seule liste admise, partagée par le téléchargement au premier usage,
 * la copie depuis un dossier, `scripts/fetch-local-stt.mjs` et `scripts/check-package.mjs`. Adresses : dépôt Hugging Face
 * de l'auteur de sherpa-onnx (csukuangfj), révision figée (EFC-09, relevée le 2026-12-22 ; jamais `main`), fichiers identiques à ceux de l'archive officielle
 * `sherpa-onnx-whisper-small.tar.bz2` des publications GitHub k2-fsa (`LOCAL_STT_MODEL_ARCHIVE`, empreintes vérifiées le
 * 2026-12-14). Un fichier dont la taille ou l'empreinte diffère est refusé, jamais gardé.
 */
export const LOCAL_STT_MODEL_MANIFEST: readonly LocalSttModelFile[] = [
  {
    name: LOCAL_STT_MODEL_FILES.encoder,
    bytes: 112442483,
    sha256: '4cbe7b22fa9026b843b60a68640c747de05bafb1a11b57edc0e66c232d9f33a9',
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/8f3c18b358db4d1f2fc1eae49d75cd20989e4309/small-encoder.int8.onnx',
  },
  {
    name: LOCAL_STT_MODEL_FILES.decoder,
    bytes: 262226114,
    sha256: 'acad50b5c782696e91b55914cc5ab4f756f1532f76e22aa6fc615f39fb69a8ee',
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/8f3c18b358db4d1f2fc1eae49d75cd20989e4309/small-decoder.int8.onnx',
  },
  {
    name: LOCAL_STT_MODEL_FILES.tokens,
    bytes: 816730,
    sha256: 'b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126',
    url: 'https://huggingface.co/csukuangfj/sherpa-onnx-whisper-small/resolve/8f3c18b358db4d1f2fc1eae49d75cd20989e4309/small-tokens.txt',
  },
];

/** Taille totale du modèle (octets) : annoncée avant le téléchargement. */
export const LOCAL_STT_MODEL_BYTES = LOCAL_STT_MODEL_MANIFEST.reduce((n, f) => n + f.bytes, 0);

/** Une archive du modèle : taille et empreinte épinglées, dossier interne qui contient les fichiers. */
export interface LocalSttModelArchive {
  url: string;
  bytes: number;
  sha256: string;
  folder: string;
}

/**
 * Archive officielle du modèle (publications GitHub k2-fsa, étiquette `asr-models`) : source de la construction
 * reproductible (`scripts/fetch-local-stt.mjs`) et adresse de secours du téléchargement au premier usage (EFC-09) ; les
 * trois fichiers ci-dessus en sont extraits. Contient aussi les variantes
 * non quantifiées et des sons d'essai, jamais livrés.
 */
export const LOCAL_STT_MODEL_ARCHIVE: LocalSttModelArchive = {
  url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2',
  bytes: 639387718,
  sha256: '486a46afbb7ba798507190ffe02fea2dd726049af212e774537efac6afb210a6',
  folder: 'sherpa-onnx-whisper-small',
};

/** Nom du fichier VAD Silero (dossier `engine/vad/`). */
export const LOCAL_STT_VAD_FILE = 'silero_vad.onnx';

/**
 * Séparation des voix (D-1073, « qui a parlé »), livrée avec le moteur dans `engine/voices/` : `turns` repère les tours de
 * parole (pyannote segmentation 3.0, MIT), `voiceprint` compare les voix entre elles (WeSpeaker ResNet34-LM, CC BY 4.0). Le
 * calcul reste en mémoire dans le processus du moteur : aucune empreinte de voix n'est enregistrée ni rendue.
 */
export const LOCAL_VOICE_FILES = { turns: 'pyannote-segmentation-3-0.int8.onnx', voiceprint: 'wespeaker-voxceleb-resnet34-lm.onnx' } as const;

/** Nombre de personnes que la personne peut indiquer avant la séparation des voix. */
export const VOICES_MIN = 2;
export const VOICES_MAX = 20;

/** Fréquence attendue par le moteur (l'audio décodé est toujours converti en WAV 16 kHz mono). */
export const LOCAL_STT_SAMPLE_RATE = 16000;

/**
 * Durée maximale d'une transcription locale (secondes ; 4 h, fixe : aucune variable d'environnement ne la règle).
 * Borne technique, pas une règle de conservation.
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

/** Dictée courte (D-1104) : durée la plus longue, et taille du son préparé qui lui correspond (une seconde de marge). */
export const DICTATION_MAX_MS = 60_000;
export const DICTATION_MAX_WAV_BYTES = 44 + LOCAL_STT_SAMPLE_RATE * 2 * (DICTATION_MAX_MS / 1000 + 1);
