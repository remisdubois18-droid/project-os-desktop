/**
 * Chemin d'un fichier du dépôt à partir d'une adresse `file:` (recette Windows de décembre 2026).
 * `new URL(…).pathname` rend « /D:/a/… » sous Windows (puis « D:\D:\a\… » une fois résolu) et garde les caractères encodés :
 * cette fonction rend « D:/a/… » sous Windows et le chemin décodé partout, sans les types de Node (tsconfig.web n'en a pas).
 */
export function cheminDe(adresse: URL): string {
  const chemin = decodeURIComponent(adresse.pathname);
  return /^\/[A-Za-z]:\//.test(chemin) ? chemin.slice(1) : chemin;
}
