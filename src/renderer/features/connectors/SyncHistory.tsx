/** Historique des synchronisations d'une connexion (UC-39) : qui, quand, fichier et empreintes, résultats, causes. */
import { useState } from 'react';
import type { ConnectorSyncCounts, ConnectorSyncDetail } from '../../../core/contracts/api/connectors';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { SYNC_FAILURE_LABELS, SYNC_STATUS_LABELS } from './labels';
import { plural } from '../../components/text';
import { failureCauseText } from '../../../core/connectors/failure-cause';

/** `fromTool` : un outil est seulement lu ; aucun compte « vers le fichier ». */
export function CountsList({ counts, fromTool }: { counts: ConnectorSyncCounts; fromTool: boolean }) {
  const items: [string, number][] = [
    ['Vers le projet', counts.toProject],
    ...(fromTool ? [] : ([['Vers le fichier', counts.toFile]] as [string, number][])),
    ['Inchangées', counts.unchanged],
    ['Conflits', counts.conflicts],
    ['Conflits à trancher', counts.unresolved],
    ['En erreur', counts.errors],
    ['Signalées ou ignorées', counts.signals],
  ];
  return (
    <ul className="connectors-counts" aria-label="Résumé">
      {items.map(([label, n]) => (
        <li key={label}>
          {label} : <strong>{n}</strong>
        </li>
      ))}
    </ul>
  );
}

export function SyncHistory({ connectionId, fromTool }: { connectionId: string; fromTool: boolean }) {
  const syncs = useQuery(() => call('connectors.syncs', { connectionId }), [connectionId], (n) => n.some((x) => x.entityKind === 'connector_sync'));
  const [open, setOpen] = useState<string | null>(null);
  const detail = useQuery(() => (open ? call('connectors.getSync', { id: open }) : Promise.resolve(null)), [open]);
  if (!syncs.data?.length) return <p className="muted">Aucune synchronisation pour l’instant.</p>;
  return (
    <>
      <ErrorBanner error={syncs.error} />
      <ol className="connectors-history" aria-label="Historique des synchronisations">
        {syncs.data.map((s) => (
          <li key={s.id}>
            <div className="connectors-history-head">
              <span>
                {formatDateTime(s.at)} — {s.by} — « {s.fileName} »{' '}
                <Badge tone={s.outcome === 'applied' ? 'success' : 'danger'}>{s.outcome === 'applied' ? 'Appliquée' : SYNC_FAILURE_LABELS[s.fileOutcome]}</Badge>
                {s.mode === 'policy' && s.policy && (
                  <Badge tone="info" title={`Politique configurée par ${s.policy.configuredBy} le ${formatDateTime(s.policy.configuredAt)}`}>
                    Par politique
                  </Badge>
                )}
              </span>
              <Button size="sm" variant="ghost" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                {open === s.id ? 'Masquer le détail' : 'Détail'}
              </Button>
            </div>
            {s.error ? (
              <>
                {/* S35-c : cause classée en mots, et si elle est temporaire ; puis le texte exact de l'erreur. */}
                {s.cause && (
                  <p className="connectors-error" data-testid="sync-cause">
                    <strong>{failureCauseText(s.cause)}</strong>
                  </p>
                )}
                <p className="connectors-error">Cause : {s.error}</p>
              </>
            ) : (
              <p className="muted">
                {s.counts.toProject} vers le projet, {!fromTool && `${s.counts.toFile} vers le fichier, `}
                {plural(s.counts.conflicts, 'conflit', 'conflits')}, {s.counts.errors} en erreur
                {s.decisionConfirmation ? ` — ${plural(s.decisionConfirmation.count, 'décision confirmée', 'décisions confirmées')} par ${s.decisionConfirmation.confirmedBy}` : ''}
              </p>
            )}
            {open === s.id && detail.data && (
              <div className="connectors-history-detail">
                <p className="muted">
                  {fromTool ? 'Empreinte de la lecture' : 'Empreinte du fichier lu'} : {detail.data.fileBefore?.slice(0, 12) ?? (fromTool ? 'absente' : 'absent')}
                  {!fromTool && ` ; écrit : ${detail.data.fileAfter?.slice(0, 12) ?? '—'}`}
                  {detail.data.previousCopy ? ` ; version précédente : ${detail.data.previousCopy}` : ''}
                </p>
                <SyncDetailRows detail={detail.data} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </>
  );
}

/**
 * Lignes du détail d'une synchronisation. Source entrante (`valuesWithheld`, D-CF-12 ; tranche CF-Ta) : aucune valeur reçue
 * n'est gardée, seuls le champ, le sens et l'issue sont montrés.
 */
export function SyncDetailRows({ detail }: { detail: Pick<ConnectorSyncDetail, 'rows' | 'valuesWithheld'> }) {
  const withheld = detail.valuesWithheld === true;
  return (
    <>
      {withheld && <p className="muted">Valeurs reçues non conservées : seuls le champ, le sens et l’issue sont gardés.</p>}
      <ul className="connectors-messages">
        {detail.rows
          .filter((r) => r.status !== 'unchanged')
          .map((r) => (
            <li key={r.id}>
              {r.line ? `Ligne ${r.line} — ` : ''}
              {r.ref ? `${r.ref} ` : ''}« {r.title} » : {SYNC_STATUS_LABELS[r.status]}
              {r.changes
                .filter((c) => c.direction !== 'none')
                .map((c) => ` ; ${c.label} : ${c.direction === 'conflict' ? `conflit (${c.resolution ? `choix : ${c.resolution === 'project' ? 'Project OS' : c.resolution === 'file' ? (withheld ? 'source' : 'fichier') : 'ignoré'}` : 'non tranché'})` : withheld ? 'valeur non conservée' : c.result}`)
                .join('')}
              {r.errors.length ? ` — ${r.errors.join(' ; ')}` : ''}
            </li>
          ))}
      </ul>
    </>
  );
}
