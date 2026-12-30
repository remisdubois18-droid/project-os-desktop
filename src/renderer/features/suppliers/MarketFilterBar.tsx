/** Filtres communs aux onglets « Marchés » et « Alertes » : même projet, même fournisseur, mêmes mots d'un onglet à l'autre. */
import type { ReactNode } from 'react';
import type { SupplierDirectory } from '../../../core/suppliers';
import { supplierLineKey, type MarketProject, type SupplierLine } from '../../../core/suppliers/markets';
import { searchFold } from '../../../core/domain/search-text';
import { ListFilters } from '../../components/ListFilters';
import { Button } from '../../components/ui';

export interface MarketFilters {
  project: string;
  /** Clé d'une `SupplierLine`. */
  supplier: string;
  text: string;
  closed: boolean;
  alerts: boolean;
}
export const NO_FILTER: MarketFilters = { project: '', supplier: '', text: '', closed: false, alerts: false };

export interface MarketsShared {
  projects: readonly MarketProject[];
  directory: SupplierDirectory;
  lines: readonly SupplierLine[];
  filters: MarketFilters;
  onFilters(next: Partial<MarketFilters>): void;
  onOpen(projectId: string, itemId: string): void;
  /** Élément dont la fiche vient d'être fermée. */
  back: string | null;
}

export const NO_SUPPLIER = 'aucun';

/** Projet, fournisseur et mots cherchés ; `text` : ce qui se lit sur la ligne. */
export function marketMatcher({ filters: f, directory }: Pick<MarketsShared, 'filters' | 'directory'>) {
  const words = searchFold(f.text).split(/\s+/).filter(Boolean);
  return (projectId: string, supplier: string | null, text: string): boolean => {
    if (f.project && projectId !== f.project) return false;
    if (f.supplier && (supplier === null ? NO_SUPPLIER : supplierLineKey(directory, supplier)) !== f.supplier) return false;
    const folded = words.length > 0 ? searchFold(`${text} ${supplier ?? ''}`) : '';
    return words.every((w) => folded.includes(w));
  };
}

export function MarketFilterBar({ projects, lines, filters: f, onFilters, count, active, children }: Pick<MarketsShared, 'projects' | 'lines' | 'filters' | 'onFilters'> & { count: string; active: boolean; children?: ReactNode }) {
  const used = lines.filter((l) => l.projects.length > 0 || l.key === f.supplier).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }));
  const withMarkets = projects.filter((p) => p.markets.contracts.length + p.markets.alerts.length > 0);
  // Un projet clôturé ou un fournisseur renommé depuis : le filtre garde un choix lisible.
  const lost = (value: string, among: readonly string[]) => value !== '' && !among.includes(value);
  return (
    <div className="all-tasks-filters" role="group" aria-label="Filtrer">
      <input type="search" aria-label="Rechercher" placeholder="Rechercher" value={f.text} onChange={(e) => onFilters({ text: e.target.value })} />
      <ListFilters active={[f.project, f.supplier, f.alerts].filter(Boolean).length}>
        <select aria-label="Projet" value={f.project} onChange={(e) => onFilters({ project: e.target.value })}>
          <option value="">Tous les projets</option>
          {lost(f.project, withMarkets.map((p) => p.project.id)) && <option value={f.project}>Projet absent de cette page</option>}
          {withMarkets.map(({ project }) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
        <select aria-label="Fournisseur" value={f.supplier} onChange={(e) => onFilters({ supplier: e.target.value })}>
          <option value="">Tous les fournisseurs</option>
          <option value={NO_SUPPLIER}>Sans fournisseur</option>
          {lost(f.supplier, [NO_SUPPLIER, ...used.map((l) => l.key)]) && <option value={f.supplier}>Fournisseur absent de cette page</option>}
          {used.map((l) => (
            <option key={l.key} value={l.key}>
              {l.name}
            </option>
          ))}
        </select>
        {children}
      </ListFilters>
      {active && (
        <Button variant="ghost" size="sm" onClick={() => onFilters({ ...NO_FILTER, closed: f.closed })}>
          Tout montrer
        </Button>
      )}
      <span className="muted small" role="status" data-testid="markets-count">
        {count}
      </span>
    </div>
  );
}
