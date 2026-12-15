/**
 * Constructeurs de contexte des assistants « Projet » et « Administration » — interface **interne** au module
 * `providers`, non partagée (fiche `assistants-projet-admin`, §2.7). Le serveur assemble le contexte :
 * l'écran ne donne que la question et le périmètre ; chaque lecture passe par le dispatcher (`ctx.app.call`), donc par
 * les contrôles et les filtres du compte appelant, et est **notée** sans contenu (`{ method, params }`) pour être relue
 * après la réponse (T1, T2) et à la relecture des réponses gardées (T6).
 *
 * Le constructeur du Projet assemble le contexte dans `contexts/project.ts`, celui de l'Administration dans
 * `contexts/admin.ts`.
 */
import type { AskInput } from '../../../../core/contracts/api/providers';
import type { AskAssistantKind, DataKind } from '../../../../core/providers';
import type { DataClassKey } from '../../../../core/providers/data-classes';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { AskPersonChoice } from '../../../../core/providers/ask-proposals';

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
  /** Type de l'objet (changements proposés, D-324) ; absent pour une clé de méthode. */
  typeKey?: string;
  /** Ligne envoyée (données entre balises, ordre stable). */
  line: string;
  /** Assistant « Tous les projets » (D-354) : projet de l'élément, ouvrable depuis une source vérifiée. */
  projectId?: string;
  /** Assistant « Tous les projets » (D-354) : désignation lisible montrée à côté de la source vérifiée. */
  label?: string;
}

/** Contexte assemblé pour une demande (rien n'est envoyé par le constructeur). */
export interface AskContext {
  assistant: AskAssistantKind;
  /** Projet de la demande ; `null` pour l'Administration. */
  projectId: string | null;
  /** Assistant « Tous les projets » (D-354) : projets dont des données partent (masquage des noms de chacun). */
  projectIds?: string[];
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
  /**
   * Changements que l'assistant Projet peut proposer (D-324) : méthode du projet, présente seulement si le projet se
   * modifie et que les consignes sont parties. Absent : la réponse n'est lue que comme une réponse. `people` (D-332) : fiches
   * nommées dans les consignes, parmi lesquelles seules un responsable peut être repris (classe « Personnes » cochée).
   */
  proposable?: { method: MethodDefinition; people?: AskPersonChoice[] };
}

/** Appel imbriqué par le dispatcher (contrôles et filtres du compte appelant compris). */
export type ContextCall = (method: string, params: unknown) => Promise<unknown>;

/** Constructeur de contexte d'un assistant. */
export interface ContextBuilder {
  assistant: AskAssistantKind;
  /**
   * `options.token` : jeton du délimiteur d'un aperçu, repris à l'envoi pour que le corps envoyé soit celui de l'aperçu.
   * `options.classes` (T15) : classes de données cochées par l'administrateur et couvertes par l'accord de la connexion ;
   * absent : aucune (le minimum seul). Un constructeur qui ne lit pas de champs d'éléments l'ignore. `options.today` : jour
   * local du poste (AAAA-MM-JJ), utilisé par l'assistant « Tous les projets » (retards, jalons).
   */
  build(input: AskInput, call: ContextCall, options?: { token?: string; classes?: readonly DataClassKey[]; today?: string }): Promise<AskContext>;
}
