/**
 * « Prêts en cours » (F3, UC-42 partiel) : les projets que ce poste a donnés ou tient, ouverts d'abord, l'échéance dite avec des mots. Par
 * ligne : « Rendre le projet » (un prêt tenu), « Prolonger » (la date de ce poste seulement), « Reprendre la main » (un projet donné,
 * motif demandé). Chaque nom de bouton contient le nom du projet. Le focus ne se perd jamais : après un geste, le message du résultat ; si
 * la ligne a disparu, le titre de la liste. Ce panneau ne construit aucun chemin et n'ouvre aucun programme.
 */
import { useEffect, useRef, useState } from 'react';
import type { NameStatus } from '../../../core/contracts/api/core';
import type { ProjectRelayView } from '../../../core/contracts/api/projectfile';
import { RELAY_FILE_PENDING_TEXT } from '../../../core/domain/relay-text';
import { call, toApiError } from '../../api/client';
import { Badge, Button, Spinner } from '../../components/ui';
import { MotiveDialog, type MotiveDialogMode } from './MotiveDialog';
import { ACTION_LABEL, NO_RELAYS, RELAYS_TITLE, RELAY_FOCUS_IDS, actionButtonName, actionResultView, relayActions, relayDetailLine, relayFocusTarget, relayRedoNote, relayRowView, type RelayAction } from './relay-messages';
import { refusalMessage } from './sharing-messages';
import { focusId } from './use-sharing';

type Pending = { action: 'reclaim' | 'extend'; relay: ProjectRelayView };

