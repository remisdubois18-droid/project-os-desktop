/**
 * Choix des colonnes du tableau des risques (ERG-12, audit du 21/12/2026) : cinq colonnes au plus à l'ouverture (référence et titre,
 * toujours là, puis les trois premières colonnes disponibles) ; les autres se cochent sous « Colonnes affichées ». Le choix est gardé
 * sur ce poste, pour tous les projets ; il ne change que l'affichage.
 */
import { useState, type ReactNode } from 'react';
import type { RaidRow } from '../../../core/raid';
import type { SortColumn } from '../../../core/domain/table-sort';
import { Button } from '../../components/ui';
import './raid-columns.css';

export interface RaidColumn {
  key: string;
  label: string;
  /** `shown` : clés des colonnes affichées avec elle. */
  cell: (r: RaidRow, shown: ReadonlySet<string>) => ReactNode;
  /** Ce que compare son titre (D-1540) ; absent : elle ne trie pas. */
  sort?: SortColumn<RaidRow>;
}

export const RISK_COLUMNS_KEY = 'project-os.raid.colonnes-risques';
/** Référence et titre, toujours affichés. */
export const FIXED_COLUMNS = 2;
export const DEFAULT_COLUMNS = 5;

/** Choix de la personne : colonnes ajoutées ou retirées par rapport à l'affichage d'origine. */
export type ColumnChoice = Readonly<Record<string, boolean>>;

/** Clés affichées à l'ouverture : les premières colonnes disponibles, cinq avec la référence et le titre. */
export function defaultColumnKeys(columns: readonly Pick<RaidColumn, 'key'>[]): string[] {
  return columns.slice(0, DEFAULT_COLUMNS - FIXED_COLUMNS).map((c) => c.key);
}

export function shownColumnKeys(columns: readonly Pick<RaidColumn, 'key'>[], choice: ColumnChoice): Set<string> {
  const base = new Set(defaultColumnKeys(columns));
  return new Set(columns.filter((c) => choice[c.key] ?? base.has(c.key)).map((c) => c.key));
}

/** Choix lu sur ce poste ; contenu illisible : affichage d'origine. */
export function readColumnChoice(raw: string | null): ColumnChoice {
  try {
    const v: unknown = JSON.parse(raw ?? '{}');
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'));
  } catch {
    return {};
  }
}

export function useColumnChoice(): [ColumnChoice, (next: ColumnChoice) => void] {
  const [choice, setChoice] = useState<ColumnChoice>(() => {
    try {
      return readColumnChoice(window.localStorage.getItem(RISK_COLUMNS_KEY));
    } catch {
      return {};
    }
  });
  return [
    choice,
    (next) => {
      setChoice(next);
      try {
        window.localStorage.setItem(RISK_COLUMNS_KEY, JSON.stringify(next));
      } catch {
        // Préférence d'affichage seulement.
      }
    },
  ];
}

export function ColumnChooser({ columns, shown, choice, onChange }: { columns: readonly RaidColumn[]; shown: ReadonlySet<string>; choice: ColumnChoice; onChange: (next: ColumnChoice) => void }) {
  return (
    <details className="raid-columns" data-raid="colonnes">
      <summary>
        Colonnes affichées ({FIXED_COLUMNS + shown.size} sur {FIXED_COLUMNS + columns.length})
      </summary>
      <fieldset>
        <legend className="small muted">La référence et le titre restent toujours affichés. Votre choix est gardé sur ce poste.</legend>
        {columns.map((c) => (
          <label key={c.key}>
            <input type="checkbox" checked={shown.has(c.key)} onChange={(e) => onChange({ ...choice, [c.key]: e.target.checked })} /> {c.label}
          </label>
        ))}
        <Button size="sm" variant="ghost" onClick={() => onChange({})}>
          Remettre les colonnes d’origine
        </Button>
      </fieldset>
    </details>
  );
}
