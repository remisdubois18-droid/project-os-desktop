/**
 * Aide › « Guide complet » (audit du 21/12/2026, NOV-02) : les chapitres du guide d'utilisation, lus dans l'application, sans
 * réseau ni fichier à part. Le texte est importé tel quel à la construction (`?raw`, seuls fichiers de `docs/guide/` permis par
 * `check-boundaries.mjs`) ; les captures d'écran ne sont pas embarquées. Un chapitre à la fois, choisi dans la liste.
 */
import { useId, useState } from 'react';
import c01 from '../../../../docs/guide/01-installer-demarrer.md?raw';
import c02 from '../../../../docs/guide/02-espace-sauvegarde.md?raw';
import c03 from '../../../../docs/guide/03-methodes-studio.md?raw';
import c04 from '../../../../docs/guide/04-projets-vues.md?raw';
import c05 from '../../../../docs/guide/05-phases-jalons.md?raw';
import c06 from '../../../../docs/guide/06-risques-budget.md?raw';
import c07 from '../../../../docs/guide/07-portefeuille.md?raw';
import c08 from '../../../../docs/guide/08-documents-modeles.md?raw';
import c09 from '../../../../docs/guide/09-reunions-enregistrements.md?raw';
import c10 from '../../../../docs/guide/10-import.md?raw';
import c11 from '../../../../docs/guide/11-extensions.md?raw';
import c12 from '../../../../docs/guide/12-connecteurs-assistants.md?raw';
import c13 from '../../../../docs/guide/13-jours-de-travail.md?raw';
import c14 from '../../../../docs/guide/14-historique.md?raw';
import c15 from '../../../../docs/guide/15-communications.md?raw';
import c16 from '../../../../docs/guide/16-partage-de-projet.md?raw';
import c17 from '../../../../docs/guide/17-equipe.md?raw';
import c18 from '../../../../docs/guide/18-schemas.md?raw';
import lexique from '../../../../docs/guide/LEXIQUE.md?raw';
import { Markdown } from './markdown';

/** Titre d'un chapitre : son premier titre « # ». */
const titleOf = (text: string): string => /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? 'Chapitre';
/** Texte affiché : sans le titre (montré par la liste) ni le lien « Retour au sommaire » (le sommaire est la liste). */
const bodyOf = (text: string): string => text.replace(/^#\s+.+$/m, '').replace(/\[Retour au sommaire\]\([^)]*\)\.?/g, '');

export const GUIDE_CHAPTERS: readonly { title: string; text: string }[] = [c01, c02, c03, c04, c05, c06, c07, c08, c09, c10, c11, c12, c13, c14, c15, c16, c17, c18, lexique].map((text) => ({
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
