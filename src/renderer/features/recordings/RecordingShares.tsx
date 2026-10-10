/**
 * Écrans du partage de transcriptions entre les postes d'une équipe (R-35, UC-42) — coordination (CH-55) : la
 * responsabilité `UC42.partage-enregistrements-module` de M incluait ces écrans, jamais livrés avant la clôture de M
 * (R-32) ; seuls les écrans sont écrits ici, le contrat `recordingShares.*` et ses gestionnaires restent à M.
 * `ShareBlock` (par enregistrement, dans `RecordingCard`) : aperçu, conservation portée, publication, demande
 * d'autorisation, arrêt et suppression d'un partage. `SharesSection` (page « Enregistrements ») : autorisation du
 * responsable, demandes en attente, partages du projet choisi, copies reçues sur ce poste.
 */
import { useId, useState } from 'react';
import {
  authorizationSinces,
  type RecordingShare,
  type RecordingShareCopy,
  type RecordingShareCoveringScope,
  type RecordingShareGrant,
  type RecordingSharePreview,
  type RecordingShareRefusal,
  type RecordingShareRetention,
} from '../../../core/contracts/api/recordingShares';
import type { RecordingSummary } from '../../../core/contracts/api/recordings';
import type { SharedContentState, SharedCopyState } from '../../../core/contracts/capture';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';

export const SHARE_REFUSAL_LABELS: Record<RecordingShareRefusal, string> = {
  individual_mode: 'Le partage n’est disponible qu’en espace d’équipe.',
  no_authorization: 'Le responsable de l’espace n’a pas autorisé ce partage : demandez-lui une autorisation.',
  scope: 'Aucune autorisation ne couvre cet enregistrement : demandez une autorisation pour cet enregistrement.',
  not_author: 'Seul l’auteur de l’enregistrement peut le partager.',
  unknown_author: 'L’auteur de cet enregistrement est inconnu : partage impossible.',
  consent_withdrawn: 'L’accord d’enregistrement de la réunion a été retiré ou refusé : partage impossible.',
  too_large: 'La transcription dépasse la taille maximale d’un contenu partagé.',
  not_active: 'Ce partage n’est plus actif.',
  deadline_not_reached: 'L’échéance de conservation n’est pas atteinte.',
  audio_until_c5: 'Le partage de l’audio n’est pas encore disponible.',
  queue_only: 'Cette opération n’est possible que depuis la file du poste.',
};

export const SHARE_STATE_LABELS: Record<SharedContentState | 'refused_at_point', string> = {
  active: 'actif',
  stopped: 'arrêté (copies gardées)',
  consent_withdrawn: 'arrêté (accord retiré)',
  purged: 'arrêté, copies supprimées',
  retired: 'copies retirées (conservation)',
  refused_at_point: 'refusé par le point (ce poste seulement)',
};

export const COPY_STATE_LABELS: Record<SharedCopyState, string> = {
  pending: 'en attente',
  held: 'détenue',
  masked: 'masquée',
  stopped: 'arrêtée',
  consent_withdrawn: 'accord retiré',
  expired: 'échue',
};

export const GRANT_STATE_LABELS: Record<RecordingShareGrant['state'], string> = {
  pending: 'en attente',
  accepted: 'acceptée',
  refused: 'refusée',
};

const SCOPE_LABELS: Record<RecordingShareCoveringScope, string> = {
  future: 'les enregistrements à venir',
  past: 'les enregistrements anciens',
  grant: 'cet enregistrement (demande acceptée)',
};

const shareNotices = (n: { entityKind: string }[]) => n.some((x) => x.entityKind.startsWith('recording_share'));

function useRunner() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function shareBadgeTone(state: RecordingShare['state']): 'success' | 'warning' | 'neutral' {
  if (state === 'active') return 'success';
  if (state === 'refused_at_point') return 'warning';
  return 'neutral';
}

