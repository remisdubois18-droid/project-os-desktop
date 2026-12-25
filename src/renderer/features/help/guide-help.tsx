/**
 * Aide › « Guide complet » (audit du 21/12/2026, NOV-02) : les chapitres du guide d'utilisation, lus dans l'application, sans
 * réseau ni fichier à part. Le texte est importé tel quel à la construction (`?raw`, seuls fichiers de `docs/guide/` permis par
 * `check-boundaries.mjs`) ; les captures d'écran ne sont pas embarquées. Un chapitre à la fois, choisi dans la liste.
 */
import { useId, useState } from 'react';
import lexique from '../../../../docs/guide/LEXIQUE.md?raw';
import { Markdown } from './markdown';

/** Chapitres livrés, dans l'ordre de leur numéro (`NN-…`) : un fichier ajouté au guide paraît ici sans autre geste. */
const FILES = import.meta.glob('../../../../docs/guide/[0-9][0-9]-*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const chapters = Object.keys(FILES)
  .sort()
  .map((path) => FILES[path]!);

/** Titre d'un chapitre : son premier titre « # ». */
const titleOf = (text: string): string => /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? 'Chapitre';
/** Texte affiché : sans le titre (montré par la liste) ni le lien « Retour au sommaire » (le sommaire est la liste). */
const bodyOf = (text: string): string => text.replace(/^#\s+.+$/m, '').replace(/\[Retour au sommaire\]\([^)]*\)\.?/g, '');

export const GUIDE_CHAPTERS: readonly { title: string; text: string }[] = [...chapters, lexique].map((text) => ({
  title: titleOf(text),
  text: bodyOf(text),
}));

export function GuideHelp() {
  const [index, setIndex] = useState(0);
  const id = useId();
  const chapter = GUIDE_CHAPTERS[index]!;
  return (
    <section className="help-guide" data-testid="help-guide">
      <p className="muted small">Le guide d’utilisation complet, chapitre par chapitre. Pour une tâche précise, l’onglet « Comment faire… » est plus court.</p>
      <label htmlFor={id}>Chapitre</label>{' '}
      <select id={id} value={index} onChange={(e) => setIndex(Number(e.target.value))}>
        {GUIDE_CHAPTERS.map((c, i) => (
          <option key={c.title} value={i}>
            {c.title}
          </option>
        ))}
      </select>
      <article aria-label={chapter.title} data-guide-chapter={index}>
        <h2>{chapter.title}</h2>
        <Markdown source={chapter.text} />
      </article>
    </section>
  );
}
