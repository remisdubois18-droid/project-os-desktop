/**
 * CONTRAT DE MODULE « recordings » — responsable : Chantier M — Fournisseurs (UC-30 enregistrement, UC-31 transcription).
 * Les méthodes de ce module sont préfixées par `recordings.`. Seul le responsable du module modifie ce fichier.
 * Décision R-31 : accords distincts avant l'enregistrement et avant tout envoi externe ; réglages de conservation de
 * l'audio et de la transcription séparés, sans durée par défaut ni minimum légal codé ; rien d'enregistré ni d'envoyé
 * par défaut. Sorties d'IA : propositions validées (D-08, RC-01).
 *
 * Principes (mission 2 ; décisions D2-2, D2-6, D2-7, D2-10 de la coordination) :
 * - un enregistrement appartient à une réunion (objet de trait `meeting`, lu par `meetings.get`) ; son audio est gardé
 *   chiffré (D-500) ; aucun enregistrement sans **accord d'enregistrement** en vigueur pour la
 *   réunion (accord tracé, après affichage de la notice aux participants) ; pas de capture dans ce lot : import d'un
 *   fichier audio existant ;
 * - chaque envoi d'audio à un moteur externe exige un **accord d'envoi** tracé pour cet envoi (fournisseur, données
 *   envoyées, destination) ; l'accord émet un jeton à usage unique que le moteur (`providers.transcribe`) doit rendre ;
 * - les actions tirées d'une transcription sont des **propositions du noyau** (assistant existant, D2-6) ; une
 *   extraction déjà faite pour la même version de la transcription est signalée et exige une confirmation ;
 * - conservation : deux réglages (audio, transcription), **sans durée réglée d'office** ; justification obligatoire ;
 *   aperçu de ce qui serait supprimé ; application **explicite** et tracée ; une sauvegarde déjà faite n'est pas modifiée
 *   (l'écran le dit). D-421, D-1251 : à la mise en route, une durée de 6 mois après le compte rendu est **proposée**
 *   (`setupRetention`), validée par la personne ; chaque son et chaque transcription disent leur date d'effacement prévue.
 */
import { z } from 'zod';
import type { TranscriptionRequest, TranscriptionSegment } from '../../providers/catalog';
import type { AssistantPreview, AssistantRunResult } from './providers';
import { idSchema, noParams, type ModuleApi } from './common';
import { VOICES_MAX, VOICES_MIN } from '../../providers/localStt';
import { isIsoDate } from '../../domain/dates';

/** Taille maximale d'un fichier audio importé (octets), affichée avant l'import. */
export const RECORDING_MAX_BYTES = 500 * 1024 * 1024;

/** Extensions acceptées à l'import, et type annoncé à un moteur. Une vidéo (D-1075) est gardée entière ; seul son son est transcrit ici. */
export const RECORDING_AUDIO_TYPES: Record<string, string> = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.webm': 'audio/webm',
  '.flac': 'audio/flac',
  '.mp4': 'video/mp4',
};

/**
 * Capture du micro (mission 3, point 1 ; pré-câblage P3-3) : bornes techniques affichées (pas une règle de
 * conservation) — taille d'un morceau reçu, taille totale (celle d'un import), durée active maximale.
 */
export const CAPTURE_CHUNK_MAX_BYTES = 1024 * 1024;
export const CAPTURE_MAX_SECONDS = 4 * 60 * 60;
/** Types produits par l'enregistreur du navigateur, acceptés pour une capture. */
export const CAPTURE_MIME_TYPES = ['audio/webm', 'audio/ogg'] as const;
export type CaptureMimeType = (typeof CAPTURE_MIME_TYPES)[number];
/**
 * Source du son d'une capture (mandat D-288, tranche rd-0e ; RD-0e), choisie avant le démarrage : le micro seul, ou le
 * micro et le son du poste (voix entendues dans le casque pendant une visio tenue dans l'outil d'un autre), mêlés en une
 * seule piste. Le son du poste n'existe que sous Windows ; macOS à vérifier.
 */
export const CAPTURE_AUDIO_SOURCES = ['microphone', 'microphone+system'] as const;
export type CaptureAudioSource = (typeof CAPTURE_AUDIO_SOURCES)[number];
export const CAPTURE_STATUSES = ['active', 'paused', 'finished', 'aborted', 'interrupted', 'discarded', 'recovered'] as const;
export type CaptureStatus = (typeof CAPTURE_STATUSES)[number];

export const RETENTION_KINDS = ['audio', 'transcript'] as const;
export type RetentionKind = (typeof RETENTION_KINDS)[number];
/**
 * Départ d'une durée de conservation (D-1251) : `minutes`, la première publication du compte rendu (sans compte rendu, ou si
 * l'enregistrement est ajouté ensuite : son ajout ; pour un texte transcrit une fois la durée passée : la transcription) ; `created`, l'ajout du son ou la création du texte, seul départ avant D-1251.
 */
export const RETENTION_STARTS = ['minutes', 'created'] as const;
export type RetentionStart = (typeof RETENTION_STARTS)[number];

/** Durée maximale saisissable (jours) : une borne de saisie, pas une règle ; aucun minimum légal n'est codé. */
export const RETENTION_MAX_DAYS = 36_500;

/** Longueur au plus du nom de qui parle. */
export const SPEAKER_MAX_CHARS = 200;

const text = (max: number) => z.string().trim().max(max);