function ShareRow({ share, busy, onAct }: { share: RecordingShare; busy: boolean; onAct: (method: 'recordingShares.stop' | 'recordingShares.purge' | 'recordingShares.stopAsManager' | 'recordingShares.purgeAsManager') => void }) {
  return (
    <li>
      <Badge tone={shareBadgeTone(share.state)}>{SHARE_STATE_LABELS[share.state]}</Badge> transcription v{share.version ?? '?'}
      {share.meetingDate ? ` — réunion du ${share.meetingDate}` : ''}
      {share.retention?.dueAt ? ` — conservation jusqu’au ${formatDateTime(share.retention.dueAt)}` : ''}
      {share.retention?.justification ? ` (« ${share.retention.justification} »)` : ''}
      {share.masked ? ' — détails masqués (projet non lu)' : ''}
      <span className="recordings-actions">
        {share.actions.stop && (
          <Button size="sm" disabled={busy} onClick={() => onAct('recordingShares.stop')}>
            Arrêter le partage
          </Button>
        )}
        {share.actions.purge && (
          <Button size="sm" variant="danger" disabled={busy} onClick={() => onAct('recordingShares.purge')}>
            Arrêter et supprimer partout
          </Button>
        )}
        {share.actions.stopAsManager && (
          <Button size="sm" disabled={busy} onClick={() => onAct('recordingShares.stopAsManager')}>
            Arrêter (responsable)
          </Button>
        )}
        {share.actions.purgeAsManager && (
          <Button size="sm" variant="danger" disabled={busy} onClick={() => onAct('recordingShares.purgeAsManager')}>
            Supprimer partout (responsable)
          </Button>
        )}
      </span>
    </li>
  );
}

/**
 * Conservation portée par le partage (R-31) : durée en jours facultative, justification exigée avec une durée et
 * visible de toute l'équipe ; échéance calculée à l'écran depuis l'heure du partage (MC33-M-1) ; l'application
 * automatique n'est pas encore disponible (le gestionnaire la refuse) : `automatic` reste `false`.
 */
export function retentionFromInputs(days: string, justification: string, now: () => number = Date.now): RecordingShareRetention | { error: string } {
  const d = days.trim();
  if (!d) return { durationDays: null, justification: justification.trim(), dueAt: null, automatic: false };
  const n = Number(d);
  if (!Number.isInteger(n) || n < 1) return { error: 'La durée de conservation doit être un nombre entier de jours.' };
  if (!justification.trim()) return { error: 'La justification de la conservation est exigée avec une durée (R-31).' };
  return { durationDays: n, justification: justification.trim(), dueAt: new Date(now() + n * 86_400_000).toISOString(), automatic: false };
}

function PreviewPanel({ preview, accountId, busy, onPublished, onCancel }: { preview: RecordingSharePreview; accountId: string; busy: boolean; onPublished: () => void; onCancel: () => void }) {
  const uid = useId();
  const [days, setDays] = useState('');
  const [justification, setJustification] = useState('');
  const [error, setError] = useState<string | null>(null);
  const publish = async () => {
    const retention = retentionFromInputs(days, justification);
    if ('error' in retention) {
      setError(retention.error);
      return;
    }
    await call('recordingShares.publish', {
      recordingId: preview.recordingId,
      projectId: preview.projectId,
      kind: 'transcript',
      version: preview.version!,
      sizeBytes: preview.sizeBytes!,
      contentSha256: preview.contentSha256!,
      coveringScope: preview.coveringScope!,
      authorizationRef: preview.authorizationRef!,
      authorAccountId: accountId,
      retention,
    });
    onPublished();
  };
  return (
    <div className="recordings-preview" aria-label="Aperçu du partage">
      <p className="small">
        Transcription v{preview.version} — {Math.ceil((preview.sizeBytes ?? 0) / 1024)} Ko (limite {Math.round(preview.maxBytes / 1024)} Ko) — couverte par l’autorisation «{' '}
        {preview.coveringScope ? SCOPE_LABELS[preview.coveringScope] : '?'} »
        {preview.projectReaderCount !== null ? ` — lue par ${preview.projectReaderCount} compte(s) du projet` : ''}
        {preview.point.url ? ` — remise par le point ${preview.point.url}` : ' — remise à la prochaine synchronisation'}.
      </p>
      {preview.noticeRecipients && <p className="small">Destinataires déclarés dans la notice : {preview.noticeRecipients}</p>}
      <ul className="small recordings-notes">
        {preview.limits.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <div className="recordings-row">
        <FormField label="Conservation du partage (jours) — vide : aucune règle" htmlFor={`${uid}-d`}>
          <input id={`${uid}-d`} type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} />
        </FormField>
        <FormField label="Justification (visible de toute l’équipe)" htmlFor={`${uid}-j`}>
          <input id={`${uid}-j`} value={justification} onChange={(e) => setJustification(e.target.value)} />
        </FormField>
      </div>
      {error && <p className="recordings-warning" role="alert">{error}</p>}
      <div className="recordings-actions">
        <Button variant="primary" disabled={busy} onClick={() => void publish().catch((e) => setError(toApiError(e).message))}>
          Partager avec l’équipe
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Annuler
        </Button>
      </div>
    </div>
  );
}

