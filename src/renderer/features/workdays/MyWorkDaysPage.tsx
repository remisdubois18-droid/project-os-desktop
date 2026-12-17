/**
 * Rubrique « Mes jours de travail » (CAL-c ; D-136 Q2 et Q6, D-150) : la personne écrit ses jours (rythme daté, jours non travaillés, jours
 * travaillés exceptionnels, demi-journées, aucun motif) ; l'Administrateur écrit ceux de tout le monde, avec ou sans compte (« vue de
 * l'administrateur » : le sélecteur de personne). En espace individuel, la seule personne écrit tout. Droit lu par le crochet unique
 * (`api/workcal.ts`), jamais d'appel pour voir ; le serveur applique la règle « chacun écrit les siens ».
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toApiError, type ApiError } from '../../api/client';
import { savePersonDays, useWorkcal, type WorkcalView } from '../../api/workcal';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import { PersonDaysEditor } from './PersonDaysEditor';
import {
  COPY_NOTE,
  MY_DAYS_LEAD,
  MY_DAYS_TITLE,
  NO_ACCOUNT_NOTE,
  ACCOUNT_NAME_PROBLEM,
  ALREADY_THERE_PROBLEM,
  BEFORE_ACCOUNT_NOTE,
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
  paramsOfDraft,
  spanText,
  withdrawnText,
  type PersonDraft,
} from './people-workdays-messages';
import { OTHER_VALUE, namedLikeAnAccount, personOf, targetKey, targetOptions, targetValue, withdrawnOf, type AccountChoice, type Target } from './people-targets';
import { loadAccountChoices } from './people-targets-load';
import { sameName } from '../../../core/domain/workcal-resolve';

export interface MyWorkDaysViewProps {
  view: WorkcalView;
  accounts: AccountChoice[];
  /** Valeur du sélecteur (`targetValue`) ou `OTHER_VALUE`. */
  picked: string;
  otherName: string;
  draft: PersonDraft;
  busy: boolean;
  error: { message: string } | ApiError | null;
  problem: string | null;
  saved: boolean;
  onPick(value: string): void;
  onOtherName(name: string): void;
  onDraft(next: PersonDraft): void;
  onSave(): void;
  onRestore(w: { kind: string; from: string; to: string; part: 'day' | 'am' | 'pm' }): void;
}