export function RelaysPanel({ relays, loading, name, confirmName, reload }: { relays: ProjectRelayView[] | undefined; loading: boolean; name: NameStatus | undefined; confirmName: () => Promise<boolean>; reload: () => void }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [result, setResult] = useState<{ headline: string; lines: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastRow = useRef<string | null>(null);
  // Focus demandé après un geste, posé par un effet : les effets du panneau passent après le nettoyage de la fenêtre qui se ferme dans
  // le même rendu (`Modal` rend alors le focus à son déclencheur). Appelé tout de suite, il pouvait précéder ce retour et le perdre
  // (« Prolonger » : focus resté sur le bouton au lieu du message, QA-R02 de l'audit du 17/12/2026).
  const [focusRequest, setFocusRequest] = useState<{ id: string | null } | null>(null);
  useEffect(() => {
    if (focusRequest) focusId(focusRequest.id);
  }, [focusRequest]);

  // La ligne de la fenêtre ouverte disparaît (autre écriture) : la fenêtre se ferme, le focus va au titre.
  useEffect(() => {
    if (pending && relays && !relays.some((r) => r.id === pending.relay.id && r.state === 'open')) {
      setPending(null);
      setDialogError(null);
      setFocusRequest({ id: relayFocusTarget({ kind: 'dialog-closed', rowStillListed: false, rowId: pending.relay.id }) });
    }
  }, [pending, relays]);

  const done = (action: RelayAction, relay: ProjectRelayView, extra: { until?: string | null; returnedTo?: string | null; warnings?: string[]; filePending?: boolean }): void => {
    setResult(actionResultView(action, relay.projectName, extra));
    setError(null);
    reload();
    setFocusRequest({ id: relayFocusTarget({ kind: 'relay-acted' }) });
  };
  const refused = (e: unknown): void => {
    setError(refusalMessage(toApiError(e)));
    setResult(null);
    setFocusRequest({ id: relayFocusTarget({ kind: 'relay-refused' }) });
  };

  const handBack = async (r: ProjectRelayView, action: 'handBack' | 'redoReturn') => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      if (name && !name.confirmed && !(await confirmName())) return;
      const back = await call('projectfile.handBack', { projectId: r.projectId, plain: true, ...(action === 'redoReturn' ? { redo: true } : {}) });
      done(action, r, { returnedTo: back.returnedTo, warnings: back.warnings, filePending: back.filePending === true });
    } catch (e) {
      refused(e);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (value: string) => {
    if (!pending || busy) return;
    setBusy(true);
    setDialogError(null);
    try {
      if (pending.action === 'reclaim') {
        const r = await call('projectfile.reclaim', { projectId: pending.relay.projectId, motive: value });
        done('reclaim', pending.relay, { warnings: r.warnings, filePending: pending.relay.filePending === true });
      } else {
        const r = await call('projectfile.extend', { projectId: pending.relay.projectId, until: value });
        done('extend', pending.relay, { until: r.until, warnings: r.warnings });
      }
      setPending(null);
    } catch (e) {
      setDialogError(refusalMessage(toApiError(e)));
    } finally {
      setBusy(false);
    }
  };

  const mode: MotiveDialogMode | null = pending ? (pending.action === 'reclaim' ? { kind: 'motive', projectName: pending.relay.projectName } : { kind: 'date', projectName: pending.relay.projectName, current: pending.relay.until }) : null;
  // La liste met les lignes ouvertes d'abord, puis les plus récentes : la première ligne d'un projet est sa ligne la plus récente (F3D).
  const latestIds = new Set<string>();
  const seenProjects = new Set<string>();
  for (const r of relays ?? []) if (!seenProjects.has(r.projectId)) { seenProjects.add(r.projectId); latestIds.add(r.id); }
  const isLatest = (r: { id: string }): boolean => latestIds.has(r.id);
  return (
    <section aria-labelledby={RELAY_FOCUS_IDS.relaysTitle} className="sharing-block">
      <h2 id={RELAY_FOCUS_IDS.relaysTitle} tabIndex={-1}>
        {RELAYS_TITLE}
      </h2>
      {relays && relays.length === 0 && <p>{NO_RELAYS}</p>}
      {relays && relays.length > 0 && (
        <ul className="sharing-entries" aria-label="Prêts et dons de ce poste">
          {relays.map((r) => {
            const v = relayRowView(r);
            return (
              <li key={r.id} id={RELAY_FOCUS_IDS.row(r.id)} className="sharing-entry">
                <div className="sharing-entry-title">
                  <strong>{v.title}</strong> <Badge tone={v.needsAttention ? 'warning' : undefined}>{v.word}</Badge>
                </div>
                {relayDetailLine(v) !== '' && <div className="muted">{relayDetailLine(v)}</div>}
                {relayRedoNote(r, isLatest(r)) !== null && <div className="muted">{relayRedoNote(r, isLatest(r))}</div>}
                {r.role === 'gave' && r.state === 'open' && !r.fileWritten && <div className="muted">{r.filePending ? RELAY_FILE_PENDING_TEXT : 'Le fichier de ce don n’a pas été écrit. Choisissez « Reprendre la main », puis donnez le projet de nouveau.'}</div>}
                <div className="sharing-actions">
                  {relayActions(r, isLatest(r)).map((a) => (
                    <Button
                      key={a}
                      size="sm"
                      aria-label={actionButtonName(a, v.title)}
                      disabled={busy}
                      onClick={() => {
                        lastRow.current = r.id;
                        if (a === 'handBack' || a === 'redoReturn') void handBack(r, a);
                        else {
                          setDialogError(null);
                          setPending({ action: a, relay: r });
                        }
                      }}
                    >
                      {ACTION_LABEL[a]}
                    </Button>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {loading && !relays && <Spinner label="Lecture des prêts…" />}
      <div role="status" aria-live="polite">
        {result && (
          <div id={RELAY_FOCUS_IDS.relayResult} tabIndex={-1} className="sharing-result">
            <p>{result.headline}</p>
            <ul>
              {result.lines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {error && (
        <div id={RELAY_FOCUS_IDS.relayError} tabIndex={-1} className="banner banner-error" role="alert">
          {error}
        </div>
      )}
      {mode && pending && (
        <MotiveDialog
          key={pending.relay.id + pending.action}
          mode={mode}
          busy={busy}
          error={dialogError}
          onCancel={() => {
            setPending(null);
            setDialogError(null);
          }}
          onConfirm={(v) => void confirm(v)}
        />
      )}
    </section>
  );
}