/** Partage d'une transcription par son auteur, depuis la fiche de l'enregistrement (équipe seulement). */
export function ShareBlock({ rec }: { rec: RecordingSummary }) {
  const status = useQuery(() => call('access.status'), []);
  const shares = useQuery(() => call('recordingShares.list', { recordingId: rec.id }), [rec.id], shareNotices);
  const grants = useQuery(() => call('recordingShares.grants'), [], shareNotices);
  const [preview, setPreview] = useState<RecordingSharePreview | null>(null);
  const { busy, error, run } = useRunner();
  if (!status.data?.team) return null;
  const accountId = status.data.currentAccount?.id;
  const pending = (grants.data ?? []).filter((g) => g.recordingId === rec.id && g.state === 'pending');
  const act = (shareId: string, method: 'recordingShares.stop' | 'recordingShares.purge' | 'recordingShares.stopAsManager' | 'recordingShares.purgeAsManager') =>
    run(async () => {
      await call(method, { shareId });
      shares.reload();
    });
  return (
    <fieldset className="recordings-box" data-shares={rec.id}>
      <legend>Partage avec l’équipe (R-35)</legend>
      <ErrorBanner error={error ?? shares.error} />
      {(shares.data ?? []).length > 0 && (
        <ul className="small">
          {(shares.data ?? []).map((s) => (
            <ShareRow key={s.id} share={s} busy={busy} onAct={(m) => act(s.id, m)} />
          ))}
        </ul>
      )}
      {pending.length > 0 && <p className="small">Demande d’autorisation en attente de décision du responsable.</p>}
      {accountId && pending.length === 0 && (
        <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('recordingShares.requestGrant', { recordingId: rec.id, projectId: rec.projectId, meetingId: rec.meetingId }), grants.reload()))}>
          Demander l’autorisation de partager cet enregistrement
        </Button>
      )}
      {accountId && (
        <Button
          size="sm"
          disabled={busy || !!preview}
          onClick={() => run(async () => setPreview(await call('recordingShares.preview', { recordingId: rec.id })))}
        >
          Partager la transcription…
        </Button>
      )}
      {preview && !preview.allowed && (
        <div className="recordings-preview" aria-label="Partage impossible">
          <p className="small">{preview.refusal ? SHARE_REFUSAL_LABELS[preview.refusal] : 'Partage impossible.'}</p>
          {preview.sizeBytes !== null && preview.sizeBytes > preview.maxBytes && (
            <p className="small">
              Taille : {Math.ceil(preview.sizeBytes / 1024)} Ko pour une limite de {Math.round(preview.maxBytes / 1024)} Ko.
            </p>
          )}
          <Button size="sm" disabled={busy} onClick={() => setPreview(null)}>
            Fermer
          </Button>
        </div>
      )}
      {preview?.allowed && (
        <PreviewPanel
          preview={preview}
          accountId={accountId!}
          busy={busy}
          onPublished={() => (setPreview(null), shares.reload())}
          onCancel={() => setPreview(null)}
        />
      )}
    </fieldset>
  );
}