/** Ce qu'une personne supprime d'un enregistrement (D-1246). */
export const RECORDING_REMOVALS = ['all', 'audio', 'transcripts'] as const;
export type RecordingRemoval = (typeof RECORDING_REMOVALS)[number];

export const noticeSchema = z.strictObject({
  /** Finalité de l'enregistrement et de la transcription. */
  purpose: text(2000),
  /** Qui est responsable des enregistrements dans l'organisation. */
  controller: text(500),
  /** Qui peut y accéder (destinataires), et envoi éventuel à un moteur externe. */
  recipients: text(2000),
  /** Où s'adresser pour exercer ses droits ou poser une question. */
  contact: text(500),
  /** Autres informations utiles, rédigées par l'organisation. */
  other: text(4000),
  /** Base légale (D-1247). Absente d'une notice enregistrée avant : elle reste valable, l'écran propose de la compléter. */
  legalBasis: text(1000).optional(),
  /** Droits de la personne et recours (D-1247) ; absents d'une notice enregistrée avant. */
  rights: text(2000).optional(),
});
export type RecordingNotice = z.infer<typeof noticeSchema>;

const sendInput = {
  recordingId: idSchema,
  /** Connexion de transcription (module `providers`), activée. */
  configId: idSchema,
  /** Langue demandée (code ISO 639-1), sinon détection par le moteur. */
  language: z.string().trim().regex(/^[a-z]{2}$/).optional(),
};

const extractionInput = {
  transcriptId: idSchema,
  /** Connexion d'assistant (module `providers`), activée. */
  configId: idSchema,
  targetTypeKey: z.string().min(1).max(80),
};

