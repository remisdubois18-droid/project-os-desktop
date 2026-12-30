/** Fiche d'un programme (D-578) : où il en est, ses objectifs, ses projets sur un même calendrier, son enveloppe. */
import { useState } from 'react';
import type { PortfolioProjectRow, PortfolioRoadmap } from '../../../../core/contracts/api/portfolio';
import type { PortfolioProgram } from '../../../../core/contracts/api/portfolio-demand';
import type { PortfolioGoal } from '../../../../core/contracts/api/portfolio-goals';
import { dayNumber, formatDateFr } from '../../../../core/domain/dates';
import { gainSentence, gainText, programFigures } from '../../../../core/portfolio/goals';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Sign } from '../../../components/icons';
import { OtherActions } from '../../../components/OtherActions';
import { ScreenExportButton } from '../../../components/print/ScreenExportDialog';
import { ProgressBar } from '../../../components/progress-bar';
import { plural } from '../../../components/text';
import { PageExport } from '../../../components/page-actions';
import { Button, ErrorBanner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { STATUS_WORD } from '../../projects/project-trash-model';
import { useOpenProject } from '../shared';
import { GoalList } from './GoalList';
import { ProgramFormDialog } from './ProgramForm';
import { money, periodText, timeline } from './program-text';
import { lateBy } from '../../../../core/domain/late-days';
import { useLateCount } from '../../../components/late-days';

export function ProgramSheet({ program: p, rows, goals, today, onBack, onGoal, onNewGoal }: { program: PortfolioProgram; rows: readonly PortfolioProjectRow[]; goals: readonly PortfolioGoal[]; today: string; onBack: () => void; onGoal: (g: PortfolioGoal) => void; onNewGoal: () => void }) {
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState('');
  const { run, error, busy } = useRunner({ once: true });
  const f = programFigures(p, rows, goals, today);
  const countLate = useLateCount();
  const mine = rows.filter((r) => r.program?.id === p.id).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
  const free = rows.filter((r) => r.program === null && r.status === 'active');
  const chosen = free.find((r) => r.projectId === picked);
  const own = goals.filter((g) => g.programId === p.id && g.archivedAt === null);
  const archived = p.archivedAt !== null;
  const people = [p.sponsor && `Commanditaire : ${p.sponsor}`, p.owner && `Responsable : ${p.owner}`, periodText(p)].filter(Boolean);
  // Le prévu d'abord : c'est lui qui dit si l'enveloppe tiendra.
  const main = f.planned ?? f.committed ?? f.actual;
  const classify = (r: PortfolioProjectRow, programId: string | null) => run(() => call('portfolio.classifyProject', { projectId: r.projectId, programId, direction: r.direction }));
  return (
    <div className="portfolio-panel program-sheet" data-programme={p.name}>
      <div className="program-top">
        <Button size="sm" variant="ghost" onClick={onBack}>
          ← Tous les programmes
        </Button>
        <span className="report-end">
          <PageExport>
            <ScreenExportButton
              testId="programme"
              title="Exporter le programme"
              intro={`La fiche du programme « ${p.name} » : chiffres, objectifs et projets.`}
              fileStem={`Programme ${p.name} ${today}`}
              onExport={(format, target) => call('documents.exportSheet', { sheet: { kind: 'program', id: p.id }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed })}
            />
          </PageExport>
          {!archived && (
            <Button size="sm" onClick={() => setEditing(true)}>
              Modifier
            </Button>
          )}
        </span>
      </div>
      <h3 className="program-name">{p.name}</h3>
      {archived && <p className="muted">Ce programme est mis de côté.</p>}
      {p.description && <p className="program-goal">{p.description}</p>}
      {people.length > 0 && <p className="muted">{people.join(' · ')}</p>}
      <ErrorBanner error={error} />

      <dl className="program-figures">
        <div>
          <dt>Avancement</dt>
          <dd>{f.totals.ratio === null ? '—' : `${Math.round(f.totals.ratio * 100)} %`}</dd>
          <ProgressBar done={f.totals.done} counted={f.totals.counted} />
        </div>
        <div data-alerte={f.totals.blocked ? 'blocked' : undefined}>
          <dt>Éléments bloqués</dt>
          <dd>
            {f.totals.blocked > 0 && <Sign kind="blocked" />}
            {f.totals.blocked}
          </dd>
        </div>
        <div data-alerte={f.totals.overdue ? 'late' : undefined}>
          <dt>Éléments en retard</dt>
          <dd>{f.totals.overdue}</dd>
        </div>
        <div data-alerte={f.lateDays ? 'late' : undefined}>
          <dt>Fin prévue</dt>
          <dd>{p.endsOn ? formatDateFr(p.endsOn) : '—'}</dd>
          {f.lateDays > 0 && <small>{lateBy('Dépassée', countLate(p.endsOn!, today, p.owner))}</small>}
        </div>
        <div data-alerte={f.over ? 'blocked' : undefined} className="is-wide">
          <dt>Budget</dt>
          <dd>{p.envelope === null ? money(main, f.currency) : `${money(main, f.currency)} sur ${money(p.envelope, p.currency)}`}</dd>
          {p.envelope !== null && <ProgressBar done={main ?? 0} counted={p.envelope} />}
          <small>
            {f.over ? `Enveloppe dépassée de ${money(f.over, f.overCurrency)}. ` : ''}
            {`Prévu ${money(f.planned, f.currency)}, commandé ${money(f.committed, f.currency)}, payé ${money(f.actual, f.currency)}.`}
          </small>
          {f.notes.map((n) => (
            <small key={n}>{n}</small>
          ))}
        </div>
        {f.gain && (
          <div>
            <dt>Gain des objectifs</dt>
            <dd>{f.gain.obtained === null ? '—' : gainText(f.gain.obtained, p.currency)}</dd>
            <small>{gainSentence(f.gain, p.currency)}</small>
          </div>
        )}
      </dl>

      <section aria-label="Objectifs du programme">
        <header className="program-part">
          <h3>Objectifs</h3>
          {!archived && (
            <Button variant="primary" onClick={onNewGoal}>
              Nouvel objectif
            </Button>
          )}
        </header>
        {own.length === 0 ? <p className="muted">Aucun objectif. Écrivez ce que le programme doit changer, avec une valeur à atteindre.</p> : <GoalList goals={own} today={today} onOpen={onGoal} />}
      </section>

      <section aria-label="Projets du programme">
        <header className="program-part">
          <h3>Projets</h3>
          {!archived && free.length > 0 && (
            <span className="program-attach">
              <select aria-label="Projet à rattacher" value={chosen?.projectId ?? ''} disabled={busy} onChange={(e) => setPicked(e.target.value)}>
                <option value="">Choisir un projet…</option>
                {free.map((r) => (
                  <option key={r.projectId} value={r.projectId}>
                    {r.name}
                  </option>
                ))}
              </select>
              <Button disabled={busy || !chosen} onClick={() => chosen && void classify(chosen, p.id)}>
                Rattacher
              </Button>
            </span>
          )}
        </header>
        {mine.length === 0 ? <p className="muted">Aucun projet rattaché.</p> : <ProjectTimeline program={p} rows={mine} today={today} busy={busy} onRemove={archived ? undefined : (r) => void classify(r, null)} />}
      </section>

      <OtherActions what={archived ? 'Remettre' : 'Mettre de côté'} testId="programme-gestes">
        <Button size="sm" disabled={busy} onClick={() => void run(() => call('portfolio.archiveProgram', { id: p.id, archived: !archived }))}>
          {archived ? 'Remettre ce programme' : 'Mettre ce programme de côté'}
        </Button>
      </OtherActions>
      {editing && <ProgramFormDialog program={p} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
    </div>
  );
}

function ProjectTimeline({ program: p, rows, today, busy, onRemove }: { program: PortfolioProgram; rows: readonly PortfolioProjectRow[]; today: string; busy: boolean; onRemove: ((r: PortfolioProjectRow) => void) | undefined }) {
  const open = useOpenProject();
  const roadmap = useQuery<PortfolioRoadmap>(() => call('portfolio.roadmap', { today, includeClosed: true }), [today]);
  const span = new Map((roadmap.data?.rows ?? []).map((r) => [r.projectId, r.span]));
  const own = p.startsOn && p.endsOn ? { start: p.startsOn, end: p.endsOn } : null;
  const line = timeline([own, ...rows.map((r) => span.get(r.projectId) ?? null)], today, dayNumber);
  const track = (bar: (typeof line.bars)[number], share: number | null) => (
    <span className="program-track" aria-hidden="true">
      {bar && (
        <i style={{ left: `${bar.left}%`, width: `${bar.width}%` }}>
          {share !== null && <b style={{ width: `${share * 100}%` }} />}
        </i>
      )}
      <em style={{ left: `${line.today}%` }} />
    </span>
  );
  const dates = (s: { start: string; end: string } | null | undefined) => (s ? `${formatDateFr(s.start)} – ${formatDateFr(s.end)}` : 'Aucune date');
  return (
    <>
      <ErrorBanner error={roadmap.error} />
      <div className="table-wrap">
        <table className="table program-projects" aria-label="Projets du programme">
          <thead>
            <tr>
              <th scope="col">Projet</th>
              <th scope="col">Situation</th>
              <th scope="col">Avancement</th>
              <th scope="col">Calendrier (le trait marque aujourd’hui)</th>
              {onRemove && (
                <th scope="col">
                  <span className="sr-only">Geste</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {own && (
              <tr className="program-own">
                <th scope="row">Programme entier</th>
                <td>—</td>
                <td>—</td>
                <td>
                  {track(line.bars[0]!, null)}
                  <small>{dates(own)}</small>
                </td>
                {onRemove && <td />}
              </tr>
            )}
            {rows.map((r, i) => {
              const blocked = r.blocked.applicable ? r.blocked.value.length : 0;
              const late = r.overdue.applicable ? r.overdue.value.length : 0;
              const done = r.progress.applicable && r.progress.value.counted > 0 ? r.progress.value.done / r.progress.value.counted : null;
              return (
                <tr key={r.projectId} data-projet={r.name}>
                  <th scope="row">
                    <button type="button" className="link-button" onClick={() => open(r.projectId, 'cockpit')}>
                      {r.name}
                    </button>
                    {r.phase.applicable && <span className="demand-from">{r.phase.value.label}</span>}
                  </th>
                  <td>
                    {r.status !== 'active' ? (
                      <span className="muted">{STATUS_WORD[r.status]}</span>
                    ) : blocked || late ? (
                      <span className="program-signals">
                        {blocked > 0 && (
                          <span className="report-blocked">
                            <Sign kind="blocked" /> {plural(blocked, 'bloqué', 'bloqués')}
                          </span>
                        )}
                        {late > 0 && <span className="report-late">{`${late} en retard`}</span>}
                      </span>
                    ) : (
                      <span className="muted">Rien à signaler</span>
                    )}
                  </td>
                  <td>{done === null ? '—' : `${Math.round(done * 100)} %`}</td>
                  <td>
                    {track(line.bars[i + 1] ?? null, done)}
                    <small>{roadmap.data ? dates(span.get(r.projectId)) : ' '}</small>
                  </td>
                  {onRemove && (
                    <td className="portfolio-num">
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => onRemove(r)} aria-label={`Détacher ${r.name}`}>
                        Détacher
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
