/**
 * CONTRAT DE MODULE « recordingShares » — **squelette publié par la coordination** (lot de contrat unique K-14, 2026-10-02 ;
 * revue `docs/chantiers/controle/revues/2026-10-02-revue-ADR-K8-r4.md` et ses suites ; `docs/CONTRACTS.md` §9), puis
 * attribué au chantier M — Fournisseurs (UC-30, UC-31, UC-42 ; décisions R-31, R-35). Les méthodes sont préfixées par
 * `recordingShares.` (espace distinct de `recordings.*`, qui reste non capté, ADK9-3). Après l'attribution, seul le
 * responsable du module modifie ce fichier (ajouts additifs ; tout changement des règles ci-dessous passe par la
 * coordination).
 *
 * Partage d'une **transcription** entre les postes d'une équipe, au choix de l'auteur (R-35) : non partagé par défaut ;
 * le responsable de l'espace autorise (portées), l'auteur de l'enregistrement choisit à chaque réunion ; arrêt ou
 * suppression partout par l'auteur ou le responsable ; copie remise aux seuls comptes qui lisent le projet.
 *
 * Règles du lot (communes à K et M) :
 * - **aucun texte dans les paramètres d'une opération** ni dans les lignes répliquées : ni texte issu de
 *   l'enregistrement (transcription, citation), ni titre ni date de réunion, ni date de l'enregistrement (K14-12,
 *   R-46 D confirmée, `docs/CONTRACTS.md` §9.1 point 1) ; métadonnées seulement (identifiants, dates d'état et
 *   d'autorisation, auteur, empreinte, taille, règle de conservation dont sa justification, seul texte libre admis,
 *   saisi pour R-31, « visible de toute l'équipe » dit à la saisie) ; le titre et la date voyagent **dans le contenu**
 *   (`RecordingShareEnvelope`), servi aux seuls lecteurs ; **ni dans `events.data`** écrit par un gestionnaire
 *   capté (identifiants seulement, K14L-5) ; garde-fou par type des paramètres captés (`tests/unit/contrat-k14.test.ts`) ;
 * - **une seule règle d'identifiants** (K14-13) : les identifiants des lignes répliquées (partage, demande) sont créés par
 *   le gestionnaire (`session.newEntityId()`) et imposés au rejeu par `createdIds` ; aucun `shareId` ni `grantId` en
 *   paramètre d'une création ;
 * - **gestionnaires enregistrés par le module backend `recordings`** (M), qui déclare `sharedContent`
 *   (`src/backend/modules/types.ts`) et range les lectures dans `uncapturedMethods` (`RECORDING_SHARE_READ_METHODS`) ;
 *   aucun module backend `recordingShares`. Tant que M ne les a pas enregistrés, toute méthode répond `UNSUPPORTED`
 *   (« Opération inconnue ») avant tout contrôle ; le catalogue d'accès porte les précisions des 16 méthodes
 *   (`docs/CONTRACTS.md` §9.5, commit de contrat de K `32639d5`, `src/core/access/catalog.ts`), que les gestionnaires
 *   de M complètent par leurs propres contrôles (auteur, enregistrement du projet donné, MC31-K14C-8 et -9) ;
 * - **méthodes « file seulement »** (`RECORDING_SHARE_QUEUE_ONLY_METHODS`) : nées de la file du poste
 *   (`sharedContent.outboxTable`) ou du rejeu, jamais d'un geste direct : à l'origine, le gestionnaire exige l'élément de
 *   file correspondant — même méthode, mêmes paramètres **et compte choisi = compte attendu de l'élément**
 *   (`outboxCallMatches` de `src/core/contracts/capture.ts`, K14L-3) — et le retire dans sa transaction ; sinon
 *   `FORBIDDEN`, cause `queue_only` (K14-8) ;
 * - **refus** : codes existants (`VALIDATION`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `UNSUPPORTED`) avec
 *   `details.cause` pris dans `RECORDING_SHARE_REFUSALS` (liste fermée) ;
 * - **rejeu** (`session.callInfo().replayed`) : aucune table propre au poste lue ni écrite ; auteur = compte de
 *   l'opération ;
 * - **échéance de `retire`** (K14-13, K14L-4) : contrôlée à l'origine (appel non rejoué, horloge du poste) et au point
 *   (`callInfo().replaySource === 'point'`, horloge du point), toujours sur `session.clockNow()`, jamais sur `now()`
 *   (heure de l'opération pendant un rejeu) ; **jamais** au rejeu, sur un poste, d'une opération reçue du point
 *   (`replaySource === 'received'` : le point fait foi) ; rejeu sans source dite (`null`) : contrôlée, règle du point ;
 * - **audio** : admis depuis que les fichiers par empreinte (C5) sont livrés — mêmes règles que la transcription
 *   (autorisation, accord, conservation, arrêt, purge) ; borne propre `RECORDING_SHARE_AUDIO_MAX_BYTES` ; l'ajout
 *   de `audio` à `RECORDING_SHARE_KINDS` est additif (un poste ancien présente une sorte inconnue comme un échec
 *   reçu ; la cause de refus `audio_until_c5` est gardée pour l'historique, plus jamais émise).
 */
