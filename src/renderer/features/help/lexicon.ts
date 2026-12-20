/**
 * « Les mots du projet » (audit du 18/12/2026, chantier U4, TRV-14 et MOT-15) : un seul lexique, `docs/guide/LEXIQUE.md`,
 * dont la section « ## Les mots du projet » est lue telle quelle par l'Aide et par « Rechercher ou demander ». Aucun texte
 * recopié ici : changer le fichier change l'écran.
 *
 * Forme d'une ligne : `- **Mot** (autres mots : a, b) : définition.` — la parenthèse est facultative. Logique pure.
 */
import lexique from '../../../../docs/guide/LEXIQUE.md?raw';
import { searchFold } from '../../../core/domain/search-text';

export interface LexiconEntry {
  /** Repère stable tiré du mot (« jalon », « risques-et-points-ouverts »). */
  id: string;
  word: string;
  /** Autres mots qui mènent à celui-ci (« RAID », « amont »…), montrés à côté du mot et cherchés. */
  aliases: string[];
  definition: string;
}

const SECTION = '## Les mots du projet';
const LINE = /^- \*\*(.+?)\*\*(?: \(autres mots : ([^)]*)\))? : (.+)$/u;

const slug = (word: string) =>
  searchFold(word)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Mots de la section « Les mots du projet » d'un texte au format du LEXIQUE ; section absente : liste vide. */
export function parseLexicon(markdown: string): LexiconEntry[] {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === SECTION);
  if (start < 0) return [];
  const out: LexiconEntry[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    const m = LINE.exec(line.trim());
    if (!m) continue;
    const word = m[1]!.trim();
    const aliases = (m[2] ?? '')
      .split(',')
      .map((a) => a.trim())
      .filter((a) => a.length > 0);
    out.push({ id: slug(word), word, aliases, definition: m[3]!.trim() });
  }
  return out;
}

/** Les mots du projet de l'application, lus dans `docs/guide/LEXIQUE.md`. */
export const PROJECT_WORDS: readonly LexiconEntry[] = parseLexicon(lexique);
