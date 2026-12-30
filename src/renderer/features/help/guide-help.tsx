/**
 * Aide › « Guide complet » (audit du 21/12/2026, NOV-02) : les chapitres du guide d'utilisation, lus dans l'application, sans
 * réseau. Les textes (`?raw`) et les images de `docs/guide/` sont repris à la construction, avec les deux fiches à remettre au
 * service informatique ; rien d'autre n'y est permis (`check-boundaries.mjs`). Un chapitre à la fois, choisi dans la liste ou par un
 * lien d'un autre chapitre. D-813 : un champ cherche dans tous les chapitres à la fois.
 */
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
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
import c22 from '../../../../docs/guide/22-exigences-formations.md?raw';
import c23 from '../../../../docs/guide/23-argent-a-recevoir.md?raw';
import c24 from '../../../../docs/guide/24-reserves-visites-suites.md?raw';
import lexique from '../../../../docs/guide/LEXIQUE.md?raw';
import modelesRgpd from '../../../../docs/guide/MODELES-RGPD.md?raw';
import serveur from '../../../../docs/guide/SERVEUR-EQUIPE.md?raw';
import microsoft from '../../../../docs/exploitation/microsoft-365-dsi.md?raw';
import google from '../../../../docs/exploitation/google-administrateur.md?raw';
import s00 from '../../../../docs/guide/studio/README.md?raw';
import s01 from '../../../../docs/guide/studio/01-creer-une-methode.md?raw';
import s02 from '../../../../docs/guide/studio/02-ajouter-une-etape.md?raw';
import s03 from '../../../../docs/guide/studio/03-ajouter-un-document.md?raw';
import s04 from '../../../../docs/guide/studio/04-creer-une-regle.md?raw';
import s05 from '../../../../docs/guide/studio/05-essayer-sa-methode.md?raw';
import s06 from '../../../../docs/guide/studio/06-publier.md?raw';
import s07 from '../../../../docs/guide/studio/07-creer-une-nouvelle-version.md?raw';
import s08 from '../../../../docs/guide/studio/08-migrer-un-projet.md?raw';
import './guide-search.css';
import { Markdown, type LinkTo } from './markdown';
import { guideParts, searchGuide, type GuidePart } from './guide-search';
import { Button } from '../../components/ui';
import { plural } from '../../components/text';

/** Images du guide, par nom : des fichiers à part, chargés au fil de la lecture. */
const IMAGES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('../../../../docs/guide/images/*.webp', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [path.split('/').pop()!, url]),
);
const imageOf = (href: string): string | null => IMAGES[href.split('/').pop()!] ?? null;

/** Titre d'un chapitre : son premier titre « # ». */
const titleOf = (text: string): string => /^#\s+(.+)$/m.exec(text)?.[1]?.trim() ?? 'Chapitre';
/** Texte affiché : sans le titre (montré par la liste) ni le lien « Retour au sommaire » (le sommaire est la liste). */
const bodyOf = (text: string): string => text.replace(/^#\s+.+$/m, '').replace(/\[Retour au sommaire[^\]]*\]\([^)]*\)\.?/g, '');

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
  ['Piloter', { '05-phases-jalons': c05, '06-risques-budget': c06, '23-argent-a-recevoir': c23, '22-exigences-formations': c22, '24-reserves-visites-suites': c24, '07-portefeuille': c07, '14-historique': c14 }],
  ['À plusieurs', { '17-equipe': c17, '16-partage-de-projet': c16 }],
  ['Régler et relier', { '03-methodes-studio': c03, '10-import': c10, '11-extensions': c11, '12-connecteurs-assistants': c12 }],
  [
    'Le Studio pas à pas',
    {
      'studio/README': s00,
      'studio/01-creer-une-methode': s01,
      'studio/02-ajouter-une-etape': s02,
      'studio/03-ajouter-un-document': s03,
      'studio/04-creer-une-regle': s04,
      'studio/05-essayer-sa-methode': s05,
      'studio/06-publier': s06,
      'studio/07-creer-une-nouvelle-version': s07,
      'studio/08-migrer-un-projet': s08,
    },
  ],
  ['Pour le service informatique', { 'SERVEUR-EQUIPE': serveur, 'MODELES-RGPD': modelesRgpd, 'exploitation/microsoft-365-dsi': microsoft, 'exploitation/google-administrateur': google }],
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
  // Un lien du guide est relatif à sa page, comme sur le dépôt : « ../03-methodes-studio.md » depuis une page du Studio ; un « ../ »
  // de trop reste à la racine, ce qui mène aux fiches de `docs/exploitation/`.
  try {
    const target = new URL(href, `guide://aide/${from}.md`);
    const file = target.pathname.slice(1).replace(/\.md$/, '');
    if (target.protocol !== 'guide:' || !GUIDE_CHAPTERS.some((c) => c.file === file)) return null;
    return { file, anchor: target.hash === '' ? null : decodeURIComponent(target.hash.slice(1)) };
  } catch {
    return null; // Adresse mal formée : le lien se lit comme du texte.
  }
}

