/**
 * Rubrique « Mes jours de travail » : la personne écrit ses jours et ceux de toute autre personne (rythme daté, jours non travaillés,
 * jours travaillés exceptionnels, demi-journées, aucun motif), par le crochet unique `api/workcal.ts`.
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toApiError, type ApiError } from '../../api/client';
import type { WorkcalInTeam, WorkcalPerson } from '../../../core/contracts/api/workcal';
import { sameName } from '../../../core/domain/workcal-resolve';
import { savePersonDays, useWorkcal, useWorkdaysInTeam, type WorkcalView } from '../../api/workcal';
import { useLostDays } from './LostDays';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, formatDateTime, Spinner } from '../../components/ui';
import { PersonDaysEditor } from './PersonDaysEditor';
import {
  MY_DAYS_LEAD,
  MY_DAYS_TITLE,
  NOTHING_TO_SAVE,
  ACCOUNT_NAME_PROBLEM,
  ALREADY_THERE_PROBLEM,
  BEFORE_ACCOUNT_NOTE,
  JOINED_NOTE,
  ONLY_RECORDED_NOTE,
  OTHER_NAME_LABEL,
  OTHER_PERSON,
  PICK_LABEL,
  SAVED_MESSAGE,
  WITHDRAWN_NOTE,
  WITHDRAWN_TITLE,
  draftDirty,
  draftOf,
  draftProblem,
  emptyDraft,
  otherNamesNote,
  othersDaysNote,
  paramsOfDraft,
  rebaseDraft,
  spanText,
  withdrawnText,
  type PersonDraft,
} from './people-workdays-messages';
import { OTHER_VALUE, daysUnderOtherNames, sharesNameWithIdLine, personOf, targetKey, targetOptions, targetValue, withdrawnOf, type Target } from './people-targets';

export interface MyWorkDaysViewProps {
  view: WorkcalView;
  /** Valeur du sélecteur (`targetValue`) ou `OTHER_VALUE`. */
  picked: string;
  otherName: string;
  draft: PersonDraft;
  busy: boolean;
  error: { message: string } | ApiError | null;
  problem: string | null;
  saved: boolean;
  /** Un collègue vient de changer ces jours pendant la saisie. */
  joined?: boolean;
  /** Qui a changé ces jours en dernier, et qui peut noter ceux des autres ; absent : pas d'équipe, ou pas encore lu. */
  inTeam?: WorkcalInTeam | undefined;
  onPick(value: string): void;
  onOtherName(name: string): void;
  onDraft(next: PersonDraft): void;
  onSave(): void;
  /** Sous le bouton : ce que l'enregistrement change aux tâches (D-1240). */
  afterSave?: ReactNode;
  onRestore(w: { kind: string; from: string; to: string; part: 'day' | 'am' | 'pm' }): void;
}

