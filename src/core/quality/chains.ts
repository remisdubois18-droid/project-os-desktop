/**
 * Chaînes de la recette (mandat D-288, tranche X-Q ; CH-TR, S23) — noyau pur, sans base ni horloge :
 * - `failedExecutions` : exécutions dont l'état vaut « en échec » pour la méthode (`outcomeOf`), avec les réserves déjà
 *   reliées par le lien simple `relates` (un sens ou l'autre) ;
 * - `reserveDraft` : réserve proposée depuis une exécution en échec — titre repris de l'exécution, campagne remplie par le champ
 *   déclaré (`reserves.campaignField`), description (rôle `description` du type, s'il existe) faite des références lues. Aucun
 *   état n'est choisi : la réserve naît à l'état initial de ses statuts ; « Bloquante » ou « Levée » restent un geste de la
 *   personne dans la fiche ;
 * - `pvBlockingReserves` : réserves bloquantes ouvertes d'une campagne (état marqué `blocked`, `reserveStatus`) — celles de la
 *   campagne par la règle commune `campaignMembership`, et celles reliées par `relates` à la campagne ou à l'une de ses
 *   exécutions (méthode sans champ de campagne) ; garde du procès-verbal au point d'entrée ;
 * - `pvRefusalNote` : la phrase du refus, dite dans le panneau et dans la fenêtre de génération.
 *
 * Aucune décision n'est écrite : la décision du procès-verbal reste en texte libre, saisie par la personne (question Q21 ouverte).
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { plural } from '../domain/text';
import { findType } from '../domain/method-model';
import { boundedTitle, CHAIN_LINK_KIND, describeInto } from '../raid/treatments';
import { byRef, campaignMembership, outcomeOf, refField, reserveStatus, type ReserveStatus } from './campaigns';
import type { QualityConfig } from './config';

export interface ReserveRef {
  id: string;
  ref: string;
  title: string;
  status: ReserveStatus;
}

export interface FailedExecution {
  id: string;
  ref: string;
  title: string;
  testId: string | null;
  campaignId: string | null;
  /** Réserves reliées à l'exécution (`relates`), par référence ; vide si les liens ne sont pas lus. */
  reserves: ReserveRef[];
  /** Faux : les liens n'ont pas été lus (droit absent) ; la liste des réserves reliées n'est pas connue. */
  linksRead: boolean;
}

export interface ReserveDraft {
  typeKey: string;
  title: string;
  fields: Record<string, string>;
  /** Vrai si la campagne de l'exécution est écrite dans la réserve (champ de campagne déclaré et rempli). */
  campaignLinked: boolean;
}

/** Identifiants reliés à `id` par `relates`, dans un sens ou dans l'autre. */
function relatedIds(links: readonly Link[], ids: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const l of links) {
    if (l.kind !== CHAIN_LINK_KIND) continue;
    if (ids.has(l.fromId)) out.add(l.toId);
    if (ids.has(l.toId)) out.add(l.fromId);
  }
  return out;
}

/** Exécutions en échec visibles (non supprimées), par référence, avec leurs réserves reliées. `links: null` : liens non lus. */
export function failedExecutions(def: MethodDefinition, config: QualityConfig, items: readonly Item[], links: readonly Link[] | null): FailedExecution[] {
  const exec = config.executions;
  if (!exec) return [];
  const live = items.filter((i) => i.deletedAt === null).sort(byRef);
  const reserves = config.reserves ? new Map(live.filter((i) => i.typeKey === config.reserves!.typeKey).map((i) => [i.id, i])) : new Map<string, Item>();
  return live
    .filter((e) => e.typeKey === exec.typeKey && outcomeOf(def, exec, e) === 'failed')
    .map((e) => {
      const linked = links ? [...relatedIds(links, new Set([e.id]))].map((id) => reserves.get(id)).filter((x): x is Item => x !== undefined).sort(byRef) : [];
      return {
        id: e.id,
        ref: e.ref,
        title: e.title,
        testId: refField(e, exec.testField),
        campaignId: refField(e, exec.campaignField),
        reserves: linked.map((r) => ({ id: r.id, ref: r.ref, title: r.title, status: reserveStatus(def, r) })),
        linksRead: links !== null,
      };
    });
}