import { z } from 'zod';
import { SHA256_HEX, type SharedContentState, type SharedCopyState } from '../capture';
import { PosError } from '../errors';
import { SHARED_CONTENT_MAX_BYTES } from '../../sync/protocol';
import { fieldValuesSchema, idSchema, noParams, type ModuleApi } from './common';
import type { Proposal } from '../entities';

/** Sortes de contenu partageables : transcription ; audio (ajout après C5, borné par `RECORDING_SHARE_AUDIO_MAX_BYTES`). */
export const RECORDING_SHARE_KINDS = ['transcript', 'audio'] as const;
export type RecordingShareKind = (typeof RECORDING_SHARE_KINDS)[number];

/**
 * Borne de l'audio utile d'un partage `audio` (octets du fichier, hors en-tête d'enveloppe ; choix réversible de la
 * coordination : ~3 h d'enregistrement Opus/WebM à 64–80 kbit/s, sous la borne de transport `CONTENT_MAX_BYTES`).
 * Le module refuse avant l'envoi ; le transport n'impose que `CONTENT_MAX_BYTES`.
 */
export const RECORDING_SHARE_AUDIO_MAX_BYTES = 96 * 1024 * 1024;

/**
 * Borne de l'enveloppe complète déposée pour un partage `audio` (octets utiles + en-tête JSON, ~8 Kio de marge :
 * titre ≤ 500 caractères, nom et type MIME). Employée pour `publish.sizeBytes` et la borne déclarée `maxContentBytes`.
 */
export const RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES = RECORDING_SHARE_AUDIO_MAX_BYTES + 8192;

/**
 * Causes de refus (`details.cause`), liste fermée : mode individuel ; aucune autorisation du responsable ; portée qui ne
 * couvre pas l'enregistrement ; compte qui n'est pas l'auteur ; auteur inconnu (anciennes lignes, ADK9-4) ; accord
 * retiré ; contenu trop volumineux (`SHARED_CONTENT_MAX_BYTES`) ; partage qui n'est plus actif ; échéance non atteinte
 * (`retire`) ; audio avant C5 ; méthode « file seulement » appelée directement (K14-8).
 */
export const RECORDING_SHARE_REFUSALS = [
  'individual_mode',
  'no_authorization',
  'scope',
  'not_author',
  'unknown_author',
  'consent_withdrawn',
  'too_large',
  'not_active',
  'deadline_not_reached',
  'audio_until_c5',
  'queue_only',
  /**
   * Publication de propositions (EC-54) : l'extraction est déjà publiée (ou a déjà produit ses propositions), ou les
   * propositions de l'appel ne sont plus celles présentées (écran à recharger).
   */
  'already_published',
  'drafts_mismatch',
] as const;
export type RecordingShareRefusal = (typeof RECORDING_SHARE_REFUSALS)[number];

/** Mention portée par une proposition tirée d'une transcription, à la place de la citation (R-35, Q3 ; ADK9-6). */
export const UNSHARED_RECORDING_MENTION = 'issue d’un enregistrement non partagé';

/** États d'une demande d'autorisation pour un enregistrement choisi. */
export const RECORDING_SHARE_GRANT_STATES = ['pending', 'accepted', 'refused'] as const;
export type RecordingShareGrantState = (typeof RECORDING_SHARE_GRANT_STATES)[number];

/** Méthodes captées (opérations : métadonnées seulement). */
export const RECORDING_SHARE_CAPTURED_METHODS = [
  'recordingShares.setAuthorization',
  'recordingShares.requestGrant',
  'recordingShares.decideGrant',
  'recordingShares.publish',
  'recordingShares.stop',
  'recordingShares.stopAsManager',
  'recordingShares.purge',
  'recordingShares.purgeAsManager',
  'recordingShares.flagConsentWithdrawn',
  'recordingShares.retire',
  'recordingShares.setAutoRetention',
  'recordingShares.publishProposals',
] as const;

/** Lectures, jamais captées : M les déclare dans `uncapturedMethods` du module `recordings`. */
export const RECORDING_SHARE_READ_METHODS = [
  'recordingShares.authorization',
  'recordingShares.grants',
  'recordingShares.list',
  'recordingShares.received',
  'recordingShares.content',
  'recordingShares.copyFile',
  'recordingShares.preview',
  'recordingShares.autoRetention',
  'recordingShares.retireNow',
] as const;

