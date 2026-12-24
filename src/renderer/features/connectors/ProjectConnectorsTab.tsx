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
import { connectedTo, connectionFacts } from './labels';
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
  const [open, setOpen] = useState<{ id: string; view: 'sync' | 'history'; round?: number } | null>(null);
  const [linking, setLinking] = useState(false);
  if (list.loading && !list.data) return <Spinner />;
  return (
    <div className="connectors connectors-tab">
      <ErrorBanner error={list.error} />
      <div className="connectors-head">
        <p className="muted">Agendas, fichiers et outils reliés à ce projet. Chaque synchronisation est analysée, puis confirmée. Comptes, canaux et dossiers : « Gérer les connexions ».</p>
        <div className="connectors-actions">
          <Button onClick={() => setLinking(true)}>Relier un agenda</Button>
          <Button onClick={() => nav.navigate({ kind: 'section', key: 'connectors' })}>Gérer les connexions</Button>
        </div>
      </div>
      <AgendaPanel projectId={projectId} creating={linking} onCreatingChange={setLinking} />
      {list.data?.length === 0 && <EmptyState title="Aucun fichier ni outil relié à ce projet" />}
      <ul className="connectors-history" aria-label="Connexions du projet">
        {list.data?.map((c) => (
          <li key={c.id} data-connection={c.label}>
            <div className="connectors-history-head">
              <span>
                <strong>{c.label}</strong> — {connectedTo(c)}
                {c.archivedAt ? ' — retirée' : ''}
              </span>
              {!c.archivedAt && (
                <div className="connectors-actions">
                  <Button size="sm" variant="primary" onClick={() => setOpen((o) => ({ id: c.id, view: 'sync', round: (o?.round ?? 0) + 1 }))}>
                    Synchroniser
                  </Button>
                  <Button size="sm" onClick={() => setOpen(open?.id === c.id && open.view === 'history' ? null : { id: c.id, view: 'history' })}>
                    Historique
                  </Button>
                </div>
              )}
            </div>
            <StateCell c={c} />
            {open?.id === c.id && open.view === 'sync' && <SyncPanel connection={c} round={open.round ?? 0} onClose={() => setOpen(null)} />}
            {(open?.id === c.id && open.view === 'history') || c.archivedAt ? <SyncHistory connectionId={c.id} fromTool={connectionFacts(c).isSource} /> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
