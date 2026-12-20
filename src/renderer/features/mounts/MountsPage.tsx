/**
 * Rubrique « Dossiers à autoriser » (D233-DISQUE-SANS-LETTRE, 1b-β ; UC-42, UC-26) : ce que Project OS a refusé
 * depuis son lancement parce qu'un dossier qu'il a créé est un disque monté sans lettre de lecteur, et ce que la personne a
 * autorisé sur ce poste. Réglage du poste : jamais dans l'espace, jamais sauvegardé ni synchronisé. Le refus ne vaut que
 * pour le dossier en cause ; la personne le lève pour ce dossier (case à cocher, jamais par défaut).
 * `MountsView` et `AllowDialog` sont sans état d'appel : ils se rendent d'après leurs propriétés.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { StationMount, StationMounts } from '../../../core/contracts/api/core';
import { ApiError, call, toApiError } from '../../api/client';
import { Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import {
  ALLOW_BUTTON,
  ALLOW_CANCEL,
  ALLOW_CHECKBOX,
  ALLOW_CONFIRM,
  ALLOW_DIALOG_TITLE,
  ALLOW_WARNING,
  ALLOWED_DONE,
  ALLOWED_EMPTY,
  ALLOWED_HINT,
  ALLOWED_TITLE,
  allowMount,
  canConfirmAllow,
  FORGET_BUTTON,
  forgetMount,
  FORGOTTEN_DONE,
  mountKey,
  MOUNTS_DETAIL,
  MOUNTS_INTRO,
  MOUNTS_SECTION_LABEL,
  REFRESH_BUTTON,
  REFUSED_EMPTY,
  REFUSED_HINT,
  REFUSED_TITLE,
  whereText,
} from './mounts-model';

/** Fenêtre d'autorisation : l'avertissement, la case (jamais cochée d'avance), « Autoriser » inactif tant qu'elle n'est pas cochée. */
export function AllowDialog({
  mount,
  acknowledged,
  busy,
  error,
  onAcknowledged,
  onConfirm,
  onClose,
}: {
  mount: StationMount;
  acknowledged: boolean;
  busy: boolean;
  error: ApiError | null;
  onAcknowledged: (v: boolean) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title={ALLOW_DIALOG_TITLE}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {ALLOW_CANCEL}
          </Button>
          <Button variant="primary" onClick={onConfirm} disabled={!canConfirmAllow(acknowledged, busy)}>
            {ALLOW_CONFIRM}
          </Button>
        </>
      }
    >
      <p>
        <strong>{mount.label}</strong>
      </p>
      <p className="mounts-warning">{ALLOW_WARNING}</p>
      <p>
        <label className="checkbox">
          <input type="checkbox" checked={acknowledged} disabled={busy} onChange={(e) => onAcknowledged(e.target.checked)} /> {ALLOW_CHECKBOX}
        </label>
      </p>
      <ErrorBanner error={error} />
    </Modal>
  );
}