/** Méthodes « file seulement » : jamais d'un geste direct de l'interface (K14-8). */
export const RECORDING_SHARE_QUEUE_ONLY_METHODS = ['recordingShares.flagConsentWithdrawn', 'recordingShares.retire'] as const;

/**
 * Dates d'effet d'un nouveau réglage (MC35-M-2), calculées à l'origine par l'écran : portée inactive → `null` ; portée
 * qui reste active → sa date d'effet en vigueur ; portée (ré)activée → `at` (heure du réglage).
 */
export function authorizationSinces(
  current: { future: { active: boolean; since: string | null }; past: { active: boolean; since: string | null } } | null,
  next: { future: boolean; past: boolean },
  at: string,
): { futureSince: string | null; pastSince: string | null } {
  const one = (active: boolean, was: { active: boolean; since: string | null } | undefined) => (active ? (was?.active && was.since ? was.since : at) : null);
  return { futureSince: one(next.future, current?.future), pastSince: one(next.past, current?.past) };
}

/** Durée maximale saisissable d'une règle de conservation portée (jours) : une borne de saisie, pas une règle. */
export const RECORDING_SHARE_RETENTION_MAX_DAYS = 36_500;

/** Borne de saisie du nombre de propositions publiées en un seul appel (EC-54 ; une extraction en produit peu). */
export const RECORDING_SHARE_PUBLISH_PROPOSALS_MAX = 50;

/** Formats des dates et heures des paramètres (date d'une réunion ; heure ISO 8601 UTC). */
export const RECORDING_SHARE_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const RECORDING_SHARE_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

const isoDate = z.string().regex(RECORDING_SHARE_DATE_PATTERN, 'Date attendue au format AAAA-MM-JJ.');
const isoTimestamp = z
  .string()
  .regex(RECORDING_SHARE_TIMESTAMP_PATTERN, 'Heure attendue au format ISO 8601 UTC.')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Heure invalide.');
const sha256Schema = z.string().regex(SHA256_HEX, 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).');
const shareRef = z.strictObject({ shareId: idSchema });

/**
 * Portée invoquée par un partage (MC31-M-1, choix réversible R-42) : `future` (enregistrement créé après la date d'effet
 * de la portée « à venir »), `past` (créé avant celle de la portée « anciens »), `grant` (enregistrement choisi, demande
 * acceptée). **Calculée à l'origine** d'après la date de création de l'enregistrement, qui ne part pas (R-46 D : titre
 * et date de la réunion réservés aux lecteurs du projet) ; au rejeu, seule la portée nommée est contrôlée (active dans
 * la table répliquée des autorisations, ou demande acceptée). **Limite écrite** (`docs/CONTRACTS.md` §9.1 point 1,
 * MC32-M-1) : la portée n'est vérifiable qu'à l'origine ; un auteur qui modifie son poste peut invoquer une portée qui
 * ne couvre pas l'enregistrement (risque accepté : il détient déjà le texte).
 */
export const RECORDING_SHARE_COVERING_SCOPES = ['future', 'past', 'grant'] as const;
export type RecordingShareCoveringScope = (typeof RECORDING_SHARE_COVERING_SCOPES)[number];

/**
 * Règle de conservation **portée** par le partage (R-31, ADK9-7) : durée en jours (`null` : aucune règle, rien n'est
 * retiré), justification (obligatoire avec une durée ; seul texte libre d'une opération, **visible de toute l'équipe**,
 * à dire à la saisie), échéance (ISO 8601 UTC, obligatoire avec une durée, `null`
 * sinon ; comptée **depuis le partage**, jamais depuis l'enregistrement : `dueAt − durationDays` = heure du partage,
 * `docs/CONTRACTS.md` §9.1 point 1, MC33-M-1), application automatique (seulement si le responsable l'a activée ; jamais sans durée).
 */
export const recordingShareRetentionSchema = z
  .strictObject({
    durationDays: z.number().int().min(1).max(RECORDING_SHARE_RETENTION_MAX_DAYS).nullable(),
    justification: z.string().trim().max(2000),
    dueAt: isoTimestamp.nullable(),
    automatic: z.boolean(),
  })
  .superRefine((r, ctx) => {
    if (r.durationDays === null) {
      if (r.dueAt !== null) ctx.addIssue({ code: 'custom', path: ['dueAt'], message: 'Aucune échéance sans durée de conservation.' });
      if (r.automatic) ctx.addIssue({ code: 'custom', path: ['automatic'], message: 'Aucune application automatique sans durée de conservation.' });
    } else {
      if (r.dueAt === null) ctx.addIssue({ code: 'custom', path: ['dueAt'], message: 'Échéance exigée avec une durée de conservation.' });
      if (r.justification.length === 0) ctx.addIssue({ code: 'custom', path: ['justification'], message: 'Justification exigée avec une durée de conservation (R-31).' });
    }
  });
