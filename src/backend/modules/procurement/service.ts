/**
 * Service du module Marchés et achats (BAO-10) : calcul à la lecture depuis les objets du projet. Aucune table : historique, équipe, vues,
 * exports, corbeille et rappels sont ceux des objets. Une seule écriture : l'accord redonné pour un montant qui a changé (D-817).
 */
import type { ProcurementConfigState, ProcurementSummary } from '../../../core/contracts/api/procurement';
import type { Change, Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { agreedOn, AGREED_SEEN, agreementChange, agreementHolds, AMOUNT_AGREED, amountsSeen, computeProcurement, resolveProcurementConfig, signingOf, type AgreementEvent } from '../../../core/procurement';
import { vatOf } from '../../../core/vat';
import { parseJson } from '../../util/json';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { isMeIn, passageWhoOf } from '../core/passage-who';
import { ownPersonName } from '../core/person-names';

export class ProcurementService {
  constructor(private readonly s: WorkspaceSession) {}

  private methodOf(projectId: string) {
    const project = this.s.projects.get(projectId);
    return { project, def: this.s.projects.methodOf(project) };
  }

  config(projectId: string): ProcurementConfigState {
    return resolveProcurementConfig(this.methodOf(projectId).def);
  }

  summary(projectId: string): ProcurementSummary {
    const { project, def } = this.methodOf(projectId);
    const state = resolveProcurementConfig(def);
    // Sans suivi des achats, aucun élément n'est lu : la page de tous les marchés (D-787) passe sur chaque projet.
    const items = state.config ? this.s.items.listReadable({ projectId }) : [];
    return computeProcurement(def, state, items, toIsoDate(new Date(this.s.now())), this.history(def, state, items), vatOf(project.fields));
  }

  /** L'historique n'est lu que pour les commandes et les factures dont l'accord vaut encore. */
  private history(def: MethodDefinition, { config }: ProcurementConfigState, items: readonly Item[]): Map<string, AgreementEvent[]> {
    const signings = new Map((config?.pieces ?? []).map((cfg) => [cfg.typeKey, { signing: signingOf(def, cfg), kind: cfg.kind }]));
    return new Map(
      items.flatMap((i) => {
        const found = signings.get(i.typeKey);
        return found?.signing && !i.deletedAt && agreementHolds(def, found.signing, i, found.kind) ? [[i.id, this.eventsOf(i.id)] as const] : [];
      }),
    );
  }

  /** Par heure du geste, puis ordre d'arrivée : le même calcul sur chaque ordinateur d'une équipe. */
  private eventsOf(itemId: string): AgreementEvent[] {
    return this.s.db
      .all<{ at: string; action: string; actor: string; changes: string; data: string }>(
        `SELECT at, action, actor_name AS actor, changes, data FROM events WHERE entity_kind = 'item' AND entity_id = ? AND ${liveEvent(this.s.db, 'events')} ORDER BY at, seq`,
        itemId,
      )
      .map((e) => ({ ...e, changes: parseJson<Change[]>(e.changes, []), data: parseJson<unknown>(e.data, null) }));
  }

  /** Montants sous les yeux de la personne qui change le statut d'une commande ou d'une facture : l'accord vaut pour eux, et eux seuls. */
  transitionFacts(item: Item): Record<string, unknown> | null {
    const { project, def } = this.methodOf(item.projectId);
    const cfg = resolveProcurementConfig(def).config?.pieces?.find((c) => c.typeKey === item.typeKey);
    return cfg && signingOf(def, cfg) ? { [AGREED_SEEN]: amountsSeen(cfg, item.fields, vatOf(project.fields)) } : null;
  }

  /** L'accord redonné, au nom de la personne d'ici, avec les mêmes droits que le passage qui l'a donné la première fois. */
  confirmAmount({ itemId, rev, amount }: { itemId: string; rev: number; amount: number | null }): { item: Item; reserve: string | null } {
    return this.s.tx(() => {
      const item = this.s.items.get(itemId);
      const { project, def } = this.methodOf(item.projectId);
      this.s.projects.assertWritable(project, item.typeKey);
      const cfg = resolveProcurementConfig(def).config?.pieces?.find((c) => c.typeKey === item.typeKey);
      const signing = cfg && signingOf(def, cfg);
      const vat = vatOf(project.fields);
      const change = signing && !item.deletedAt && agreementHolds(def, signing, item, cfg.kind) ? agreementChange(cfg, signing, item, this.eventsOf(item.id), vat) : null;
      if (!cfg || !signing || !change) throw new PosError('VALIDATION', 'Cet accord n’est pas à redonner : le montant n’a pas changé depuis.');
      if (item.rev !== rev || agreedOn(cfg, item.fields, vat) !== amount) throw new PosError('CONFLICT', 'Cet élément vient de changer. Relisez son montant avant de donner l’accord.');
      if (amount === null) throw new PosError('VALIDATION', 'Écrivez d’abord le montant : un accord porte sur une somme.');
      const { otherPerson, ...reservedTo } = signing.transition;
      const reserves = [passageWhoOf(this.s, def, project.id, () => ({ name: change.changedBy ?? item.createdBy, created: false }))(reservedTo)];
      if (otherPerson && change.changers.some(isMeIn(this.s, project.id))) reserves.push({ text: 'Cet accord revient à une autre personne : vous avez changé le montant.', blocks: !!this.s.teamRightsOf?.(this.s, project.id) });
      const held = reserves.filter((r) => r !== null);
      const reserve = held.length > 0 ? held.map((r) => r.text).join(' ') : null;
      if (held.some((r) => r.blocks)) throw new PosError('FORBIDDEN', reserve!);
      this.s.record({ projectId: project.id, entityKind: 'item', entityId: item.id, action: AMOUNT_AGREED, data: { agreed: change.agreed, amount, [AGREED_SEEN]: amountsSeen(cfg, item.fields, vat), ...(reserve ? { reserve } : {}) } });
      // La fiche porte le nom et la date du dernier accord ; inchangés, ils n'écrivent rien.
      return { item: this.s.items.update({ id: item.id, rev, fields: { [signing.person]: ownPersonName(this.s), ...(signing.date ? { [signing.date]: toIsoDate(new Date(this.s.now())) } : {}) } }), reserve };
    });
  }
}
