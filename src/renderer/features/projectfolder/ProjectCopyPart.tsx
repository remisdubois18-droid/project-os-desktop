/**
 * « Copie du projet », dans la carte « Dossier du projet » : date de la dernière copie relue, ce qui la retient, et les gestes possibles.
 * L'état vient de la base et de la mémoire : le relire souvent ne touche jamais au dossier.
 */
import { useEffect, useState } from 'react';
import type { ProjectCopyState } from '../../../core/contracts/project-copy';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { MoreHelp } from '../../components/MoreHelp';
import { Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { ADOPT_LINES, CLEAR_FORMER_LINES, COPY_HELP, COPY_LEAD, COPY_TITLE, copyLine, formerLine, holderLine, LATE, lostLine, OPENER_PROBLEMS, othersLines, SET_ASIDE, UPDATE_NOW } from './copy-texts';

const REFRESH_MS = 5_000;
const RUNNING_MS = 700;

type Gesture = 'projectcopy.update' | 'projectcopy.acknowledge' | 'projectcopy.adoptKey' | 'projectcopy.restoreKey' | 'projectcopy.clearFormer';

export function ProjectCopyPart({ projectId }: { projectId: string }) {
  const q = useQuery<ProjectCopyState>(() => call('projectcopy.state', { projectId }), [projectId], (n) => n.some((x) => x.projectId === projectId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const { reload } = q;
  const fast = busy || q.data?.running === true;
  useEffect(() => {
    const timer = window.setInterval(reload, fast ? RUNNING_MS : REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [fast, reload]);

  const run = async (method: Gesture) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await call(method, { projectId });
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      reload();
    }
  };
  const clearFormer = async () => {
    if (await askConfirm({ title: 'Retirer les anciennes copies ?', message: CLEAR_FORMER_LINES.join('\n'), confirmLabel: 'Retirer les anciennes copies', cancelLabel: 'Annuler' })) await run('projectcopy.clearFormer');
  };

  const settleOpener = async (action: 'adoptKey' | 'restoreKey') => {
    if (action === 'adoptKey' && !(await askConfirm({ title: 'Utiliser le fichier du dossier ?', message: ADOPT_LINES.join('\n'), confirmLabel: 'Utiliser celui du dossier', cancelLabel: 'Annuler', danger: false }))) return;
    await run(`projectcopy.${action}`);
  };

  const c = q.data;
  if (!c || c.status === 'none') return <ErrorBanner error={q.error} />;
  const problem = c.keyRefusal === null ? null : OPENER_PROBLEMS[c.keyRefusal];
  const acknowledge = (label: string) => (
    <Button size="sm" disabled={busy} aria-label={label} onClick={() => void run('projectcopy.acknowledge')}>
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
      {c.late && (
        <div className="banner banner-warning" role="status">
          <p>{LATE}</p>
        </div>
      )}
      {problem && (
        <div className="banner banner-warning" role="status">
          <p>
            {problem.line} {problem.action === 'restoreKey' && SET_ASIDE}
          </p>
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
          {acknowledge('J’ai compris : deux copies différentes')}
        </div>
      )}
      {c.others.length === 0 && c.lostAt !== null && c.status === 'upToDate' && (
        <div className="banner banner-info" role="status">
          <p>{lostLine(formatDateTime(c.lostAt))}</p>
          {acknowledge('J’ai compris : dernière copie remplacée')}
        </div>
      )}
      {c.holder !== null && <p className="small muted">{holderLine(c.holder, formatDateTime(c.holder.at))}</p>}
      <p>
        <Button disabled={fast} onClick={() => void run('projectcopy.update')}>
          {UPDATE_NOW}
        </Button>
      </p>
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