export type RecordingShareRetention = z.infer<typeof recordingShareRetentionSchema>;

export const recordingSharesParams = {
  /* ---------------------------------------------------------------- Opérations captées (métadonnées seulement) */
  /**
   * Autorisation du responsable (Q1) : portées `future` (enregistrements créés après la date d'effet) et `past` (créés
   * avant), combinables ; une portée retirée arrête les **nouveaux** partages qu'elle couvrait. Administration de l'espace.
   */
  'recordingShares.setAuthorization': z.strictObject({
    future: z.boolean(),
    past: z.boolean(),
    /**
     * Dates d'effet posées **à l'origine** et portées par l'opération (MC35-M-2, §9.4 point 5) : `null` pour une portée
     * inactive ; celle en vigueur pour une portée qui reste active ; l'heure du réglage pour une portée (ré)activée
     * (`authorizationSinces`). Vérifiées à l'origine et au point (ordre, cohérence), reprises telles quelles au rejeu
     * reçu. **Obligatoires** (réponse M-16 (a)) : la forme ancienne `{ future, past }` est refusée.
     */
    futureSince: isoTimestamp.nullable(),
    pastSince: isoTimestamp.nullable(),
  }),
  /**
   * Demande d'autorisation pour un enregistrement choisi, par son auteur : ni titre ni date de la réunion ni date de
   * l'enregistrement (K14-12, R-46 D, MC31-M-1) ; identifiant de la réunion seul (`meetingId`, MC32-M-2) : le
   * responsable voit la réunion s'il lit le projet, sinon une mention neutre. À l'origine : l'enregistrement appartient
   * au projet donné et à la réunion donnée.
   */
  'recordingShares.requestGrant': z.strictObject({ recordingId: idSchema, projectId: idSchema, meetingId: idSchema }),
  /** Décision du responsable sur une demande. */
  'recordingShares.decideGrant': z.strictObject({ grantId: idSchema, accepted: z.boolean() }),
  /**
   * Partage d'une version de la transcription par son auteur. Identifiant du partage créé par le gestionnaire (K14-13).
   * `contentSha256` et `sizeBytes` : empreinte et taille des octets **déposés au point** (l'enveloppe
   * `RecordingShareEnvelope` complète, pas le texte seul), bornée par `SHARED_CONTENT_MAX_BYTES` (refus avant l'envoi
   * et au rejeu). Ni titre ni date de la réunion, ni date de l'enregistrement (K14-12, R-46 D, MC31-M-1) : la portée
   * invoquée (`coveringScope`) est calculée à l'origine. `authorizationRef` (MC32-M-1, choix réversible R-42) :
   * référence de l'autorisation en vigueur à l'origine — identifiant de la ligne d'autorisation du responsable pour
   * `future` et `past`, de la demande acceptée pour `grant`. À l'origine : l'enregistrement appartient au projet donné,
   * compte = auteur (`created_by_account_id`), la portée invoquée couvre l'enregistrement, la référence est celle en
   * vigueur, aucun accord retiré ; au rejeu : `authorAccountId` = compte de l'opération, portée nommée contrôlée dans la
   * table répliquée, et **refus au point** d'un partage fait sous une autorisation retirée ou remplacée (référence qui
   * n'est plus celle en vigueur pour la portée invoquée, ou demande qui n'est plus acceptée).
   */
  'recordingShares.publish': z
    .strictObject({
      recordingId: idSchema,
      projectId: idSchema,
      kind: z.enum(RECORDING_SHARE_KINDS),
      /** Version de la transcription ; pour `audio` : `1` (le fichier n'est pas versionné). */
      version: z.number().int().min(1),
      /** Taille des octets déposés (l'enveloppe complète), bornée par sorte : `SHARED_CONTENT_MAX_BYTES` ou l'enveloppe audio. */
      sizeBytes: z.number().int().min(1).max(RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES),
      contentSha256: sha256Schema,
      coveringScope: z.enum(RECORDING_SHARE_COVERING_SCOPES),
      authorizationRef: idSchema,
      authorAccountId: idSchema,
      retention: recordingShareRetentionSchema,
    })
    .superRefine((p, ctx) => {
      if (p.kind === 'transcript' && p.sizeBytes > SHARED_CONTENT_MAX_BYTES) {
        ctx.addIssue({ code: 'custom', path: ['sizeBytes'], message: `Transcription bornée à ${SHARED_CONTENT_MAX_BYTES} octets.` });
      }
      if (p.kind === 'audio' && p.version !== 1) {
        ctx.addIssue({ code: 'custom', path: ['version'], message: 'Un partage audio porte la version 1 (le fichier n’est pas versionné).' });
      }
    }),
  /** Arrêt par l'auteur du partage (copies gardées et signalées, Q4). */
  'recordingShares.stop': shareRef,
  /** Arrêt par le responsable (administration de l'espace, ADK9-10). */
  'recordingShares.stopAsManager': shareRef,
  /** Arrêt et suppression des copies partout, par l'auteur (Q4). */
  'recordingShares.purge': shareRef,
  /** Arrêt et suppression des copies partout, par le responsable. */
  'recordingShares.purgeAsManager': shareRef,
  /** Retrait d'accord (Q5) : **file seulement** ; admis au rejeu pour l'auteur déclaré de la ligne. */
  'recordingShares.flagConsentWithdrawn': shareRef,
  /** Copie échue (R-31) : **file seulement** ; admis quel que soit le compte, échéance atteinte à l'heure du point. */
  'recordingShares.retire': shareRef,
  /**
   * Réglage du responsable (R-31, ADK9-7) : `retention.automatic` n'est admis à la publication que si ce réglage est
   * actif — vérifié **à l'origine seulement** (§9.1 point 1) ; la règle portée au partage fait ensuite foi partout,
   * un partage automatique existant se retire à son échéance même si le réglage est retiré ensuite. Jamais actif par
   * défaut (aucune ligne : interdit).
   */
  'recordingShares.setAutoRetention': z.strictObject({ enabled: z.boolean() }),
  /**
   * Publication des propositions tirées d'une transcription par un assistant (EC-54 ; conception §EC-54 de la fiche M).
   * En mode équipe, `recordings.extractActions` (non capté : il envoie le texte à un moteur) ne crée **pas** les
   * propositions : il les présente (brouillons propres au poste, `recording_extractions`, état « à publier »). Cet
   * appel de premier niveau, capté, les crée **dans une seule transaction** sous la décision d'accès des écritures de
   * service au nom du compte qui publie (droit de proposer sur le type visé — `proposals.create`).
   * - `extractionId` : ligne propre au poste qui porte les brouillons ; relue à l'origine seulement (au rejeu, aucune
   *   table propre au poste n'est lue ni écrite).
   * - `proposals[].proposalId` : identifiant de la proposition créée — celui porté par le brouillon dès l'extraction
   *   (identifiants imposés : ceux des paramètres), ce qui relie la citation propre au poste (`recording_excerpts`)
   *   à la proposition, identiquement sur tous les postes.
   * - `payload.title` et `payload.fields` : contenu de la proposition, répliqué (une proposition est une donnée de
   *   l'équipe à valider — **jamais** la citation ni le texte de la transcription, qui restent sur le poste).
   * - Refus partiel (choix réversible, conception (v)) : une proposition refusée (droit, type, champ) refuse **toute**
   *   la publication ; rien ne part au point ; l'écran dit laquelle.
   */
  'recordingShares.publishProposals': z.strictObject({
    extractionId: idSchema,
    projectId: idSchema,
    proposals: z
      .array(
        z.strictObject({
          proposalId: idSchema,
          targetTypeKey: z.string().min(1).max(120),
          payload: z.strictObject({ title: z.string().trim().min(1).max(500), fields: fieldValuesSchema }),
        }),
      )
      .min(1)
      .max(RECORDING_SHARE_PUBLISH_PROPOSALS_MAX),
  }),

  /* ---------------------------------------------------------------- Lectures (jamais captées) */
  /** Autorisation en vigueur (`null` : aucune). */
  'recordingShares.authorization': noParams,
  /** Demandes : toutes pour le responsable, sinon celles du compte choisi. */
  'recordingShares.grants': z.strictObject({ state: z.enum(RECORDING_SHARE_GRANT_STATES).optional() }).optional(),
  /** Partages, **masqués** selon la règle des dépendances (MC24) : en clair seulement si le compte choisi lit le projet. */
  'recordingShares.list': z.strictObject({ projectId: idSchema.optional(), recordingId: idSchema.optional() }).optional(),
  /** Copies détenues par ce poste et lisibles par le compte choisi. */
  'recordingShares.received': z.strictObject({ projectId: idSchema.optional() }).optional(),
  /** Texte d'une copie détenue (`held` seulement), présenté en texte seul, jamais interprété ; pour `audio` : métadonnées. */
  'recordingShares.content': shareRef,
  /**
   * Chemin local du fichier audio d'une copie `audio` détenue (`held` seulement) : la copie est matérialisée sous
   * `files/recordings/share-copies/` (propre au poste, jamais transportée) puis le chemin est rendu pour
   * `shell.openPath`. Mêmes conditions que `content` (lecteur du projet).
   */
  'recordingShares.copyFile': shareRef,
  /** Ce que l'auteur voit avant de partager (notice, point, lecteurs, taille et borne, conservation, portée, limites). */
  'recordingShares.preview': z.strictObject({ recordingId: idSchema, kind: z.enum(RECORDING_SHARE_KINDS) }),
  /** Réglage en vigueur de l'application automatique de la conservation (`null` : jamais réglée, interdite). */
  'recordingShares.autoRetention': noParams,
  /**
   * Application **explicite** de la conservation d'un partage échu ((c) « copie échue ») : dépose `retire` dans la
   * file du poste ; le partage est retiré à l'exécution de l'élément (échéance contrôlée à l'origine et au point).
   * Partage déjà échu porté « automatique » : même effet (un seul élément par partage).
   */
  'recordingShares.retireNow': shareRef,
} as const;

