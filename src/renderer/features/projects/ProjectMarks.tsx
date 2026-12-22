/**
 * Blocs « Favoris » et « Récents » de la page « Projets » et étoile d'un projet (T9a). Des raccourcis de la personne :
 * ils ne changent aucun projet, aucun nombre, aucune étape (D-66). Chaque entrée est un bouton de la même forme que la
 * carte du projet ; l'étoile est **sœur** du bouton (jamais un bouton dans un bouton) et vient juste après lui.
 */
import { cardWorkCounts, WORK_COUNTS_TITLE } from './progress-counts';
import { formatDateFr } from '../../../core/domain/dates';
import { dayOfInstant } from '../../../core/domain/obligations';
import { sameNameProjects } from '../../../core/domain/project-homonyms';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { Badge } from '../../components/ui';
import { plural } from '../../components/text';
import { copyScopeCount, isCopy } from './copy-text';
import { CARD_PARTIAL_READ } from './reads-each-item';
import {
  CLEAR_RECENT,
  CLEAR_RECENT_LABEL,
  FAVORITES_HINT,
  FAVORITES_TITLE,
  MARKS_NOTE,
  RECENT_HINT,
  RECENT_TITLE,
  REMOVE_FAVORITE,
  ADD_FAVORITE,
  favoriteLabel,
} from './project-marks-messages';
import { Sign } from '../../components/icons';
import './project-marks.css';

const STATUS_LABEL = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' } as const;

/** Identifiants de la raison affichée quand l'étoile est inactive (relation `aria-describedby`). */
export const MARKS_REASON_ID = 'project-marks-reason';
export const FAVORITES_TITLE_ID = 'project-marks-favorites-title';
export const RECENT_TITLE_ID = 'project-marks-recent-title';

/** Étoile : nom accessible entier avec le nom du projet, état dans `aria-pressed`, jamais la couleur ni une icône seule. */
export function FavoriteStar({
  project,
  pressed,
  enabled,
  onToggle,
}: {
  project: Pick<ProjectSummary, 'id' | 'name'>;
  pressed: boolean;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="mark-star"
      aria-pressed={pressed}
      aria-label={favoriteLabel(project.name, pressed)}
      aria-describedby={enabled ? undefined : MARKS_REASON_ID}
      disabled={!enabled}
      data-mark-star={project.id}
      onClick={onToggle}
    >
      <Sign kind={pressed ? 'starred' : 'star'} /> {pressed ? REMOVE_FAVORITE : ADD_FAVORITE}
    </button>
  );
}

/** Raison dite quand l'étoile est inactive : une phrase pour toute la page, reliée à chaque étoile. */
export function MarksReason({ reason }: { reason: string | null }) {
  if (!reason) return null;
  return (
    <p id={MARKS_REASON_ID} className="muted small" role="note">
      {reason}
    </p>
  );
}

/** Entrée d'un bloc : même forme que la carte du projet, avec son statut et les nombres que la liste montre déjà. */
function MarkEntry({ project, late, readsEach, onOpen, homonym }: { project: ProjectSummary; late: number; readsEach: boolean | null; onOpen: () => void; homonym: boolean }) {
  const copy = isCopy(project);
  // D-422 (FUN-N23) : même compte que l'avancement (types de travail).
  const { open, done } = cardWorkCounts(project);
  return (
    <button type="button" className="mark-card" onClick={onOpen}>
      <span className="project-card-title">
        {project.name}
        {project.code && <span className="muted"> · {project.code}</span>}
        {/* FUN-N24 : deux projets de même nom sans code se distinguent par leur date de création. */}
        {!project.code && homonym && <span className="muted" data-homonym> · créé le {formatDateFr(dayOfInstant(project.createdAt))}</span>}
      </span>
      <span className="project-card-meta">
        {project.status !== 'active' && <Badge tone="warning">{STATUS_LABEL[project.status]}</Badge>}
        {copy && <Badge tone="warning">Copie partielle</Badge>}
      </span>
      <span className="project-card-counts">
        {copy ? (
          copyScopeCount(project.counts.total)
        ) : readsEach === null ? null : (
          <>
            <span title={WORK_COUNTS_TITLE}>{open} en cours ou à faire · {plural(done, 'terminé', 'terminés')}</span>
            {late > 0 && (
              <>
                {' · '}
                <span className="overdue-count" data-overdue="true">
                  {plural(late, 'élément en retard', 'éléments en retard')}
                </span>
              </>
            )}
            {readsEach === false && <span data-testid="project-card-partial"> ({CARD_PARTIAL_READ})</span>}
          </>
        )}
      </span>
    </button>
  );
}

export interface ProjectMarksBlocksProps {
  favorites: readonly ProjectSummary[];
  recent: readonly ProjectSummary[];
  /** Retards connus par projet (lecture déjà faite par la page) ; absent : aucun nombre de plus. */
  lateOf: (id: string) => number;
  /**
   * Le compte lit-il chaque élément du projet (aide commune, lue par la page ; EQUIPE-DROITS 1b-suite, m6) ? `false` : la carte porte la
   * mention « éléments que vous lisez » ; `null` (pas encore lu) : aucun nombre. Absent : comme avant (aucune mention).
   */
  readsEachOf?: (id: string) => boolean | null;
  canSave: boolean;
  onOpen: (id: string) => void;
  onRemoveFavorite: (project: ProjectSummary) => void;
  onClearRecent: () => void;
}

/** Les deux blocs, absents quand ils sont vides. */
export function ProjectMarksBlocks({ favorites, recent, lateOf, readsEachOf = () => true, canSave, onOpen, onRemoveFavorite, onClearRecent }: ProjectMarksBlocksProps) {
  if (favorites.length === 0 && recent.length === 0) return null;
  const shown = [...new Map([...favorites, ...recent].map((p) => [p.id, p])).values()];
  const homonym = (p: ProjectSummary) => sameNameProjects(p.name, shown).length > 1;
  return (
    <div className="mark-blocks" data-testid="project-marks">
      {favorites.length > 0 && (
        <section aria-labelledby={FAVORITES_TITLE_ID} className="mark-block">
          <h2 id={FAVORITES_TITLE_ID} tabIndex={-1} className="mark-heading">
            {FAVORITES_TITLE}
          </h2>
          <p className="muted small">{FAVORITES_HINT}</p>
          <ul className="project-grid mark-grid">
            {favorites.map((p) => (
              <li key={p.id} className="project-item">
                <MarkEntry project={p} late={lateOf(p.id)} readsEach={readsEachOf(p.id)} onOpen={() => onOpen(p.id)} homonym={homonym(p)} />
                <FavoriteStar project={p} pressed enabled={canSave} onToggle={() => onRemoveFavorite(p)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {recent.length > 0 && (
        <section aria-labelledby={RECENT_TITLE_ID} className="mark-block">
          <div className="mark-block-head">
            <h2 id={RECENT_TITLE_ID} tabIndex={-1} className="mark-heading">
              {RECENT_TITLE}
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" aria-label={CLEAR_RECENT_LABEL} disabled={!canSave} onClick={onClearRecent}>
              {CLEAR_RECENT}
            </button>
          </div>
          <p className="muted small">{RECENT_HINT}</p>
          <ul className="project-grid mark-grid">
            {recent.map((p) => (
              <li key={p.id} className="project-item">
                <MarkEntry project={p} late={lateOf(p.id)} readsEach={readsEachOf(p.id)} onOpen={() => onOpen(p.id)} homonym={homonym(p)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="muted small">{MARKS_NOTE}</p>
    </div>
  );
}
