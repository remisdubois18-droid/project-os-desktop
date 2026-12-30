/**
 * Annuaire des fournisseurs (D-786). Il n'écrit jamais dans un projet : renommer ou réunir des fiches garde les anciens noms, par lesquels les projets
 * les retrouvent. Le Journal dit ce qui change d'une fiche, sans recopier le téléphone, le courriel ni l'adresse d'une personne.
 */
import { z } from 'zod';
import type { ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import type { SupplierCard } from '../../../core/contracts/api/suppliers';
import { PosError } from '../../../core/contracts/errors';
import { cleanOtherNames, mergedSupplier, SUPPLIER_DETAIL_LABELS, SUPPLIER_DETAILS, SUPPLIER_OTHER_NAMES_MAX, SupplierDirectory, supplierKey, supplierName } from '../../../core/suppliers';
import { SUPPLIERS_RIGHT_SERVICE, supplierChanges, type SuppliersRight, type SuppliersRightOf } from '../../../core/suppliers/right';
import { NO_TEAM_HISTORY, TEAM_HISTORY_SERVICE, type TeamHistory } from '../../../core/team/history';
import type { WorkspaceSession } from '../../workspace/session';

interface CardRow {
  id: string;
  name: string;
  other_names: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  rev: number;
  updated_at: string;
  updated_by: string;
}
type Content = Omit<SupplierCard, 'id' | 'rev' | 'updatedBy' | 'updatedAt'>;

const told = (r: CardRow): SupplierCard => ({ id: r.id, name: r.name, otherNames: JSON.parse(r.other_names) as string[], contact: r.contact, phone: r.phone, email: r.email, address: r.address, notes: r.notes, rev: r.rev, updatedBy: r.updated_by, updatedAt: r.updated_at });

/** Dernier lot de chaque ordinateur dont les changements de fiches ont été vus ici. */
export const SEEN_META = 'fournisseurs_vus';
const headsSchema = z.record(z.string(), z.number().int().nonnegative());
const jsonOf = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export class SuppliersService {
  constructor(private readonly s: WorkspaceSession) {}

  list(): ApiResult<'suppliers.list'> {
    // En équipe, l'auteur du dernier changement se lit dans son envoi signé (D-1211) ; ce qui n'est pas encore parti est d'ici.
    const authors = new Map(this.team().writes(['suppliers_cards']).flatMap((w) => w.cells.flatMap((c) => (c.column === 'updated_at' && 'value' in c ? [[`${w.id} ${String(c.value)}`, w.by] as const] : []))));
    const proven = (c: SupplierCard): SupplierCard => ({ ...c, updatedBy: authors.get(`${c.id} ${c.updatedAt}`) ?? c.updatedBy });
    const suppliers = this.cards().map(proven).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }) || (a.id < b.id ? -1 : 1));
    const right = this.right();
    return { suppliers, inTeam: (this.s.teamIdOf?.(this.s) ?? null) !== null, mayWrite: right?.mayWrite ?? true, admins: right?.admins ?? [] };
  }

  private right(): SuppliersRight | null {
    return this.s.service<SuppliersRightOf>(SUPPLIERS_RIGHT_SERVICE, () => () => null)();
  }
  private team(): TeamHistory {
    return this.s.service<TeamHistory>(TEAM_HISTORY_SERVICE, () => NO_TEAM_HISTORY);
  }

  /** Ce que d'autres ont changé dans l'annuaire depuis la dernière fois, pour qui suit des achats (D-1207). */
  changes(): ApiResult<'suppliers.changes'> {
    if (!this.right()?.follows) return { changes: [], to: '' };
    const team = this.team();
    const seen = this.seen();
    const entry = team.knownAtEntry();
    return { changes: supplierChanges(team.writes(['suppliers_cards']), (w) => w.seq <= Math.max(seen[w.deviceId] ?? 0, entry[w.deviceId] ?? 0)), to: JSON.stringify(team.received()) };
  }
  changesSeen(to: string): { ok: true } {
    const parsed = headsSchema.safeParse(jsonOf(to));
    if (!parsed.success) throw new PosError('VALIDATION', 'Ce repère ne se lit pas. Fermez « Rappels », puis rouvrez-le.');
    this.keepSeen(parsed.data);
    return { ok: true };
  }
  /** Une mise à jour ne redit pas ce qui était déjà là : le premier repère est posé à l'ouverture. */
  startSeen(): void {
    if (this.s.db.get('SELECT 1 AS x FROM workspace_meta WHERE key = ?', SEEN_META) === undefined) this.keepSeen(this.team().received());
  }
  private seen(): Record<string, number> {
    const kept = headsSchema.safeParse(jsonOf(this.s.db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', SEEN_META)?.value ?? ''));
    return kept.success ? kept.data : {};
  }
  private keepSeen(heads: Record<string, number>): void {
    this.s.db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', SEEN_META, JSON.stringify(heads));
  }

  add(p: ApiParsedParams<'suppliers.add'>): SupplierCard {
    return this.s.tx(() => this.insert(this.settled(p, [], p.restoring)));
  }

  update(p: ApiParsedParams<'suppliers.update'>): SupplierCard {
    return this.s.tx(() => {
      const before = this.card(p.id, p.rev);
      const asked = supplierName(p.name);
      const renamed = supplierKey(asked) !== supplierKey(before.name);
      return this.write(before, this.settled({ ...p, otherNames: renamed ? [...p.otherNames, before.name] : p.otherNames }, [before]));
    });
  }

  addNames(names: readonly string[]): ApiResult<'suppliers.addNames'> {
    return this.s.tx(() => {
      const directory = new SupplierDirectory(this.cards());
      const seen = new Set<string>();
      const added: SupplierCard[] = [];
      for (const raw of names) {
        const name = supplierName(raw);
        const key = supplierKey(name);
        if (key === '' || seen.has(key) || directory.find(name)) continue;
        seen.add(key);
        added.push(this.insert({ name, otherNames: [], contact: '', phone: '', email: '', address: '', notes: '' }));
      }
      return { added };
    });
  }

  attachName(id: string, name: string): SupplierCard {
    return this.s.tx(() => {
      const before = this.card(id);
      return this.write(before, this.settled({ ...before, otherNames: [...before.otherNames, name] }, [before]));
    });
  }

  merge(p: ApiParsedParams<'suppliers.merge'>): SupplierCard {
    if (p.keepId === p.otherId) throw new PosError('VALIDATION', 'Choisissez deux fiches différentes.');
    return this.s.tx(() => {
      const keep = this.card(p.keepId, p.keepRev);
      const other = this.card(p.otherId, p.otherRev);
      const { card } = mergedSupplier(keep, other);
      // Le contenu est celui de la fiche choisie, mais la ligne qui reste est toujours la même : deux personnes qui réunissent les mêmes fiches
      // en même temps, chacune en gardant une autre, retirent alors la même ligne, au lieu des deux.
      const [stays, leaves] = keep.id < other.id ? [keep, other] : [other, keep];
      this.s.db.run('DELETE FROM suppliers_cards WHERE id = ?', leaves.id);
      this.record(leaves, 'merged', `réunie avec « ${stays.name} »`);
      return this.write(stays, this.settled(card, [keep, other]));
    });
  }

  remove(id: string, rev: number): SupplierCard {
    return this.s.tx(() => {
      const before = this.card(id, rev);
      this.s.db.run('DELETE FROM suppliers_cards WHERE id = ?', id);
      this.record(before, 'removed', 'retirée de l’annuaire');
      return before;
    });
  }

  private cards(): SupplierCard[] {
    return this.s.db.all<CardRow>('SELECT * FROM suppliers_cards').map(told);
  }

  private card(id: string, rev?: number): SupplierCard {
    const row = this.s.db.get<CardRow>('SELECT * FROM suppliers_cards WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Cette fiche n’est plus dans l’annuaire.');
    if (rev !== undefined && row.rev !== rev) throw new PosError('CONFLICT', 'Cette fiche a été modifiée entre-temps. Rien n’a été enregistré : fermez cette fenêtre, puis recommencez.', { currentRev: row.rev });
    return told(row);
  }

  /**
   * Contenu prêt à écrire, à la place de `selves` ; refuse un nom qui désigne déjà une autre fiche, sinon un projet en montrerait une au hasard.
   * `restoring` : une fiche retirée revient telle qu'elle était, même en double.
   */
  private settled(p: Content, selves: readonly SupplierCard[], restoring = false): Content {
    const name = supplierName(p.name);
    const otherNames = cleanOtherNames(name, p.otherNames);
    if (otherNames.length > SUPPLIER_OTHER_NAMES_MAX) throw new PosError('VALIDATION', `Une fiche garde ${SUPPLIER_OTHER_NAMES_MAX} autres écritures au plus : retirez-en une.`);
    const directory = new SupplierDirectory(this.cards().filter((c) => !selves.some((s) => s.id === c.id)));
    // Un nom qu'elle portait déjà, même en double, ne l'empêche pas d'être corrigée.
    const own = new Set(selves.flatMap((s) => [s.name, ...s.otherNames]).map(supplierKey));
    for (const wanted of [name, ...otherNames]) {
      const taken = restoring || own.has(supplierKey(wanted)) ? null : directory.find(wanted);
      if (taken) throw new PosError('VALIDATION', `« ${wanted} » est déjà dans l’annuaire${supplierKey(taken.name) === supplierKey(wanted) ? '' : `, sous le nom « ${taken.name} »`}.`);
    }
    return { name, otherNames, contact: p.contact, phone: p.phone, email: p.email, address: p.address, notes: p.notes };
  }

  private insert(c: Content): SupplierCard {
    const id = this.s.newEntityId();
    const now = this.s.now();
    const by = this.s.actor.name;
    this.s.db.run(
      'INSERT INTO suppliers_cards (id, name, other_names, contact, phone, email, address, notes, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ...[id, c.name, JSON.stringify(c.otherNames), c.contact, c.phone, c.email, c.address, c.notes, now, by, now, by],
    );
    const card: SupplierCard = { id, rev: 1, ...c, updatedBy: by, updatedAt: now };
    this.record(card, 'created', 'ajoutée à l’annuaire');
    return card;
  }

  private write(before: SupplierCard, c: Content): SupplierCard {
    const names = JSON.stringify(c.otherNames);
    const changed = [...(c.name === before.name ? [] : ['Nom']), ...(names === JSON.stringify(before.otherNames) ? [] : ['Autres écritures']), ...SUPPLIER_DETAILS.filter((f) => c[f] !== before[f]).map((f) => SUPPLIER_DETAIL_LABELS[f])];
    if (changed.length === 0) return before;
    this.s.db.run(
      'UPDATE suppliers_cards SET name = ?, other_names = ?, contact = ?, phone = ?, email = ?, address = ?, notes = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
      ...[c.name, names, c.contact, c.phone, c.email, c.address, c.notes, this.s.now(), this.s.actor.name, before.id],
    );
    this.record({ id: before.id, name: c.name }, 'updated', `modifiée (${changed.join(', ')})`, c.name === before.name ? [] : [{ field: 'name', before: before.name, after: c.name }]);
    return this.card(before.id);
  }

  private record(card: Pick<SupplierCard, 'id' | 'name'>, action: string, said: string, changes: { field: string; before: unknown; after: unknown }[] = []): void {
    this.s.record({ projectId: null, entityKind: 'supplier', entityId: card.id, action: `supplier.${action}`, ...(changes.length ? { changes } : {}), data: { title: card.name, summary: `Fiche de « ${card.name} » ${said}` } });
  }
}
