/**
 * Phrases de la transcription (C2, UC-31) : tout le texte du panneau « Transcription » qui ne dépend d'aucune donnée.
 * Mots du glossaire : « poste » (jamais « machine » ou « ordinateur »), « rubrique » (jamais « section »). Les noms du
 * moteur (`sherpa-onnx`, `Whisper`, `ONNX`) n'apparaissent que dans les blocs repliés « Détails techniques ».
 */
import { uploadLimit } from '../../../core/providers/transcription';

export const DEFAULT_LANGUAGE = 'fr';

/** Liste de langues (valeur vide : le moteur détecte la langue). */
export const LANGUAGES: { code: string; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'Anglais' },
  { code: 'de', label: 'Allemand' },
  { code: 'es', label: 'Espagnol' },
  { code: 'it', label: 'Italien' },
  { code: 'nl', label: 'Néerlandais' },
  { code: 'pt', label: 'Portugais' },
  { code: '', label: 'Détecter la langue' },
];

export const LANGUAGE_NOTE = 'Le français est la langue essayée jusqu’ici ; les autres peuvent donner des résultats moins sûrs.';

export const LOCAL_SENTENCE = 'La transcription se fait sur ce poste : le son et le texte ne sont envoyés nulle part.';

export const REVIEW_SENTENCE = 'Relisez le texte : une transcription automatique peut contenir des erreurs, surtout si le son est mauvais.';

export const EMPTY_RESULT = 'Aucune parole n’a été reconnue dans cet enregistrement. Vérifiez que le son est audible, puis recommencez, éventuellement avec une autre langue.';

export const ONLINE_CANNOT_CANCEL = 'Un service en ligne ne peut pas être arrêté une fois l’envoi parti.';

/** Limite d'un service en ligne, dite avant d'enregistrer ou d'importer (G-reunions-5) ; le moteur du poste n'envoie rien. */
export const ONLINE_LIMIT_NOTE = `Un service de transcription en ligne accepte ${uploadLimit(null).text}, et OpenAI ${uploadLimit('https://api.openai.com/v1').text}. La transcription sur ce poste n’a pas cette limite.`;

/** Son trop gros pour le service en ligne choisi : ce qui est possible à la place ; `null` s'il peut partir. */
export function onlineTooBig(sizeBytes: number | undefined, baseUrl?: string | null): string | null {
  const limit = uploadLimit(baseUrl);
  if (sizeBytes === undefined || sizeBytes <= limit.maxBytes) return null;
  return `Cet enregistrement pèse ${Math.ceil(sizeBytes / 1024 / 1024)} Mo. Ce service en ligne accepte ${limit.text}. Transcrivez-le sur ce poste, ou découpez-le.`;
}

/** Modèle qui rend le texte seul (D-1255) : dit avant l'accord. */
export const UNTIMED_NOTE = 'Ce modèle rend le texte sans l’heure des passages ni les voix. Il arrivera en un seul bloc, à répartir vous-même entre les points de l’ordre du jour.';

/** Délai dépassé sans aucun passage gardé (G-reunions-4). */
export const NOTHING_KEPT = 'Rien n’a été conservé.';

export const PREPARING_ENGINE = 'Préparation du moteur (une seule fois)';
export const PREPARING_SOUND = 'Préparation du son';

export const CANCEL_CONFIRM = { question: 'Annuler la transcription ? Les passages déjà reçus, s’il y en a, seront gardés comme transcription partielle.', yes: 'Oui, annuler', no: 'Continuer' } as const;

export const CANCELLED_SENTENCE = 'Transcription annulée : rien n’a été conservé. Vous pouvez recommencer quand vous voulez.';

export const PHASE_LABELS: Record<'preparing' | 'loading' | 'detecting' | 'transcribing' | 'voices' | 'cancelling', string> = {
  preparing: 'Préparation de la transcription',
  loading: 'Chargement du moteur',
  detecting: 'Repérage des passages parlés',
  transcribing: 'Transcription en cours',
  voices: 'Reconnaissance des voix',
  cancelling: 'Annulation en cours',
};

export interface FailureText {
  message: string;
  advice: string;
}