export const recordingsParams = {
  /** Réglages : notice, conservation (audio, transcription), limites d'import, note sur les sauvegardes. */
  'recordings.settings': noParams,
  'recordings.setNotice': z.strictObject({ notice: noticeSchema }),
  /**
   * Règle de conservation d'un genre de données : `days` = durée en jours, justification obligatoire ; `null` = aucune
   * règle (rien n'est supprimé). Aucune valeur par défaut. `from` : départ de la durée (D-1251) ; non dit, celui de
   * la règle en place, ou le compte rendu si aucune durée n'était réglée.
   */
  'recordings.setRetention': z.strictObject({
    kind: z.enum(RETENTION_KINDS),
    days: z.number().int().min(1).max(RETENTION_MAX_DAYS).nullable(),
    justification: text(2000).optional(),
    from: z.enum(RETENTION_STARTS).optional(),
  }),
  /**
   * Application automatique de la règle (R-31, mission 3) : **désactivée par défaut**, activée seulement par le
   * responsable, avec l'empreinte de l'aperçu courant (il a vu ce qui sera supprimé) ; ensuite appliquée et tracée à
   * chaque ouverture de l'espace. Changer la règle la désactive. `enabled: false` la désactive.
   */
  'recordings.setAutoRetention': z.strictObject({ kind: z.enum(RETENTION_KINDS), enabled: z.boolean(), fingerprint: z.string().min(1).max(128).optional() }),
  /**
   * Mise en route de la conservation (D-421, SEC-N15) : **une** durée pour le son et la transcription (`null` : sans
   * limite), comptée à partir du compte rendu (D-1251), justification obligatoire avec une durée, `auto` : effacement automatique à l'ouverture de l'espace. Refusé
   * (`CONFLICT`, rien de modifié) dès qu'une règle a déjà été choisie : le choix de la personne n'est jamais remplacé. Avec
   * `auto`, l'effacement automatique n'est activé que pour un genre où rien ne dépasse déjà la durée (sinon `overdue` le
   * dit : l'aperçu se revoit dans les réglages, comme `setAutoRetention`). Rien n'est effacé par cet appel.
   */
  'recordings.setupRetention': z.strictObject({
    days: z.number().int().min(1).max(RETENTION_MAX_DAYS).nullable(),
    justification: text(2000).optional(),
    auto: z.boolean(),
  }),
  /** Ce que l'application de la règle supprimerait maintenant (aucune écriture) ; empreinte à rendre à `applyRetention`. */
  'recordings.previewRetention': z.strictObject({ kind: z.enum(RETENTION_KINDS) }),
  /** Application explicite de la règle (empreinte de l'aperçu montré), tracée. */
  'recordings.applyRetention': z.strictObject({ kind: z.enum(RETENTION_KINDS), fingerprint: z.string().min(1).max(128) }),
  /**
   * Ce que l'application automatique va effacer et qui n'a pas encore été annoncé (D-1441) ; sinon ce que le bandeau de cette session vient
   * d'annoncer (`noted`) ; `null` : rien. Lecture seule.
   */
  'recordings.retentionNotice': noParams,
  /** L'annonce vient d'être **montrée** : son délai commence, sans elle rien ne s'efface tout seul. Rend ce qui est annoncé. */
  'recordings.retentionNoticeShown': noParams,
  /** État d'une réunion : notice, participants, accords, enregistrements, transcriptions, extractions. */
  'recordings.meeting': z.strictObject({ meetingId: idSchema }),
  /** Accord (ou refus, ou retrait) d'enregistrement pour une réunion, après affichage de la notice. */
  'recordings.recordConsent': z.strictObject({
    meetingId: idSchema,
    decision: z.enum(['granted', 'refused', 'withdrawn']),
    /** Les participants ont reçu l'information (notice). Obligatoire pour accorder. */
    participantsInformed: z.boolean(),
    note: text(2000).optional(),
  }),
  /** Import d'un fichier audio existant (pas de capture dans ce lot) : exige un accord d'enregistrement en vigueur. */
  'recordings.importAudio': z.strictObject({ meetingId: idSchema, sourcePath: z.string().min(1).max(4096) }),
  /**
   * Import d'une transcription fournie par un tiers (mandat D-288, point 1 ; RD-1e) : `.vtt`, `.srt`, `.txt` ou `.docx` Teams (US-041, D-355), lue par
   * `core/recordings/transcript-import.ts`. Exige l'accord d'enregistrement en vigueur de la réunion **et** la provenance
   * saisie (plateforme, qui a autorisé la collecte, date facultative). Aucune copie du fichier : son nom, sa taille et son
   * empreinte seulement ; une ligne `recordings` sans son (`source: 'transcript'`) et sa transcription version 1.
   */
  'recordings.importTranscript': z.strictObject({
    meetingId: idSchema,
    sourcePath: z.string().min(1).max(4096),
    /** Plateforme de la séance : Teams, Zoom, Meet ou autre (texte court saisi). */
    platform: z.string().trim().min(1, 'Indiquez la plateforme de la séance.').max(60),
    /** Qui a autorisé la collecte (nom saisi). */
    authorizedBy: z.string().trim().min(1, 'Indiquez qui a autorisé la collecte.').max(200),
    /** Date de l'autorisation (AAAA-MM-JJ), facultative. */
    authorizedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.').refine(isIsoDate, 'Cette date n’existe pas au calendrier.').nullable().optional(),
    language: z.string().trim().regex(/^[a-z]{2}$/).optional(),
  }),
  /** Enregistrements (d'un projet, d'une réunion). */
  'recordings.list': z.strictObject({ projectId: idSchema.optional(), meetingId: idSchema.optional() }).optional(),
  /** Données exactes qui seraient envoyées au moteur de transcription (aucun envoi) ; empreinte. */
  'recordings.previewSend': z.strictObject(sendInput),
  /**
   * Envoi confirmé : exige l'accord d'enregistrement en vigueur ; accord d'envoi tracé (jeton à usage unique, lié au
   * poste qui l'émet, valable 15 minutes), puis transcription par `providers.transcribe`. Résultat non conservé si,
   * avant sa réception, l'accord d'enregistrement a été retiré ou refusé (même redonné depuis) ou l'audio supprimé par
   * la conservation ; trace `discarded` ou `failed` avec la cause en donnée (`cause`).
   */
  'recordings.transcribe': z.strictObject({
    ...sendInput,
    fingerprint: z.string().min(1).max(128),
    consent: z.literal(true),
    /**
     * Moteur embarqué seulement (`local-sherpa`, R-34) : l'audio décodé par l'écran en WAV PCM 16 bits mono 16 kHz
     * (borné par `LOCAL_STT_MAX_WAV_BYTES`), écrit dans le dossier des enregistrements le temps de la transcription,
     * puis effacé. Refusé pour un moteur externe ; exigé pour un moteur embarqué.
     */
    decodedWav: z.instanceof(Uint8Array).optional(),
    /** Durée de la préparation du son par l'écran (millisecondes) : sert au seul mode de mesure ; bornée, jamais le son. */
    decodeMs: z.number().int().min(0).max(24 * 60 * 60 * 1000).optional(),
    /**
     * Son non gardé (mandat D-288, point 4 ; RD-4d) : le son est supprimé **après** l'enregistrement de la transcription
     * réussie (jamais après un échec, une annulation ou un résultat non conservé). Refusé avant l'envoi si le son de cet
     * enregistrement est partagé.
     */
    dropAudio: z.literal(true).optional(),
  }),
  /**
   * Avancement de la transcription du poste en cours pour cet enregistrement (`null` si rien ne tourne ou si c'est
   * celle d'un autre).
   */
  'recordings.transcriptionProgress': z.strictObject({ recordingId: idSchema }),
  /**
   * Annule la transcription du poste en cours : le moteur est arrêté, rien n'est conservé (`CANCELLED` à l'appel qui
   * transcrivait). `FORBIDDEN` si la transcription en cours est celle d'un autre enregistrement.
   */
  'recordings.cancelTranscription': z.strictObject({ recordingId: idSchema }),
  /** Mode de mesure (facultatif, local, désactivé par défaut) : réglage et dernières lignes (nombres seulement). */
  'recordings.measures': noParams,
  /** Active ou désactive la mesure, ou efface les lignes (administration, comme `setNotice`). */
  'recordings.setMeasure': z.strictObject({ enabled: z.boolean().optional(), clear: z.literal(true).optional() }),
  /**
   * Octets de l'audio d'un enregistrement (décodage pour le moteur embarqué, R-34) : lus après les mêmes contrôles
   * de dossier, de taille et d'empreinte que la remise au moteur ; aucun accord d'envoi requis — aucune donnée ne
   * quitte le poste (l'accord reste exigé à la transcription, jeton à usage unique).
   */
  'recordings.audioData': z.strictObject({ recordingId: idSchema }),
  /** Copie du son à l'emplacement choisi (D-1246), hors de l'Espace de travail : elle n'est pas chiffrée. */
  'recordings.exportAudio': z.strictObject({ recordingId: idSchema, targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() }),
  /**
   * Suppression par une personne (D-1246), sans attendre la durée de conservation : le son, toutes les versions des transcriptions,
   * ou les deux. Permise accord retiré et projet clôturé ; refusée dans un projet gelé et pendant une transcription du poste.
   */
  'recordings.remove': z.strictObject({ recordingIds: z.array(idSchema).min(1).max(500), what: z.enum(RECORDING_REMOVALS) }),
  /**
   * Remise de l'audio contre le jeton d'un accord d'envoi (appelée par `providers.transcribe`). Contrôles, dans cet ordre : jeton valable une seule fois, pour cet
   * enregistrement, cette connexion et ce poste, non expiré (sinon refus commun) ; audio non supprimé
   * par la conservation ; accord d'enregistrement en vigueur et aucun retrait ou refus depuis l'émission ; fichier audio
   * présent dans l'espace. Chaque refus de la remise porte sa cause en donnée (`details.cause`, liste fermée du module) ;
   * rien n'est envoyé et le jeton n'est pas consommé. Les contrôles de `providers.transcribe` après la remise (fichier
   * dans le dossier des enregistrements, taille, SHA-256) refusent avec la cause générique ; le jeton y est consommé.
   */
  'recordings.redeemSendConsent': z.strictObject({ recordingId: idSchema, configId: idSchema, consentToken: z.string().min(16).max(200) }),
  'recordings.transcript': z.strictObject({ id: idSchema }),
  /**
   * Correction à la main d'un texte transcrit (C1) : crée une **nouvelle version** de la transcription (l'original est
   * gardé, jamais modifié sur place). `segments` : le texte de **chaque** passage de l'original (mêmes index, mêmes
   * instants) ; 20 000 caractères par passage, 500 000 au total. `speaker` (D-1073) : qui parle, `null` pour l'enlever ;
   * absent, l'intervenant de l'original est repris.
   */
  'recordings.correctTranscript': z
    .strictObject({
      transcriptId: idSchema,
      segments: z.array(z.strictObject({ index: z.number().int().min(0).max(19_999), text: z.string().max(20_000), speaker: text(SPEAKER_MAX_CHARS).nullable().optional() })).min(1).max(20_000),
    })
    .refine((p) => p.segments.reduce((n, s) => n + s.text.length, 0) <= 500_000, { message: 'Le texte corrigé dépasse 500 000 caractères.' }),
  /**
   * Qui a parlé (D-1073) : sépare les voix du son **sur ce poste** et crée une nouvelle version de la transcription, où chaque
   * passage porte « Voix 1 », « Voix 2 »… La personne met les noms ensuite (`correctTranscript`). Exige l'accord
   * d'enregistrement en vigueur et le son encore gardé ; le son préparé est effacé après, aucune empreinte de voix n'est gardée.
   * `voices` : nombre de personnes qui parlent, s'il est connu.
   */
  'recordings.separateVoices': z.strictObject({
    transcriptId: idSchema,
    decodedWav: z.instanceof(Uint8Array),
    voices: z.number().int().min(VOICES_MIN).max(VOICES_MAX).optional(),
  }),
  /**
   * Envoi encore permis pour le texte de cette transcription (relu par `providers.run` avant chaque partie d'une
   * extraction et avant de conserver les propositions) : transcription non supprimée, accord d'enregistrement en
   * vigueur et aucun retrait ou refus enregistré depuis l'accord `consentId` en vigueur au début de l'envoi ; un repère
   * inconnu ou d'une autre réunion est refusé. Lecture, portée projet (cible par `transcriptId`).
   */
  'recordings.sendAllowed': z.strictObject({ transcriptId: idSchema, consentId: idSchema }),
  /**
   * Capture du micro (R-31 ; D3-6) : démarrage seulement avec l'accord d'enregistrement en vigueur ; arme le micro pour
   * cette capture (renouvelé à chaque morceau) ; fichier écrit en flux, synchronisé morceau par morceau.
   */
  'recordings.startCapture': z.strictObject({
    meetingId: idSchema,
    mimeType: z.enum(CAPTURE_MIME_TYPES),
    /** rd-0e : source du son ; absente, le micro seul (comportement d'avant). Le son du poste n'est armé que pour cette capture. */
    audioSource: z.enum(CAPTURE_AUDIO_SOURCES).optional(),
  }),
  /**
   * Morceau suivant (ordre strict `seq`, octets bruts, au plus `CAPTURE_CHUNK_MAX_BYTES`) ; accord relu à chaque morceau.
   * Capture en cours : micro réarmé avant l'écriture. Capture en pause : morceau livré en retard par l'enregistreur (audio
   * d'avant la pause) accepté sans réarmer le micro : **tout morceau reçu dans les 5 s qui suivent la pause** (horloge du
   * poste ; un écart négatif est refusé) ; refusé au-delà (la capture reste en pause).
   */
  'recordings.appendCapture': z.strictObject({
    captureId: idSchema,
    seq: z.number().int().min(0).max(10_000_000),
    chunk: z.instanceof(Uint8Array).refine((b) => b.byteLength > 0 && b.byteLength <= CAPTURE_CHUNK_MAX_BYTES, 'Morceau vide ou trop grand.'),
  }),
  /**
   * Pause (micro désarmé) et reprise (accord relu, micro réarmé). `cause: 'device'` : arrêt du périphérique, l'intervalle
   * non recueilli est marqué « panne » (RD-4f).
   */
  'recordings.pauseCapture': z.strictObject({ captureId: idSchema, cause: z.literal('device').optional() }),
  'recordings.resumeCapture': z.strictObject({ captureId: idSchema }),
  /** Arrêt : fichier publié (jamais remplacé), enregistrement créé si l'accord de départ est toujours en vigueur. */
  'recordings.stopCapture': z.strictObject({ captureId: idSchema }),
  /** Abandon : fichier partiel retiré, rien d'enregistré. */
  'recordings.abortCapture': z.strictObject({ captureId: idSchema }),
  /** Captures d'une réunion (en cours, interrompues, terminées). */
  'recordings.captures': z.strictObject({ meetingId: idSchema }),
  /** Enregistrements coupés par un arrêt de l'application, dont le son peut être gardé, toutes réunions comprises (D-1258). */
  'recordings.cutCaptures': noParams,
  /**
   * Test du micro avant la séance (mandat D-288, tranche r3-micro ; RD-1b ; décision D-304 du propriétaire) : **sans
   * accord d'enregistrement**, car rien n'est enregistré ni envoyé. `start` arme le micro du poste pour un test neuf,
   * `MICROPHONE_TEST_MAX_MS` au plus, **jamais renouvelé** (un départ avec `testId`, ou pendant un test en cours, est
   * refusé) ; refusé pendant une capture (en cours ou en pause) et dans un projet clôturé ou archivé. `stop` (avec le
   * `testId` rendu au départ) le désarme ; l'échéance le désarme seule. Aucune ligne, aucun fichier, aucun événement du
   * Journal. Seul le niveau du son est montré, par l'écran.
   */
  'recordings.testMicrophone': z.strictObject({ meetingId: idSchema, action: z.enum(['start', 'stop']), testId: idSchema.optional() }),
  /**
   * Micro ouvert pour dicter une tâche (D-1104) : même garde et mêmes refus que le test du micro, `DICTATION_MAX_MS` au plus, jamais renouvelé.
   * Rien n'est enregistré : l'écran tient le son en mémoire et le remet à `providers.dictate`. `dictationId` rendu au départ, exigé à l'arrêt.
   */
  'recordings.dictation': z.discriminatedUnion('action', [z.strictObject({ action: z.literal('start') }), z.strictObject({ action: z.literal('stop'), dictationId: idSchema })]),
  /**
   * Capture interrompue (arrêt brutal, fermeture) : `keep` publie ce qui a été synchronisé comme enregistrement partiel
   * (accord de départ toujours en vigueur), sinon le fichier partiel est supprimé.
   */
  'recordings.recoverCapture': z.strictObject({ captureId: idSchema, keep: z.boolean() }),
  /** Aperçu de l'extraction d'actions par l'assistant (données envoyées) et extractions déjà faites pour cette version. */
  'recordings.previewExtraction': z.strictObject(extractionInput),
  /** Extraction confirmée : propositions du noyau (source : la réunion). `confirmRepeat` si déjà faite pour cette version. */
  'recordings.extractActions': z.strictObject({ ...extractionInput, fingerprint: z.string().min(1).max(128), confirmRepeat: z.boolean().optional() }),
} as const;

