/**
 * « Copie du projet », dans la carte « Dossier du projet » : date de la dernière copie relue, ce qui la retient, et les gestes possibles.
 * L'état vient de la base et de la mémoire : le relire souvent ne touche jamais au dossier.
 */
import { useEffect, useRef, useState } from 'react';
import type { ProjectCopyState } from '../../../core/contracts/project-copy';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { MoreHelp } from '../../components/MoreHelp';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { ADOPT_LINES, CLEAR_FORMER_LINES, COMPARE, COPY_HELP, COPY_LEAD, COPY_TITLE, copyLine, formerLine, holderLine, LATE, lostLine, OPEN_FIRST, OPEN_THIS, OPENER_PROBLEMS, othersLines, RESTORE_DROPS_PASSWORD, RESTORE_UNKNOWN_LINES, SET_ASIDE, takenAwayLines, UPDATE_NOW, versionsLine } from './copy-texts';
import { DROPPED, NOT_SHARED, SHARE, WAITING } from './share-texts';
import { ShareProjectDialog } from './ShareProjectDialog';

const REFRESH_MS = 5_000;
const RUNNING_MS = 700;

/** `onFolderChange` : la copie vient de trouver le dossier absent, ou revenu ; ce que la carte en dit est à relire. */
export function ProjectCopyPart({ projectId, onCompare, onFolderChange }: { projectId: string; onCompare: () => void; onFolderChange: () => void }) {
  const q = useQuery<ProjectCopyState>(() => call('projectcopy.state', { projectId }), [projectId], (n) => n.some((x) => x.projectId === projectId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [sharing, setSharing] = useState(false);
  const { reload } = q;
  const fast = busy || q.data?.running === true;
  useEffect(() => {
    const timer = window.setInterval(reload, fast ? RUNNING_MS : REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [fast, reload]);
  const waiting = q.data === null || q.data === undefined ? undefined : (q.data.waiting?.cause ?? null);
  const said = useRef(waiting);
  const changed = useRef(onFolderChange);
  changed.current = onFolderChange;
  useEffect(() => {
    if (waiting === undefined || waiting === said.current) return;
    const first = said.current === undefined;
    said.current = waiting;
    if (!first) changed.current();
  }, [waiting]);

  const run = async (gesture: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await gesture();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      reload();
    }
  };
  const clearFormer = async () => {
    if (await askConfirm({ title: 'Retirer les anciennes copies ?', message: CLEAR_FORMER_LINES.join('\n'), confirmLabel: 'Retirer les anciennes copies', cancelLabel: 'Annuler' })) await run(() => call('projectcopy.clearFormer', { projectId }));
  };

  const c = q.data;
  const settleOpener = async (action: 'adoptKey' | 'restoreKey') => {
    if (action === 'adoptKey' && !(await askConfirm({ title: 'Utiliser le fichier du dossier ?', message: ADOPT_LINES.join('\n'), confirmLabel: 'Utiliser celui du dossier', cancelLabel: 'Annuler', danger: false }))) return;
    if (action === 'restoreKey' && c?.keyRefusal === 'unknown') {
      const lines = [...RESTORE_UNKNOWN_LINES, ...(c.sharing.password ? [RESTORE_DROPS_PASSWORD] : []), SET_ASIDE];
      if (!(await askConfirm({ title: 'Remettre le bon fichier ?', message: lines.join('\n'), confirmLabel: 'Remettre le bon fichier', cancelLabel: 'Annuler' }))) return;
    }
    await run(() => call(`projectcopy.${action}`, { projectId }));
  };

  if (!c || c.status === 'none') return <ErrorBanner error={q.error} />;
  const versions = c.waiting?.cause === 'otherFolder' ? null : versionsLine(c);
  const problem = c.keyRefusal === null ? null : OPENER_PROBLEMS[c.keyRefusal];
  const acknowledge = (what: 'others' | 'lost', label: string) => (
    <Button size="sm" disabled={busy} aria-label={label} onClick={() => void run(() => call('projectcopy.acknowledge', { projectId, what }))}>
      J’ai compris
    </Button>
  );
  return (
    <div data-testid="project-copy">
      <h3>{COPY_TITLE}</h3>
      <MoreHelp lead={COPY_LEAD}>
        {COPY_HELP.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </MoreHelp>
      <ErrorBanner error={error ?? q.error} />
      <p role="status" data-testid="project-copy-line">
        {copyLine({ ...c, running: fast }, formatDateTime)}
      </p>
      {versions !== null && (
        <p className="small muted" data-testid="project-copy-versions">
          {versions}
        </p>
      )}
      {c.late && (
        <div className="banner banner-warning" role="status">
          <p>{LATE}</p>
        </div>
      )}
      {problem && (
        <div className="banner banner-warning" role="status">
          <p>
            {problem.line} {problem.action === 'restoreKey' && c.keyRefusal !== 'unknown' && SET_ASIDE}
          </p>
          {c.keyRefusal === 'unknown' && (
            <>
              <p>{OPEN_FIRST}</p>
              <Button size="sm" disabled={busy} onClick={onCompare}>
                {OPEN_THIS}
              </Button>{' '}
            </>
          )}
          {problem.action && (
            <Button size="sm" disabled={busy} onClick={() => void settleOpener(problem.action!)}>
              {problem.label}
            </Button>
          )}
        </div>
      )}
      {c.others.length > 0 && (
        <div className="banner banner-warning" role="status">
          {othersLines(c, formatDateTime).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <Button size="sm" disabled={busy} onClick={onCompare}>
            {COMPARE}
          </Button>{' '}
          {acknowledge('others', 'J’ai compris : deux copies différentes')}
        </div>
      )}
      {c.lostAt !== null && (
        <div className="banner banner-info" role="status">
          <p>{lostLine(formatDateTime(c.lostAt), c.status === 'upToDate')}</p>
          {acknowledge('lost', 'J’ai compris : dernière copie disparue')}
        </div>
      )}
      {c.waiting?.cause === 'otherFolder' ? (
        <div className="banner banner-warning" role="status" data-testid="project-copy-taken">
          {takenAwayLines(c.holder, formatDateTime).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <Button size="sm" disabled={busy} onClick={onCompare}>
            {COMPARE}
          </Button>
        </div>
      ) : (
        c.holder !== null && <p className="small muted">{holderLine(c.holder, formatDateTime(c.holder.at))}</p>
      )}
      <p>
        <Button disabled={fast} onClick={() => void run(() => call('projectcopy.update', { projectId }))}>
          {UPDATE_NOW}
        </Button>{' '}
        {c.waiting?.cause !== 'otherFolder' && (
          <Button disabled={busy} onClick={() => setSharing(true)}>
            {SHARE}
          </Button>
        )}
      </p>
      {c.sharing.waiting && c.waiting?.cause !== 'otherFolder' && c.keyRefusal === null && <p role="status">{WAITING}</p>}
      {c.sharing.dropped && (
        <div className="banner banner-warning" role="status" data-testid="project-password-dropped">
          <p>{DROPPED}</p>
          <Button size="sm" disabled={busy} onClick={() => setSharing(true)}>
            Choisir un nouveau mot de passe…
          </Button>{' '}
          <Button size="sm" disabled={busy} onClick={() => void run(() => call('projectcopy.acknowledge', { projectId, what: 'password' }))}>
            {NOT_SHARED}
          </Button>
        </div>
      )}
      {sharing && <ShareProjectDialog projectId={projectId} hasPassword={c.sharing.password} onClose={() => setSharing(false)} onDone={reload} />}
      {c.formerFiles > 0 && (
        <p>
          {formerLine(c.formerFiles)}{' '}
          <Button size="sm" disabled={fast} onClick={() => void clearFormer()}>
            Retirer les anciennes copies…
          </Button>
        </p>
      )}
    </div>
  );
}
