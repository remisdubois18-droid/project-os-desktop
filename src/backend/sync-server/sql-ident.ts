/**
 * Citation d'identifiants SQL (SEC-D-1, partie sync-server) : les noms de tables et de colonnes relevés par
 * introspection (`PRAGMA table_info`) dans l'espace du point peuvent porter des caractères quelconques — une base
 * « hostile » (nom de clé primaire contenant `"` ou un fragment de requête) ne doit jamais laisser la valeur
 * s'interpréter comme du SQL. `quoteIdent` rend un identifiant délimité, inerte : les guillemets doubles internes
 * sont échappés en les doublant (règle SQL-99, aussi celle de SQLite).
 */

/** Identifiant SQL délimité : `x"; DROP TABLE ...` devient `"x""; DROP TABLE ..."`, lu comme un seul nom. */
export function quoteIdent(ident: string): string {
  return `"${ident.replaceAll('"', '""')}"`;
}
