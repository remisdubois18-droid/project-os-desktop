/**
 * Section d'espace « Connecteurs » (UC-39) : connexions de chaque projet et leur état (dernière synchronisation,
 * erreurs, conflits en attente), création et modification d'une connexion, analyse puis application confirmée,
 * historique des synchronisations, retrait motivé. L'onglet de projet « Connecteurs » (EC-21) reprend ces éléments
 * pour les connexions d'un projet.
 */
import { MoreHelp } from '../../components/MoreHelp';
import { OtherActions } from '../../components/OtherActions';
import { Fragment, useId, useState } from 'react';
import type { ConnectorSummary } from '../../../core/contracts/api/connectors';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { afterLeaveGuards } from '../../components/leave-guard';
import { ConnectionAccess } from './ConnectionAccess';
import { HealthPanel } from './HealthPanel';
import { ConnectionForm } from './ConnectionForm';
import { SYNC_FAILURE_LABELS, connectionFacts } from './labels';
import { MailPanel } from './MailPanel';
// BAO-9 (relance D-264/D-265, R-2) : phrase d'envoi du compte rendu de l'espace (messagerie du projet et Outlook).
import { MinutesPhraseSettings } from '../../components/send-by-mail/PhraseSettings';
import { AgendaPanel } from './agenda/AgendaPanel';
import { GooglePanel } from './google/GooglePanel';
import { ChannelsPanel } from './channels/ChannelsPanel';
import { MicrosoftPanel } from './microsoft';
import { PagesPanel } from './panels/PagesPanel';
import { remoteKindSlot } from './sources/registry';
import { StoragePanel } from './storage/StoragePanel';
import { SyncHistory } from './SyncHistory';
import { SyncPanel } from './SyncPanel';
import { plural } from '../../components/text';

/** `round` : numéro de l'analyse demandée ; un nouveau « Synchroniser » sur la même connexion la refait. */
type Mode = { kind: 'none' } | { kind: 'new' } | { kind: 'new-tool' } | { kind: 'new-mail' } | { kind: 'new-m365' } | { kind: 'new-agenda' } | { kind: 'new-google' } | { kind: 'new-storage' } | { kind: 'new-channel' } | { kind: 'edit'; id: string } | { kind: 'sync'; id: string; round: number } | { kind: 'detail'; id: string };

/**
 * Audit de simplicité (S4, D-450) : un seul bouton « Nouvelle connexion », qui demande d'abord ce que l'on relie. Le
 * fichier reste le choix proposé ; un outil ouvre le même formulaire, sans question de fichier ; messagerie, comptes,
 * dossiers et canaux ouvrent celui de leur région. Chaque choix est une carte : le nom, puis des exemples dessous.
 */
export const NEW_CONNECTION_GENRES = [
  { mode: 'new', label: 'Un fichier', hint: 'tableur ou agenda' },
  { mode: 'new-tool', label: 'Un outil', hint: 'GLPI, Jira…' },
  { mode: 'new-agenda', label: 'Un agenda, dans les deux sens', hint: 'Nextcloud, Outlook…' },
  { mode: 'new-mail', label: 'Un compte de messagerie', hint: 'lire des messages, en envoyer' },
  { mode: 'new-m365', label: 'Un compte Microsoft 365', hint: 'Outlook, Teams, OneDrive, Planner' },
  { mode: 'new-google', label: 'Un compte Google', hint: 'Agenda, Drive' },
  { mode: 'new-storage', label: 'Un dossier Nextcloud ou WebDAV', hint: 'déposer ou reprendre un document' },
  { mode: 'new-channel', label: 'Un canal de discussion', hint: 'Teams, Slack, autre outil…' },
] as const;
type NewConnectionMode = (typeof NEW_CONNECTION_GENRES)[number]['mode'];
const isNewMode = (kind: Mode['kind']): kind is NewConnectionMode => NEW_CONNECTION_GENRES.some((g) => g.mode === kind);

/** Comptes, agendas, dossiers et canaux : une région par genre, montrée seulement si elle a quelque chose à montrer. */
const REGIONS = [
  { mode: 'new-agenda', Panel: AgendaPanel },
  { mode: 'new-mail', Panel: MailPanel },
  { mode: 'new-m365', Panel: MicrosoftPanel },
  { mode: 'new-google', Panel: GooglePanel },
  { mode: 'new-storage', Panel: StoragePanel },
  { mode: 'new-channel', Panel: ChannelsPanel },
] as const;

