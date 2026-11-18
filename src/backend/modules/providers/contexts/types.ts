/**
 * Constructeurs de contexte des assistants « Projet » et « Administration » — interface **interne** au module
 * `providers`, non partagée (fiche `assistants-projet-admin` v8, §2.7, tranche T0). Le serveur assemble le contexte :
 * l'écran ne donne que la question et le périmètre ; chaque lecture passe par le dispatcher (`ctx.app.call`), donc par
 * les contrôles et les filtres du compte appelant, et est **notée** sans contenu (`{ method, params }`) pour être relue
 * après la réponse (T1, T2) et à la relecture des réponses gardées (T6).
 *
 * T0 : bouchons (`UNSUPPORTED`). T1b : le constructeur du Projet assemble le contexte (`contexts/project.ts`) ; celui de
 * l'Administration reste un bouchon jusqu'à T2.
 */
import type { AskInput } from '../../../../core/contracts/api/providers';
import type { AskAssistantKind, DataKind } from '../../../../core/providers';
import type { DataClassKey } from '../../../../core/providers/data-classes';

/** Lecture faite pour assembler le contexte, notée sans contenu (relue par `ctx.app.checkAccess`). */
export interface ContextRead {
  method: string;
  params: unknown;
}

/** Élément du contexte envoyé, avec sa référence exacte (une source citée n'est « vérifiée » que si elle y figure). */
export interface ContextEntry {
  ref: string;
  /** Objet du projet ouvrable depuis une source vérifiée ; `null` pour une clé de méthode. */
  itemId: string | null;
  /** Ligne envoyée (données entre balises, ordre stable). */
  line: string;
}

/** Contexte assemblé pour une demande (rien n'est envoyé par le constructeur). */
export interface AskContext {
  assistant: AskAssistantKind;
  /** Projet de la demande ; `null` pour l'Administration. */
  projectId: string | null;
  /** Genres de données que le contexte contient (relus contre l'accord avant tout réseau). */
  kinds: DataKind[];
  entries: ContextEntry[];
  /** Texte exact envoyé comme message de l'utilisateur (instructions, données entre balises, question). */
  text: string;
  /** Mentions fixes montrées à l'aperçu. */
  notices: string[];
  /** Mention à rendre aussi dans la réponse ; `null` si le contexte est complet. */
  partialNotice: string | null;
  /** Éléments envoyés, par type (ou par méthode), et leur nombre. */
  sent: { label: string; count: number }[];
  /** Éléments non envoyés (bornes : type et nombre ; droit manquant : nom seul, nombre nul) ; même union que `AskPreview.notSent`. */
  notSent: ({ label: string; reason: 'limit'; count: number } | { label: string; reason: 'unreadable'; count: null })[];
  reads: ContextRead[];
  /**
   * Classes de données du réglage de l'espace appliquées à ce contexte (T15 ; assistant Projet seulement) : relues après
   * la réponse — une classe qui n'est plus cochée, ou dont l'accord de la connexion a disparu, et la réponse n'est pas
   * conservée. Absent ou vide : le minimum seul.
   */
  classes?: DataClassKey[];
  /**
   * Garde d'envoi facultative (C1 : accord d'enregistrement de la réunion) : rend la raison d'un envoi qui n'est plus
   * permis, `null` si l'envoi reste permis. Appelée avant l'envoi puis après la réponse (réponse alors non conservée).
   */
  sendGuard?: (call: ContextCall) => Promise<string | null>;
}

/** Appel imbriqué par le dispatcher (contrôles et filtres du compte appelant compris). */
export type ContextCall = (method: string, params: unknown) => Promise<unknown>;

/** Constructeur de contexte d'un assistant. */
export interface ContextBuilder {
  assistant: AskAssistantKind;
  /**
   * `options.token` : jeton du délimiteur d'un aperçu, repris à l'envoi pour que le corps envoyé soit celui de l'aperçu.
   * `options.classes` (T15) : classes de données cochées par l'administrateur et couvertes par l'accord de la connexion ;
   * absent : aucune (le minimum seul). Un constructeur qui ne lit pas de champs d'éléments l'ignore.
   */
  build(input: AskInput, call: ContextCall, options?: { token?: string; classes?: readonly DataClassKey[] }): Promise<AskContext>;
}
