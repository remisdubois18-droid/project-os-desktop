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
import { plural } from '../../components/text';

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
  already_published: 'Les propositions de cette extraction sont déjà publiées.',
  drafts_mismatch: 'Les propositions présentées ont changé : rechargez la transcription.',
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

type ShareAction = 'recordingShares.stop' | 'recordingShares.purge' | 'recordingShares.stopAsManager' | 'recordingShares.purgeAsManager' | 'recordingShares.retireNow';

function ShareRow({ share, canManage, busy, onAct }: { share: RecordingShare; canManage: boolean; busy: boolean; onAct: (method: ShareAction) => void }) {
  const due = share.state === 'active' && !!share.retention?.dueAt && share.retention.dueAt <= new Date().toISOString();
  return (
    <li>
      <Badge tone={shareBadgeTone(share.state)}>{SHARE_STATE_LABELS[share.state]}</Badge>{' '}
      {share.kind === 'audio' ? 'audio' : share.kind === 'transcript' ? `transcription v${share.version ?? '?'}` : `« ${share.kind} »`}
      {share.meetingDate ? ` — réunion du ${share.meetingDate}` : ''}
      {share.retention?.dueAt ? ` — conservation jusqu’au ${formatDateTime(share.retention.dueAt)}` : ''}
      {share.retention?.automatic ? ' (retrait automatique)' : ''}
      {share.retention?.justification ? ` (« ${share.retention.justification} »)` : ''}
      {due ? ' — ' : ''}
      {due && <Badge tone="warning">échue</Badge>}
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
        {due && canManage && (
          <Button size="sm" disabled={busy} onClick={() => onAct('recordingShares.retireNow')}>
            Retirer la copie échue
          </Button>
        )}
      </span>
    </li>
  );
}

/**
 * Conservation portée par le partage (R-31) : durée en jours facultative, justification exigée avec une durée et
 * visible de toute l'équipe ; échéance calculée à l'écran depuis l'heure du partage (MC33-M-1) ; `automatic` seulement
 * si le responsable a activé l'application automatique (`recordingShares.setAutoRetention`) et qu'une durée est posée.
 */
export function retentionFromInputs(days: string, justification: string, now: () => number = Date.now, automatic = false): RecordingShareRetention | { error: string } {
  const d = days.trim();
  if (!d) return { durationDays: null, justification: justification.trim(), dueAt: null, automatic: false };
  const n = Number(d);
  if (!Number.isInteger(n) || n < 1) return { error: 'La durée de conservation doit être un nombre entier de jours.' };
  if (!justification.trim()) return { error: 'La justification de la conservation est exigée avec une durée (R-31).' };
  return { durationDays: n, justification: justification.trim(), dueAt: new Date(now() + n * 86_400_000).toISOString(), automatic };
}

