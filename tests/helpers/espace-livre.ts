/** Relecture de toutes les tables d'un Espace de travail livré, avant et après sa mise à jour (RCD-08, D-619). */
import { openWorkspaceDbWithPassword } from './backend';

export type Ligne = Record<string, unknown>;
export interface Base { colonnes: Record<string, string[]>; lignes: Record<string, Ligne[]> }

export function lireTout(directory: string, motDePasse: string): Base {
  const db = openWorkspaceDbWithPassword(directory, motDePasse, { readOnly: true });
  try {
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
    const base: Base = { colonnes: {}, lignes: {} };
    for (const t of tables) {
      base.colonnes[t] = db.all<{ name: string }>(`SELECT name FROM pragma_table_info('${t.replace(/'/g, "''")}')`).map((c) => c.name);
      base.lignes[t] = db.all<Ligne>(`SELECT * FROM "${t.replace(/"/g, '""')}"`);
    }
    return base;
  } finally {
    db.close();
  }
}

/** Lignes projetées sur des colonnes, en texte trié : comparaison sans dépendre de l'ordre de lecture. */
export const projeter = (lignes: Ligne[], colonnes: string[]) =>
  lignes.map((l) => JSON.stringify(colonnes.map((c) => (Buffer.isBuffer(l[c]) ? `octets:${(l[c] as Buffer).toString('base64')}` : l[c])))).sort();

/** Multiensemble : chaque ligne d'avant compte autant de fois après. */
export function manquantes(avant: string[], apres: string[]): string[] {
  const reste = new Map<string, number>();
  for (const x of apres) reste.set(x, (reste.get(x) ?? 0) + 1);
  return avant.filter((x) => {
    const n = reste.get(x) ?? 0;
    if (n === 0) return true;
    reste.set(x, n - 1);
    return false;
  });
}