/* ------------------------------------------------------------------ Résultats */

export interface RetentionRule {
  kind: RetentionKind;
  /** Durée en jours, `null` : aucune règle (rien n'est supprimé). */
  days: number | null;
  /** Départ de la durée (D-1251) ; `created` pour une règle enregistrée avant ce choix. */
  from: RetentionStart;
  justification: string | null;
  setBy: string | null;
  setAt: string | null;
  /** Application automatique à l'ouverture de l'espace : `null` = désactivée (défaut). */
  auto: { enabledBy: string; enabledAt: string } | null;
  /** Dernière application automatique. */
  lastAutoRun: { at: string; deleted: number } | null;
}

/**
 * Échéance de conservation d'un son ou d'une transcription (D-421) : `dueAt` = départ + durée de la règle en vigueur ;
 * `automatic` : l'effacement automatique est activé (sinon il attend une application à la main). `since` : départ retenu pour cet
 * élément (D-1251) ; `no_minutes` : la règle part du compte rendu, mais aucun n'est publié.
 */
export interface RetentionDue {
  dueAt: string;
  days: number;
  since: RetentionStart | 'no_minutes';
  automatic: boolean;
  /** Le projet est gelé (D-1440) : rien n'y est effacé. Absent sinon. */
  held?: true;
}