/** Autorisation du responsable : portées « à venir » et « anciens », dates d'effet calculées par `authorizationSinces`. */
function AuthorizationBlock({ onChanged }: { onChanged: () => void }) {
  const authorization = useQuery(() => call('recordingShares.authorization'), [], shareNotices);
  const [future, setFuture] = useState<boolean | null>(null);
  const [past, setPast] = useState<boolean | null>(null);
  const { busy, error, run } = useRunner();
  if (!authorization.data && authorization.data !== null) return null;
  const a = authorization.data;
  const f = future ?? a?.future.active ?? false;
  const p = past ?? a?.past.active ?? false;
  return (
    <fieldset className="recordings-box" data-share-authorization="">
      <legend>Autorisation de partage (responsable)</legend>
      <p className="small">
        {a
          ? `En vigueur depuis le ${formatDateTime(a.updatedAt)} : à venir ${a.future.active ? 'oui' : 'non'}, anciens ${a.past.active ? 'oui' : 'non'}.`
          : 'Aucune autorisation : aucun enregistrement ne peut être partagé sans demande acceptée.'}
      </p>
      <ErrorBanner error={error} />
      <label className="recordings-check">
        <input type="checkbox" checked={f} onChange={(e) => setFuture(e.target.checked)} /> Autoriser le partage des enregistrements à venir
      </label>
      <label className="recordings-check">
        <input type="checkbox" checked={p} onChange={(e) => setPast(e.target.checked)} /> Autoriser le partage des enregistrements anciens
      </label>
      <div className="recordings-actions">
        <Button
          size="sm"
          disabled={busy}
          onClick={() =>
            run(async () => {
              const sinces = authorizationSinces(a, { future: f, past: p }, new Date().toISOString());
              await call('recordingShares.setAuthorization', { future: f, past: p, ...sinces });
              authorization.reload();
              onChanged();
            })
          }
        >
          Enregistrer l’autorisation
        </Button>
      </div>
    </fieldset>
  );
}

function GrantRow({ grant, canManage, busy, onDecide }: { grant: RecordingShareGrant; canManage: boolean; busy: boolean; onDecide: (accepted: boolean) => void }) {
  return (
    <li>
      <Badge tone={grant.state === 'accepted' ? 'success' : grant.state === 'pending' ? 'warning' : 'neutral'}>{GRANT_STATE_LABELS[grant.state]}</Badge> demandée le{' '}
      {formatDateTime(grant.requestedAt)} — réunion « {grant.meetingTitle ?? 'non lisible'} »
      {grant.decidedAt ? ` — décidée le ${formatDateTime(grant.decidedAt)}` : ''}
      {canManage && grant.state === 'pending' && (
        <span className="recordings-actions">
          <Button size="sm" disabled={busy} onClick={() => onDecide(true)}>
            Accepter
          </Button>
          <Button size="sm" disabled={busy} onClick={() => onDecide(false)}>
            Refuser
          </Button>
        </span>
      )}
    </li>
  );
}

function ReceivedCopyRow({ copy, busy, onRead }: { copy: RecordingShareCopy; busy: boolean; onRead: () => void }) {
  return (
    <li>
      <Badge tone={copy.state === 'held' ? 'success' : 'neutral'}>{COPY_STATE_LABELS[copy.state]}</Badge> transcription partagée le {formatDateTime(copy.sharedAt)}
      {copy.meetingDate ? ` — réunion du ${copy.meetingDate}` : ''}
      {copy.receivedAt ? ` — reçue le ${formatDateTime(copy.receivedAt)}` : ''}
      {copy.notice ? ` — ${copy.notice}` : ''}
      {copy.state === 'held' && (
        <span className="recordings-actions">
          <Button size="sm" disabled={busy} onClick={onRead}>
            Lire
          </Button>
        </span>
      )}
    </li>
  );
}

