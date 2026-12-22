/**
 * Recherche d'un texte en clair dans tous les fichiers d'un dossier (preuve « rien en clair sur le disque »).
 * Sous Windows, un fichier tenu par l'application en marche ne se lit pas (EBUSY) : il est rendu dans `tenus`, jamais ignoré en
 * silence. L'essai le relit une fois l'application fermée. Toute autre erreur de lecture fait échouer l'essai.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export interface EnClair {
  /** Fichiers qui contiennent un des textes, en UTF-8 ou en UTF-16. */
  trouves: string[];
  /** Fichiers tenus par un autre programme : non lus. */
  tenus: string[];
}

export function chercherEnClair(dossiers: readonly string[], textes: readonly string[], lire: (chemin: string) => Buffer = (p) => readFileSync(p)): EnClair {
  const formes = textes.flatMap((t) => [Buffer.from(t, 'utf8'), Buffer.from(t, 'utf16le')]);
  const resultat: EnClair = { trouves: [], tenus: [] };
  for (const dossier of dossiers)
    for (const nom of readdirSync(dossier, { recursive: true, encoding: 'utf8' })) {
      const chemin = join(dossier, nom);
      if (!statSync(chemin, { throwIfNoEntry: false })?.isFile()) continue;
      try {
        const contenu = lire(chemin);
        if (formes.some((f) => contenu.includes(f))) resultat.trouves.push(chemin);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EBUSY') throw e;
        resultat.tenus.push(chemin);
      }
    }
  return resultat;
}