/** Une phrase claire et un conseil par genre d'erreur du moteur (liste fermée de `localEngine.ts`, plus ceux de l'écran). */
export const FAILURES: Record<string, FailureText> = {
  engine_missing: { message: 'Le moteur de transcription est introuvable ou ne se charge pas sur ce poste.', advice: 'Réinstallez l’application avec la version qui contient le moteur, puis recommencez.' },
  model_missing: { message: 'Le modèle de transcription est incomplet sur ce poste.', advice: 'Réinstallez l’application avec la version complète, puis recommencez.' },
  model_modified: { message: 'Le modèle de transcription a changé depuis son installation : il n’a pas été utilisé.', advice: 'Téléchargez-le de nouveau ou copiez-le depuis un dossier. S’il venait avec l’application, réinstallez Project OS.' },
  model_unreadable: { message: 'Le modèle de transcription n’a pas pu être lu.', advice: 'Un autre programme l’utilise peut-être (antivirus, sauvegarde). Recommencez dans un instant.' },
  voices_missing: { message: 'La reconnaissance des voix n’est pas installée sur ce poste.', advice: 'Réinstallez Project OS avec la dernière version, puis recommencez.' },
  bad_wave: { message: 'Le son préparé n’a pas pu être lu par le moteur.', advice: 'Recommencez. Si cela se répète, importez l’enregistrement dans un autre format (par exemple MP3).' },
  bad_job: { message: 'La demande n’a pas pu être transmise au moteur.', advice: 'Recommencez la transcription.' },
  too_long: { message: 'L’enregistrement dépasse la durée que le moteur accepte (4 h).', advice: 'Découpez l’enregistrement en parties plus courtes, puis transcrivez chaque partie.' },
  inference_failed: { message: 'Le moteur s’est arrêté en cours de transcription.', advice: 'Recommencez. Si cela se répète, fermez les autres applications pour libérer de la mémoire, ou découpez l’enregistrement.' },
  timeout: { message: 'La transcription a pris trop de temps et a été arrêtée.', advice: 'Découpez l’enregistrement en parties plus courtes, ou recommencez quand le poste est moins chargé.' },
  busy: { message: 'Une autre transcription est déjà en cours sur ce poste.', advice: 'Attendez qu’elle se termine, puis recommencez.' },
  crashed: { message: 'Le moteur s’est arrêté brutalement.', advice: 'Recommencez. Si cela se répète, la mémoire du poste est peut-être insuffisante pour un enregistrement de cette durée : découpez-le.' },
  spawn_failed: { message: 'Le moteur de transcription n’a pas pu démarrer.', advice: 'Vérifiez que l’installation est complète (réinstallez si besoin), puis recommencez.' },
  failed: { message: 'La transcription a échoué.', advice: 'Recommencez. Si cela se répète, notez le message des détails techniques et signalez-le.' },
  cancelled: { message: CANCELLED_SENTENCE, advice: '' },
  sound_unreadable: { message: 'Ce fichier audio n’a pas pu être lu sur ce poste.', advice: 'Vérifiez qu’il s’ouvre dans un lecteur ; sinon, importez-le dans un autre format (par exemple MP3).' },
  memory: { message: 'La mémoire du poste n’a pas suffi pour préparer ce son.', advice: 'Fermez les autres applications, ou découpez l’enregistrement en parties plus courtes.' },
  untimed_only: { message: 'Ce service rend le texte sans les heures des passages. Rien n’a été gardé.', advice: 'Recommencez : le texte seul lui sera demandé, avec votre accord.' },
  engine_not_ready: { message: 'Le moteur de transcription n’a pas pu être préparé.', advice: 'Voyez les détails techniques ; la rubrique « Services d’IA » permet de le vérifier à la main.' },
  unknown: { message: 'La transcription n’a pas abouti.', advice: 'Recommencez. Si cela se répète, notez le message des détails techniques et signalez-le.' },
};

/** Séparation des voix (D-1073). */
export const VOICES_SENTENCE = 'Les voix sont séparées sur ce poste : rien n’est envoyé et aucune empreinte de voix n’est gardée. Comptez quelques minutes pour une heure de réunion.';
export const MIXED_VOICES_SENTENCE = 'Un passage peut mêler deux personnes sous un seul nom, surtout dans un échange rapide : relisez avant de citer quelqu’un.';

export function failureText(kind: string | null | undefined): FailureText {
  return (kind && FAILURES[kind]) || FAILURES.unknown!;
}
