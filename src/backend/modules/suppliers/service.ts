/**
 * Annuaire des fournisseurs (D-786). Il n'écrit jamais dans un projet : renommer ou réunir des fiches garde les anciens noms, par lesquels les projets
 * les retrouvent. Le Journal dit ce qui change d'une fiche, sans recopier le téléphone, le courriel ni l'adresse d'une personne.
 */
import type { ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import type { SupplierCard } from '../../../core/contracts/api/suppliers';
import { PosError } from '../../../core/contracts/errors';
import { cleanOtherNames, mergedSupplier, SUPPLIER_DETAIL_LABELS, SUPPLIER_DETAILS, SUPPLIER_OTHER_NAMES_MAX, SupplierDirectory, supplierKey } from '../../../core/suppliers';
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
}
type Content = Omit<SupplierCard, 'id' | 'rev'>;

const told = (r: CardRow): SupplierCard => ({ id: r.id, name: r.name, otherNames: JSON.parse(r.other_names) as string[], contact: r.contact, phone: r.phone, email: r.email, address: r.address, notes: r.notes, rev: r.rev });
const readable = (name: string): string => name.replace(/\s+/g, ' ').trim();

export class SuppliersService {
  constructor(private readonly s: WorkspaceSession) {}

  list(): ApiResult<'suppliers.list'> {
    const suppliers = this.cards().sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }) || (a.id < b.id ? -1 : 1));
    return { suppliers, inTeam: (this.s.teamIdOf?.(this.s) ?? null) !== null };
  }

  add(p: ApiParsedParams<'suppliers.add'>): SupplierCard {
    return this.s.tx(() => this.insert(this.settled(p, null)));
  }

  update(p: ApiParsedParams<'suppliers.update'>): SupplierCard {
    return this.s.tx(() => {
      const before = this.card(p.id, p.rev);
      const asked = readable(p.name);
      const renamed = supplierKey(asked) !== supplierKey(before.name);
      return this.write(before, this.settled({ ...p, otherNames: renamed ? [...p.otherNames, before.name] : p.otherNames }, before));
    });
  }

  addNames(names: readonly string[]): ApiResult<'suppliers.addNames'> {
    return this.s.tx(() => {
      const directory = new SupplierDirectory(this.cards());
      const seen = new Set<string>();
      const added: SupplierCard[] = [];
      for (const raw of names) {
        const name = readable(raw);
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
      return this.write(before, this.settled({ ...before, otherNames: [...before.otherNames, name] }, before));
    });
  }

  merge(p: ApiParsedParams<'suppliers.merge'>): SupplierCard {
    if (p.keepId === p.otherId) throw new PosError('VALIDATION', 'Choisissez deux fiches différentes.');
    return this.s.tx(() => {
      const keep = this.card(p.keepId, p.keepRev);
      const other = this.card(p.otherId, p.otherRev);
      const { card } = mergedSupplier(keep, other);
      this.s.db.run('DELETE FROM suppliers_cards WHERE id = ?', other.id);
      this.record(other, 'merged', `réunie avec « ${keep.name} »`);
      return this.write(keep, this.settled(card, keep));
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

  /** Contenu prêt à écrire ; refuse un nom qui désigne déjà une autre fiche, sinon un projet en montrerait une au hasard. */
  private settled(p: Content, self: SupplierCard | null): Content {
    const name = readable(p.name);
    const otherNames = cleanOtherNames(name, p.otherNames);
    if (otherNames.length > SUPPLIER_OTHER_NAMES_MAX) throw new PosError('VALIDATION', `Une fiche garde ${SUPPLIER_OTHER_NAMES_MAX} autres écritures au plus : retirez-en une.`);
    const directory = new SupplierDirectory(this.cards().filter((c) => c.id !== self?.id));
    // Un nom qu'elle portait déjà, même en double, ne l'empêche pas d'être corrigée.
    const own = new Set(self ? [self.name, ...self.otherNames].map(supplierKey) : []);
    for (const wanted of [name, ...otherNames]) {
      const taken = own.has(supplierKey(wanted)) ? null : directory.find(wanted);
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
    const card = { id, rev: 1, ...c };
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
