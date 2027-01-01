/**
 * Vue « Programmes et objectifs » du Portefeuille (FUN-03, D-578) : une carte par programme, les objectifs les plus pressants, puis la
 * fiche d'un programme. Projets clôturés compris : leur budget reste dépensé. Le classement et les totaux par direction sont repliés.
 */
import type { SortColumns } from '../../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../../components/table-sort/TableSort';
import { useMemo, useReducer, useRef, useState } from 'react';
import type { PortfolioOverview, PortfolioProjectRow } from '../../../../core/contracts/api/portfolio';
import type { PortfolioProgram, PortfolioPrograms } from '../../../../core/contracts/api/portfolio-demand';
import type { PortfolioGoal } from '../../../../core/contracts/api/portfolio-goals';
import { gainSentence, programFigures, withProjectProgress } from '../../../../core/portfolio/goals';
import { groupTotals, type PortfolioGroupTotal } from '../../../../core/portfolio/programs';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useCommitField } from '../../../components/commit-field';
import { Sign } from '../../../components/icons';
import { OtherActions } from '../../../components/OtherActions';
import { ProgressBar } from '../../../components/progress-bar';
import { plural } from '../../../components/text';
import { PageActions } from '../../../components/page-actions';
import { Button, EmptyState, ErrorBanner, Spinner } from '../../../components/ui';
import { UncountedNotice } from '../../../components/UncountedNotice';
import { useRunner } from '../../../components/use-runner';
import { useOpenProject } from '../shared';
import { GoalDialog, GoalFormDialog } from './GoalDialogs';
import { GoalList } from './GoalList';
import { ProgramFormDialog } from './ProgramForm';
import { ProgramSheet } from './ProgramSheet';
import { money, periodText } from './program-text';
import '../demand.css';
import { SharingNote } from '../SharingNote';
import '../demand-frise.css';
import '../reports/reports-frise.css';
import './programs-frise.css';
import { lateBy } from '../../../../core/domain/late-days';
import { useLateCount } from '../../../components/late-days';

const number = (of: (g: PortfolioGroupTotal) => number | null) => ({ value: of, first: -1 as const });
/** Ce que compare chaque titre (D-1544). */
const TOTAL_SORTS: SortColumns<PortfolioGroupTotal> = {
  name: { value: (g) => (g.key ? g.label : null) },
  projects: number((g) => g.projectIds.length),
  progress: number((g) => g.ratio),
  blocked: number((g) => g.blocked),
  overdue: number((g) => g.overdue),
  decisions: number((g) => g.pendingDecisions),
  conflicts: number((g) => g.dependencyConflicts),
};
/** Classer : le nom seul. Le programme et la direction se changent sur la ligne, qui ne doit pas partir pendant la saisie. */
const CLASSIFY_SORTS: SortColumns<PortfolioProjectRow> = { name: { value: (r) => r.name } };

