/**
 * Règles de la copie de réunion pour un invité (R-48, mission 4 de K ; fichier nommé par la réponse C-1). Lot L0 :
 * intitulé neutre seulement ; la construction du document (`GuestMeetingDocument`) est venue au lot L4.3
 * (`buildGuestDocument`, en bas de fichier).
 *
 * Q-21 (b) (`docs/coordination/reponses/REP-20261006-1347-R-48-Q21.md`) : l'intitulé neutre remplace le titre d'un point
 * repris d'un élément **seulement dans la liste des points** remise à l'invité ; le compte rendu et le brouillon sont
 * remis tels quels, titres compris.
 *
 * Jamais dans le document (Q-1 et la forme figée `guestMeetingDocumentSchema`, stricte — le `parse` final est la
 * garantie) : enregistrement ni transcription (chantier M), ligne de partage, octets d'une pièce jointe (métadonnées
 * seulement : nom, taille, empreinte), ni identifiant d'un élément du projet hors des objets produits (`item_id` des
 * points, `account_id` des participants et chemins internes ne sortent pas).
 */
import {
  guestMeetingDocumentSchema,
  type AgendaPoint,
  type Attachment,
  type GuestMeetingDocument,
  type MinutesDraft,
  type MinutesVersion,
  type Participant,
} from '../contracts/api/meetings';
import type { Item, Timestamp } from '../contracts/entities';
import type { MethodDefinition, StateCategory } from '../contracts/method';
import { findState, findType, findWorkflow } from '../domain/method-model';
import { keyFactsParts } from './minutes';

/** Intitulé neutre d'un point de l'ordre du jour repris d'un élément (choix réversible R-42 n° 9 de l'ADR-K11 v4). */
export function neutralAgendaTitle(position: number): string {
  return `Point ${position} — élément du projet`;
}

/** Titre d'un point tel que l'invité le lit dans la liste des points : neutre s'il vise un élément, sinon inchangé. */
export function guestAgendaTitle(point: { position: number; title: string; itemId: string | null }): string {
  return point.itemId ? neutralAgendaTitle(point.position) : point.title;
}

/**
 * Données d'entrée du document invité, déjà lues par l'appelant (service des réunions) : le calcul reste pur et
 * déterministe — à données identiques, seul `computedAt` fourni change.
 */
export interface GuestDocumentInput {
  /** Méthode du projet de la réunion (libellés de types, d'états et faits clés des objets produits). */
  method: MethodDefinition;
  meeting: Item;
  /** Nom du projet tel que l'invité le lira (Q-15). */
  projectName: string;
  meetingTypeLabel: string;
  category: StateCategory | null;
  /** Date de la réunion (AAAA-MM-JJ), `null` si le type n'en porte pas. */
  date: string | null;
  generalNotes: string;
  agenda: AgendaPoint[];
  /** Participants en lecture courante (nom du compte suivi pour les membres reliés). */
  participants: Participant[];
  attachments: Attachment[];
  /** Objets produits par la réunion (liens `produced_by`), dans n'importe quel ordre : le document les trie. */
  produced: Item[];
  /** Brouillon courant, remis tel quel (Q-7, Q-21 (b)) ; `null` s'il n'y en a pas. */
  minutesDraft: MinutesDraft | null;
  /** Versions publiées, de la plus ancienne à la plus récente, entières et telles quelles (Q-14). */
  minutesVersions: MinutesVersion[];
  /** Heure du calcul (horloge de l'appelant : le point au moment de la remise). */
  computedAt: Timestamp;
}

/**
 * Document d'une réunion pour un invité (Q-14, Q-7, Q-15, Q-21 (b)) : déterministe à données et `computedAt` donnés.
 * Les objets produits sont triés par référence (ordre stable, indépendant de la lecture). Le résultat est validé par
 * `guestMeetingDocumentSchema` : un écart de forme (champ en trop, borne dépassée) est une erreur, jamais un document
 * non conforme rendu en silence.
 */
export function buildGuestDocument(input: GuestDocumentInput): GuestMeetingDocument {
  const { method } = input;
  return guestMeetingDocumentSchema.parse({
    meetingId: input.meeting.id,
    projectId: input.meeting.projectId,
    projectName: input.projectName,
    title: input.meeting.title,
    date: input.date,
    meetingTypeLabel: input.meetingTypeLabel,
    category: input.category,
    generalNotes: input.generalNotes,
    agenda: input.agenda.map((p) => ({
      position: p.position,
      title: guestAgendaTitle(p),
      fromItem: p.itemId !== null,
      notes: p.notes,
      uncertain: p.uncertain,
    })),
    participants: input.participants.map((p) => ({
      position: p.position,
      name: p.name,
      role: p.role,
      attendance: p.attendance,
      member: p.member,
    })),
    attachments: input.attachments.map((a) => ({ id: a.id, fileName: a.fileName, size: a.size, sha256: a.sha256 })),
    produced: [...input.produced]
      .sort((a, b) => a.ref.localeCompare(b.ref, 'fr', { numeric: true }) || a.id.localeCompare(b.id))
      .map((item) => ({
        id: item.id,
        ref: item.ref,
        typeLabel: findType(method, item.typeKey)?.label ?? item.typeKey,
        title: item.title,
        state: findState(findWorkflow(method, item.typeKey), item.state)?.label ?? null,
        keyFacts: keyFactsParts(method, item.typeKey, item.fields).join(', '),
      })),
    minutesDraft: input.minutesDraft
      ? { sections: input.minutesDraft.sections, rev: input.minutesDraft.rev, updatedAt: input.minutesDraft.updatedAt, updatedBy: input.minutesDraft.updatedBy }
      : null,
    minutesVersions: input.minutesVersions.map((v) => ({
      version: v.version,
      sections: v.sections,
      publishedAt: v.publishedAt,
      publishedBy: v.publishedBy,
      reason: v.reason,
    })),
    computedAt: input.computedAt,
  });
}