/* ------------------------------------------------------------------ Formes rendues (de départ ; extensions additives par M) */

export interface RecordingShareAuthorizationScope {
  active: boolean;
  /** Date d'effet de la portée active (ISO 8601 UTC), `null` si inactive. */
  since: string | null;
}

export interface RecordingShareAuthorization {
  future: RecordingShareAuthorizationScope;
  past: RecordingShareAuthorizationScope;
  updatedAt: string;
  updatedByAccountId: string;
}

export interface RecordingShareGrant {
  id: string;
  recordingId: string;
  projectId: string;
  /** Réunion de l'enregistrement (identifiant répliqué, MC32-M-2). */
  meetingId: string;
  /** Titre de la réunion, lu localement si le compte choisi lit le projet ; sinon `null` (mention neutre à l'écran). */
  meetingTitle: string | null;
  requestedByAccountId: string;
  requestedAt: string;
  state: RecordingShareGrantState;
  decidedByAccountId: string | null;
  decidedAt: string | null;
}

/**
 * Partage (ligne répliquée). `masked` : le compte choisi ne lit pas le projet (règle des dépendances, MC24) ; seuls
 * l'identifiant, l'auteur, l'état, les dates et les actions d'arrêt sont alors donnés, les autres champs valent `null`.
 */
export interface RecordingShare {
  id: string;
  masked: boolean;
  authorAccountId: string;
  /**
   * État de la ligne répliquée ; `refused_at_point` (lecture `list` seulement, poste d'origine, MC44-M-4 (b)) : la
   * publication locale a été refusée par le point ; la ligne reste `active` ici (rien ne l'annule localement), mais elle
   * n'est jamais montrée comme telle, et aucune action n'est proposée.
   */
  state: SharedContentState | 'refused_at_point';
  stateAt: string;
  stateByAccountId: string;
  createdAt: string;
  projectId: string | null;
  recordingId: string | null;
  kind: RecordingShareKind | null;
  version: number | null;
  sizeBytes: number | null;
  contentSha256: string | null;
  /** Date de la réunion : lue dans l'enveloppe reçue (lecteurs) ou dans la réunion (origine) ; jamais répliquée (R-46 D). */
  meetingDate: string | null;
  coveringScope: RecordingShareCoveringScope | null;
  /** Référence de l'autorisation invoquée (MC32-M-1). */
  authorizationRef: string | null;
  retention: RecordingShareRetention | null;
  /** Actions permises au compte choisi (calculées, sans effet sur le contrôle d'accès). */
  actions: { stop: boolean; stopAsManager: boolean; purge: boolean; purgeAsManager: boolean };
}