function DirectionTotals({ rows }: { rows: readonly PortfolioProjectRow[] }) {
  const totals = useMemo(() => groupTotals(rows, 'direction'), [rows]);
  const sort = useTableSort('direction-totals', totals, TOTAL_SORTS);
  return (
    <div className="table-wrap">
      <table className="table" aria-label="Totaux par direction" data-totaux="direction">
        <thead>
          <tr>
            <SortTh by={sort} id="name">Direction</SortTh>
            <SortTh by={sort} id="projects">Projets</SortTh>
            <SortTh by={sort} id="progress">Avancement</SortTh>
            <SortTh by={sort} id="blocked">Bloqués</SortTh>
            <SortTh by={sort} id="overdue">En retard</SortTh>
            <SortTh by={sort} id="decisions">Décisions à prendre</SortTh>
            <SortTh by={sort} id="conflicts">Dépendances en conflit</SortTh>
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((g) => (
            <tr key={g.key || '—'} data-groupe={g.label}>
              <th scope="row">{g.label}</th>
              <td className="portfolio-num">{g.projectIds.length}</td>
              <td className="portfolio-num" title={`${g.done} terminés sur ${g.counted} éléments comptés`}>
                {g.ratio === null ? '—' : `${Math.round(g.ratio * 100)} %`}
              </td>
              <td className="portfolio-num">{g.blocked}</td>
              <td className="portfolio-num">{g.overdue}</td>
              <td className="portfolio-num">{g.pendingDecisions}</td>
              <td className="portfolio-num">{g.dependencyConflicts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClassifyRow({ row, programs, run }: { row: PortfolioProjectRow; programs: PortfolioProgram[]; run: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const open = useOpenProject();
  const programId = row.program?.id ?? null;
  // Dernier classement demandé : le programme et la direction partent ensemble, deux gestes rapprochés ne s'effacent pas l'un l'autre.
  const wanted = useRef({ programId, direction: row.direction });
  const sending = useRef<{ count: number; last: Promise<unknown> }>({ count: 0, last: Promise.resolve() });
  // Suivi de la ligne relue, seulement quand elle change : entre la fin d'un envoi et sa relecture, elle montre encore l'ancien classement.
  const read = useRef(wanted.current);
  if (sending.current.count === 0 && (read.current.programId !== programId || read.current.direction !== row.direction)) {
    read.current = wanted.current = { programId, direction: row.direction };
  }
  // Saisie en cours : enregistrée en quittant le champ, gardée si l'application se ferme avant ; sinon, la direction enregistrée.
  const [typed, setTyped] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  // Entre un envoi et la relecture de la ligne, l'écran montre le classement demandé, jamais l'ancien.
  const direction = typed ?? wanted.current.direction ?? '';
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const save = (change: Partial<typeof wanted.current>): Promise<boolean> => {
    const before = wanted.current;
    const next = { ...before, ...change };
    wanted.current = next;
    redraw();
    const line = sending.current;
    line.count++;
    const sent = line.last.then(async () => {
      const done = await run(() => call('portfolio.classifyProject', { projectId: row.projectId, ...next }));
      line.count--;
      if (!done && wanted.current === next) wanted.current = before;
      redraw();
      return done;
    });
    line.last = sent;
    return sent;
  };
  const differs = () => direction.trim() !== (wanted.current.direction ?? '');
  const commit = async () => {
    if (typed === null) return;
    if (!differs()) return sending.current.count === 0 ? setTyped(null) : undefined;
    // Refusée : le texte reste, et sortir de l'écran le demande. Une frappe reprise pendant l'envoi n'est pas remplacée.
    if (await save({ direction: direction.trim() || null })) setTyped((now) => (now === typed ? null : now));
    else setRefused(true);
  };
  const leave = useCommitField({ pending: typed !== null && differs(), valid: !refused, commit });
  const choices = programs.filter((p) => p.archivedAt === null || p.id === row.program?.id);
  return (
    <tr data-classement={row.name}>
      <th scope="row">
        <button type="button" className="link-button" onClick={() => open(row.projectId, 'cockpit')}>
          {row.code ? `${row.code} — ` : ''}
          {row.name}
        </button>
      </th>
      <td>
        <select aria-label={`Programme de ${row.name}`} value={wanted.current.programId ?? ''} onChange={(e) => {
            // La direction en cours de frappe part d'abord : choisir un programme n'attend pas que le champ dise l'avoir quitté.
            leave();
            void save({ programId: e.target.value || null });
          }}>
          <option value="">Aucun</option>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </td>
      <td>
        <input
          aria-label={`Direction de ${row.name}`}
          list="prog-directions"
          value={direction}
          onChange={(e) => {
            setRefused(false);
            setTyped(e.target.value);
          }}
          onBlur={leave}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            (e.target as HTMLInputElement).blur();
            leave();
          }}
        />
      </td>
    </tr>
  );
}

function ClassifyTable({ rows, programs, run }: { rows: readonly PortfolioProjectRow[]; programs: PortfolioProgram[]; run: (fn: () => Promise<unknown>) => Promise<boolean> }) {
  const sort = useTableSort('classify-projects', rows, CLASSIFY_SORTS);
  return (
    <div className="table-wrap">
      <table className="table" aria-label="Programme et direction des projets">
        <thead>
          <tr>
            <SortTh by={sort} id="name">Projet</SortTh>
            <th scope="col">Programme</th>
            <th scope="col">Direction</th>
          </tr>
        </thead>
        <tbody>
          {sort.rows.map((r) => (
            <ClassifyRow key={r.projectId} row={r} programs={programs} run={run} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProgramCard({ program: p, rows, goals, today, onOpen }: { program: PortfolioProgram; rows: readonly PortfolioProjectRow[]; goals: readonly PortfolioGoal[]; today: string; onOpen: () => void }) {
  const f = programFigures(p, rows, goals, today);
  const countLate = useLateCount();
  const t = f.totals;
  return (
    <li className="program-card" data-programme={p.name}>
      <button type="button" className="link-button program-open" onClick={onOpen}>
        {p.name}
      </button>
      <span className="muted">{[plural(t.projectIds.length, 'projet', 'projets', 'Aucun projet'), p.sponsor, periodText(p)].filter(Boolean).join(' · ')}</span>
      {t.ratio !== null && (
        <span className="program-progress">
          <ProgressBar done={t.done} counted={t.counted} />
          <span>{`${Math.round(t.ratio * 100)} %`}</span>
        </span>
      )}
      {(t.blocked > 0 || t.overdue > 0 || f.over || f.lateDays > 0) && (
        <span className="program-signals">
          {t.blocked > 0 && (
            <span className="report-blocked">
              <Sign kind="blocked" /> {plural(t.blocked, 'bloqué', 'bloqués')}
            </span>
          )}
          {t.overdue > 0 && <span className="report-late">{`${t.overdue} en retard`}</span>}
          {f.lateDays > 0 && <span className="report-late">{lateBy('Fin dépassée', countLate(p.endsOn!, today, p.owner))}</span>}
          {f.over !== null && <span className="program-over">{`Enveloppe dépassée de ${money(f.over, f.overCurrency)}`}</span>}
        </span>
      )}
      {f.gain && <span className="program-card-goals">{`Gain : ${gainSentence(f.gain, p.currency)}`}</span>}
      {f.goals.total > 0 && <span className="program-card-goals">{`${plural(f.goals.reached, 'objectif atteint', 'objectifs atteints')} sur ${f.goals.total}`}</span>}
    </li>
  );
}

export function ProgramsPanel({ today }: { today: string }) {
  const overview = useQuery<PortfolioOverview>(() => call('portfolio.overview', { today, includeClosed: true }), [today]);
  const programs = useQuery<PortfolioPrograms>(() => call('portfolio.programs'), []);
  const goals = useQuery<PortfolioGoal[]>(() => call('portfolio.goals'), []);
  const { busy, error, run: start } = useRunner({ once: true });
  /** Vrai si l'écriture a réussi. */
  const run = async (fn: () => Promise<unknown>): Promise<boolean> => (await start(async () => { await fn(); return true; })) === true;
  // Classement : chaque ligne envoie ses gestes à la suite, aucun n'est laissé de côté.
  const { error: unclassified, run: send } = useRunner();
  const classify = async (fn: () => Promise<unknown>): Promise<boolean> => (await send(async () => { await fn(); return true; })) === true;
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [goalId, setGoalId] = useState<string | null>(null);
  /** Réglages ouverts : un objectif, ou un nouveau pour ce programme (`null` : aucun). */
  const [form, setForm] = useState<{ goal?: PortfolioGoal; programId: string | null } | null>(null);
  const failed = overview.error ?? programs.error ?? goals.error;
  // Une relecture en échec garde l'écran et les fenêtres ouvertes : rien de saisi n'est perdu.
  if (!programs.data || !overview.data || !goals.data) return failed ? <ErrorBanner error={failed} /> : <Spinner />;
  const rows = overview.data.rows;
  const list = programs.data.programs;
  const active = list.filter((p) => p.archivedAt === null);
  const aside = list.filter((p) => p.archivedAt !== null);
  // D-1060 : les objectifs qui suivent leurs projets reçoivent leur part faite ; les réglages, eux, s'ouvrent sur l'objectif enregistré.
  const shown = withProjectProgress(goals.data, rows, today);
  // Les objectifs d'un programme mis de côté restent sur sa fiche.
  const live = shown.filter((g) => g.archivedAt === null && !aside.some((p) => p.id === g.programId));
  const goalsAside = shown.filter((g) => g.archivedAt !== null);
  const current = list.find((p) => p.id === openId) ?? null;
  const goal = shown.find((g) => g.id === goalId) ?? null;
  const saved = goals.data.find((g) => g.id === goalId);
  const choices = rows.map((r) => ({ id: r.projectId, name: r.name, programId: r.program?.id ?? null }));
  const nameOf = new Map(list.map((p) => [p.id, p.name]));
  const dialogs = (
    <>
      {goal && !form && <GoalDialog goal={goal} today={today} projects={choices} onClose={() => setGoalId(null)} onEdit={() => setForm({ goal: saved ?? goal, programId: goal.programId })} />}
      {form && (
        <GoalFormDialog
          {...(form.goal ? { goal: form.goal } : {})}
          programId={form.programId}
          programs={list}
          projects={choices}
          today={today}
          onClose={() => setForm(null)}
          onSaved={() => setForm(null)}
        />
      )}
      {creating && (
        <ProgramFormDialog
          onClose={() => setCreating(false)}
          onSaved={(p) => {
            setCreating(false);
            setOpenId(p.id);
          }}
        />
      )}
    </>
  );
  if (current)
    return (
      <>
        <ErrorBanner error={failed} />
        <UncountedNotice counts={overview.data.unreadable?.filter((u) => rows.some((r) => r.projectId === u.projectId && r.program?.id === current.id))} />
        <ProgramSheet key={current.id} program={current} rows={rows} goals={shown} today={today} onBack={() => setOpenId(null)} onGoal={(g) => setGoalId(g.id)} onNewGoal={() => setForm({ programId: current.id })} />
        {dialogs}
      </>
    );
  return (
    <div className="portfolio-panel demand-programs">
      <ErrorBanner error={failed ?? error ?? unclassified} />
      <SharingNote />
      <UncountedNotice counts={overview.data.unreadable} />
      <section aria-label="Programmes">
        {active.length === 0 ? (
          <EmptyState title={aside.length ? 'Aucun programme en cours' : 'Aucun programme'} action={<Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>Nouveau programme</Button>}>
            Un programme réunit des projets qui servent un même but.
          </EmptyState>
        ) : (
          <>
            <PageActions>
              <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
                Nouveau programme
              </Button>
            </PageActions>
            <p className="muted">Projets clôturés et archivés compris.</p>
            <ul className="program-cards">
              {active.map((p) => (
                <ProgramCard key={p.id} program={p} rows={rows} goals={live} today={today} onOpen={() => setOpenId(p.id)} />
              ))}
            </ul>
          </>
        )}
      </section>
      <section aria-label="Objectifs">
        <header className="program-part">
          <h3>Objectifs</h3>
          <Button onClick={() => setForm({ programId: null })}>Nouvel objectif</Button>
        </header>
        {live.length === 0 ? <p className="muted">Aucun objectif. Un objectif dit le résultat attendu, et pour quand.</p> : <GoalList goals={live} today={today} programName={(g) => nameOf.get(g.programId ?? '') ?? ''} onOpen={(g) => setGoalId(g.id)} />}
      </section>
      <OtherActions label="Classer les projets" testId="programmes-classement">
        <datalist id="prog-directions">
          {programs.data.directions.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
        <ClassifyTable rows={rows} programs={list} run={classify} />
      </OtherActions>
      <OtherActions label="Totaux par direction" testId="programmes-directions">
        <DirectionTotals rows={rows} />
      </OtherActions>
      {aside.length + goalsAside.length > 0 && (
        <OtherActions label={`Mis de côté (${aside.length + goalsAside.length})`} testId="programmes-de-cote">
          <ul className="demand-program-list">
            {aside.map((p) => (
              <li key={p.id} data-programme={p.name}>
                <button type="button" className="link-button" onClick={() => setOpenId(p.id)}>
                  {p.name}
                </button>{' '}
                <span className="muted">programme</span>{' '}
                <Button size="sm" disabled={busy} onClick={() => void run(() => call('portfolio.archiveProgram', { id: p.id, archived: false }))} aria-label={`Remettre ${p.name}`}>
                  Remettre
                </Button>
              </li>
            ))}
            {goalsAside.map((g) => (
              <li key={g.id} data-objectif={g.title}>
                <button type="button" className="link-button" onClick={() => setGoalId(g.id)}>
                  {g.title}
                </button>{' '}
                <span className="muted">objectif</span>
              </li>
            ))}
          </ul>
        </OtherActions>
      )}
      {dialogs}
    </div>
  );
}