function PreviewPanel({ preview, accountId, autoRetention, busy, onPublished, onCancel }: { preview: RecordingSharePreview; accountId: string; autoRetention: boolean; busy: boolean; onPublished: () => void; onCancel: () => void }) {
  const uid = useId();
  const [days, setDays] = useState('');
  const [justification, setJustification] = useState('');
  const [automatic, setAutomatic] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publish = async () => {
    const retention = retentionFromInputs(days, justification, Date.now, automatic && autoRetention);
    if ('error' in retention) {
      setError(retention.error);
      return;
    }
    await call('recordingShares.publish', {
      recordingId: preview.recordingId,
      projectId: preview.projectId,
      kind: preview.kind,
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
        {preview.kind === 'audio' ? 'Audio' : `Transcription v${preview.version}`} — {preview.sizeBytes !== null && preview.sizeBytes > 1024 * 1024 ? `${(preview.sizeBytes / 1048576).toFixed(1)} Mo` : `${Math.ceil((preview.sizeBytes ?? 0) / 1024)} Ko`} (limite {Math.round(preview.maxBytes / 1048576)} Mo) — couverte par l’autorisation «{' '}
        {preview.coveringScope ? SCOPE_LABELS[preview.coveringScope] : '?'} »
        {preview.projectReaderCount !== null ? ` — lue par ${plural(preview.projectReaderCount, 'compte', 'comptes')} du projet` : ''}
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
      {autoRetention && days.trim() !== '' && (
        <label className="recordings-check">
          <input type="checkbox" checked={automatic} onChange={(e) => setAutomatic(e.target.checked)} /> Retirer ce partage automatiquement à l’échéance (réglage du responsable)
        </label>
      )}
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
  const auto = useQuery(() => call('recordingShares.autoRetention'), [], shareNotices);
  const [preview, setPreview] = useState<RecordingSharePreview | null>(null);
  const { busy, error, run } = useRunner();
  if (!status.data?.team) return null;
  const accountId = status.data.currentAccount?.id;
  const pending = (grants.data ?? []).filter((g) => g.recordingId === rec.id && g.state === 'pending');
  const act = (shareId: string, method: ShareAction) =>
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
            <ShareRow key={s.id} share={s} canManage={status.data!.canManage} busy={busy} onAct={(m) => act(s.id, m)} />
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
          onClick={() => run(async () => setPreview(await call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' })))}
        >
          Partager la transcription…
        </Button>
      )}
      {accountId && !rec.audioDeletedAt && rec.source !== 'transcript' && (
        <Button
          size="sm"
          disabled={busy || !!preview}
          onClick={() => run(async () => setPreview(await call('recordingShares.preview', { recordingId: rec.id, kind: 'audio' })))}
        >
          Partager l’audio…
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
          autoRetention={!!auto.data?.enabled}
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

/**
 * Réglage du responsable (R-31, ADK9-7) : quand il est actif, l'auteur peut porter une règle « automatique » au
 * partage — la copie et le partage se retirent seuls à l'échéance ; quand il est retiré, seules les publications
 * suivantes sont concernées (les partages « automatique » existants se retirent quand même, règle portée).
 */
function AutoRetentionBlock() {
  const auto = useQuery(() => call('recordingShares.autoRetention'), [], shareNotices);
  const { busy, error, run } = useRunner();
  if (auto.data === undefined) return null;
  const a = auto.data;
  return (
    <fieldset className="recordings-box" data-share-auto-retention="">
      <legend>Application automatique de la conservation (responsable)</legend>
      <p className="small">
        {a?.enabled
          ? `Activée le ${formatDateTime(a.setAt)} : l’auteur peut porter « automatique » à la conservation d’un partage.`
          : a
            ? `Désactivée le ${formatDateTime(a.setAt)} : la conservation d’un partage se retire par une application explicite.`
            : 'Jamais réglée : la conservation d’un partage se retire par une application explicite (comportement par défaut).'}
      </p>
      <ErrorBanner error={error} />
      <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('recordingShares.setAutoRetention', { enabled: !(a?.enabled ?? false) }), auto.reload()))}>
        {a?.enabled ? 'Désactiver l’application automatique' : 'Activer l’application automatique'}
      </Button>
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

function ReceivedCopyRow({ copy, canManage, busy, onRead, onOpen, onRetire }: { copy: RecordingShareCopy; canManage: boolean; busy: boolean; onRead: () => void; onOpen: () => void; onRetire: () => void }) {
  const due = copy.state === 'held' && !!copy.retentionDueAt && copy.retentionDueAt <= new Date().toISOString();
  return (
    <li>
      <Badge tone={copy.state === 'held' && !due ? 'success' : 'neutral'}>{due ? 'échue' : COPY_STATE_LABELS[copy.state]}</Badge>{' '}
      {copy.kind === 'audio' ? 'audio' : copy.kind === 'transcript' ? 'transcription' : `« ${copy.kind} »`} partagé{copy.kind === 'transcript' ? 'e' : ''} le {formatDateTime(copy.sharedAt)}
      {copy.meetingDate ? ` — réunion du ${copy.meetingDate}` : ''}
      {copy.retentionDueAt ? ` — conservation jusqu’au ${formatDateTime(copy.retentionDueAt)}` : ''}
      {copy.receivedAt ? ` — reçue le ${formatDateTime(copy.receivedAt)}` : ''}
      {copy.notice ? ` — ${copy.notice}` : ''}
      {copy.state === 'held' && (
        <span className="recordings-actions">
          {copy.kind === 'audio' ? (
            <Button size="sm" disabled={busy} onClick={onOpen}>
              Ouvrir
            </Button>
          ) : (
            <Button size="sm" disabled={busy} onClick={onRead}>
              Lire
            </Button>
          )}
          {due && canManage && (
            <Button size="sm" disabled={busy} onClick={onRetire}>
              Retirer la copie échue
            </Button>
          )}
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
      {canManage && <AutoRetentionBlock />}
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
                canManage={canManage}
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
                canManage={canManage}
                busy={busy}
                onRead={() =>
                  run(async () => {
                    const r = await call('recordingShares.content', { shareId: c.shareId });
                    setText({ title: r.meetingTitle, date: r.meetingDate, body: r.text ?? '' });
                  })
                }
                onOpen={() =>
                  run(async () => {
                    const r = await call('recordingShares.copyFile', { shareId: c.shareId });
                    await call('shell.openPath', { path: r.absolutePath });
                  })
                }
                onRetire={() =>
                  run(async () => {
                    await call('recordingShares.retireNow', { shareId: c.shareId });
                    received.reload();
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