/** Copie détenue sur ce poste (table `contentTable`, ligne `received`), sans le texte. */
export interface RecordingShareCopy {
  shareId: string;
  projectId: string;
  kind: RecordingShareKind;
  sizeBytes: number;
  state: SharedCopyState;
  sharedByAccountId: string;
  sharedAt: string;
  receivedAt: string | null;
  meetingDate: string | null;
  /** Échéance de la règle portée (compte qui lit le projet seulement, même masquage que `meetingDate`), sinon `null`. */
  retentionDueAt: string | null;
  /** Annonce présentée (retrait, arrêt, accord retiré, copie échue…), sinon `null`. */
  notice: string | null;
}

/** Contenu d'une copie détenue, lu dans l'enveloppe reçue (`decodeRecordingShareEnvelope`). */
export interface RecordingShareContent {
  shareId: string;
  kind: RecordingShareKind;
  /** Texte de la transcription partagée (`transcript` seulement ; texte seul, jamais interprété). */
  text: string | null;
  /** Type MIME et nom du fichier (`audio` seulement ; octets obtenus par `copyFile`). */
  mime: string | null;
  fileName: string | null;
  /** Taille utile de l'audio en octets (`audio` seulement). */
  audioBytes: number | null;
  sharedByAccountId: string;
  sharedAt: string;
  meetingTitle: string | null;
  meetingDate: string | null;
}

