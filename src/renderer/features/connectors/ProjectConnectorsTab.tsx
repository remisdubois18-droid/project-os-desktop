/**
 * Onglet de projet « Connecteurs » (UC-39), affiché seulement pour un projet qui a une connexion (écart EC-21) :
 * état de chaque connexion du projet, analyse puis application confirmée, historique. La création d'une connexion
 * se fait dans la section d'espace « Connecteurs ».
 */
import { useState } from 'react';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { AgendaPanel } from './agenda/AgendaPanel';
import { StateCell } from './ConnectorsPage';
import { SYNC_KIND_LABELS } from './labels';
import { SyncHistory } from './SyncHistory';
import { SyncPanel } from './SyncPanel';

export function ProjectConnectorsTab({ ctx }: { ctx: ProjectContext }) {
  const nav = useNavigation();
  const projectId = ctx.project.id;
  const list = useQuery(
    () => call('connectors.list', { projectId, includeArchived: true }),
    [projectId],
    (n) => n.some((x) => x.entityKind === 'connector' || x.entityKind === 'connector_sync'),
  );
  const [open, setOpen] = useState<{ id: string; view: 'sync' | 'history' } | null>(null);
  const [linking, setLinking] = useState(false);
  if (list.loading && !list.data) return <Spinner />;
  return (
    <div className="connectors connectors-tab">
      <ErrorBanner error={list.error} />
      <div className="connectors-head">
        <p className="muted">Connexions de ce projet à des fichiers d’échange ou d’agenda. Chaque synchronisation est analysée, puis confirmée.</p>
        <div className="connectors-actions">
          <Button onClick={() => setLinking(true)}>Relier un agenda</Button>
          <Button onClick={() => nav.navigate({ kind: 'section', key: 'connectors' })}>Gérer les connexions</Button>
        </div>
      </div>
      <AgendaPanel projectId={projectId} creating={linking} onCreatingChange={setLinking} />
      {list.data?.length === 0 && <EmptyState title="Aucun fichier d’échange pour ce projet" />}
      <ul className="connectors-history" aria-label="Connexions du projet">
        {list.data?.map((c) => (
          <li key={c.id} data-connection={c.label}>
            <div className="connectors-history-head">
              <span>
                <strong>{c.label}</strong> — {c.calendar?.direction === 'incoming' ? 'Agenda entrant (ICS)' : SYNC_KIND_LABELS[c.kind]} — « {c.fileName} »{c.archivedAt ? ' — retirée' : ''}
              </span>
              {!c.archivedAt && (
                <div className="connectors-actions">
                  <Button size="sm" variant="primary" onClick={() => setOpen({ id: c.id, view: 'sync' })}>
                    Synchroniser
                  </Button>
                  <Button size="sm" onClick={() => setOpen(open?.id === c.id && open.view === 'history' ? null : { id: c.id, view: 'history' })}>
                    Historique
                  </Button>
                </div>
              )}
            </div>
            <StateCell c={c} />
            {open?.id === c.id && open.view === 'sync' && <SyncPanel connection={c} onClose={() => setOpen(null)} />}
            {(open?.id === c.id && open.view === 'history') || c.archivedAt ? <SyncHistory connectionId={c.id} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
