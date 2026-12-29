/** Espace « Déroulés » d'un projet (D-790) : la liste, puis un déroulé ouvert à sa place. */
import { useCallback, useMemo, useState } from 'react';
import { projectReadOnlyReason, projectWritable } from '../../../core/domain/project-writable';
import { plural } from '../../../core/domain/text';
import { RUNSHEET_STATE_LABELS, offersRunsheet, runsheetState, type Runsheet } from '../../../core/runsheets/model';
import { waveSteps } from '../../../core/rollout/runsheet';
import { Sign } from '../../components/icons';
import { PageActions } from '../../components/page-actions';
import { ReadFailed } from '../../components/query-state';
import { Badge, Button, EmptyState, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { dayText, hourOf, STATE_TONES, stoppedWord, useRunsheets } from './data';
import { SheetDialog } from './dialogs';
import { RunsheetView } from './RunsheetView';
import { defaultStart } from './start';
import './runsheets.css';

/** En cours d'abord, puis à venir du plus proche au plus lointain, puis terminés du plus récent au plus ancien. */
export function sortRunsheets(list: readonly Runsheet[]): Runsheet[] {
  const rank = (r: Runsheet) => (r.endedAt !== null ? 2 : r.startedAt !== null ? 0 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? b.startAt.localeCompare(a.startAt) : a.startAt.localeCompare(b.startAt)));
}

export function RunsheetsTab({ ctx }: { ctx: ProjectContext }) {
  const { project } = ctx;
  const q = useRunsheets(project.id);
  // Ouvert depuis « Mon travail » ou les rappels (D-819) : le déroulé demandé, tout de suite.
  const [shown, setShown] = useState<string | null>(ctx.opening?.anchor ?? null);
  const [creating, setCreating] = useState(false);
  const writable = projectWritable(project, 'pilotage');
  const def = ctx.method.definition;
  const offered = useMemo(() => new Set(def.objectTypes.filter((t) => offersRunsheet(def, t.key)).map((t) => t.key)), [def]);
  const items = ctx.items.filter((i) => offered.has(i.typeKey));
  const prepare = useCallback((id: string) => waveSteps(def, ctx.items, id), [def, ctx.items]);
  if (!q.data) return q.failed ? <ReadFailed what="les déroulés" error={q.error!} onRetry={q.reload} /> : <Spinner />;
  const list = sortRunsheets(q.data);
  const sheet = list.find((r) => r.id === shown);
  const newButton = (
    <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
      Nouveau déroulé
    </Button>
  );
  return (
    <div className="runsheets" data-testid="runsheets">
      {q.failed && <ReadFailed what="les déroulés" error={q.error!} onRetry={q.reload} stale />}
      {!writable && <p className="muted">{projectReadOnlyReason(project, 'pilotage')}</p>}
      {sheet ? (
        <>
          <Button variant="ghost" size="sm" className="runsheets-back" onClick={() => setShown(null)}>
            <Sign kind="back" /> Tous les déroulés
          </Button>
          <RunsheetView key={sheet.id} sheet={sheet} project={project} writable={writable} removable={projectWritable(project, 'pilotage', 'delete')} items={items} onOpenItem={ctx.openItem} onShow={setShown} />
        </>
      ) : list.length === 0 ? (
        <EmptyState title="Aucun déroulé" action={writable && newButton}>
          <p>Une bascule, une coupure ou un évènement se prépare ici à la minute : les étapes, les moments où l’on décide, et le retour en arrière.</p>
        </EmptyState>
      ) : (
        <>
          {writable && <PageActions>{newButton}</PageActions>}
          <ul className="runsheets-list">
            {list.map((r) => {
              const state = runsheetState(r);
              return (
                <li key={r.id}>
                  <button type="button" className="runsheets-item" onClick={() => setShown(r.id)}>
                    <strong>{r.title}</strong>
                    <Badge tone={STATE_TONES[state]}>{RUNSHEET_STATE_LABELS[state]}</Badge>
                    {stoppedWord(r) && <Badge tone="warning">{stoppedWord(r)}</Badge>}
                    <span className="muted">
                      {dayText(r.startAt)} à {hourOf(r.startAt)}, {plural(r.steps.filter((s) => s.track === 'main').length, 'étape', 'étapes')}
                      {r.itemLabel && `, ${r.itemLabel}`}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {creating && (
        <SheetDialog
          projectId={project.id}
          mode="create"
          start={{ title: '', startAt: defaultStart(null), itemId: null, notes: '' }}
          items={items}
          prepare={prepare}
          onClose={() => setCreating(false)}
          onDone={(r) => {
            setCreating(false);
            setShown(r.id);
          }}
        />
      )}
    </div>
  );
}