/** Ce que l'auteur voit avant de partager (ADK8-8, ADK9-15). */
export interface RecordingSharePreview {
  recordingId: string;
  projectId: string;
  /** Sorte préparée (`transcript` : version de transcription ; `audio` : fichier, `version` vaut 1). */
  kind: RecordingShareKind;
  allowed: boolean;
  refusal: RecordingShareRefusal | null;
  /** Portée qui couvre l'enregistrement : à venir, anciens, enregistrement choisi. */
  coveringScope: 'future' | 'past' | 'grant' | null;
  /** Référence de l'autorisation à invoquer (`publish.authorizationRef`, MC32-M-1), `null` si rien ne couvre. */
  authorizationRef: string | null;
  /** Version de transcription qui serait partagée (la plus récente non supprimée). */
  version: number | null;
  /** Empreinte de l'enveloppe qui serait déposée (`publish.contentSha256`). */
  contentSha256: string | null;
  noticeRecipients: string;
  point: { url: string | null; profile: string | null };
  /** Nombre de comptes qui lisent le projet (`access.projectReaderCount`, K), `null` s'il n'est pas connu. */
  projectReaderCount: number | null;
  sizeBytes: number | null;
  maxBytes: number;
  retention: RecordingShareRetention | null;
  limits: string[];
}

/** Réglage en vigueur de l'application automatique de la conservation des partages (responsable, répliqué espace). */
export interface RecordingShareAutoRetention {
  enabled: boolean;
  setAt: string;
  setByAccountId: string;
}

export interface RecordingSharesResults {
  'recordingShares.setAuthorization': RecordingShareAuthorization;
  'recordingShares.requestGrant': RecordingShareGrant;
  'recordingShares.decideGrant': RecordingShareGrant;
  'recordingShares.publish': RecordingShare;
  'recordingShares.stop': RecordingShare;
  'recordingShares.stopAsManager': RecordingShare;
  'recordingShares.purge': RecordingShare;
  'recordingShares.purgeAsManager': RecordingShare;
  'recordingShares.flagConsentWithdrawn': RecordingShare;
  'recordingShares.retire': RecordingShare;
  'recordingShares.setAutoRetention': RecordingShareAutoRetention;
  'recordingShares.publishProposals': { proposals: Proposal[] };
  'recordingShares.authorization': RecordingShareAuthorization | null;
  'recordingShares.grants': RecordingShareGrant[];
  'recordingShares.list': RecordingShare[];
  'recordingShares.received': RecordingShareCopy[];
  'recordingShares.content': RecordingShareContent;
  'recordingShares.copyFile': { absolutePath: string };
  'recordingShares.preview': RecordingSharePreview;
  'recordingShares.autoRetention': RecordingShareAutoRetention | null;
  'recordingShares.retireNow': null;
}

export type RecordingSharesApi = ModuleApi<typeof recordingSharesParams, RecordingSharesResults>;

/* ------------------------------------------------------------------ Contenu déposé au point (enveloppe stricte, K14-12) */

/** Format de l'enveloppe du contenu partagé. */
export const RECORDING_SHARE_ENVELOPE_FORMAT = 'project-os/recording-share';

/**
 * Enveloppe du contenu partagé `transcript` : seuls octets déposés au point et remis aux lecteurs (UTF-8, JSON).
 * Le titre de la réunion voyage ici, jamais dans une opération (K14-12). Lecture **stricte** : taille bornée, UTF-8
 * strict, objet strict.
 */
export const recordingShareEnvelopeSchema = z.strictObject({
  format: z.literal(RECORDING_SHARE_ENVELOPE_FORMAT),
  version: z.literal(1),
  kind: z.literal('transcript'),
  meetingTitle: z.string().trim().min(1).max(500).nullable(),
  meetingDate: isoDate.nullable(),
  text: z.string().min(1),
});

/**
 * En-tête JSON d'une enveloppe `audio` (version 2) : la première ligne des octets déposés, suivie d'un `\n` puis des
 * octets bruts du fichier audio — pas de base64 (C5 « fichiers par empreinte »). `bytes` déclare la taille utile,
 * revérifiée à la lecture. Même rôle que l'enveloppe v1 : titre et date de la réunion pour les lecteurs (K14-12).
 */
export const recordingShareAudioHeaderSchema = z.strictObject({
  format: z.literal(RECORDING_SHARE_ENVELOPE_FORMAT),
  version: z.literal(2),
  kind: z.literal('audio'),
  meetingTitle: z.string().trim().min(1).max(500).nullable(),
  meetingDate: isoDate.nullable(),
  mime: z.string().trim().min(3).max(120),
  fileName: z.string().trim().min(1).max(300),
  bytes: z.number().int().min(1).max(RECORDING_SHARE_AUDIO_MAX_BYTES),
});
export type RecordingShareAudioHeader = z.infer<typeof recordingShareAudioHeaderSchema>;

/** Enveloppe v1 `transcript` (document JSON complet). */
export type RecordingShareTranscriptEnvelope = z.infer<typeof recordingShareEnvelopeSchema> & { kind: 'transcript' };

