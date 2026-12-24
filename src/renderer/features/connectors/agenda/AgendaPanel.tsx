/**
 * Agendas reliés dans les deux sens (D-586, UC-39) : page « Connecteurs » (tous les projets) et onglet « Connecteurs » d'un
 * projet. Sans agenda relié, la page ne montre rien de plus.
 */
import { useId, useState } from 'react';
import type { AgendaConnection } from '../../../../core/contracts/api/connectors-agenda';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { OtherActions } from '../../../components/OtherActions';
import { plural } from '../../../components/text';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { AgendaCreate, AgendaEdit } from './AgendaForm';
import { AgendaReview, RunResult } from './AgendaReview';
import { runLine } from './review';
import { sourceLabel } from './sources';

/** `round` : numéro de la comparaison demandée ; un nouveau « Comparer » sur la même ligne la refait. */
type View = { id: string; kind: 'review' | 'edit' | 'history'; round?: number } | null;

function History({ id }: { id: string }) {
  const runs = useQuery(() => call('connectors.agendaRuns', { id }), [id], (n) => n.some((x) => x.entityKind === 'connector_sync'));
  if (!runs.data) return runs.error ? <ErrorBanner error={runs.error} /> : <Spinner />;
  if (!runs.data.length) return <p className="muted">Aucune mise à jour pour l’instant.</p>;
  return (
    <ul className="connectors-history" aria-label="Mises à jour de l’agenda">
      {runs.data.map((r) => (
        <li key={r.id}>
          <strong>
            {formatDateTime(r.at)} par {r.by}
          </strong>
          <RunResult run={r} />
        </li>
      ))}
    </ul>
  );
}

function SecretField({ c, onDone }: { c: AgendaConnection; onDone: () => void }) {
  const uid = useId();
  const [secret, setSecret] = useState('');
  const { busy, error, run } = useRunner();
  return (
    <>
      <FormField label={c.server?.auth === 'bearer' ? 'Jeton' : 'Mot de passe d’application'} htmlFor={uid} hint="Gardé dans le coffre de ce poste seulement.">
        <input id={uid} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />
      </FormField>
      <Button
        disabled={busy || !secret}
        onClick={() =>
          void run(async () => {
            await call('connectors.agendaSetSecret', { id: c.id, secret });
            setSecret('');
            onDone();
          })
        }
      >
        {c.server?.auth === 'bearer' ? 'Enregistrer le jeton' : 'Enregistrer le mot de passe'}
      </Button>
      <ErrorBanner error={error} />
    </>
  );
}

function Detach({ c, onClose, onDone }: { c: AgendaConnection; onClose: () => void; onDone: () => void }) {
  const { busy, error, run } = useRunner();
  return (
    <Modal
      title={`Détacher l’agenda « ${c.label} »`}
      onClose={onClose}
      footer={
        <>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await call('connectors.agendaArchive', { id: c.id, rev: c.rev });
                onDone();
              })
            }
          >
            Détacher l’agenda
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
        </>
      }
    >
      <p>Plus rien ne sera échangé. Les éléments du projet et les événements de l’agenda restent en place.</p>
      <ErrorBanner error={error} />
    </Modal>
  );
}

export function AgendaPanel({ projectId, creating, onCreatingChange }: { projectId?: string; creating: boolean; onCreatingChange: (creating: boolean) => void }) {
  const uid = useId();
  const list = useQuery(() => call('connectors.agendaConnections', projectId ? { projectId } : {}), [projectId], (n) => n.some((x) => ['connector', 'connector_sync', 'project', 'google_account', 'm365_account'].includes(x.entityKind)));
  const [view, setView] = useState<View>(null);
  const [detaching, setDetaching] = useState<AgendaConnection | null>(null);
  const items = list.data ?? [];
  if (!creating && !items.length && !list.error) return null;
  return (
    <section aria-labelledby={`${uid}-t`} data-agenda-panel>
      {creating && (
        <AgendaCreate
          projectId={projectId}
          onCancel={() => onCreatingChange(false)}
          onDone={(c) => {
            onCreatingChange(false);
            list.reload();
            setView({ id: c.id, kind: 'review' });
          }}
        />
      )}
      {(items.length > 0 || list.error) && <h2 id={`${uid}-t`}>Agendas reliés dans les deux sens</h2>}
      <ErrorBanner error={list.error} />
      <ul className="connectors-history">
        {items.map((c) => {
          const open = view?.id === c.id ? view.kind : null;
          const toggle = (kind: 'review' | 'edit' | 'history') => setView(open === kind ? null : { id: c.id, kind });
          return (
            <li key={c.id} data-agenda={c.label}>
              <div className="connectors-history-head">
                <span>
                  <strong>{c.label}</strong> — {sourceLabel(c.provider)}, « {c.calendarLabel} »{projectId ? '' : ` — ${c.projectName}`}
                </span>
                <div className="connectors-actions">
                  <Button size="sm" variant="primary" disabled={c.secret === 'missing' || c.account?.removed} aria-label={`Comparer l’agenda « ${c.label} »`} onClick={() => setView((v) => ({ id: c.id, kind: 'review', round: (v?.round ?? 0) + 1 }))}>
                    Comparer
                  </Button>
                  <OtherActions label="Autres actions">
                    <div className="connectors-actions">
                      <Button size="sm" onClick={() => toggle('edit')}>
                        Réglages
                      </Button>
                      <Button size="sm" onClick={() => toggle('history')}>
                        Historique
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => setDetaching(c)}>
                        Détacher…
                      </Button>
                    </div>
                  </OtherActions>
                </div>
              </div>
              <div className="connectors-state">
                <span>
                  {plural(c.linked, 'élément suivi', 'éléments suivis')}. {c.lastRun ? `Mis à jour le ${formatDateTime(c.lastRun.at)} par ${c.lastRun.by} : ${runLine(c.lastRun.counts)}.` : 'Jamais mis à jour.'}
                </span>
                {c.secret === 'missing' && <Badge tone="warning">{c.server?.auth === 'bearer' ? 'Jeton à saisir' : 'Mot de passe à saisir'}</Badge>}
                {c.account?.removed && <Badge tone="warning">Compte retiré</Badge>}
              </div>
              {c.account?.removed && open !== 'edit' && (
                <p role="status">
                  Le compte « {c.account.label} » a été retiré : plus rien n’est échangé. Dans « Autres actions », ouvrez « Réglages » et choisissez un autre compte.
                </p>
              )}
              {c.secret === 'missing' && <SecretField c={c} onDone={() => list.reload()} />}
              {open === 'review' && <AgendaReview key={`${c.id}-${c.rev}`} connection={c} round={view?.round ?? 0} onClose={() => setView(null)} onApplied={() => list.reload()} />}
              {open === 'edit' && (
                <AgendaEdit
                  connection={c}
                  onCancel={() => setView(null)}
                  onDone={() => {
                    setView(null);
                    list.reload();
                  }}
                />
              )}
              {open === 'history' && <History id={c.id} />}
            </li>
          );
        })}
      </ul>
      {detaching && (
        <Detach
          c={detaching}
          onClose={() => setDetaching(null)}
          onDone={() => {
            setDetaching(null);
            setView(null);
            list.reload();
          }}
        />
      )}
    </section>
  );
}