/** Les deux listes et le message du dernier geste. */
export function MountsView({
  mounts,
  error,
  status,
  busy,
  onAsk,
  onForget,
  onRefresh,
}: {
  mounts: StationMounts;
  error: ApiError | null;
  status: string | null;
  busy: boolean;
  onAsk: (m: StationMount) => void;
  onForget: (m: StationMount) => void;
  onRefresh: () => void;
}) {
  // Chaque bouton d'une ligne est décrit par le libellé de son dossier : plusieurs lignes portent le même bouton, et un
  // lecteur d'écran doit dire de quel dossier il s'agit. Le nom du bouton reste son texte visible.
  const rowId = useId();
  return (
    <div className="page mounts-page" data-testid="mounts-page">
      <header className="mounts-header">
        <div>
          <h1>{MOUNTS_SECTION_LABEL}</h1>
          <p className="muted">{MOUNTS_INTRO}</p>
          <details className="mounts-detail small">
            <summary>En savoir plus</summary>
            <p>{MOUNTS_DETAIL}</p>
          </details>
        </div>
      </header>
      <ErrorBanner error={error} />
      {status && (
        <p role="status" className="mounts-status">
          {status}
        </p>
      )}
      <section aria-labelledby="mounts-refused-title" data-testid="mounts-refused">
        <h2 id="mounts-refused-title">{REFUSED_TITLE}</h2>
        <p className="muted">{REFUSED_HINT}</p>
        {mounts.refused.length === 0 ? (
          <p>{REFUSED_EMPTY}</p>
        ) : (
          <ul className="mounts-list">
            {mounts.refused.map((m, i) => (
              <li key={mountKey(m)} className="mounts-row" data-place={m.place}>
                <div className="mounts-row-text">
                  <strong id={`${rowId}-refuse-${i}`}>{m.label}</strong>
                  <span className="muted">
                    {' '}
                    — vu dans : {whereText(m)}, le {formatDateTime(m.at)}
                  </span>
                </div>
                <Button size="sm" aria-describedby={`${rowId}-refuse-${i}`} onClick={() => onAsk(m)} disabled={busy}>
                  {ALLOW_BUTTON}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p>
          <Button size="sm" onClick={onRefresh} disabled={busy}>
            {REFRESH_BUTTON}
          </Button>
        </p>
      </section>
      <section aria-labelledby="mounts-allowed-title" data-testid="mounts-allowed">
        <h2 id="mounts-allowed-title">{ALLOWED_TITLE}</h2>
        <p className="muted">{ALLOWED_HINT}</p>
        {mounts.allowed.length === 0 ? (
          <p>{ALLOWED_EMPTY}</p>
        ) : (
          <ul className="mounts-list">
            {mounts.allowed.map((m, i) => (
              <li key={mountKey(m)} className="mounts-row" data-place={m.place}>
                <div className="mounts-row-text">
                  <strong id={`${rowId}-autorise-${i}`}>{m.label}</strong>
                  <span className="muted"> — autorisé le {formatDateTime(m.at)}</span>
                </div>
                <Button size="sm" aria-describedby={`${rowId}-autorise-${i}`} onClick={() => onForget(m)} disabled={busy}>
                  {FORGET_BUTTON}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function MountsPage() {
  const [mounts, setMounts] = useState<StationMounts | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<StationMount | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [dialogError, setDialogError] = useState<ApiError | null>(null);
  // Un seul geste à la fois, même entre deux clics rapprochés.
  const working = useRef(false);

  const refresh = async () => {
    try {
      setMounts(await call('workspace.mounts', {}));
      setError(null);
    } catch (e) {
      setError(toApiError(e));
    }
  };
  useEffect(() => {
    void refresh();
  }, []);

  const ask = (m: StationMount) => {
    setAsking(m);
    setAcknowledged(false);
    setDialogError(null);
    setStatus(null);
  };
  const close = () => {
    if (!working.current) setAsking(null);
  };

  const confirm = async () => {
    if (!asking || working.current) return;
    working.current = true;
    setBusy(true);
    setDialogError(null);
    try {
      setMounts(await allowMount(call, asking, acknowledged));
      setError(null);
      setStatus(ALLOWED_DONE);
      setAsking(null);
    } catch (e) {
      setDialogError(toApiError(e));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const forget = async (m: StationMount) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      setMounts(await forgetMount(call, m));
      setStatus(FORGOTTEN_DONE);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  if (!mounts) {
    return error ? (
      <div className="page mounts-page">
        <h1>{MOUNTS_SECTION_LABEL}</h1>
        <ErrorBanner error={error} />
      </div>
    ) : (
      <Spinner />
    );
  }
  return (
    <>
      <MountsView mounts={mounts} error={error} status={status} busy={busy} onAsk={ask} onForget={(m) => void forget(m)} onRefresh={() => void refresh()} />
      {asking && <AllowDialog mount={asking} acknowledged={acknowledged} busy={busy} error={dialogError} onAcknowledged={setAcknowledged} onConfirm={() => void confirm()} onClose={close} />}
    </>
  );
}