/** Exemples sous le nom d'un choix : les parenthèses ne servent qu'à la lecture à voix haute (« Un compte Google (Agenda, Drive) »). */
function Aside({ children }: { children: string }) {
  return (
    <>
      <span className="sr-only">(</span>
      <span className="connectors-genre-hint">{children}</span>
      <span className="sr-only">)</span>
    </>
  );
}

function NewConnectionGenre({ mode, onChange }: { mode: Mode['kind']; onChange: (mode: NewConnectionMode) => void }) {
  const uid = useId();
  return (
    <fieldset className="connectors-genres" data-connection-genre>
      <legend>Que voulez-vous relier ?</legend>
      {NEW_CONNECTION_GENRES.map((g) => (
        <label key={g.mode} className="connectors-genre">
          <input type="radio" name={`${uid}-genre`} checked={mode === g.mode} onChange={() => onChange(g.mode)} />
          <span>
            <strong>{g.label}</strong> <Aside>{g.hint}</Aside>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function StateCell({ c }: { c: ConnectorSummary }) {
  if (!c.lastSync) return <Badge tone="neutral">Jamais synchronisée</Badge>;
  return (
    <div className="connectors-state">
      <span>
        {formatDateTime(c.lastSync.at)} par {c.lastSync.by}
      </span>
      {c.lastSync.outcome === 'failed' ? (
        <Badge tone="danger" title={c.lastSync.error ?? undefined}>
          {SYNC_FAILURE_LABELS[c.lastSync.fileOutcome]}
        </Badge>
      ) : (
        <Badge tone="success">Appliquée</Badge>
      )}
      {c.lastSync.outcome === 'failed' && c.lastSync.error && <span className="connectors-error">{c.lastSync.error}</span>}
      {c.pendingConflicts > 0 && <Badge tone="warning">{plural(c.pendingConflicts, 'conflit', 'conflits')} en attente</Badge>}
      {c.lastSync.outcome === 'applied' && c.lastSync.counts.errors > 0 && <Badge tone="warning">{plural(c.lastSync.counts.errors, 'ligne', 'lignes')} en erreur</Badge>}
    </div>
  );
}

export function ConnectorsPage() {
  const uid = useId();
  const [mode, setModeState] = useState<Mode>({ kind: 'none' });
  const setMode = (next: Mode) => { afterLeaveGuards(() => setModeState(next)); };
  const synchronise = (id: string) => { afterLeaveGuards(() => setModeState((m) => ({ kind: 'sync', id, round: m.kind === 'sync' ? m.round + 1 : 1 }))); };
  const [archiving, setArchiving] = useState<ConnectorSummary | null>(null);
  const list = useQuery(() => call('connectors.list'), [], (n) => n.some((x) => x.entityKind === 'connector' || x.entityKind === 'connector_sync' || x.entityKind === 'project'));
  const selected = 'id' in mode ? list.data?.find((c) => c.id === mode.id) ?? null : null;
  const selectedProject = useQuery(() => (selected ? call('projects.get', { id: selected.projectId }) : Promise.resolve(null)), [selected?.projectId]);
  const facts = connectionFacts(selected ?? { kind: 'spreadsheet', transport: 'file', remote: null, calendar: null, spreadsheet: null });
  const fieldLabel = (target: string): string => {
    if (target === 'title') return 'Titre';
    if (target === 'state') return 'Statut';
    if (target === 'phase') return 'Étape';
    const type = selectedProject.data?.method.definition.objectTypes.find((t) => t.key === selected?.typeKey);
    return type?.fields.find((f) => f.key === target.slice(6))?.label ?? target.slice(6);
  };

  const connections = (
    <>
      {list.loading && !list.data && <Spinner />}
      <ErrorBanner error={list.error} />
      {list.data && list.data.length === 0 && mode.kind === 'none' && (
        // Audit de simplicité : « Nouvelle connexion », en tête, est le seul bouton de création (plus de doublon ici).
        <EmptyState title="Aucune connexion à un fichier ou à un outil">
          Une connexion relie un projet à un tableur, à un agenda exporté ou à un outil de gestion. Pour en créer une, cliquez « Nouvelle connexion ».
        </EmptyState>
      )}
      {list.data && list.data.length > 0 && (
        <div className="table-wrap">
          <table className="table connectors-list" aria-labelledby={`${uid}-caption`}>
            <caption id={`${uid}-caption`} className="sr-only">
              Connexions de l’Espace de travail
            </caption>
            <thead>
              <tr>
                <th scope="col">Connexion</th>
                <th scope="col">Projet</th>
                <th scope="col">Genre</th>
                <th scope="col">{list.data.some((c) => c.transport === 'webdav' && c.remote?.kind !== 'webdav' && c.remote?.kind !== 'caldav') ? 'Fichier ou outil' : 'Fichier'}</th>
                <th scope="col">Dernière synchronisation</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((c) => (
                <tr key={c.id} data-connection={c.label} aria-current={selected?.id === c.id ? 'true' : undefined}>
                  <td>
                    <strong>{c.label}</strong>
                    {c.typeLabel && <div className="muted">{c.typeLabel}</div>}
                  </td>
                  <td>{c.projectName}</td>
                  <td>{connectionFacts(c).genre}</td>
                  <td title={c.filePath}>{c.fileName}</td>
                  <td>
                    <StateCell c={c} />
                  </td>
                  <td>
                    <div className="connectors-actions">
                      <Button size="sm" aria-label={`Synchroniser « ${c.label} »`} onClick={() => synchronise(c.id)}>
                        Synchroniser
                      </Button>
                      <Button size="sm" aria-label={`Détail de « ${c.label} »`} onClick={() => setMode({ kind: 'detail', id: c.id })}>
                        Détail
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && mode.kind === 'sync' && <SyncPanel key={selected.id} connection={selected} round={mode.round} onClose={() => setMode({ kind: 'detail', id: selected.id })} />}
      {selected && mode.kind === 'edit' && (
        <ConnectionForm existing={selected} onDone={(c) => setModeState({ kind: 'detail', id: c.id })} onCancel={() => setModeState({ kind: 'detail', id: selected.id })} />
      )}
      {selected && (mode.kind === 'detail' || mode.kind === 'sync') && (
        <section className="connectors-card" aria-labelledby={`${uid}-detail`}>
          <div className="connectors-head">
            <h2 id={`${uid}-detail`}>Connexion « {selected.label} »</h2>
            <div className="connectors-actions">
              {mode.kind === 'detail' && (
                <Button variant="primary" onClick={() => synchronise(selected.id)}>
                  Analyser la synchronisation
                </Button>
              )}
              <Button onClick={() => setMode({ kind: 'edit', id: selected.id })}>Modifier</Button>
              <Button variant="danger" onClick={() => setArchiving(selected)}>
                Retirer…
              </Button>
            </div>
          </div>
          <dl className="connectors-facts">
            <div>
              <dt>Projet</dt>
              <dd>{selected.projectName}</dd>
            </div>
            <div>
              <dt>Genre</dt>
              <dd>{facts.genre}</dd>
            </div>
            <div>
              {/* Libellé selon le protocole (tranche CF0) : fichier, agenda ou source sur le serveur. */}
              <dt>{selected.transport === 'webdav' && selected.remote ? remoteKindSlot(selected.remote.kind).location : selected.transport === 'webdav' ? 'Fichier sur le serveur' : 'Fichier'}</dt>
              <dd>{selected.filePath}</dd>
            </div>
            <div>
              <dt>Écritures</dt>
              <dd>{selected.policy.mode === 'policy' ? 'selon la politique (opérations sensibles confirmées)' : 'confirmation de chaque synchronisation'}</dd>
            </div>
            <div>
              <dt>Objets reliés</dt>
              <dd>{selected.linked}</dd>
            </div>
          </dl>
          {(selected.spreadsheet || selected.calendar?.direction === 'incoming') && (
            <div className="table-wrap">
              <table className="table">
                <caption className="connectors-caption">
                  Correspondances ({selected.typeLabel}) — {facts.idLegend}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">{facts.columnHeader}</th>
                    <th scope="col">Champ</th>
                    <th scope="col">Système maître</th>
                  </tr>
                </thead>
                <tbody>
                  {(selected.spreadsheet?.fields ?? (selected.calendar?.direction === 'incoming' ? selected.calendar.fields.map((f) => ({ ...f, master: 'file' as const })) : [])).map((f) => (
                    <tr key={f.target}>
                      <td>{f.column}</td>
                      <td>{fieldLabel(f.target)}</td>
                      <td>{facts.master(f.master)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {selected.calendar && selected.calendar.direction !== 'incoming' && (
            <p>
              Agenda « {selected.calendar.calendarName} » :{' '}
              {[selected.calendar.include.actions && 'échéances des actions', selected.calendar.include.milestones && 'jalons d’étape', selected.calendar.include.meetings && 'réunions']
                .filter(Boolean)
                .join(', ')}{' '}
              (Project OS maître).
            </p>
          )}
          {selected.calendar?.direction === 'incoming' && <p>Agenda entrant local : confirmation manuelle, fichier conservé à l’identique. Événements en série laissés de côté ; annulations et disparitions signalées sans supprimer les objets.</p>}
          {!selected.archivedAt && selected.calendar?.direction !== 'incoming' && <ConnectionAccess key={`${selected.id}-${selected.rev}`} connection={selected} onChanged={() => list.reload()} />}
          <h3>Historique des synchronisations</h3>
          <SyncHistory connectionId={selected.id} fromTool={facts.isSource} />
        </section>
      )}
    </>
  );
  // La région où l'on crée passe juste sous le choix du genre : son formulaire n'apparaît jamais plus bas que l'écran.
  const region = ({ mode: genre, Panel }: (typeof REGIONS)[number]) => (
    <Panel key={genre} creating={mode.kind === genre} onCreatingChange={(creating) => setModeState(creating ? { kind: genre } : { kind: 'none' })} />
  );

  return (
    <div className="page connectors">
      <header className="page-header">
        <div>
          <h1>Connecteurs</h1>
          <MoreHelp lead="Reliez vos projets à des fichiers, des outils, des comptes, des canaux et des dossiers.">
            <p>
              Un tableur ou un agenda, sur ce poste ou sur un serveur ; un outil de gestion ; un compte de messagerie, Microsoft 365 ou Google ; un canal de
              discussion ; un dossier Nextcloud ou WebDAV. « Nouvelle connexion » demande ce que vous reliez.
            </p>
            <p>
              Chaque synchronisation est analysée, puis appliquée après votre confirmation. Pour un fichier, vous pouvez définir une politique : les opérations
              sensibles restent confirmées.
            </p>
          </MoreHelp>
        </div>
        <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setMode({ kind: 'new' })}>
          Nouvelle connexion
        </Button>
      </header>

      {isNewMode(mode.kind) && <NewConnectionGenre mode={mode.kind} onChange={(kind) => setMode({ kind })} />}
      {(mode.kind === 'new' || mode.kind === 'new-tool') && <ConnectionForm key={mode.kind} tool={mode.kind === 'new-tool'} onDone={(c) => setModeState({ kind: 'detail', id: c.id })} onCancel={() => setModeState({ kind: 'none' })} />}

      {mode.kind === 'none' && <HealthPanel />}
      {[...REGIONS.filter((r) => r.mode === mode.kind).map(region), <Fragment key="connections">{connections}</Fragment>, ...REGIONS.filter((r) => r.mode !== mode.kind).map(region)]}
      {/* Réglage rare (S4) : la phrase d'envoi du compte rendu, repliée. */}
      <OtherActions label="Texte d’envoi des comptes rendus">
        <MinutesPhraseSettings level="workspace" />
      </OtherActions>
      {/* Emplacement de la publication vers un wiki (tranche CF0, vide ; rempli par CF4). */}
      <PagesPanel />

      {archiving && <ArchiveDialog connection={archiving} onClose={() => setArchiving(null)} onDone={() => { setArchiving(null); setMode({ kind: 'none' }); }} />}
    </div>
  );
}

function ArchiveDialog({ connection, onClose, onDone }: { connection: ConnectorSummary; onClose: () => void; onDone: () => void }) {
  const uid = useId();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const submit = async () => {
    try {
      await call('connectors.archive', { id: connection.id, rev: connection.rev, reason: reason.trim() });
      onDone();
    } catch (e) {
      setError(toApiError(e));
    }
  };
  return (
    <Modal
      title={`Retirer la connexion « ${connection.label} »`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="danger" disabled={!reason.trim()} onClick={() => void submit()}>
            Retirer la connexion
          </Button>
        </>
      }
    >
      <p>La connexion ne se synchronisera plus. Les objets, le fichier et l’historique sont conservés ; rien n’est supprimé.</p>
      <FormField label="Motif" htmlFor={`${uid}-reason`} required>
        <textarea id={`${uid}-reason`} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </FormField>
      <ErrorBanner error={error} />
    </Modal>
  );
}
