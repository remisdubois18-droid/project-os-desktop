/**
 * Partie « Jours de travail de l'équipe » de la rubrique des jours de travail (CAL-d ; D-136 Q1, Q3, Q7, Q8, D-158) : jours de la semaine, fermetures,
 * fériés gardés ou retirés. Lus et changés par le crochet unique `api/workcal.ts` ;
 * l'écriture part par `call`. Les règles d'échéance du tableau, les rappels, les messages, les boutons d'échéance, les répétitions « tous les N jours de travail », la charge,
 * le planning, les écarts des références et l'échéance des prêts comptent ces jours de travail ; restent en jours du calendrier les répétitions « tous les N jours, semaines ou
 * mois » (dont celles réglées avant la mise à jour, tant qu'on ne change pas leur façon de compter), phrase affichée : `TEAM_PHRASE` (CAL-l ; la transition est close).
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorkcalTeam } from '../../../core/contracts/api/workcal';
import { toApiError, type ApiError } from '../../api/client';
import { saveTeamDays, useWorkcal, type WorkcalView } from '../../api/workcal';
import { useLostDays } from './LostDays';
import { useDirtyGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { toIsoDate } from '../../../core/domain/dates';
import { frenchHolidays } from '../../../core/domain/public-holidays';
import { formatDate } from '../../components/dates';
import { JOINED_NOTE, PART_LABELS, WEEKDAY_LABELS } from './people-workdays-messages';
import {
  RHYTHM_FROM_LABEL,
  RHYTHM_HINT,
  RHYTHM_NONE,
  RHYTHM_PAST_ID,
  RHYTHM_REMOVE,
  RHYTHM_REMOVED,
  RHYTHM_REMOVED_NOTE,
  RHYTHM_RESTORE,
  RHYTHM_SECTION_ID,
  RHYTHM_TITLE,
  pastNote,
  rebaseTeamDraft,
  removeRhythm,
  removedRhythms,
  removedStartedNote,
  restoreRhythm,
  rhythmEdited,
  rhythmLines,
  rhythmProblem,
  rhythmText,
  withFrom,
} from './team-rhythm-messages';
import {
  TEAM_ADD_CLOSED,
  TEAM_ALSACE_LABEL,
  TEAM_CLOSED_HINT,
  TEAM_CLOSED_TITLE,
  TEAM_COMPLEX_NOTE,
  TEAM_COPY_NOTE,
  TEAM_DEFAULT_NOTE,
  TEAM_HOLIDAYS_HINT,
  TEAM_HOLIDAYS_TITLE,
  TEAM_NONE,
  TEAM_PHRASE,
  TEAM_SAVED,
  TEAM_SAVE_LABEL,
  TEAM_SECTION_ID,
  TEAM_TITLE,
  TEAM_WEEK_HINT,
  TEAM_WEEK_TITLE,
  TEAM_YEAR_LABEL,
  draftOfTeam,
  emptyClosed,
  holidayKept,
  paramsOfTeamDraft,
  seenOfTeam,
  teamDirty,
  teamProblem,
  toggleHoliday,
  type TeamDraft,
} from './workdays-messages';

export interface WorkDaysViewProps {
  view: WorkcalView;
  draft: TeamDraft;
  year: number;
  /** Jour local du poste (CAL-k) : sert à dire qu'une date choisie est déjà passée ; jamais envoyé par ce seul champ. */
  today?: string;
  busy: boolean;
  error: { message: string } | ApiError | null;
  problem: string | null;
  saved: boolean;
  /** Quelqu'un d'autre vient de changer ces jours pendant la saisie. */
  joined?: boolean;
  onDraft(next: TeamDraft): void;
  onYear(year: number): void;
  onSave(): void;
  /** Sous le bouton : ce que l'enregistrement change aux tâches (D-1240). */
  afterSave?: ReactNode;
}