/** Section « Partage entre postes » de la page Enregistrements : autorisation, demandes, partages, copies reçues. */
export function SharesSection({ projectId }: { projectId: string }) {
  const status = useQuery(() => call('access.status'), []);
  const grants = useQuery(() => call('recordingShares.grants'), [], shareNotices);
  const shares = useQuery(() => call('recordingShares.list', projectId ? { projectId } : undefined), [projectId], shareNotices);
  const received = useQuery(() => call('recordingShares.received', projectId ? { projectId } : undefined), [projectId], shareNotices);
  const [text, setText] = useState<{ title: string | null; date: string | null; body: string } | null>(null);
  const { busy, error, run } = useRunner();
  if (!status.data) return null;
  if (!status.data.team) {
    return (
      <section className="card" data-share-section="">
        <h2>Partage entre postes (R-35)</h2>
        <p className="small muted">Le partage des transcriptions n’est disponible qu’en espace d’équipe.</p>
      </section>
    );
  }
  const canManage = status.data.canManage;
  return (
    <section className="card" data-share-section="">
      <h2>Partage entre postes (R-35)</h2>
      <p className="small muted">
        Non partagé par défaut : le responsable autorise (portées ou demande acceptée), l’auteur de l’enregistrement choisit à chaque fois ; arrêt ou suppression
        partout par l’auteur ou le responsable ; copie remise aux seuls comptes qui lisent le projet.
      </p>
      <ErrorBanner error={error ?? grants.error ?? shares.error ?? received.error} />
      {canManage && <AuthorizationBlock onChanged={() => grants.reload()} />}
      <fieldset className="recordings-box">
        <legend>Demandes d’autorisation</legend>
        {(grants.data ?? []).length === 0 ? (
          <p className="small muted">Aucune demande.</p>
        ) : (
          <ul className="small">
            {(grants.data ?? []).map((g) => (
              <GrantRow
                key={g.id}
                grant={g}
                canManage={canManage}
                busy={busy}
                onDecide={(accepted) => run(async () => void (await call('recordingShares.decideGrant', { grantId: g.id, accepted }), grants.reload()))}
              />
            ))}
          </ul>
        )}
      </fieldset>
      <fieldset className="recordings-box">
        <legend>Partages{projectId ? ' du projet choisi' : ''}</legend>
        {(shares.data ?? []).length === 0 ? (
          <p className="small muted">Aucun partage.</p>
        ) : (
          <ul className="small">
            {(shares.data ?? []).map((s) => (
              <ShareRow
                key={s.id}
                share={s}
                busy={busy}
                onAct={(m) =>
                  run(async () => {
                    await call(m, { shareId: s.id });
                    shares.reload();
                  })
                }
              />
            ))}
          </ul>
        )}
      </fieldset>
      <fieldset className="recordings-box">
        <legend>Copies reçues sur ce poste{projectId ? ' (projet choisi)' : ''}</legend>
        {(received.data ?? []).length === 0 ? (
          <p className="small muted">Aucune copie.</p>
        ) : (
          <ul className="small">
            {(received.data ?? []).map((c) => (
              <ReceivedCopyRow
                key={c.shareId}
                copy={c}
                busy={busy}
                onRead={() =>
                  run(async () => {
                    const r = await call('recordingShares.content', { shareId: c.shareId });
                    setText({ title: r.meetingTitle, date: r.meetingDate, body: r.text });
                  })
                }
              />
            ))}
          </ul>
        )}
        {text && (
          <div className="recordings-preview" aria-label="Transcription partagée">
            <p className="small">
              Transcription partagée{text.title ? ` — réunion « ${text.title} »` : ''}
              {text.date ? ` du ${text.date}` : ''} (texte seul, jamais interprété).
            </p>
            <p className="recordings-text">{text.body}</p>
            <Button size="sm" disabled={busy} onClick={() => setText(null)}>
              Fermer
            </Button>
          </div>
        )}
      </fieldset>
    </section>
  );
}
