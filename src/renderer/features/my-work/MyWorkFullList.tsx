/**
 * Liste complète d'une catégorie de « Mon travail » (UI-09, constat C04) : « Voir les N éléments » ouvre ce dialogue
 * quand un encart est tronqué à douze lignes. Données déjà chargées par `data.ts` seulement — aucune lecture
 * nouvelle ; recherche, filtre par projet, total et réinitialisation ; une lecture partielle ou échouée reste
 * visible ; le périmètre est rappelé. Navigation clavier reprise de `Modal` (Échap, boucle Tab, retour de focus).
 */
import { useState } from 'react';
import { Button, Modal } from '../../components/ui';
import { plural } from '../../components/text';
import { filterWorkRows, listCoverage, refLabel, rowMeta, workRows, type MyWork, type MyWorkListKind, type MyWorkScope } from './data';

export function MyWorkFullList({
  kind,
  title,
  work,
  scope = 'all',
  onOpen,
  onClose,
  initialQuery = '',
  initialProject = '',
  note,
}: {
  kind: MyWorkListKind;
  /** Libellé de la catégorie (« En retard », « Décisions à prendre »). */
  title: string;
  work: MyWork;
  /** Étendue de la liste (PIL-M) : ce qui concerne la personne, ou tous ses projets (défaut). */
  scope?: MyWorkScope;
  /** Ouvre la fiche de l'élément dans son projet. */
  onOpen: (projectId: string, itemId: string) => void;
  onClose: () => void;
  /** Valeurs initiales des filtres à l'ouverture (vides par défaut). */
  initialQuery?: string;
  initialProject?: string;
  /** Phrase de périmètre propre à l'appelant (vue d'une personne, TRV-06) ; absente : celle de l'étendue. */
  note?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [projectId, setProjectId] = useState(initialProject);
  const rows = workRows(work, kind);
  // Filtre par projet : seuls les projets qui fournissent au moins un élément sont proposés.
  const projects = [...new Map(rows.map(({ p }) => [p.project.id, p.project])).values()];
  // Un choix qui ne correspond plus à la liste (données relues, autre compte) est ignoré — jamais destructeur.
  const wanted = projects.some((p) => p.id === projectId) ? projectId : '';
  const shown = filterWorkRows(rows, query, wanted);
  const filtersActive = query.trim() !== '' || projectId !== '';
  const coverage = listCoverage(work, kind);
  const base = `my-work-${kind}-full`;

  return (
    <Modal title={title} onClose={onClose} wide>
      <p className="muted small">
        {note ?? (scope === 'mine' ? 'Éléments qui vous concernent, dans les projets actifs accessibles à votre compte.' : 'Éléments des projets actifs accessibles à votre compte.')}
      </p>
      <div className="view-toolbar" role="group" aria-label="Filtres de la liste">
        <label className="sr-only" htmlFor={`${base}-search`}>
          Rechercher
        </label>
        <input
          id={`${base}-search`}
          type="search"
          placeholder="Rechercher par titre, référence ou projet"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
          data-autofocus
        />
        <label className="sr-only" htmlFor={`${base}-project`}>
          Projet
        </label>
        <select id={`${base}-project`} value={projectId} onChange={(ev) => setProjectId(ev.target.value)}>
          <option value="">Tous les projets</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          variant="ghost"
          disabled={!filtersActive}
          onClick={() => {
            setQuery('');
            setProjectId('');
          }}
        >
          Réinitialiser les filtres
        </Button>
        <span className="muted small" role="status" data-testid={`${base}-total`}>
          {filtersActive ? `${plural(shown.length, 'élément affiché', 'éléments affichés')} sur ${rows.length}` : plural(shown.length, 'élément', 'éléments')}
        </span>
      </div>
      {coverage.partial > 0 && (
        <p className="muted small" role="status">
          {plural(
            coverage.partial,
            'projet lu en partie : votre compte n’a pas le droit de lire tout son contenu ; la liste peut être incomplète.',
            'projets lus en partie : votre compte n’a pas le droit de lire tout leur contenu ; la liste peut être incomplète.',
          )}
        </p>
      )}
      {coverage.failed > 0 && (
        <p className="muted small" role="status">
          {plural(
            coverage.failed,
            'projet n’a pas pu être lu en entier (erreur) : la liste peut être incomplète.',
            'projets n’ont pas pu être lus en entier (erreur) : la liste peut être incomplète.',
          )}
        </p>
      )}
      {shown.length === 0 ? (
        <p className="muted small">{rows.length === 0 ? 'Aucun élément dans ce périmètre.' : 'Aucun élément ne correspond aux filtres.'}</p>
      ) : (
        <ul className="cockpit-list" data-testid={`${base}-list`}>
          {shown.map(({ p, e }) => (
            <li key={e.id} className="cockpit-entry" data-item-ref={e.ref} data-item-id={e.id} data-project-id={p.project.id}>
              <button type="button" className="link-button" onClick={() => onOpen(p.project.id, e.id)}>
                <span className="ref">{refLabel(work, p, e.ref)}</span> {e.title}
              </button>
              <span className="small muted">{rowMeta(kind, { p, e })}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
