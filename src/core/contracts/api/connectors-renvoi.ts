/**
 * CONTRAT « renvoi vers l'outil » (D-589, UC-39), réuni dans `connectors.ts`. Méthodes `connectors.writeback…`.
 *
 * - Désactivé par défaut ; activé par la personne, avec les champs permis et la correspondance des statuts qu'elle confirme.
 * - `writebackPrepare` relit les enregistrements dans l'outil et montre ancien et nouveau ; **aucune écriture dans l'outil**.
 * - `writebackApply` n'accepte que l'empreinte de la préparation montrée, une seule fois, pendant dix minutes. Aucune politique
 *   « sans confirmation » n'existe.
 * - Chaque enregistrement est une unité. Une issue inconnue n'est jamais renvoyée d'elle-même : la préparation suivante la relit.
 * - Aucune réponse ne porte un secret ni un texte d'erreur de l'outil.
 */
import { z } from 'zod';
import { idSchema, revSchema } from './common';

const target = z.string().regex(/^(title|state|field:[a-z][a-z0-9_]*)$/).max(80);
const line = z.string().max(200).regex(/^[^\r\n]*$/);
const statusSchema = z.strictObject({ value: line.min(1), label: line.min(1), ref: line.min(1).max(100) });
export type WritebackStatus = z.infer<typeof statusSchema>;

export const writebackChoicesSchema = z.strictObject({
  /** Conflits tranchés : élément → champ → envoyer la valeur de Project OS, ou garder celle de l'outil. */
  conflicts: z.record(idSchema, z.record(target, z.enum(['send', 'keep']))).optional(),
  /** Éléments à créer dans l'outil : `ask` (chercher d'abord un doublon), `create` (créer malgré tout), ou relier à cet identifiant. */
  create: z.record(idSchema, z.union([z.enum(['ask', 'create']), z.strictObject({ link: line.min(1) })])).optional(),
});
export type WritebackChoices = z.infer<typeof writebackChoicesSchema>;

export const connectorsRenvoiParams = {
  'connectors.writebackGet': z.strictObject({ id: idSchema }),
  /** Statuts et choix de création lus dans l'outil (réseau, lecture seule). */
  'connectors.writebackOptions': z.strictObject({ id: idSchema }),
  'connectors.writebackSet': z.strictObject({
    id: idSchema,
    /** Révision des réglages lue par `writebackGet` (0 : jamais réglé). */
    rev: revSchema.or(z.literal(0)),
    enabled: z.boolean(),
    fields: z.array(target).max(50),
    statuses: z.record(z.string().min(1).max(80), statusSchema),
    create: z.record(z.string().regex(/^[a-z]{1,20}$/), line.min(1)),
  }),
  'connectors.writebackPrepare': z.strictObject({ id: idSchema, choices: writebackChoicesSchema.optional() }),
  'connectors.writebackApply': z.strictObject({ id: idSchema, fingerprint: z.string().min(1).max(200) }),
  'connectors.writebackSends': z.strictObject({ id: idSchema }),
} as const;

export interface WritebackField {
  target: string;
  label: string;
  column: string;
  allowed: boolean;
}

export interface ConnectorWriteback {
  connectionId: string;
  tool: string;
  /** Un adaptateur d'écriture existe pour cette source. */
  offered: boolean;
  /** Pourquoi le renvoi ne peut pas servir maintenant (non offert, première lecture non appliquée, réglages à revoir) ; `null` : prêt. */
  reason: string | null;
  enabled: boolean;
  /** Les réglages valent pour la connexion telle qu'elle est ; sinon ils sont à confirmer de nouveau. */
  current: boolean;
  rev: number;
  fields: WritebackField[];
  /** Champs reliés qui ne se renvoient pas, avec le motif. */
  notOffered: { label: string; reason: string }[];
  /** États du type, avec le statut de l'outil retenu. */
  states: { key: string; label: string; status: WritebackStatus | null }[];
  create: Record<string, string>;
  rights: string;
  guard: string;
  /** Envois dont l'issue est inconnue : relus à la prochaine préparation. */
  unknown: number;
  /** Éléments du projet absents de l'outil, que la personne peut choisir de créer (200 au plus). */
  creatable: { itemId: string; ref: string; title: string }[];
}

export interface WritebackOptions {
  statuses: WritebackStatus[];
  /** Proposition par état, à confirmer par la personne ; jamais enregistrée d'office. */
  proposed: Record<string, WritebackStatus>;
  /** Statuts de l'outil qui se relisent comme cet état ; les autres seraient refusés. */
  accepted: Record<string, string[]>;
  create: { key: string; label: string; options: { value: string; label: string }[] }[];
  /** L'outil a plus de choix que ceux lus. */
  cut: boolean;
}

/** `send` : sera envoyé ; `conflict` : à trancher ; `blocked` : ne peut pas partir ; `tool` : changé dans l'outil seul, repris par la lecture. */
export type WritebackChangeState = 'send' | 'conflict' | 'blocked' | 'tool';
export interface WritebackChange {
  target: string;
  label: string;
  /** Valeur relue dans l'outil. */
  before: string;
  /** Valeur de Project OS. */
  after: string;
  state: WritebackChangeState;
  choice: 'send' | 'keep' | null;
  note: string | null;
}
export interface WritebackLine {
  itemId: string;
  ref: string;
  title: string;
  kind: 'update' | 'create' | 'link';
  /** Identifiant dans l'outil. */
  toolId: string | null;
  /** `ready` : au moins un changement part ; `waiting` : un choix manque ; `none` : rien à envoyer ; `error` : relecture impossible. */
  status: 'ready' | 'waiting' | 'none' | 'error';
  note: string | null;
  changes: WritebackChange[];
  /** Création : enregistrements non reliés de même titre trouvés dans l'outil. */
  twins: { id: string; title: string }[];
}
export interface WritebackPreparation {
  connectionId: string;
  tool: string;
  fingerprint: string;
  at: string;
  lines: WritebackLine[];
  ready: number;
  /** Éléments changés qui dépassent la taille d'une préparation. */
  remaining: number;
  /** Lecture arrêtée avant la fin (quota, réseau) ; `null` : tout a été relu. */
  stopped: string | null;
}

export type WritebackOutcome = 'sent' | 'partial' | 'refused' | 'unknown' | 'not_sent' | 'linked';
export interface WritebackResultLine {
  itemId: string;
  ref: string;
  title: string;
  toolId: string | null;
  outcome: WritebackOutcome;
  /** Champs envoyés et retrouvés à la relecture. */
  done: string[];
  /** Champs non retenus, avec le motif. */
  refused: { label: string; reason: string }[];
  cause: string | null;
}
export interface WritebackResult {
  connectionId: string;
  tool: string;
  lines: WritebackResultLine[];
  stopped: string | null;
}

export interface WritebackSend {
  id: string;
  at: string;
  by: string;
  kind: 'update' | 'create';
  ref: string | null;
  toolId: string | null;
  outcome: WritebackOutcome;
  fields: string[];
  cause: string | null;
}

export interface ConnectorsRenvoiResults {
  'connectors.writebackGet': ConnectorWriteback;
  'connectors.writebackOptions': WritebackOptions;
  'connectors.writebackSet': ConnectorWriteback;
  'connectors.writebackPrepare': WritebackPreparation;
  'connectors.writebackApply': WritebackResult;
  'connectors.writebackSends': WritebackSend[];
}