/** Affichage seul (essayé en markup statique) : aucun appel, aucune lecture d'horloge. */
export function MyWorkDaysView(p: MyWorkDaysViewProps) {
  const { view } = p;
  const self = view.state.self;
  const options = targetOptions(self, view.state.people, p.accounts);
  const choosing = options.length > 1 || self.admin;
  const other = p.picked === OTHER_VALUE;
  const target: Target | null = other ? (p.otherName.trim() ? { account: null, name: p.otherName.trim() } : null) : (options.find((o) => o.value === p.picked)?.target ?? null);
  const person = target ? personOf(view.state.people, target) : null;
  const withdrawn = target ? withdrawnOf(view.state.withdrawn, target) : [];
  const writable = target !== null;
  return (
    <div className="page workdays-page" data-testid="workdays-page">
      <h1 tabIndex={-1}>{MY_DAYS_TITLE}</h1>
      {/* Audit de simplicité (S3) : une phrase sous le titre, le détail replié. */}
      <MoreHelp lead={MY_DAYS_LEAD} label="Ce que ces jours changent">
        <p className="workdays-note" data-testid="workdays-only-recorded">
          {ONLY_RECORDED_NOTE}
        </p>
        {self.team && (
          <p className="workdays-note" data-testid="workdays-copy-note">
            {COPY_NOTE}
          </p>
        )}
      </MoreHelp>
      {choosing && (
        <div className="workdays-pick" data-testid="workdays-pick">
          <label>
            <span>{PICK_LABEL}</span>{' '}
            <select aria-label={PICK_LABEL} value={p.picked} onChange={(e) => p.onPick(e.target.value)}>
              {options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
              {self.admin && <option value={OTHER_VALUE}>{OTHER_PERSON}</option>}
            </select>
          </label>
          {other && (
            <label>
              <span>{OTHER_NAME_LABEL}</span> <input type="text" aria-label={OTHER_NAME_LABEL} value={p.otherName} maxLength={500} onChange={(e) => p.onOtherName(e.target.value)} />
            </label>
          )}
        </div>
      )}
      {target !== null && target.account === null && self.team && <p className="muted" data-testid="workdays-no-account">{NO_ACCOUNT_NOTE}</p>}
      {target !== null && namedLikeAnAccount(target, view.state.people, p.accounts) && <p className="muted" data-testid="workdays-before-account">{BEFORE_ACCOUNT_NOTE}</p>}
      <PersonDaysEditor draft={p.draft} disabled={p.busy || !writable} onChange={p.onDraft} />
      <ErrorBanner error={p.error} />
      {p.problem !== null && (
        <p role="alert" className="workdays-problem" data-testid="workdays-problem">
          {p.problem}
        </p>
      )}
      <div className="workdays-actions">
        <Button variant="primary" disabled={p.busy || !writable} onClick={p.onSave}>
          Enregistrer les jours
        </Button>
        {p.saved && (
          <span role="status" data-testid="workdays-saved">
            {SAVED_MESSAGE}
          </span>
        )}
      </div>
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
                  {withdrawnText(w)} — retiré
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
  const [accounts, setAccounts] = useState<AccountChoice[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [otherName, setOtherName] = useState('');
  const [draft, setDraft] = useState<PersonDraft>(emptyDraft());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const loadedFor = useRef<string | null>(null);
  const view = q.data;

  // Comptes proposés à l'Administrateur : lus seulement s'il l'est (droit lu par le crochet, sans appel pour voir).
  const isAdminTeam = view?.state.self.admin === true && view.state.self.team;
  useEffect(() => {
    if (!isAdminTeam) return;
    let active = true;
    loadAccountChoices().then(
      (list) => active && setAccounts(list),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [isAdminTeam]);

  const options = useMemo(() => (view ? targetOptions(view.state.self, view.state.people, accounts) : []), [view, accounts]);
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
  useDirtyGuard(dirty);

  // Le brouillon repart de l'état lu quand la personne change ou quand l'état change sous elle (chargement, enregistrement).
  useEffect(() => {
    if (!view) return;
    loadedFor.current = key;
    setDraft(draftOf(person));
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
    // Le nom d'un compte ne crée jamais une seconde ligne « par nom » (masquée ensuite par celle du compte) : la personne
    // s'écrit par son compte (D-156 (a), (b) ; intégration de CAL-c, D-157). Le serveur refuse de même.
    if (other && namedLikeAnAccount(target, view.state.people, accounts)) {
      setProblem(ACCOUNT_NAME_PROBLEM);
      setSaved(false);
      return;
    }
    const bad = draftProblem(draft);
    setProblem(bad);
    setSaved(false);
    if (bad) return;
    setBusy(true);
    setError(null);
    try {
      const after = await savePersonDays(view, { account: target.account, name: target.account === null ? target.name : null, ...paramsOfDraft(draft) });
      setSaved(true);
      // Le brouillon repart de l'état enregistré, même quand le serveur n'a rien changé (aucune fausse alerte de la garde de sortie).
      if (!other) setDraft(draftOf(personOf(after.people, target)));
      // La personne qui vient d'être créée devient la personne choisie : l'écran repart d'un état propre, sans brouillon en attente.
      if (other) {
        setPicked(targetValue(target));
        setOtherName('');
      }
      q.reload();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <MyWorkDaysView
      view={view}
      accounts={accounts}
      picked={current ?? ''}
      otherName={otherName}
      draft={draft}
      busy={busy}
      error={error}
      problem={problem}
      saved={saved}
      onPick={(v) => {
        const apply = () => {
          setPicked(v);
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
      onRestore={(w) => {
        const span = { from: w.from, to: w.to, part: w.part };
        setDraft((d) => (w.kind === 'off' ? { ...d, off: [...d.off, span] } : { ...d, worked: [...d.worked, span] }));
        setSaved(false);
      }}
    />
  );
}
