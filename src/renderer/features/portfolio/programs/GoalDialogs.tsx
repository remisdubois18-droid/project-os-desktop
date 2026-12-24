/** Un objectif (D-578) : sa fiche, où l'on saisit la mesure du jour, et ses réglages. */
import { useState, type FormEvent } from 'react';
import type { PortfolioProgram } from '../../../../core/contracts/api/portfolio-demand';
import type { GoalMeasure, PortfolioGoal } from '../../../../core/contracts/api/portfolio-goals';
import { formatDateFr } from '../../../../core/domain/dates';
import { parseNumber } from '../../../../core/domain/values';
import { goalStatus, goalValue } from '../../../../core/portfolio/goals';
import { call } from '../../../api/client';
import { Chart } from '../../../components/chart/Chart';
import type { ChartModel } from '../../../components/chart/model';
import { askConfirm } from '../../../components/confirm-dialog';
import { useFormDraft } from '../../../components/leave-guard';
import { usePeople } from '../../../components/people-context';
import { PersonInput } from '../../../components/PersonInput';
import { Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { closeForm } from './close-form';
import { GoalTag } from './GoalList';
import { typedNumber } from './program-text';

export interface ProjectChoice {
  id: string;
  name: string;
  programId: string | null;
}

/** Un nombre obligatoire, négatif permis (une température, un solde). */
function requiredNumber(text: string): { value: number; error?: string } {
  if (!text.trim()) return { value: 0, error: 'Un nombre est attendu.' };
  const p = parseNumber(text);
  return p.ok ? { value: p.value } : { value: 0, error: p.error };
}

export function GoalFormDialog({ goal, programId, programs, projects, today, onClose, onSaved }: { goal?: PortfolioGoal; programId: string | null; programs: readonly PortfolioProgram[]; projects: readonly ProjectChoice[]; today: string; onClose: () => void; onSaved: (g: PortfolioGoal) => void }) {
  const { value: v, set: setV, dirty } = useFormDraft({
    cited: goal?.projectIds ?? [],
    title: goal?.title ?? '',
    programId: (goal ? goal.programId : programId) ?? '',
    owner: goal?.owner ?? '',
    kind: goal?.kind ?? ('number' as PortfolioGoal['kind']),
    unit: goal?.unit ?? '',
    start: typedNumber(goal?.start ?? 0),
    target: typedNumber(goal?.target),
    startsOn: goal ? (goal.startsOn ?? '') : today,
    dueOn: goal?.dueOn ?? '',
  });
  const [rev] = useState(goal?.rev);
  const { run, error, busy } = useRunner({ once: true });
  const people = usePeople();
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) => setV((x) => ({ ...x, [k]: value }));
  const cited = v.cited;
  const fact = v.kind === 'fact';
  const close = () => closeForm(dirty, onClose);
  const measured = !!goal?.measures.length;
  const start = requiredNumber(v.start);
  const target = requiredNumber(v.target);
  const same = !fact && !start.error && !target.error && start.value === target.value ? 'Elle doit différer de la valeur de départ.' : undefined;
  const order = v.startsOn && v.dueOn && v.startsOn > v.dueOn ? 'L’échéance vient avant le début.' : undefined;
  const valid = !!v.title.trim() && !order && (fact || (!start.error && !target.error && !same));
  // Les projets du programme choisi d'abord ; un projet déjà cité reste visible même s'il l'a quitté.
  const near = projects.filter((p) => cited.includes(p.id) || !v.programId || p.programId === v.programId);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const saved = await run(() =>
      call('portfolio.saveGoal', {
        ...(goal ? { id: goal.id, rev } : {}),
        title: v.title,
        programId: v.programId || null,
        owner: v.owner,
        kind: v.kind,
        unit: v.unit,
        start: fact ? 0 : start.value,
        target: fact ? 1 : target.value,
        startsOn: v.startsOn || null,
        dueOn: v.dueOn || null,
        projectIds: cited,
      }),
    );
    if (saved) onSaved(saved);
  };
  return (
    <Modal
      title={goal ? 'Modifier l’objectif' : 'Nouvel objectif'}
      onClose={close}
      ownQuestion
      wide
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button data-shortcut="save" variant="primary" type="submit" form="goal-form" disabled={busy || !valid}>
            {goal ? 'Enregistrer' : 'Créer l’objectif'}
          </Button>
        </>
      }
    >
      <form id="goal-form" className="demand-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        <FormField label="Objectif" htmlFor="gl-title" required hint="Le résultat attendu, par exemple « Dossiers déposés en ligne ».">
          <input id="gl-title" value={v.title} maxLength={200} onChange={(e) => set('title', e.target.value)} autoFocus />
        </FormField>
        <fieldset className="demand-part goal-kind" aria-describedby={measured ? 'gl-kind-why' : undefined}>
          <legend>Comment le mesurer ?</legend>
          <label>
            <input type="radio" name="gl-kind" checked={!fact} disabled={measured} onChange={() => set('kind', 'number')} /> Par un nombre
          </label>
          <label>
            <input type="radio" name="gl-kind" checked={fact} disabled={measured} onChange={() => set('kind', 'fact')} /> Par oui ou non
          </label>
          {measured && (
            <p id="gl-kind-why" className="muted">
              Des mesures sont déjà notées : retirez-les d’abord pour changer ce choix.
            </p>
          )}
        </fieldset>
        <div className="demand-grid">
          {!fact && (
            <>
              <FormField label="Valeur de départ" htmlFor="gl-start" error={start.error}>
                <input id="gl-start" inputMode="decimal" value={v.start} onChange={(e) => set('start', e.target.value)} />
              </FormField>
              <FormField label="Valeur à atteindre" htmlFor="gl-target" required error={v.target.trim() ? (target.error ?? same) : undefined}>
                <input id="gl-target" inputMode="decimal" value={v.target} onChange={(e) => set('target', e.target.value)} />
              </FormField>
              <FormField label="Unité" htmlFor="gl-unit" hint="%, jours, dossiers…">
                <input id="gl-unit" maxLength={40} value={v.unit} onChange={(e) => set('unit', e.target.value)} />
              </FormField>
            </>
          )}
          <FormField label="Responsable" htmlFor="gl-owner">
            <PersonInput id="gl-owner" value={v.owner} onChange={(name) => set('owner', name)} choices={people} />
          </FormField>
          <FormField label="Début" htmlFor="gl-from">
            <input id="gl-from" type="date" value={v.startsOn} onChange={(e) => set('startsOn', e.target.value)} />
          </FormField>
          <FormField label="Échéance" htmlFor="gl-due" error={order}>
            <input id="gl-due" type="date" value={v.dueOn} onChange={(e) => set('dueOn', e.target.value)} />
          </FormField>
          <FormField label="Programme" htmlFor="gl-program">
            <select id="gl-program" value={v.programId} onChange={(e) => set('programId', e.target.value)}>
              <option value="">Aucun</option>
              {programs
                .filter((p) => p.archivedAt === null || p.id === goal?.programId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </FormField>
        </div>
        {near.length > 0 && (
          <fieldset className="demand-part">
            <legend>Projets qui y contribuent</legend>
            <div className="goal-projects">
              {near.map((p) => (
                <label key={p.id}>
                  <input type="checkbox" checked={cited.includes(p.id)} onChange={(e) => set('cited', e.target.checked ? [...cited, p.id] : cited.filter((x) => x !== p.id))} /> {p.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form>
    </Modal>
  );
}

/** Courbe des mesures, avec la cible en repère. */
export function goalChart(g: PortfolioGoal): ChartModel {
  return {
    title: g.title,
    categoryHeader: 'Date',
    categoryNoun: ['mesure', 'mesures'],
    categories: g.measures.map((m) => formatDateFr(m.on)),
    series: [{ key: 'value', label: 'Mesure', tone: 'planned', values: g.measures.map((m) => m.value), shape: 'line' }],
    unit: { kind: 'count', label: g.unit },
    marker: { label: 'À atteindre', value: g.target },
  };
}

export function GoalDialog({ goal: g, today, projects, onEdit, onClose }: { goal: PortfolioGoal; today: string; projects: readonly ProjectChoice[]; onEdit: () => void; onClose: () => void }) {
  const s = goalStatus(g, today);
  const { run, error, busy } = useRunner({ once: true });
  /** Ce que porte déjà ce jour : le noter de nouveau le corrige, sans perdre la remarque. */
  const known = (day: string) => {
    const m = g.measures.find((x) => x.on === day);
    return { on: day, text: m && g.kind === 'number' ? typedNumber(m.value) : '', note: m?.note ?? '' };
  };
  const { value: draft, set: setDraft, dirty, reset } = useFormDraft(known(today));
  const { on, text, note } = draft;
  const pick = (day: string) => {
    // La saisie en cours se garde ; seule une reprise d'une autre mesure se remplace.
    if (dirty && day !== on && (text || note)) setDraft({ ...draft, on: day });
    else reset(known(day));
  };
  const old = g.measures.find((m) => m.on === on);
  const future = on > today ? 'Cette date n’est pas encore passée.' : undefined;
  const leave = (go: () => void) => closeForm(dirty, go);
  const fact = g.kind === 'fact';
  const value = requiredNumber(text);
  const archived = g.archivedAt !== null;
  const measure = (v: number) =>
    run(async () => {
      await call('portfolio.measureGoal', { id: g.id, on, value: v, note });
      reset({ ...draft, text: g.kind === 'number' ? typedNumber(v) : '' });
    });
  const remove = async (m: GoalMeasure) => {
    const ok = await askConfirm({ title: 'Retirer cette mesure ?', message: `La mesure du ${formatDateFr(m.on)} (${goalValue(g, m.value)}) et sa remarque seront effacées.`, confirmLabel: 'Retirer la mesure', cancelLabel: 'Garder' });
    if (ok) await run(() => call('portfolio.measureGoal', { id: g.id, on: m.on, value: null }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!fact && !value.error && on && !future) void measure(value.value);
  };
  const names = projects.filter((p) => g.projectIds.includes(p.id)).map((p) => p.name);
  return (
    <Modal
      title={g.title}
      onClose={() => leave(onClose)}
      ownQuestion
      wide
      footer={
        <>
          <Button disabled={busy} onClick={() => void run(() => call('portfolio.archiveGoal', { id: g.id, archived: !archived }))}>
            {archived ? 'Remettre' : 'Mettre de côté'}
          </Button>
          {!archived && <Button onClick={() => leave(onEdit)}>Modifier</Button>}
          <Button onClick={() => leave(onClose)}>Fermer</Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p className="goal-now">
        <strong>{s.last ? goalValue(g, s.last.value) : 'Pas encore de mesure'}</strong>
        {!fact && <span>{`à atteindre : ${goalValue(g, g.target)}${g.dueOn ? ` pour le ${formatDateFr(g.dueOn)}` : ''}`}</span>}
        {fact && g.dueOn && <span>{`pour le ${formatDateFr(g.dueOn)}`}</span>}
        <GoalTag status={s} />
      </p>
      {(g.owner || names.length > 0) && <p className="muted">{[g.owner && `Suivi par ${g.owner}`, names.length > 0 && `Projets : ${names.join(', ')}`].filter(Boolean).join(' · ')}</p>}
      {!archived && (
        <form className="goal-measure" onSubmit={submit}>
          <FormField label="Date" htmlFor="gm-on" error={future}>
            <input id="gm-on" type="date" max={today} value={on} onChange={(e) => pick(e.target.value)} required />
          </FormField>
          {!fact && (
            <FormField label={g.unit ? `Mesure (${g.unit})` : 'Mesure'} htmlFor="gm-value" error={text.trim() ? value.error : undefined}>
              <input id="gm-value" inputMode="decimal" value={text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} autoFocus />
            </FormField>
          )}
          <FormField label="Remarque" htmlFor="gm-note">
            <input id="gm-note" maxLength={300} value={note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
          </FormField>
          {fact ? (
            <span className="goal-fact">
              <Button disabled={busy || !on || !!future} onClick={() => void measure(0)}>
                Pas encore
              </Button>
              <Button variant="primary" disabled={busy || !on || !!future} onClick={() => void measure(1)}>
                C’est fait
              </Button>
            </span>
          ) : (
            <Button data-shortcut="save" variant="primary" type="submit" disabled={busy || !on || !!future || !!value.error}>
              {old ? 'Corriger la mesure' : 'Noter la mesure'}
            </Button>
          )}
          {old && <p className="muted">{`Ce jour porte déjà une mesure : ${goalValue(g, old.value)}. Votre saisie la remplace.`}</p>}
        </form>
      )}
      {!fact && g.measures.length > 1 && <Chart name="objectif" height={200} model={goalChart(g)} />}
      {g.measures.length > 0 && (
        <div className="table-wrap">
          <table className="table" aria-label="Mesures de l’objectif">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Mesure</th>
                <th scope="col">Remarque</th>
                {!archived && (
                  <th scope="col">
                    <span className="sr-only">Geste</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {[...g.measures].reverse().map((m) => (
                <tr key={m.on}>
                  <th scope="row">{formatDateFr(m.on)}</th>
                  <td>{goalValue(g, m.value)}</td>
                  <td>{m.note || '—'}</td>
                  {!archived && (
                    <td className="portfolio-num">
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(m)} aria-label={`Retirer la mesure du ${formatDateFr(m.on)}`}>
                        Retirer
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