/** Annonce avant l'effacement automatique (D-1441). */
export interface RetentionNoticeToShow {
  sounds: number;
  transcripts: number;
  /** Réunions concernées. */
  meetings: number;
  /** Premier jour où quelque chose peut partir, et le jour du dernier élément. */
  eraseOn: string;
  lastOn: string;
  /** Déjà notée : son délai court. */
  noted: boolean;
}

/** Résultat de la mise en route de la conservation (D-421). */
export interface RetentionSetup {
  settings: RecordingSettings;
  /** Genres dont l'effacement automatique a été activé. */
  autoEnabled: RetentionKind[];
  /** Genres dont des éléments dépassent déjà la durée : effacement automatique non activé, aperçu à revoir. */
  overdue: { kind: RetentionKind; count: number }[];
}

export interface RecordingSettings {
  notice: RecordingNotice | null;
  retention: Record<RetentionKind, RetentionRule>;
  limits: { maxBytes: number; extensions: string[]; maxUploadBytes: number };
  /** Rappels affichés : sauvegardes, conformité. */
  notes: string[];
}

export interface RecordingConsent {
  id: string;
  meetingId: string;
  kind: 'recording' | 'external_send';
  decision: 'granted' | 'refused' | 'withdrawn';
  participantsInformed: boolean;
  note: string | null;
  /** Envoi externe : enregistrement, connexion, destination, données envoyées, jeton utilisé ou non. */
  recordingId: string | null;
  configId: string | null;
  destination: string | null;
  dataSent: string[];
  used: boolean;
  at: string;
  by: string;
}

