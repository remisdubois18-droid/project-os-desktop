/**
 * Galerie des méthodes (SM-12, E01 et E01b) : bandeau « Créer une méthode », recherche (D-598), rubriques de cartes, « Méthodes
 * prêtes à l’emploi », puis « Plus d’options » (replié) qui garde le tableau de toutes les versions (D-133). Composant de rendu :
 * classement, textes et noms viennent de `core/studio/gallery.ts` ; les lectures et les gestes restent à la page.
 *
 * Les cartes sont une liste, jamais une table ; aucun attribut lu par les essais du tableau n'est repris (préfixe `data-gallery-`).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { MethodVersionSummary } from '../../../core/contracts/entities';
import {
  cardReads,
  contentKey,
  GALLERY,
  GALLERY_PATHS,
  filterGallery,
  type CardAction,
  type CardContent,
  type GalleryCard,
  type GalleryModel,
  type GallerySection,
  type PathId,
} from '../../../core/studio/gallery';
import { call } from '../../api/client';
import { Button } from '../../components/ui';
import { MethodCard } from './MethodCard';
import { MoreHelp } from '../../components/MoreHelp';
import { GALLERY_CARDS, useRovingCards } from '../../components/roving-cards';
import { plural } from '../../components/text';
import { OtherActions } from '../../components/OtherActions';
import { Sign } from '../../components/icons';

/**
 * Contenu de la version décrite par chaque carte : une lecture `methods.get` par carte, lancées ensemble et indépendantes (une
 * lecture en échec ne touche que sa carte). Une version publiée ou archivée ne change plus : son contenu lu est gardé ; un
 * brouillon est relu à chaque rechargement de la liste.
 */
export function useCardContents(methods: readonly MethodVersionSummary[] | undefined): ReadonlyMap<string, CardContent> {
  const [contents, setContents] = useState<ReadonlyMap<string, CardContent>>(new Map());
  const frozen = useRef(new Map<string, CardContent>());
  useEffect(() => {
    if (!methods) return;
    let live = true;
    const next = new Map<string, CardContent>();
    const pending: { key: string; version: string }[] = [];
    for (const r of cardReads(methods)) {
      const known = frozen.current.get(contentKey(r.key, r.version));
      if (known) next.set(contentKey(r.key, r.version), known);
      else pending.push(r);
    }
    setContents((previous) => {
      // Une carte déjà lue garde son contenu pendant la relecture (pas de clignotement).
      for (const r of pending) {
        const before = previous.get(contentKey(r.key, r.version));
        if (before && before.state === 'read') next.set(contentKey(r.key, r.version), before);
      }
      return new Map(next);
    });
    // Les résultats arrivent un à un ; ils sont posés ensemble au tour suivant, pour un seul rendu par salve.
    const arrived = new Map<string, CardContent>();
    let scheduled = false;
    const flush = () => {
      scheduled = false;
      if (!live) return;
      const batch = new Map(arrived);
      arrived.clear();
      setContents((previous) => new Map([...previous, ...batch]));
    };
    for (const r of pending) {
      const id = contentKey(r.key, r.version);
      const immutable = methods.some((m) => m.key === r.key && m.version === r.version && m.status !== 'draft');
      call('methods.get', r)
        .then(
          (record): CardContent => ({ state: 'read', definition: record.definition }),
          (): CardContent => ({ state: 'failed' }),
        )
        .then((content) => {
          if (immutable && content.state === 'read') frozen.current.set(id, content);
          arrived.set(id, content);
          if (!scheduled) {
            scheduled = true;
            setTimeout(flush, 0);
          }
        });
    }
    return () => {
      live = false;
    };
  }, [methods]);
  return contents;
}

/** Repère stable d'une carte pour le retour du focus : un rang donné à la méthode, jamais son nom court. */
const tokens = new Map<string, string>();
export function cardToken(key: string): string {
  let token = tokens.get(key);
  if (!token) {
    token = `m${tokens.size + 1}`;
    tokens.set(key, token);
  }
  return token;
}

const RESTORE_NOTE_ID = (section: string) => `gallery-restore-note-${section}`;
const ADD_NOTE_ID = 'gallery-add-note';

function Cards({ section, onAction }: { section: GallerySection; onAction: (card: GalleryCard, action: CardAction) => void }) {
  return (
    <>
      {/* Audit de simplicité (S4, D-448) : l'ajout est définitif, l'écran le dit ; chaque « Ajouter … à l’espace » le relit (aria-describedby). */}
      {section.addNote && (
        <p className="muted small" id={ADD_NOTE_ID}>
          {GALLERY.addNote}
        </p>
      )}
      {section.restoreNote && (
        <p className="muted small" id={RESTORE_NOTE_ID(section.id)}>
          {GALLERY.restoreNote}
        </p>
      )}
      {section.cards.length > 0 && (
        <ul className="studio-gallery-cards">
          {section.cards.map((card) => (
            <MethodCard key={cardToken(card.key)} card={card} token={cardToken(card.key)} restoreNoteId={RESTORE_NOTE_ID(section.id)} addNoteId={ADD_NOTE_ID} onAction={onAction} />
          ))}
        </ul>
      )}
    </>
  );
}

