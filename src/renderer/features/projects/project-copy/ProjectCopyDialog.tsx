/**
 * Fenêtre « Dupliquer un projet… » de la page des projets (BAO-18, étape B ; UC-04, UC-05) : le projet à dupliquer (un projet clos ou archivé sert de
 * modèle), le nom « Copie de X », les types d'éléments, les dates (garder, décaler de N jours, vider) ; ce qui est copié et ce qui ne l'est jamais est dit
 * avant le clic. Pendant la duplication : avancement et « Arrêter » ; à la fin : le bilan et « Ouvrir le projet ». Le focus revient au bouton qui a ouvert
 * la fenêtre (`Modal`). Un tableau libre renvoie vers « Copier le tableau ».
 */
import { useEffect, useMemo, useState } from 'react';
import type { ProjectSummary } from '../../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { PROJECT_NAME_MAX } from '../../../../core/domain/board-copy';
import { leftByDefault } from '../../../../core/domain/happened-fields';
import { copyProjectName, shiftProblem, type DateChoice } from '../../../../core/domain/project-copy';
import { Button, FormField, Modal } from '../../../components/ui';
import {
  PROJECT_COPY_CANCEL,
  PROJECT_COPY_CLOSE,
  PROJECT_COPY_ALL_OR_NOTHING,
  PROJECT_COPY_COPIED,
  PROJECT_COPY_DATES,
  PROJECT_COPY_DATES_CLEAR,
  PROJECT_COPY_DATES_DAYS,
  PROJECT_COPY_DATES_HELP,
  PROJECT_COPY_DATES_KEEP,
  PROJECT_COPY_DATES_SHIFT,
  PROJECT_COPY_DATES_START,
  PROJECT_COPY_LOADING,
  PROJECT_COPY_MODEL_HELP,
  PROJECT_COPY_NAME,
  PROJECT_COPY_NAME_REQUIRED,
  PROJECT_COPY_NAME_TOO_LONG,
  PROJECT_COPY_NEVER,
  PROJECT_COPY_NO_TYPE,
  PROJECT_COPY_OPEN,
  PROJECT_COPY_PICK,
  PROJECT_COPY_SOURCE,
  PROJECT_COPY_SOURCE_NONE,
  PROJECT_COPY_STEP,
  PROJECT_COPY_STOP,
  PROJECT_COPY_SUBMIT,
  PROJECT_COPY_TITLE,
  PROJECT_COPY_TYPES,
  PROJECT_COPY_TYPES_HELP,
  projectCopyLeft,
  projectCopyOutcome,
  projectCopyProgress,
} from './project-copy-messages';
import { copyCandidates, typesOf, useCopySource, useProjectCopyRun, type ProjectCopyRun } from './use-project-copy';
import '../views/board-models.css';

export function RunPanel({ run, name }: { run: ProjectCopyRun; name: string }) {
  const p = run.progress;
  if (run.phase === 'running') {
    const total = p?.itemsTotal ?? 0;
    const text = p && p.stage === 'items' && total > 0 ? projectCopyProgress(p.itemsDone, total) : PROJECT_COPY_STEP[p?.stage ?? 'project'];
    return (
      <div data-testid="project-copy-running">
        <div className="board-copy-progress" role="progressbar" aria-label={text} aria-valuemin={0} aria-valuemax={Math.max(total, 1)} aria-valuenow={p?.itemsDone ?? 0}>
          <span
            style={{
              width: `${total > 0 ? Math.round(((p?.itemsDone ?? 0) / total) * 100) : 5}%`,
            }}
          />
        </div>
        <p role="status" data-testid="project-copy-status">
          {text}
        </p>
      </div>
    );
  }
  if (run.phase === 'done' && run.result) {
    return (
      <p role="status" data-testid="project-copy-outcome">
        {projectCopyOutcome(run.result, name)}
      </p>
    );
  }
  return null;
}

export interface ProjectCopyFormProps {
  candidates: readonly ProjectSummary[];
  sourceId: string | null;
  onChoose: (id: string) => void;
  problem: string;
  loading: boolean;
  showOptions: boolean;
  name: string;
  onName: (v: string) => void;
  types: readonly ObjectTypeDef[];
  unchecked: ReadonlySet<string>;
  /** Types décochés au départ (factures) : dit sous le choix. */
  left?: ReadonlySet<string>;
  onUnchecked: (next: ReadonlySet<string>) => void;
  mode: DateChoice['mode'];
  onMode: (m: DateChoice['mode']) => void;
  days: string;
  onDays: (v: string) => void;
  startOn: string;
  onStartOn: (v: string) => void;
}