/** Extraction d'actions d'une transcription, propre au poste (absente du fichier de projet). */
export interface RecordingExtractionInfo {
  id: string;
  at: string;
  by: string;
  proposals: number;
}

export interface TranscriptSummary {
  id: string;
  recordingId: string;
  version: number;
  language: string | null;
  providerLabel: string;
  model: string;
  destination: string;
  characters: number;
  textSha256: string;
  createdAt: string;
  createdBy: string;
  deletedAt: string | null;
  /** Cause de la suppression du texte : règle de conservation, ou geste d'une personne (D-1246). */
  deletedBy?: 'retention' | 'by_hand' | null;
  /** Numéro de la version dont celle-ci est la correction à la main (C1) ; `null` : texte tel que rendu par le moteur. */
  correctedFrom: number | null;
  /** Extractions déjà faites pour cette version du texte. */
  extractions: RecordingExtractionInfo[];
  /**
   * Mandat D-288, rd-4g (RD-4g) : transcription **partielle** (moteur du poste annulé ou arrêté) ; fin du dernier passage
   * reçu, en millisecondes depuis le début du son. `null` ou absent : transcription complète. Une correction à la main
   * d'une partielle reste partielle.
   */
  partialUntilMs?: number | null;
  /** RD-4g : numéro de la version complète, plus récente, qui remplace cette partielle ; `null` sinon. */
  replacedBy?: number | null;
  /** RD-4g (relance 2) : vrai si la remplaçante est elle-même une partielle qui va au moins aussi loin. */
  replacedByPartial?: boolean;
  /** D-421 : échéance de la règle « Transcriptions » pour ce texte ; `null` ou absent : aucune durée, ou texte supprimé. */
  retention?: RetentionDue | null;
}

/** Genre d'un intervalle non recueilli mesuré par Project OS (RD-4f). */
export type CollectionGapKind = 'pause' | 'panne' | 'interruption';

/**
 * Intervalle non recueilli d'une capture (RD-4f, partie collecte) : `from` heure de début (ISO) ou `null` si elle n'est
 * pas connue ; `to` heure de fin ou `null` (intervalle resté ouvert) ; `atMs` durée déjà enregistrée à son début.
 */
export interface CollectionGap {
  kind: CollectionGapKind;
  from: string | null;
  to: string | null;
  atMs: number;
}

export interface RecordingSummary {
  id: string;
  meetingId: string;
  meetingTitle: string;
  projectId: string;
  fileName: string;
  mimeType: string;
  size: number;
  sha256: string;
  createdAt: string;
  createdBy: string;
  /** Audio supprimé (les métadonnées restent) ; cause : `audioDeletedBy`. */
  audioDeletedAt: string | null;
  /** Retrait logique effectué, suppression physique restant à réessayer sur ce poste. */
  audioPurgePending?: boolean;
  transcripts: TranscriptSummary[];
  /** `audio` : un son (import ou capture) ; `transcript` : transcription importée, sans son (RD-1e). */
  source?: 'audio' | 'transcript';
  /** Provenance saisie d'une transcription importée ; `null` pour un son. */
  provenance?: { platform: string; authorizedBy: string; authorizedOn: string | null } | null;
  /** Intervalles non recueillis de la capture qui a produit l'enregistrement ; `null` : aucun relevé. */
  gaps?: CollectionGap[] | null;
  /** Cause de la suppression du son : règle de conservation, choix fait à la transcription (RD-4d), ou geste d'une personne (D-1246). */
  audioDeletedBy?: 'retention' | 'after_transcription' | 'by_hand' | null;
  /** D-421 : échéance de la règle « Audio » pour ce son ; `null` ou absent : aucune durée, son supprimé ou sans son. */
  audioRetention?: RetentionDue | null;
}

export interface MeetingRecordingState {
  meeting: { id: string; title: string; projectId: string; date: string | null };
  participants: { name: string; role: string | null }[];
  notice: RecordingNotice | null;
  /** Durée de conservation dite aux participants (D-1247) : lue dans les règles réglées, jamais tapée dans la notice. */
  noticeDuration?: string;
  /** Accord d'enregistrement en vigueur (dernière décision « accordé »), sinon `null`. */
  recordingConsent: RecordingConsent | null;
  consents: RecordingConsent[];
  recordings: RecordingSummary[];
  /** Captures du micro de la réunion (en cours, interrompues, terminées). */
  captures: CaptureSummary[];
}

/**
 * État de l'accord d'enregistrement de la réunion, affiché dans chaque aperçu d'envoi (M2-M-5) : sans accord en
 * vigueur (retiré ou refusé), aucun envoi de son audio ni de sa transcription, même avec un accord d'envoi.
 */
export interface RecordingConsentState {
  inForce: boolean;
  decision: 'granted' | 'refused' | 'withdrawn' | null;
  at: string | null;
  by: string | null;
}

/** Bilan d'une suppression par une personne ; `pending` : sons devenus inaccessibles dont le fichier reste à retirer du disque. */
export interface RecordingRemoved {
  at: string;
  sounds: number;
  transcripts: number;
  pending: number;
}

