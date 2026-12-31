/**
 * État des connexions (D-1020) : en un seul endroit, la dernière lecture réussie, la dernière erreur et ce qu'il y a à faire, pour chaque
 * connexion de ce poste. Replié quand tout va bien, ouvert quand une connexion demande un geste.
 */
import { useId, useState } from 'react';
import type { ConnectionHealth } from '../../../core/contracts/api/connectors-sante';
import { changeText } from '../../../core/connectors/health-words';
import { HEALTH_LABELS, needsAttention, type HealthState } from '../../../core/connectors/health';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

const TONES: Readonly<Record<HealthState, 'success' | 'neutral' | 'warning' | 'danger'>> = { ok: 'success', never: 'neutral', soon: 'warning', failed: 'danger', blocked: 'warning', locked: 'neutral' };
const KINDS = new Set(['connector', 'connector_sync', 'connector_check', 'connector_channel', 'mail_account', 'm365_account', 'google_account', 'storage_account', 'project']);

export function HealthPanel() {
  const uid = useId();
  const list = useQuery(() => call('connectors.health'), [], (n) => n.some((x) => KINDS.has(x.entityKind)));
  const [opened, setOpened] = useState<boolean | null>(null);
  const rows = list.data ?? [];
  if (rows.length === 0 && !list.error) return null;
  const toSee = rows.filter((r) => needsAttention(r.state) || r.change).length;
  // Ouvert de lui-même, il le reste : il ne se referme pas sous la main quand le dernier problème est réglé.
  if (opened === null && toSee > 0) setOpened(true);
  return (
    <details className="connectors-health" data-testid="connections-health" open={opened ?? false} onToggle={(e) => { if (e.currentTarget.open !== (opened ?? false)) setOpened(e.currentTarget.open); }}>
      <summary>
        État des connexions : {toSee > 0 ? `${plural(toSee, 'connexion', 'connexions')} à regarder` : 'rien à signaler'}
      </summary>
      <ErrorBanner error={list.error} />
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="table" aria-labelledby={`${uid}-caption`}>
            <caption id={`${uid}-caption`} className="sr-only">
              État des connexions de cet ordinateur
            </caption>
            <thead>
              <tr>
                <th scope="col">Connexion</th>
                <th scope="col">État</th>
                <th scope="col">Dernière réussite</th>
                <th scope="col">Dernière erreur</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <HealthRow key={`${r.family}:${r.id}`} r={r} onChanged={list.reload} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

function HealthRow({ r, onChanged }: { r: ConnectionHealth; onChanged: () => void }) {
  const uid = useId();
  const { busy, error, run } = useRunner();
  const target = { family: r.family, id: r.id };
  const act = (work: () => Promise<unknown>) =>
    void run(async () => {
      await work();
      onChanged();
    });
  return (
    <tr data-health={r.label} data-health-state={r.state}>
      <td>
        <strong>{r.label}</strong>
        <div className="muted small">{[r.what, r.projectName].filter(Boolean).join(', ')}</div>
      </td>
      <td>
        <div className="connectors-state">
          <Badge tone={TONES[r.state]}>{HEALTH_LABELS[r.state]}</Badge>
          {r.todo && <span className="small">{r.todo}</span>}
          {r.change && (
            <span className="small">
              {changeText({ family: r.family, count: r.change.count })}{' '}
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(() => call('connectors.healthSeen', target))}>
                J’ai vu
              </Button>
            </span>
          )}
        </div>
      </td>
      <td>{r.lastOkAt ? formatDateTime(r.lastOkAt) : 'Aucune'}</td>
      <td>
        {r.lastError ? (
          <>
            {formatDateTime(r.lastError.at)}
            <div className={r.state === 'failed' ? 'connectors-error small' : 'muted small'}>{r.lastError.message}</div>
          </>
        ) : (
          'Aucune'
        )}
      </td>
      <td>
        <div className="connectors-state">
          {r.canCheck && (
            <Button size="sm" disabled={busy} aria-label={`Vérifier « ${r.label} »`} onClick={() => act(() => call('connectors.healthCheck', target))}>
              {busy ? 'Vérification…' : 'Vérifier'}
            </Button>
          )}
          {r.watch !== null && (
            <label className="connectors-check small">
              <input type="checkbox" checked={r.watch} disabled={busy} onChange={(e) => { const watch = e.target.checked; act(() => call('connectors.healthWatch', { ...target, watch })); }} /> {r.family === 'mail' ? 'Me prévenir d’un nouveau message' : 'Me prévenir d’un changement'}
            </label>
          )}
          {r.canEnd && (
            <span className="connectors-health-end small">
              <label htmlFor={`${uid}-end`}>Fin du jeton</label>
              <input id={`${uid}-end`} type="date" key={r.endsOn ?? ''} defaultValue={r.endsOn ?? ''} disabled={busy} onBlur={(e) => { if (e.target.validity.badInput) return; const endsOn = e.target.value || null; if (endsOn !== r.endsOn) act(() => call('connectors.healthSetEnd', { ...target, endsOn })); }} />
            </span>
          )}
          <ErrorBanner error={error} />
        </div>
      </td>
    </tr>
  );
}
