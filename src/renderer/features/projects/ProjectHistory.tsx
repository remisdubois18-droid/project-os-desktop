/**
 * Historique du projet : qui a changé quoi, quand (socle UC-37). Dépendances entrantes (EC-14) : un lien créé ou
 * supprimé dans un autre projet vers un élément de celui-ci apparaît aussi ici, en lecture seule, lu depuis
 * l'événement unique du projet aval (`includeIncomingLinks`). Extrémité de remplacement (L5-4) : quand la cible
 * d'un lien est hors de la copie détenue, l'événement porte sa charge résolue à la lecture (`data.toEnd` —
 * référence, titre, état, jamais de projet cible), affichée sans navigation vers l'objet.
 *
 * Copie partielle (`project.copy`, L5-3b) : sources distinguées — « Historique disponible sur ce poste » pour
 * `history.list` local, note permanente sur le périmètre, puis « Récupérer auprès du point » (`remote-history`).
 */
import { useEffect, useMemo, useState } from 'react';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner } from '../../components/ui';
import type { HistoryEvent } from '../../../core/contracts/entities';
import type { ProjectContext } from '../types';
import { COPY_HISTORY_NOTE, isCopy } from './copy-text';
import { isDerogation } from './history-text';
import { HistoryEventsTable, RemoteHistory } from './remote-history';
import { createDeletedItemsLoader, withDeleted } from './deleted-items';

// Déplacé dans `history-text` (partagé avec la table des événements du point) ; ré-exporté pour les appelants.
export { linkEventDetail } from './history-text';

export function ProjectHistory({ ctx }: { ctx: ProjectContext }) {
  const copy = isCopy(ctx.project);
  const history = useQuery(() => call('history.list', { projectId: ctx.project.id, limit: 300, includeIncomingLinks: true }), [ctx.project.id]);
  const projects = useQuery(() => call('projects.list', {}), []);
  const projectName = new Map((projects.data ?? []).map((p) => [p.id, p.name]));
  // Éléments supprimés (A5B) : lus à part de l'historique (une panne ici ne touche pas l'historique), une fois par projet, relus
  // quand la liste des éléments change ; seulement pour qui lit tout le projet (jamais une copie, aucun refus inscrit).
  const loader = useMemo(createDeletedItemsLoader, []);
  useEffect(() => () => loader.cancel(), [loader]);
  const deleted = useQuery(() => loader.load(ctx.project), [ctx.project.id, ctx.items], () => false);
  const byId = new Map(withDeleted(ctx.items, deleted.data ?? [], ctx.project.id).map((i) => [i.id, i]));
  const [onlyDerogations, setOnlyDerogations] = useState(false);
  const events = (history.data ?? []).filter((ev) => !onlyDerogations || isDerogation(ev));

  return (
    <div className="project-history">
      <ErrorBanner error={history.error} />
      {copy && (
        <p className="banner banner-info small" role="note" data-testid="copy-history-note">
          {COPY_HISTORY_NOTE}
        </p>
      )}
      {copy && <h2>Historique disponible sur ce poste</h2>}
      <div className="view-toolbar">
        <label className="checkbox">
          <input type="checkbox" checked={onlyDerogations} onChange={(e) => setOnlyDerogations(e.target.checked)} />
          Exceptions justifiées uniquement
        </label>
      </div>
      {history.data && history.data.length === 0 && <EmptyState title={copy ? 'Aucun événement visible dans votre périmètre.' : 'Aucun événement'} />}
      <HistoryEventsTable events={events} method={ctx.method} byId={byId} projectName={projectName} projectId={ctx.project.id} openItem={ctx.openItem} />
      {history.data && history.data.length >= 300 && (
        <Button size="sm" onClick={history.reload}>
          Actualiser
        </Button>
      )}
      {copy && <RemoteHistory projectId={ctx.project.id} method={ctx.method} byId={byId} projectName={projectName} openItem={ctx.openItem} />}
    </div>
  );
}