/** Octets de l'audio d'un enregistrement (moteur embarqué : décodage côté écran, R-34). */
export interface RecordingAudioData {
  fileName: string;
  mimeType: string;
  size: number;
  sha256: string;
  data: Uint8Array;
}

export interface SendPreview {
  recording: { id: string; fileName: string; mimeType: string; size: number };
  recordingConsent: RecordingConsentState;
  config: { id: string; label: string; providerLabel: string; model: string; destination: string; sendsOutside: boolean; embedded: boolean };
  language: string | null;
  /** Genres de données envoyées. */
  dataSent: string[];
  url: string;
  maxUploadBytes: number;
  /** Faux : ce modèle rend le texte sans les heures des passages (D-1255). */
  timed: boolean;
  fingerprint: string;
}

export interface TranscriptDetail extends TranscriptSummary {
  text: string;
  segments: TranscriptionSegment[];
  /**
   * Citations des actions extraites de cette transcription (Q3, ADK9-6) : gardées sur ce poste seulement
   * (`recording_excerpts`), jamais dans la proposition ; rendues seulement par `recordings.transcript`, retirées avec le texte par la conservation (MC30-M-2).
   */
  excerpts: { proposalId: string; excerpt: string; createdAt: string }[];
}

export interface ExtractionPreview {
  assistant: AssistantPreview;
  transcript: { id: string; version: number; characters: number; textSha256: string };
  previous: RecordingExtractionInfo[];
  recordingConsent: RecordingConsentState;
}

export interface CaptureSummary {
  id: string;
  meetingId: string;
  status: CaptureStatus;
  mimeType: CaptureMimeType;
  bytes: number;
  chunks: number;
  /** Durée active (hors pauses), en secondes. */
  seconds: number;
  startedAt: string;
  startedBy: string;
  endedAt: string | null;
  recordingId: string | null;
  note: string | null;
  /**
   * Capture interrompue dont la partie écrite peut être conservée : accord de départ toujours en vigueur et partie non
   * vide (M3-M-1, M3-M-5). Sinon, seule la suppression est proposée.
   */
  keepable: boolean;
  /** Intervalles non recueillis mesurés (RD-4f) ; `null` : capture ancienne sans relevé. */
  gaps?: CollectionGap[] | null;
  /**
   * rd-0e : source du son d'une capture ouverte pendant cette session de l'application ; absente pour une capture d'une
   * session précédente (la source n'est pas gardée en base : le journal la dit, au démarrage et à la conservation).
   */
  audioSource?: CaptureAudioSource;
}

/** Enregistrement coupé qui attend une décision : garder ce qui est écrit, ou non. */
export interface CutCapture {
  id: string;
  projectId: string;
  meetingId: string;
  title: string;
  startedAt: string;
  seconds: number;
}

export interface CaptureStarted extends CaptureSummary {
  limits: { chunkMaxBytes: number; maxBytes: number; maxSeconds: number; armMs: number };
}

/** Durée maximale d'un test du micro avant la séance (D-304) : 30 secondes, non renouvelée. */
export const MICROPHONE_TEST_MAX_MS = 30_000;

/** Test du micro (r3-micro) : identifiant et échéance (ISO) ; à l'arrêt, `until` est l'heure de l'arrêt. */
export interface MicrophoneTestState {
  testId: string;
  until: string;
}

export interface RetentionPreview {
  kind: RetentionKind;
  rule: RetentionRule;
  /** Éléments qui seraient supprimés maintenant. */
  candidates: { id: string; meetingTitle: string; label: string; createdAt: string }[];
  /** Éléments qui dépassent la durée, gardés parce que leur projet est gelé (D-1440). */
  held: number;
  fingerprint: string;
}

export interface RetentionRun {
  id: string;
  kind: RetentionKind;
  days: number;
  at: string;
  by: string;
  deleted: number;
  /** Fichiers retirés logiquement mais encore en attente de suppression physique. */
  pending?: number;
}

/** Audio remis au moteur contre un accord d'envoi : la demande de transcription de `catalog.ts` (D2-7), plus le fichier. */
export interface RedeemedSend extends TranscriptionRequest {
  /** Chemin à lire par `util/fs.ts`, jamais par `node:fs` : le son est chiffré (D-500). Lecture par le module `providers` seulement. */
  audioPath: string;
  sha256: string;
  projectId: string | null;
}

/** Avancement d'une transcription du poste (C2) : `percent` de 0 à 100, jamais en arrière. */
export interface TranscriptionProgress {
  recordingId: string;
  /** `voices` : séparation des voix (D-1073), sans pourcentage connu. */
  phase: 'preparing' | 'loading' | 'detecting' | 'transcribing' | 'voices' | 'cancelling';
  percent: number;
  elapsedSeconds: number;
  audioSeconds: number | null;
  cancelRequested: boolean;
}

/** Issue d'une transcription dans le journal de mesure. */
export type MeasureOutcome = 'ok' | 'vide' | 'annulée' | 'échec' | 'délai' | 'trop long';