/** Affichage seul (essayé en markup statique) : aucun appel, aucune lecture d'horloge. */
export function MyWorkDaysView(p: MyWorkDaysViewProps) {
  const { view } = p;
  const self = view.state.self;
  const options = targetOptions(self, view.state.people);
  const other = p.picked === OTHER_VALUE;
  const target: Target | null = other ? (p.otherName.trim() ? { account: null, name: p.otherName.trim() } : null) : (options.find((o) => o.value === p.picked)?.target ?? null);
  const person = target ? personOf(view.state.people, target) : null;
  const withdrawn = target ? withdrawnOf(view.state.withdrawn, target) : [];
  // Dans une équipe, chacun note ses jours, et un administrateur ceux des autres (D-136, D-1482).
  const theirs = p.inTeam?.mayWriteOthers === false && p.picked !== options[0]?.value;
  const writable = target !== null && !theirs;
  const last = person && p.inTeam?.last.find((x) => sameName(x.name, person.name) && !sameName(x.by, person.name));
  const elsewhere = daysUnderOtherNames(self, view.state.people, target);
  return (
    <div className="page workdays-page" data-testid="workdays-page">
      <h1 tabIndex={-1}>{MY_DAYS_TITLE}</h1>
      {/* Audit de simplicité (S3) : une phrase sous le titre, le détail replié. */}
      <MoreHelp lead={MY_DAYS_LEAD} label="Ce que ces jours changent">
        <p className="workdays-note" data-testid="workdays-only-recorded">
          {ONLY_RECORDED_NOTE}
        </p>
      </MoreHelp>
      <div className="workdays-pick" data-testid="workdays-pick">
        <label>
          <span>{PICK_LABEL}</span>{' '}
          <select aria-label={PICK_LABEL} value={p.picked} onChange={(e) => p.onPick(e.target.value)}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            <option value={OTHER_VALUE}>{OTHER_PERSON}</option>
          </select>
        </label>
        {other && (
          <label>
            <span>{OTHER_NAME_LABEL}</span> <input type="text" aria-label={OTHER_NAME_LABEL} value={p.otherName} maxLength={500} onChange={(e) => p.onOtherName(e.target.value)} />
          </label>
        )}
      </div>
      {target !== null && sharesNameWithIdLine(target, view.state.people) && <p className="muted" data-testid="workdays-before-account">{BEFORE_ACCOUNT_NOTE}</p>}
      {elsewhere.length > 0 && (
        <p className="muted" data-testid="workdays-other-names">
          {otherNamesNote(elsewhere)}
        </p>
      )}
      {theirs && (
        <p className="muted" data-testid="workdays-theirs">
          {othersDaysNote(p.inTeam?.admins ?? [])}
        </p>
      )}
      <PersonDaysEditor draft={p.draft} disabled={p.busy || !writable} onChange={p.onDraft} />
      {last && (
        <p className="muted small" data-testid="workdays-last">
          Dernier changement par {last.by}, le {formatDateTime(last.at)}.
        </p>
      )}
      {p.joined && (
        <p role="status" className="muted" data-testid="workdays-joined">
          {JOINED_NOTE}
        </p>
      )}
      <ErrorBanner error={p.error} />
      {p.problem !== null && (
        <p role="alert" className="workdays-problem" data-testid="workdays-problem">
          {p.problem}
        </p>
      )}
      <div className="workdays-actions">
        <Button data-shortcut="save" variant="primary" disabled={p.busy || !writable} onClick={p.onSave}>
          Enregistrer les jours
        </Button>
        {p.saved && (
          <span role="status" data-testid="workdays-saved">
            {SAVED_MESSAGE}
          </span>
        )}
      </div>
      {p.afterSave}
      {/* Rien de vide affiché (S4, D-450) : la liste des jours retirés n'apparaît que s'il y en a. */}
      {withdrawn.length > 0 && (
        <section className="workdays-block" aria-labelledby="workdays-withdrawn-h" data-testid="workdays-withdrawn">
          <h2 id="workdays-withdrawn-h">{WITHDRAWN_TITLE}</h2>
          <MoreHelp>
            <p>{WITHDRAWN_NOTE}</p>
          </MoreHelp>
          <ul className="workdays-rows">
            {withdrawn.map((w, i) => (
              <li key={`${w.kind}-${w.from}-${w.to}-${w.part}-${i}`} className="workdays-row">
                <span>
                  {withdrawnText(w)} — retiré{w.removedBy ? ` par ${w.removedBy}` : ''}
                </span>
                {w.kind !== 'rhythm' && (
                  <Button size="sm" disabled={p.busy} aria-label={`Rétablir : ${spanText(w)}`} onClick={() => p.onRestore(w)}>
                    Rétablir
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {person === null && target !== null && <span hidden data-testid="workdays-new-person" />}
    </div>
  );
}

export function MyWorkDaysPage() {
  const q = useWorkcal();
  const [picked, setPicked] = useState<string | null>(null);
  const [otherName, setOtherName] = useState('');
  const [draft, setDraft] = useState<PersonDraft>(emptyDraft());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const lost = useLostDays();
  /** Ce que le brouillon avait lu : la personne visée, et ses jours. */
  const base = useRef<{ key: string | null; person: WorkcalPerson | null }>({ key: null, person: null });
  const [joined, setJoined] = useState(false);
  const inTeam = useWorkdaysInTeam();
  const view = q.data;

  const options = useMemo(() => (view ? targetOptions(view.state.self, view.state.people) : []), [view]);
  const current = picked ?? options[0]?.value ?? null;
  // Une personne qui vient d'être enregistrée (« une autre personne ») n'est dans la liste qu'après la relecture : sa clé suffit à la retrouver.
  const justSaved: Target | null = current?.startsWith('n:') ? { account: null, name: current.slice(2) } : null;
  const target: Target | null = view && current === OTHER_VALUE ? (otherName.trim() ? { account: null, name: otherName.trim() } : null) : (options.find((o) => o.value === current)?.target ?? justSaved);
  const other = current === OTHER_VALUE;
  // « Une autre personne » : le brouillon part vide et garde sa clé pendant la frappe du nom (rien n'est effacé à chaque lettre).
  const person = view && target && !other ? personOf(view.state.people, target) : null;
  const key = targetKey(current ?? '', target);
  const dataStamp = view ? JSON.stringify(person) : '';
  // Garde de sortie (UI-02) : un brouillon modifié n'est jamais perdu sans avertissement (changer de personne, quitter la rubrique).
  const dirty = view ? draftDirty(draft, person) : false;
  useDirtyGuard(dirty, undefined, 'refuse');

  // Le brouillon repart de l'état lu quand la personne change ; quand l'état change sous elle, ce qu'elle était en train de noter est gardé (D-1480).
  useEffect(() => {
    if (!view) return;
    const was = base.current;
    base.current = { key, person };
    setJoined(was.key === key && draftDirty(draft, was.person));
    setDraft(was.key === key ? rebaseDraft(draft, was.person, person) : draftOf(person));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, dataStamp]);

  if (q.loading && !view) return <Spinner />;
  if (!view) return <ErrorBanner error={q.error} />;

  const save = async () => {
    if (!target) return;
    if (other && personOf(view.state.people, target)) {
      setProblem(ALREADY_THERE_PROBLEM);
      setSaved(false);
      return;
    }
    // Jamais une seconde ligne « par nom », masquée ensuite par la ligne à identifiant du même nom.
    if (other && sharesNameWithIdLine(target, view.state.people)) {
      setProblem(ACCOUNT_NAME_PROBLEM);
      setSaved(false);
      return;
    }
    const bad = !other && person === null && !dirty ? NOTHING_TO_SAVE : draftProblem(draft);
    setProblem(bad);
    setSaved(false);
    if (bad) return;
    setBusy(true);
    setError(null);
    try {
      const after = await savePersonDays({ account: target.account, name: target.account === null ? target.name : null, ...paramsOfDraft(draft), seen: paramsOfDraft(draftOf(base.current.person)) });
      setSaved(true);
      setJoined(false);
      // Le brouillon repart de l'état enregistré, même quand le serveur n'a rien changé (aucune fausse alerte de la garde de sortie).
      if (!other) {
        base.current = { key, person: personOf(after.people, target) };
        setDraft(draftOf(base.current.person));
      }
      // La personne qui vient d'être créée devient la personne choisie : l'écran repart d'un état propre, sans brouillon en attente.
      if (other) {
        setPicked(targetValue(target));
        setOtherName('');
      }
      q.reload();
      void lost.check(view.state, after);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <MyWorkDaysView
      view={view}
      picked={current ?? ''}
      otherName={otherName}
      draft={draft}
      busy={busy}
      error={error}
      problem={problem}
      saved={saved}
      joined={joined}
      inTeam={inTeam}
      onPick={(v) => {
        const apply = () => {
          setPicked(v);
          setJoined(false);
          setSaved(false);
          setError(null);
          setProblem(null);
        };
        if (v !== current && dirty) afterLeaveGuards(apply);
        else apply();
      }}
      onOtherName={(n) => {
        setOtherName(n);
        setSaved(false);
      }}
      onDraft={(d) => {
        setDraft(d);
        setSaved(false);
      }}
      onSave={() => void save()}
      afterSave={lost.node}
      onRestore={(w) => {
        const span = { from: w.from, to: w.to, part: w.part };
        setDraft((d) => (w.kind === 'off' ? { ...d, off: [...d.off, span] } : { ...d, worked: [...d.worked, span] }));
        setSaved(false);
      }}
    />
  );
}
