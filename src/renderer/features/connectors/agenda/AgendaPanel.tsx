/**
 * Agendas reliés dans les deux sens (D-586, UC-39) : page « Connecteurs » (tous les projets) et onglet « Connecteurs » d'un
 * projet. Sans agenda relié, la page ne montre rien de plus.
 */
import { useId, useState } from 'react';
import type { AgendaConnection } from '../../../../core/contracts/api/connectors-agenda';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { plural } from '../../../components/text';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { AccountHead } from '../AccountSection';
import { AgendaCreate, AgendaEdit } from './AgendaForm';
import { AgendaReview, RunResult } from './AgendaReview';
import { AppPasswordHelp } from './AppPasswordHelp';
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
    <div className="connectors-entry">
      <FormField label={c.server?.auth === 'bearer' ? 'Jeton' : 'Mot de passe d’application'} htmlFor={uid} hint="Gardé dans le coffre de ce poste seulement.">
        <input id={uid} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />
      </FormField>
      {c.server?.auth !== 'bearer' && <AppPasswordHelp about={c.label} />}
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
    </div>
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
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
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
    <section className="connectors-region" {...(items.length > 0 || list.error ? { 'aria-labelledby': `${uid}-t` } : { 'aria-label': 'Agendas reliés dans les deux sens' })} data-agenda-panel>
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
      <ul className="connectors-accounts">
        {items.map((c) => {
          const open = view?.id === c.id ? view.kind : null;
          const toggle = (kind: 'review' | 'edit' | 'history') => setView(open === kind ? null : { id: c.id, kind });
          return (
            <li key={c.id} className="connectors-account" data-agenda={c.label}>
              <AccountHead
                name={c.label}
                state={
                  <>
                    {c.secret === 'missing' && <Badge tone="warning">{c.server?.auth === 'bearer' ? 'Jeton à saisir' : 'Mot de passe à saisir'}</Badge>}
                    {c.account?.removed && <Badge tone="warning">Compte retiré</Badge>}
                  </>
                }
                rare={[
                  { label: 'Réglages', onSelect: () => toggle('edit') },
                  { label: 'Historique', onSelect: () => toggle('history') },
                  { label: 'Détacher…', onSelect: () => setDetaching(c) },
                ]}
              >
                <Button size="sm" disabled={c.secret === 'missing' || c.account?.removed} aria-label={`Comparer l’agenda « ${c.label} »`} onClick={() => setView((v) => ({ id: c.id, kind: 'review', round: (v?.round ?? 0) + 1 }))}>
                  Comparer
                </Button>
              </AccountHead>
              <p className="small muted">
                {sourceLabel(c.provider)}, « {c.calendarLabel} »{projectId ? '' : `, projet « ${c.projectName} »`}. {plural(c.linked, 'élément suivi', 'éléments suivis')}. {c.lastRun ? `Mis à jour le ${formatDateTime(c.lastRun.at)} par ${c.lastRun.by} : ${runLine(c.lastRun.counts)}.` : 'Jamais mis à jour.'}
              </p>
              {c.account?.removed && open !== 'edit' && (
                <p role="status">
                  Le compte « {c.account.label} » a été retiré : plus rien n’est échangé. Dans le menu « … », ouvrez « Réglages » et choisissez un autre compte.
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