/** Une ligne du mode de mesure : des nombres et des mots d'une liste fermée, jamais de texte, de nom ni de chemin. */
export interface TranscriptionMeasure {
  /** Instant à la minute (AAAA-MM-JJTHH:MM). */
  at: string;
  engine: 'poste' | 'service';
  audioSeconds: number | null;
  decodeSeconds: number | null;
  engineSeconds: number | null;
  totalSeconds: number | null;
  /** Durée de travail / durée du son (moteur du poste seulement). */
  ratio: number | null;
  passages: number | null;
  characters: number | null;
  outcome: MeasureOutcome;
  /** Genre d'erreur de la liste fermée du moteur (`timeout`, `crashed`…), si l'issue n'est pas `ok` ou `vide`. */
  errorKind: string | null;
}

export interface TranscriptionMeasures {
  enabled: boolean;
  rows: TranscriptionMeasure[];
  /** Médiane des rapports mesurés (moteur du poste, issue `ok`), `null` tant qu'il n'y en a pas. */
  medianRatio: number | null;
  /** Description du poste : système, cœurs, mémoire (comme la trousse de mesure de M). */
  station: { system: string; cores: number; memoryMb: number };
}

export interface RecordingsResults {
  'recordings.settings': RecordingSettings;
  'recordings.setNotice': RecordingSettings;
  'recordings.setRetention': RecordingSettings;
  'recordings.setupRetention': RetentionSetup;
  'recordings.setAutoRetention': RecordingSettings;
  'recordings.previewRetention': RetentionPreview;
  'recordings.applyRetention': RetentionRun;
  'recordings.retentionNotice': RetentionNoticeToShow | null;
  'recordings.retentionNoticeShown': RetentionNoticeToShow | null;
  'recordings.meeting': MeetingRecordingState;
  'recordings.recordConsent': MeetingRecordingState;
  'recordings.importAudio': RecordingSummary;
  /** `importRemark` : ce qui n'a pas pu être lu dans le fichier, en clair (D-1409) ; absent : tout l'a été. */
  'recordings.importTranscript': RecordingSummary & { importRemark?: string };
  'recordings.list': RecordingSummary[];
  'recordings.previewSend': SendPreview;
  'recordings.audioData': RecordingAudioData;
  'recordings.exportAudio': { path: string; size: number; replaced: boolean };
  'recordings.remove': RecordingRemoved;
  'recordings.transcribe': TranscriptDetail;
  'recordings.transcriptionProgress': TranscriptionProgress | null;
  'recordings.cancelTranscription': { cancelled: boolean };
  'recordings.measures': TranscriptionMeasures;
  'recordings.setMeasure': TranscriptionMeasures;
  'recordings.redeemSendConsent': RedeemedSend;
  'recordings.startCapture': CaptureStarted;
  'recordings.appendCapture': CaptureSummary;
  'recordings.pauseCapture': CaptureSummary;
  'recordings.resumeCapture': CaptureSummary;
  'recordings.stopCapture': RecordingSummary;
  'recordings.abortCapture': CaptureSummary;
  'recordings.captures': CaptureSummary[];
  'recordings.cutCaptures': CutCapture[];
  'recordings.testMicrophone': MicrophoneTestState;
  'recordings.dictation': { dictationId: string; until: string };
  'recordings.recoverCapture': CaptureSummary;
  'recordings.sendAllowed': { allowed: boolean; reason: string | null };
  'recordings.transcript': TranscriptDetail;
  'recordings.correctTranscript': TranscriptDetail;
  'recordings.separateVoices': TranscriptDetail;
  'recordings.previewExtraction': ExtractionPreview;
  'recordings.extractActions': AssistantRunResult;
}

export type RecordingsApi = ModuleApi<typeof recordingsParams, RecordingsResults>;

/**
 * Mandat D-288, rd-4g (RD-4g) : détail ajouté à l'erreur de `recordings.transcribe` (code inchangé : `CANCELLED` ou
 * `CONFLICT`, genre `kind` du moteur gardé) quand les passages reçus avant l'arrêt ont été gardés comme transcription partielle.
 */
export interface PartialTranscriptKept {
  partialTranscriptId: string;
  partialVersion: number;
  partialUntilMs: number;
}

/**
 * RD-4g : suffixe du relevé des passages reçus du moteur du poste, écrit à côté du fichier de travail (`<son>.wav` + suffixe)
 * pendant la transcription, lu par `recordings.transcribe` à l'arrêt, puis effacé avec le fichier de travail.
 */
export const LOCAL_STT_PASSAGES_SUFFIX = '.passages.jsonl';

/** RD-4g : « jusqu’à 12 min » (minutes entières reçues), « jusqu’à 45 s » sous la minute, « jusqu’à 1 h 05 min » au-delà d'une heure. */
export function partialUntilLabel(ms: number): string {
  const s = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  if (s < 60) return `jusqu’à ${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `jusqu’à ${m} min`;
  return `jusqu’à ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/**
 * Mandat D-288, rd-4g (relance 1) : phrase portée par le compte rendu préparé depuis une transcription partielle (à la fin du
 * texte reçu) et par la copie partagée d'une partielle (en tête) : « Transcription partielle (jusqu’à 12 min) : la suite de la
 * réunion n’a pas été transcrite. »
 */
export function partialSpokenSentence(untilMs: number): string {
  const until = partialUntilLabel(untilMs);
  return `Transcription partielle (${until}) : la suite de la réunion n’a pas été transcrite.`;
}

/**
 * Mention portée par une proposition tirée d'une transcription, à la place de la citation (R-35, Q3) : le texte de
 * l'enregistrement ne quitte jamais le poste, ni dans un fichier d'échange de projet.
 */
export const UNSHARED_RECORDING_MENTION = 'issue d’un enregistrement non partagé';