export function MethodGallery({
  gallery: whole,
  contents,
  query,
  onQuery,
  onPath,
  canDescribe = false,
  onAction,
  onLibrary,
  archivedDrafts,
  children,
  otherActions,
}: {
  gallery: GalleryModel;
  /** Contenus déjà lus : la recherche porte aussi sur les étapes et la description. */
  contents?: ReadonlyMap<string, CardContent>;
  /** Recherche, tenue par la page : elle survit à l'ouverture d'une carte. */
  query: string;
  onQuery: (query: string) => void;
  onPath: (id: PathId) => void;
  /** Un service d'IA est branché : « Décrire et laisser l'IA proposer » paraît. */
  canDescribe?: boolean;
  onAction: (card: GalleryCard, action: CardAction) => void;
  /** Ouvre la fenêtre « Méthodes prêtes à l’emploi », gardée telle quelle. */
  onLibrary: () => void;
  /** Section « Brouillons archivés » (SM-11), inchangée. */
  archivedDrafts?: ReactNode;
  /** Tableau de toutes les versions, rangé sous « Plus d’options ». */
  children?: ReactNode;
  /** Gestes rares de la page (packs d'éléments), repliés sous « Autres gestes » en bas de page. */
  otherActions?: ReactNode;
}) {
  const searching = query.trim() !== '';
  const gallery = filterGallery(whole, query, contents);
  const found = gallery.sections.reduce((n, s) => n + s.cards.length, 0);
  const section = (id: GallerySection['id']) => gallery.sections.find((s) => s.id === id)!;
  const provided = section('provided');
  const space = section('space');
  const imported = section('imported');
  const archived = section('archived');
  const rootRef = useRef<HTMLDivElement>(null);
  useRovingCards(rootRef, GALLERY_CARDS); // DSA-17
  return (
    <div className="studio-gallery" data-gallery-root ref={rootRef}>
      {/* Audit de simplicité (S4, D-448) : un seul bouton « Nouvelle méthode… », qui déplie les façons de créer. */}
      <details className="studio-more studio-gallery-new" data-gallery-new>
        <summary className="btn btn-primary" data-gallery-focus="new">
          {GALLERY.newMethod} <Sign kind="open" />
        </summary>
        <section className="studio-gallery-paths" data-gallery-paths>
          <h2>{GALLERY.pathsTitle}</h2>
          <ul>
            {GALLERY_PATHS.filter((p) => p.id !== 'describe' || canDescribe).map((p) => (
              <li key={p.id} className={p.id === 'adapt' ? 'studio-gallery-path studio-gallery-path-first' : 'studio-gallery-path'}>
                <button type="button" className="btn btn-secondary" data-gallery-path={p.id} data-gallery-focus={`path:${p.id}`} aria-describedby={`gallery-path-text-${p.id}`} onClick={() => onPath(p.id)}>
                  {p.title}
                </button>
                <p id={`gallery-path-text-${p.id}`} className="muted small">
                  {p.text}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </details>
      <div className="studio-gallery-search">
        <label htmlFor="gallery-search">{GALLERY.search}</label>
        <input id="gallery-search" type="search" value={query} placeholder={GALLERY.searchHint} onChange={(e) => onQuery(e.target.value)} />
        <span className="muted small" role="status">
          {searching && (found === 0 ? GALLERY.noMatch : plural(found, 'méthode trouvée', 'méthodes trouvées'))}
        </span>
      </div>
      <section className="studio-gallery-section" data-gallery-section="provided" hidden={searching && provided.cards.length === 0}>
        <h2>{provided.title}</h2>
        <MoreHelp>
          <p>{GALLERY.referenceNote}</p>
        </MoreHelp>
        <Cards section={provided} onAction={onAction} />
      </section>
      <section className="studio-gallery-section" data-gallery-section="space" hidden={searching && space.cards.length === 0}>
        <h2>{space.title}</h2>
        {space.cards.length === 0 && <p className="muted">{GALLERY.noSpaceMethod}</p>}
        <Cards section={space} onAction={onAction} />
      </section>
      {imported.cards.length > 0 && (
        <section className="studio-gallery-section" data-gallery-section="imported">
          <h2>{imported.title}</h2>
          <Cards section={imported} onAction={onAction} />
        </section>
      )}
      <details className="studio-details studio-gallery-archived" data-gallery-section="archived" hidden={searching && archived.cards.length === 0} {...(searching && archived.cards.length > 0 ? { open: true } : {})}>
        <summary>{archived.title}</summary>
        {archived.cards.length === 0 && <p className="muted">{GALLERY.noArchived}</p>}
        <Cards section={archived} onAction={onAction} />
      </details>
      <section className="studio-gallery-section" data-gallery-section="ready">
        <h2>{GALLERY.readyTitle}</h2>
        <Button data-gallery-focus="library" onClick={onLibrary}>
          {GALLERY.readyButton}
        </Button>
      </section>
      {archivedDrafts}
      <details className="studio-more studio-gallery-more">
        <summary>{GALLERY.moreOptions}</summary>
        <h2>{GALLERY.allVersions}</h2>
        {children}
      </details>
      {otherActions && <OtherActions label={GALLERY.otherActions} what="Éléments réutilisables">{otherActions}</OtherActions>}
    </div>
  );
}