/** Affichage seul (essayé en markup statique) : aucun appel, aucune lecture d'horloge. */
export function WorkDaysView(p: WorkDaysViewProps) {
  const { view, draft } = p;
  const team = view.state.team;
  const off = p.busy;
  const holidays = frenchHolidays(p.year, { alsaceMoselle: draft.alsaceMoselle });
  const years = [p.year - 1, p.year, p.year + 1, p.year + 2].filter((y, i, all) => all.indexOf(y) === i);
  return (
    <section className="workdays-page workdays-team" aria-labelledby="workdays-team-h" data-testid={TEAM_SECTION_ID}>
      <h2 id="workdays-team-h" tabIndex={-1}>
        {TEAM_TITLE}
      </h2>
      <MoreHelp lead="Les jours travaillés de toute l’équipe, sauf pour qui a ses propres jours." label="Ce que ces jours changent">
        <p className="workdays-note" data-testid="workdays-team-phrase">
          {TEAM_PHRASE}
        </p>
      </MoreHelp>
      {team.source === 'default' && (
        <p className="muted" data-testid="workdays-team-default">
          {TEAM_DEFAULT_NOTE}
        </p>
      )}
      <MoreHelp about="jours de l’équipe">
        <p>{TEAM_COPY_NOTE}</p>
      </MoreHelp>

      <section className="workdays-block" aria-labelledby="workdays-team-week-h" data-testid="workdays-team-week">
        <h3 id="workdays-team-week-h" aria-level={2}>{TEAM_WEEK_TITLE}</h3>
        <MoreHelp about={TEAM_WEEK_TITLE}>
          <p>{TEAM_WEEK_HINT}</p>
        </MoreHelp>
        {draft.weekdays === null && <p className="muted">{TEAM_COMPLEX_NOTE}</p>}
        <div className="workdays-week" role="group" aria-label={TEAM_WEEK_TITLE}>
          {WEEKDAY_LABELS.map((day, i) => (
            <label key={day} className="workdays-weekday">
              <span>{day}</span>
              <input
                type="checkbox"
                aria-label={`Jour travaillé de l’équipe : ${day.toLowerCase()}`}
                checked={draft.weekdays === null ? weekdayShown(draft, i) : draft.weekdays[i]!}
                disabled={off || draft.weekdays === null}
                onChange={(e) => p.onDraft({ ...draft, weekdays: draft.weekdays!.map((on, j) => (j === i ? e.target.checked : on)) })}
              />
            </label>
          ))}
        </div>
      </section>

      <TeamRhythms view={view} draft={draft} today={p.today ?? ''} disabled={off} onDraft={p.onDraft} />

      <section className="workdays-block" aria-labelledby="workdays-team-closed-h" data-testid="workdays-team-closed">
        <h3 id="workdays-team-closed-h" aria-level={2}>{TEAM_CLOSED_TITLE}</h3>
        <MoreHelp about={TEAM_CLOSED_TITLE}>
          <p>{TEAM_CLOSED_HINT}</p>
        </MoreHelp>
        {draft.closed.length === 0 && <p className="muted">{TEAM_NONE}</p>}
        <ul className="workdays-rows">
          {draft.closed.map((s, i) => (
            <li key={i} className="workdays-row">
              <label>
                <span>Du</span>{' '}
                <input type="date" aria-label={`Fermeture de l’équipe : début ${i + 1}`} value={s.from} disabled={off} onChange={(e) => p.onDraft({ ...draft, closed: replace(draft.closed, i, { ...s, from: e.target.value }) })} />
              </label>
              <label>
                <span>au</span>{' '}
                <input type="date" aria-label={`Fermeture de l’équipe : fin ${i + 1}`} value={s.to} disabled={off} onChange={(e) => p.onDraft({ ...draft, closed: replace(draft.closed, i, { ...s, to: e.target.value }) })} />
              </label>
              <label>
                <span className="sr-only">Partie de la journée</span>
                <select aria-label={`Fermeture de l’équipe : partie ${i + 1}`} value={s.part} disabled={off} onChange={(e) => p.onDraft({ ...draft, closed: replace(draft.closed, i, { ...s, part: e.target.value as typeof s.part }) })}>
                  {(Object.keys(PART_LABELS) as (keyof typeof PART_LABELS)[]).map((k) => (
                    <option key={k} value={k}>
                      {PART_LABELS[k]}
                    </option>
                  ))}
                </select>
              </label>
              <Button size="sm" disabled={off} aria-label={`Fermeture de l’équipe : retirer la ligne ${i + 1}`} onClick={() => p.onDraft({ ...draft, closed: draft.closed.filter((_, j) => j !== i) })}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
        <Button size="sm" disabled={off} onClick={() => p.onDraft({ ...draft, closed: [...draft.closed, emptyClosed()] })}>
          {TEAM_ADD_CLOSED}
        </Button>
      </section>

      <section className="workdays-block" aria-labelledby="workdays-team-holidays-h" data-testid="workdays-team-holidays">
        <h3 id="workdays-team-holidays-h" aria-level={2}>{TEAM_HOLIDAYS_TITLE}</h3>
        <MoreHelp lead="Les fériés légaux de métropole sont comptés comme non travaillés." about={TEAM_HOLIDAYS_TITLE}>
          <p>{TEAM_HOLIDAYS_HINT}</p>
        </MoreHelp>
        <div className="workdays-pick">
          <label>
            <span>{TEAM_YEAR_LABEL}</span>{' '}
            <select aria-label={TEAM_YEAR_LABEL} value={p.year} onChange={(e) => p.onYear(Number(e.target.value))}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" aria-label="Alsace-Moselle" checked={draft.alsaceMoselle} disabled={off} onChange={(e) => p.onDraft({ ...draft, alsaceMoselle: e.target.checked })} /> <span>{TEAM_ALSACE_LABEL}</span>
          </label>
        </div>
        <ul className="workdays-rows">
          {holidays.map((h) => (
            <li key={h.key} className="workdays-row">
              <label>
                <input
                  type="checkbox"
                  aria-label={`Férié gardé : ${h.label} ${p.year}`}
                  checked={holidayKept(draft, p.year, h.key)}
                  disabled={off}
                  onChange={(e) => p.onDraft(toggleHoliday(draft, p.year, h.key, e.target.checked))}
                />{' '}
                <span>
                  {h.label} — {formatDate(h.date)}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      {p.joined && (
        <p role="status" className="muted" data-testid="workdays-team-joined">
          {JOINED_NOTE}
        </p>
      )}
      <ErrorBanner error={p.error} />
      {p.problem !== null && (
        <p role="alert" className="workdays-problem" data-testid="workdays-team-problem">
          {p.problem}
        </p>
      )}
      <div className="workdays-actions">
        {/* S2 (audit de simplicité) : la page « Mes jours de travail » montre aussi les jours de l'équipe ; son bouton bleu est « Enregistrer les jours ». */}
        <Button disabled={p.busy} onClick={p.onSave}>
          {TEAM_SAVE_LABEL}
        </Button>
        {p.saved && (
          <span role="status" data-testid="workdays-team-saved">
            {TEAM_SAVED}
          </span>
        )}
      </div>
      {p.afterSave}
    </section>
  );
}

/** Rythme dans le temps (CAL-k) : « à partir du », rythmes datés (retirer, rétablir), rythme de base « avant le … ». */
function TeamRhythms({ view, draft, today, disabled, onDraft }: { view: WorkcalView; draft: TeamDraft; today: string; disabled: boolean; onDraft(next: TeamDraft): void }) {
  const team = view.state.team;
  const lines = rhythmLines(team, draft);
  const removed = removedRhythms(team, view.state.withdrawn, draft);
  const past = rhythmEdited(draft) ? pastNote(draft.from, today) : null;
  const startedRemoved = removedStartedNote(draft, today);
  return (
    <section className="workdays-block" aria-labelledby="workdays-team-dated-h" data-testid={RHYTHM_SECTION_ID}>
      <h3 id="workdays-team-dated-h" aria-level={2}>{RHYTHM_TITLE}</h3>
      <MoreHelp about={RHYTHM_TITLE}>
        <p>{RHYTHM_HINT}</p>
      </MoreHelp>
      <label>
        <span>À partir du</span>{' '}
        <input type="date" aria-label={RHYTHM_FROM_LABEL} value={draft.from} disabled={disabled} onChange={(e) => onDraft(withFrom(draft, e.target.value))} />
      </label>
      {past !== null && (
        <p role="status" className="muted" data-testid={RHYTHM_PAST_ID}>
          {past}
        </p>
      )}
      {lines.length === 0 && <p className="muted">{RHYTHM_NONE}</p>}
      <ul className="workdays-rows">
        {lines.map((l) => (
          <li key={`${l.kind}-${l.from ?? ''}`} className="workdays-row">
            <span>{l.text}</span>
            {l.kind === 'dated' && l.from !== null && (
              <Button size="sm" disabled={disabled} aria-label={`${RHYTHM_REMOVE} le rythme à partir du ${formatDate(l.from)}`} onClick={() => onDraft(removeRhythm(draft, l.from!))}>
                {RHYTHM_REMOVE}
              </Button>
            )}
          </li>
        ))}
        {removed.map((r) => (
          <li key={`removed-${r.from}`} className="workdays-row">
            <span>
              À partir du {formatDate(r.from)} : {rhythmText(r.rhythm)}
              {RHYTHM_REMOVED}
            </span>
            <Button size="sm" disabled={disabled} aria-label={`${RHYTHM_RESTORE} le rythme à partir du ${formatDate(r.from)}`} onClick={() => onDraft(restoreRhythm(draft, r))}>
              {RHYTHM_RESTORE}
            </Button>
          </li>
        ))}
      </ul>
      {removed.length > 0 && <p className="muted">{RHYTHM_REMOVED_NOTE}</p>}
      {startedRemoved !== null && (
        <p role="status" className="muted" data-testid="workdays-team-removed-started">
          {startedRemoved}
        </p>
      )}
    </section>
  );
}

const replace = <T,>(list: T[], i: number, value: T): T[] => list.map((x, j) => (j === i ? value : x));
/** Rythme particulier : les cases montrent les jours qu'il travaille (lecture seule). */
const weekdayShown = (d: TeamDraft, i: number): boolean => d.rhythm !== null && d.rhythm.weeks.some((w) => w.some((x) => x.day === i + 1));

export function WorkDaysPage() {
  const q = useWorkcal();
  const [draft, setDraft] = useState<TeamDraft | null>(null);
  const [year, setYear] = useState(() => new Date().getFullYear());
  // Jour LOCAL du poste (CAL-k) : proposé d'office comme « à partir du », jamais calculé par le serveur.
  // Relu à chaque affichage (D-174) : un écran resté ouvert après minuit ne garde pas la veille.
  const today = toIsoDate(new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const lost = useLostDays();
  const view = q.data;
  const stamp = view ? JSON.stringify(view.state.team) : '';

  /** Ce que le brouillon avait lu. */
  const base = useRef<WorkcalTeam | null>(null);
  const [joined, setJoined] = useState(false);

  // Le brouillon repart de l'état lu ; changé ailleurs pendant une saisie, il garde ce que la personne était en train de régler (D-1480).
  useEffect(() => {
    if (!view) return;
    const was = base.current;
    const now = view.state.team;
    base.current = now;
    const kept = was !== null && draft !== null && teamDirty(draft, was);
    setJoined(kept);
    setDraft(kept ? rebaseTeamDraft(draft, was, now) : draftOfTeam(now, draft?.from || today));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamp]);
  useDirtyGuard(view && draft ? teamDirty(draft, view.state.team) : false, undefined, 'refuse');

  if (q.loading && !view) return <Spinner />;
  if (!view || !draft) return <ErrorBanner error={q.error} />;

  const save = async () => {
    const bad = teamProblem(draft) ?? rhythmProblem(draft);
    setProblem(bad);
    setSaved(false);
    if (bad) return;
    setBusy(true);
    setError(null);
    try {
      const after = await saveTeamDays({ ...paramsOfTeamDraft(draft), ...(base.current ? { seen: seenOfTeam(base.current) } : {}) });
      base.current = after.team;
      setJoined(false);
      setDraft(draftOfTeam(after.team, draft.from));
      setSaved(true);
      q.reload();
      void lost.check(view.state, after);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <WorkDaysView
      view={view}
      draft={draft}
      year={year}
      today={today}
      busy={busy}
      error={error}
      problem={problem}
      saved={saved}
      joined={joined}
      onDraft={(d) => {
        setDraft(d);
        setSaved(false);
      }}
      onYear={setYear}
      onSave={() => void save()}
      afterSave={lost.node}
    />
  );
}