/** Nom d'un chapitre dans la liste : ce qu'il explique d'abord ; son numéro, cité ailleurs dans le guide, vient après. */
export const chapterLabel = (title: string): string => title.replace(/^(\d+)\.\s+(.+)$/, '$2 (chapitre $1)');

let parts: readonly GuidePart[] | null = null;
/** Découpé à la première recherche seulement. */
const allParts = () => (parts ??= GUIDE_CHAPTERS.flatMap(guideParts));

const SEARCH_LABEL = 'Rechercher dans le guide';

/** Le même champ, à l'ouverture de l'Aide : il mène au guide, sur les réponses. */
export function GuideStart({ onSearch }: { onSearch: (query: string) => void }) {
  const [query, setQuery] = useState('');
  const id = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (query.trim() !== '') onSearch(query);
  };
  return (
    <form className="guide-search" role="search" onSubmit={submit}>
      <label htmlFor={id}>{SEARCH_LABEL}</label>
      <input id={id} type="search" value={query} maxLength={200} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
      <Button type="submit" disabled={query.trim() === ''}>
        Rechercher
      </Button>
    </form>
  );
}

/** `open` : chapitre ouvert d'abord (D-1248) ; inconnu, le guide s'ouvre au début. */
export function GuideHelp({ search = '', open }: { search?: string; open?: string | undefined }) {
  const [file, setFile] = useState((GUIDE_CHAPTERS.find((c) => c.file === open) ?? GUIDE_CHAPTERS[0]!).file);
  const [query, setQuery] = useState(search);
  const sought = useDeferredValue(query);
  const found = useMemo(() => (sought.trim() === '' ? null : searchGuide(allParts(), sought)), [sought]);
  const searchId = useId();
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
      <div className="guide-search" role="search">
        <label htmlFor={searchId}>{SEARCH_LABEL}</label>
        <input id={searchId} type="search" value={query} maxLength={200} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p role="status" className="small muted">
        {found === null
          ? ''
          : found.hits.length === 0
            ? `Le guide ne parle pas de « ${sought.trim()} ». Essayez un autre mot.`
            : found.exact
              ? `${plural(found.total, 'passage trouvé', 'passages trouvés')}${found.total > found.hits.length ? `, les ${found.hits.length} plus utiles d’abord` : ''}. Cliquez pour lire.`
              : 'Aucun passage ne contient tous ces mots. Voici les plus proches.'}
      </p>
      {found && found.hits.length > 0 && (
        <ul className="guide-found" data-testid="guide-found">
          {found.hits.map((h) => (
            <li key={`${h.file}#${h.anchor ?? ''}`}>
              <button
                type="button"
                className="guide-hit"
                onClick={() => {
                  setFile(h.file);
                  setAsked((a) => ({ anchor: h.anchor, request: a.request + 1 }));
                }}
              >
                <strong>{h.heading === h.chapter ? chapterLabel(h.heading) : h.heading}</strong>
                {h.heading !== h.chapter && <span className="small muted">{chapterLabel(h.chapter)}</span>}
                <span className="small">{h.extract}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <label htmlFor={id}>Chapitre</label>{' '}
      <select id={id} value={file} onChange={(e) => setFile(e.target.value)}>
        {GUIDE_GROUPS.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.chapters.map((c) => (
              <option key={c.file} value={c.file}>
                {chapterLabel(c.title)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <article ref={article} aria-label={chapterLabel(chapter.title)} data-guide-chapter={file}>
        <h2 tabIndex={-1}>{chapterLabel(chapter.title)}</h2>
        <Markdown source={chapter.text} linkTo={linkTo} imageOf={imageOf} />
      </article>
    </section>
  );
}