/** Enveloppe lue : v1 `transcript` (texte) ou v2 `audio` (en-tête + octets bruts). */
export type RecordingShareEnvelope = RecordingShareTranscriptEnvelope | (RecordingShareAudioHeader & { kind: 'audio'; audio: Uint8Array });

/**
 * Octets de l'enveloppe `transcript` (UTF-8), après validation : enveloppe non conforme → `VALIDATION` avec le champ
 * en cause (jamais une erreur interne, K14L-11) ; au-delà de `SHARED_CONTENT_MAX_BYTES` → `VALIDATION`, cause
 * `too_large`.
 */
export function encodeRecordingShareEnvelope(envelope: RecordingShareTranscriptEnvelope): Uint8Array {
  const parsed = recordingShareEnvelopeSchema.safeParse(envelope);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
    const first = issues[0];
    throw new PosError('VALIDATION', `Contenu à partager non conforme${first ? ` (champ « ${first.path || 'enveloppe'} » : ${first.message})` : ''}.`, { issues });
  }
  const bytes = new TextEncoder().encode(JSON.stringify(parsed.data));
  if (bytes.length > SHARED_CONTENT_MAX_BYTES) {
    throw new PosError('VALIDATION', `Transcription trop volumineuse pour être partagée (limite : ${SHARED_CONTENT_MAX_BYTES} octets).`, { cause: 'too_large', size: bytes.length });
  }
  return bytes;
}

/**
 * Octets de l'enveloppe `audio` (v2) : en-tête JSON stricte sur une ligne, `\n`, puis les octets bruts du fichier.
 * En-tête non conforme → `VALIDATION` avec le champ en cause ; total au-delà de l'enveloppe audio → `too_large`.
 */
export function encodeRecordingShareAudioEnvelope(header: RecordingShareAudioHeader, audio: Uint8Array): Uint8Array {
  const parsed = recordingShareAudioHeaderSchema.safeParse(header);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
    const first = issues[0];
    throw new PosError('VALIDATION', `Contenu à partager non conforme${first ? ` (champ « ${first.path || 'enveloppe'} » : ${first.message})` : ''}.`, { issues });
  }
  if (audio.length !== parsed.data.bytes) {
    throw new PosError('VALIDATION', 'La taille déclarée de l’audio ne correspond pas aux octets fournis.');
  }
  const head = new TextEncoder().encode(JSON.stringify(parsed.data));
  const out = new Uint8Array(head.length + 1 + audio.length);
  out.set(head, 0);
  out[head.length] = 0x0a;
  out.set(audio, head.length + 1);
  if (out.length > RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES) {
    throw new PosError('VALIDATION', `Audio trop volumineux pour être partagé (limite : ${RECORDING_SHARE_AUDIO_MAX_BYTES} octets utiles).`, { cause: 'too_large', size: out.length });
  }
  return out;
}

/**
 * Lecture stricte d'une enveloppe reçue d'un autre poste (contenu non fiable) : taille bornée par sorte, décodage
 * UTF-8 strict (`fatal`), JSON, schéma strict — v1 : document JSON complet ; v2 : en-tête JSON puis octets bruts
 * (le JSON compact d'une v1 ne contient jamais d'octet `\n` brut, la première ligne suffit à distinguer). Toute
 * anomalie : `VALIDATION`, rien n'est rendu. Le texte est ensuite montré en texte seul, jamais interprété.
 */
export function decodeRecordingShareEnvelope(bytes: Uint8Array): RecordingShareEnvelope {
  if (bytes.length > RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES) {
    throw new PosError('VALIDATION', 'Contenu reçu trop volumineux : ignoré.', { cause: 'too_large', size: bytes.length });
  }
  const nl = bytes.indexOf(0x0a);
  if (nl > 0 && nl <= 4096) {
    let raw: unknown;
    try {
      raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, nl)));
    } catch {
      raw = undefined;
    }
    const head = recordingShareAudioHeaderSchema.safeParse(raw);
    if (head.success) {
      const audio = bytes.subarray(nl + 1);
      if (audio.length !== head.data.bytes) throw new PosError('VALIDATION', 'Contenu reçu tronqué ou rallongé (taille déclarée différente) : ignoré.');
      return { ...head.data, audio };
    }
  }
  if (bytes.length > SHARED_CONTENT_MAX_BYTES) {
    throw new PosError('VALIDATION', 'Contenu reçu trop volumineux : ignoré.', { cause: 'too_large', size: bytes.length });
  }
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new PosError('VALIDATION', 'Contenu reçu illisible (UTF-8 ou JSON invalide) : ignoré.');
  }
  const parsed = recordingShareEnvelopeSchema.safeParse(raw);
  if (!parsed.success) throw new PosError('VALIDATION', 'Contenu reçu non conforme au format du partage : ignoré.');
  return parsed.data;
}