/** Réserve proposée depuis une exécution en échec ; `null` : la méthode ne déclare pas de réserves. */
export function reserveDraft(def: MethodDefinition, config: QualityConfig, execution: Item, items: readonly Item[] = []): ReserveDraft | null {
  const part = config.reserves;
  if (!part) return null;
  const campaignId = refField(execution, config.executions?.campaignField);
  const testId = refField(execution, config.executions?.testField);
  const named = (id: string | null) => {
    const i = id ? items.find((x) => x.id === id) : undefined;
    return i ? `${i.ref} « ${i.title} »` : null;
  };
  const test = named(testId);
  const campaign = named(campaignId);
  const fields: Record<string, string> = {
    ...describeInto(findType(def, part.typeKey), [
      `Exécution en échec : ${execution.ref} « ${execution.title} ».`,
      ...(test ? [`Cas de test : ${test}.`] : []),
      ...(campaign ? [`Campagne : ${campaign}.`] : []),
    ]),
  };
  const campaignLinked = !!(part.campaignField && campaignId);
  if (campaignLinked) fields[part.campaignField!] = campaignId!;
  return { typeKey: part.typeKey, title: boundedTitle(`Échec de ${execution.ref} : ${execution.title}`), fields, campaignLinked };
}

/**
 * Réserves d'une campagne connues seulement par lien : reliées par `relates` à la campagne ou à l'une de ses exécutions, mais pas
 * « de la campagne » au sens de `campaignMembership` (méthode sans `reserves.campaignField`, ou champ vide), non supprimées, par
 * référence, quel que soit leur état. Règle unique, employée par la garde (`pvBlockingReserves`) et par le tableau des campagnes
 * (`linkedReserveCounts`), qui le dit à côté de son compte.
 */
export function linkedOnlyReserves(def: MethodDefinition, config: QualityConfig, items: readonly Item[], campaignId: string, links: readonly Link[] = []): Item[] {
  const part = config.reserves;
  if (!part) return [];
  const members = campaignMembership(def, config, items)(campaignId);
  const viaLinks = relatedIds(links, new Set([campaignId, ...members.executions.map((e) => e.id)]));
  const inCampaign = new Set(members.reserves.map((r) => r.id));
  return items.filter((i) => i.deletedAt === null && i.typeKey === part.typeKey && viaLinks.has(i.id) && !inCampaign.has(i.id)).sort(byRef);
}

/** Réserves connues seulement par lien (`linkedOnlyReserves`) encore ouvertes : `open` (ouvertes) et `blocked` (bloquantes). */
export function linkedReserveCounts(def: MethodDefinition, config: QualityConfig, items: readonly Item[], campaignId: string, links: readonly Link[] = []): { open: number; blocked: number } {
  const out = { open: 0, blocked: 0 };
  for (const r of linkedOnlyReserves(def, config, items, campaignId, links)) {
    const s = reserveStatus(def, r);
    if (s === 'open' || s === 'blocked') out[s] += 1;
  }
  return out;
}

/**
 * Réserves bloquantes ouvertes d'une campagne, par référence : de la campagne (`campaignMembership`) ou reliées par `relates` à la
 * campagne ou à l'une de ses exécutions (`linkedOnlyReserves`). Une réserve levée ou annulée n'est jamais comptée (`reserveStatus`).
 */
export function pvBlockingReserves(def: MethodDefinition, config: QualityConfig, items: readonly Item[], campaignId: string, links: readonly Link[] = []): Item[] {
  if (!config.reserves) return [];
  const members = campaignMembership(def, config, items)(campaignId).reserves;
  return [...members, ...linkedOnlyReserves(def, config, items, campaignId, links)].filter((r) => reserveStatus(def, r) === 'blocked').sort(byRef);
}

/** Phrase du refus : nombre accordé et références des réserves bloquantes. */
export function pvRefusalNote(blocking: readonly Pick<Item, 'ref'>[]): string {
  return `${plural(blocking.length, 'réserve bloquante ouverte', 'réserves bloquantes ouvertes')} (${blocking.map((b) => b.ref).join(', ')}) : ce procès-verbal ne peut pas être favorable. La décision de refus ou d’ajournement reste à écrire par la personne.`;
}