/** Le formulaire (sans état) : rendu statique dans les essais d'écran. */
export function ProjectCopyForm({ candidates, sourceId, onChoose, problem, loading, showOptions, name, onName, types, unchecked, left, onUnchecked, mode, onMode, days, onDays, startOn, onStartOn }: ProjectCopyFormProps) {
  return (
    <>
      <p className="small muted">{PROJECT_COPY_MODEL_HELP}</p>
      {candidates.length === 0 ? (
        <p className="small muted" data-testid="project-copy-none">
          {PROJECT_COPY_SOURCE_NONE}
        </p>
      ) : (
        <FormField label={PROJECT_COPY_SOURCE} htmlFor="project-copy-source">
          <select id="project-copy-source" value={sourceId ?? ''} data-autofocus="" data-testid="project-copy-source" onChange={(e) => onChoose(e.target.value)}>
            <option value="">—</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.name}${p.status === 'closed' ? ' (clôturé)' : p.status === 'archived' ? ' (archivé)' : ''}`}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {problem && (
        <p className="kanban-quick-add-error small" role="alert" data-testid="project-copy-problem">
          {problem}
        </p>
      )}
      {loading && (
        <p className="small muted" role="status">
          {PROJECT_COPY_LOADING}
        </p>
      )}
      {showOptions && (
        <>
          <FormField label={PROJECT_COPY_NAME} htmlFor="project-copy-name">
            <input
              id="project-copy-name"
              type="text"
              value={name}
              autoComplete="off"
              aria-invalid={problem ? true : undefined}
              data-testid="project-copy-name"
              onChange={(e) => onName(e.target.value)}
            />
          </FormField>
          <fieldset className="board-copy-choices" data-testid="project-copy-types">
            <legend>{PROJECT_COPY_TYPES}</legend>
            <p className="small muted">{PROJECT_COPY_TYPES_HELP}</p>
            {types.length === 0 && <p className="small muted">{PROJECT_COPY_NO_TYPE}</p>}
            {types.map((t) => (
              <label className="board-copy-choice" key={t.key}>
                <input
                  type="checkbox"
                  checked={!unchecked.has(t.key)}
                  data-testid={`project-copy-type-${t.key}`}
                  onChange={(e) => {
                    const next = new Set(unchecked);
                    if (e.target.checked) next.delete(t.key);
                    else next.add(t.key);
                    onUnchecked(next);
                  }}
                />{' '}
                {t.pluralLabel}
              </label>
            ))}
            {types.some((t) => left?.has(t.key)) && (
              <p className="small muted" data-testid="project-copy-left">
                {projectCopyLeft(types.filter((t) => left!.has(t.key)).map((t) => t.pluralLabel))}
              </p>
            )}
          </fieldset>
          <fieldset className="board-copy-choices" role="radiogroup" aria-describedby="project-copy-dates-help">
            <legend>{PROJECT_COPY_DATES}</legend>
            <label className="board-copy-choice">
              <input type="radio" name="project-copy-dates" checked={mode === 'keep'} onChange={() => onMode('keep')} data-testid="project-copy-dates-keep" /> {PROJECT_COPY_DATES_KEEP}
            </label>
            <div className="board-copy-choice">
              <input type="radio" id="project-copy-dates-start" name="project-copy-dates" checked={mode === 'start'} onChange={() => onMode('start')} data-testid="project-copy-dates-start" />
              <label htmlFor="project-copy-dates-start">{PROJECT_COPY_DATES_START}</label>
              <input type="date" aria-label="Nouvelle date de début" value={startOn} data-testid="project-copy-start-on" onChange={(e) => onStartOn(e.target.value)} />
            </div>
            <div className="board-copy-choice">
              <input type="radio" id="project-copy-dates-shift" name="project-copy-dates" checked={mode === 'shift'} onChange={() => onMode('shift')} data-testid="project-copy-dates-shift" />
              <label htmlFor="project-copy-dates-shift">{PROJECT_COPY_DATES_SHIFT}</label>
              <input
                type="number"
                step={1}
                aria-label={`${PROJECT_COPY_DATES_SHIFT} (${PROJECT_COPY_DATES_DAYS})`}
                value={days}
                style={{ width: '6rem' }}
                data-testid="project-copy-days"
                onChange={(e) => onDays(e.target.value)}
              />
              <span>{PROJECT_COPY_DATES_DAYS}</span>
            </div>
            <label className="board-copy-choice">
              <input type="radio" name="project-copy-dates" checked={mode === 'clear'} onChange={() => onMode('clear')} data-testid="project-copy-dates-clear" /> {PROJECT_COPY_DATES_CLEAR}
            </label>
            <p className="small muted" id="project-copy-dates-help">
              {PROJECT_COPY_DATES_HELP}
            </p>
          </fieldset>
          <h3 className="small">Ce qui est dupliqué</h3>
          <ul className="board-copy-promises small muted" data-testid="project-copy-copied">
            {PROJECT_COPY_COPIED.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <h3 className="small">Ce qui n’est jamais dupliqué</h3>
          <ul className="board-copy-promises small muted" data-testid="project-copy-never">
            {PROJECT_COPY_NEVER.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="small muted">{PROJECT_COPY_ALL_OR_NOTHING}</p>
        </>
      )}
    </>
  );
}

export function ProjectCopyDialog({ projects, onClose, onOpen }: { projects: readonly ProjectSummary[]; onClose: () => void; onOpen: (projectId: string) => void }) {
  const candidates = useMemo(() => copyCandidates(projects), [projects]);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [name, setName] = useState('');
  // `null` : la personne n'y a pas touché ; les factures sont alors décochées (D-1222).
  const [chosen, setUnchecked] = useState<ReadonlySet<string> | null>(null);
  const [mode, setMode] = useState<DateChoice['mode']>('keep');
  const [days, setDays] = useState('0');
  const [startOn, setStartOn] = useState('');
  const [problem, setProblem] = useState('');
  const source = useCopySource(sourceId);
  const types = typesOf(source.detail);
  const left = useMemo(() => (source.detail ? leftByDefault(source.detail.method.definition) : new Set<string>()), [source.detail]);
  const unchecked = chosen ?? left;
  const run = useProjectCopyRun();

  // Le focus suit la fenêtre : « Arrêter » pendant la duplication, « Ouvrir le projet » (sinon « Fermer ») à la fin.
  useEffect(() => {
    const target = run.phase === 'running' ? 'project-copy-stop' : run.phase === 'done' ? (run.result?.project ? 'project-copy-open' : 'project-copy-close') : null;
    if (target) document.querySelector<HTMLElement>(`[data-testid="${target}"]`)?.focus();
  }, [run.phase, run.result]);

  const choose = (id: string) => {
    const p = candidates.find((c) => c.id === id);
    setSourceId(p ? p.id : null);
    setName(p ? copyProjectName(p.name) : '');
    setUnchecked(null);
    setProblem('');
  };
  const dates = (): DateChoice => (mode === 'shift' ? { mode, days: Number(days) } : mode === 'start' ? { mode, on: startOn } : { mode });

  const submit = () => {
    if (sourceId === null) return setProblem(PROJECT_COPY_PICK);
    const given = name.trim();
    if (given === '') return setProblem(PROJECT_COPY_NAME_REQUIRED);
    if (given.length > PROJECT_NAME_MAX) return setProblem(PROJECT_COPY_NAME_TOO_LONG);
    const choice = dates();
    const shift = days.trim() === '' && mode === 'shift' ? shiftProblem({ mode: 'shift', days: Number.NaN }) : shiftProblem(choice);
    if (shift) return setProblem(shift);
    if (source.refusal) return setProblem(source.refusal);
    setProblem('');
    void run.start({
      sourceId,
      name: given,
      typeKeys: types.filter((t) => !unchecked.has(t.key)).map((t) => t.key),
      dates: choice,
    });
  };

  const blocked = source.refusal !== null;
  return (
    <Modal
      title={PROJECT_COPY_TITLE}
      onClose={run.phase === 'running' ? run.stop : onClose}
      wide
      footer={
        run.phase === 'form' ? (
          <>
            <Button onClick={onClose}>{PROJECT_COPY_CANCEL}</Button>
            <Button variant="primary" disabled={sourceId === null || !source.ready || blocked} onClick={submit} data-testid="project-copy-submit">
              {PROJECT_COPY_SUBMIT}
            </Button>
          </>
        ) : run.phase === 'running' ? (
          <Button onClick={run.stop} data-testid="project-copy-stop">
            {PROJECT_COPY_STOP}
          </Button>
        ) : (
          <>
            <Button onClick={onClose} data-testid="project-copy-close">
              {PROJECT_COPY_CLOSE}
            </Button>
            {run.result?.project && (
              <Button variant="primary" onClick={() => onOpen(run.result!.project!.id)} data-testid="project-copy-open">
                {PROJECT_COPY_OPEN}
              </Button>
            )}
          </>
        )
      }
    >
      {run.phase !== 'form' ? (
        <RunPanel run={run} name={name} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <ProjectCopyForm
            candidates={candidates}
            sourceId={sourceId}
            onChoose={choose}
            problem={problem || run.refusal || source.refusal || ''}
            loading={sourceId !== null && !source.ready}
            showOptions={sourceId !== null && source.ready && source.detail !== null && !blocked}
            name={name}
            onName={(v) => {
              setName(v);
              setProblem('');
            }}
            types={types}
            unchecked={unchecked}
            left={left}
            onUnchecked={setUnchecked}
            mode={mode}
            onMode={setMode}
            days={days}
            onDays={(v) => {
              setDays(v);
              setMode('shift');
              setProblem('');
            }}
            startOn={startOn}
            onStartOn={(v) => {
              setStartOn(v);
              setMode('start');
              setProblem('');
            }}
          />
        </form>
      )}
    </Modal>
  );
}
