/**
 * Aide › « Guide complet » (audit du 21/12/2026, NOV-02) : les chapitres du guide d'utilisation, lus dans l'application, sans
 * réseau ni fichier à part. Le texte est importé tel quel à la construction (`?raw`, seuls fichiers de `docs/guide/` permis par
 * `check-boundaries.mjs`) ; les captures d'écran ne sont pas embarquées. Un chapitre à la fois, choisi dans la liste ou par un lien
 * d'un autre chapitre.
 */
import { useEffect, useId, useRef, useState } from 'react';
import c00 from '../../../../docs/guide/00-depart-rapide.md?raw';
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
import c19 from '../../../../docs/guide/19-kanban.md?raw';
import c20 from '../../../../docs/guide/20-planning-calendrier.md?raw';
import c21 from '../../../../docs/guide/21-ma-journee-rappels.md?raw';
import lexique from '../../../../docs/guide/LEXIQUE.md?raw';
import serveur from '../../../../docs/guide/SERVEUR-EQUIPE.md?raw';
import { Markdown, type LinkTo } from './markdown';

/** Titre d'un chapitre : son premier titre « # ». */
const titleOf = (text: string): string => /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? 'Chapitre';
/** Texte affiché : sans le titre (montré par la liste) ni le lien « Retour au sommaire » (le sommaire est la liste). */
const bodyOf = (text: string): string => text.replace(/^#\s+.+$/m, '').replace(/\[Retour au sommaire\]\([^)]*\)\.?/g, '');

/** Chapitres rangés par moment d'usage : la personne cherche ce qu'elle veut faire, pas un numéro. Même ordre que `docs/guide/README.md`. */
const GROUPS: readonly (readonly [string, Readonly<Record<string, string>>])[] = [
  ['Pour commencer', { '00-depart-rapide': c00, '01-installer-demarrer': c01, '02-espace-sauvegarde': c02 }],
  [
    'Au quotidien',
    {
      '21-ma-journee-rappels': c21,
      '04-projets-vues': c04,
      '19-kanban': c19,
      '20-planning-calendrier': c20,
      '09-reunions-enregistrements': c09,
      '08-documents-modeles': c08,
      '18-schemas': c18,
      '15-communications': c15,
      '13-jours-de-travail': c13,
    },
  ],
  ['Piloter', { '05-phases-jalons': c05, '06-risques-budget': c06, '07-portefeuille': c07, '14-historique': c14 }],
  ['À plusieurs', { '17-equipe': c17, 'SERVEUR-EQUIPE': serveur, '16-partage-de-projet': c16 }],
  ['Régler et relier', { '03-methodes-studio': c03, '10-import': c10, '11-extensions': c11, '12-connecteurs-assistants': c12 }],
  ['Les mots', { LEXIQUE: lexique }],
];
export interface GuideChapter {
  /** Nom du fichier, sans « .md » : ce que disent les liens du guide. */
  file: string;
  title: string;
  text: string;
}
export const GUIDE_GROUPS: readonly { label: string; chapters: readonly GuideChapter[] }[] = GROUPS.map(([label, texts]) => ({
  label,
  chapters: Object.entries(texts).map(([file, text]) => ({ file, title: titleOf(text), text: bodyOf(text) })),
}));
export const GUIDE_CHAPTERS: readonly GuideChapter[] = GUIDE_GROUPS.flatMap((g) => g.chapters);

/** Chapitre et titre visés par un lien du guide ; `null` : ni chapitre embarqué, ni titre de cette page. */
export function guideTarget(href: string, from: string): { file: string; anchor: string | null } | null {
  const [path = '', anchor = ''] = href.split('#');
  const file = path === '' ? from : path.replace(/\.md$/, '');
  if (!GUIDE_CHAPTERS.some((c) => c.file === file)) return null;
  return { file, anchor: anchor === '' ? null : decodeURIComponent(anchor) };
}

export function GuideHelp() {
  const [file, setFile] = useState(GUIDE_CHAPTERS[0]!.file);
  /** Lien suivi : `request` compte les clics, le même lien redemandé y ramène. */
  const [asked, setAsked] = useState<{ anchor: string | null; request: number }>({ anchor: null, request: 0 });
  const article = useRef<HTMLElement>(null);
  const id = useId();
  const chapter = GUIDE_CHAPTERS.find((c) => c.file === file)!;
  // La lecture reprend au titre visé, à l'écran comme au clavier.
  useEffect(() => {
    if (asked.request === 0) return;
    const heads = Array.from(article.current?.querySelectorAll<HTMLElement>('[data-anchor]') ?? []);
    const head = heads.find((h) => h.dataset.anchor === asked.anchor) ?? article.current?.querySelector('h2');
    head?.scrollIntoView({ block: 'start' });
    head?.focus({ preventScroll: true });
  }, [asked]);
  const linkTo: LinkTo = (href) => {
    const target = guideTarget(href, file);
    if (target === null) return null;
    return () => {
      setFile(target.file);
      setAsked((a) => ({ anchor: target.anchor, request: a.request + 1 }));
    };
  };
  return (
    <section className="help-guide" data-testid="help-guide">
      <p className="muted small">Le guide d’utilisation complet, chapitre par chapitre. Pour une tâche précise, l’onglet « Comment faire… » est plus court.</p>
      <label htmlFor={id}>Chapitre</label>{' '}
      <select id={id} value={file} onChange={(e) => setFile(e.target.value)}>
        {GUIDE_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.chapters.map((c) => (
              <option key={c.file} value={c.file}>
                {c.title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <article ref={article} aria-label={chapter.title} data-guide-chapter={file}>
        <h2 tabIndex={-1}>{chapter.title}</h2>
        <Markdown source={chapter.text} linkTo={linkTo} />
      </article>
    </section>
  );
}
