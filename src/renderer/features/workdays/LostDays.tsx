/**
 * Après l'enregistrement des jours de travail (D-1240) : combien de tâches perdent des jours, et une fenêtre pour garder leur durée, avec l'aperçu de
 * chaque date avant d'écrire. Le calcul est dans `lost-days.ts`.
 */
import { useRef, useState, type ReactNode } from 'react';
import type { WorkcalState } from '../../../core/contracts/api/workcal';
import { toIsoDate } from '../../../core/domain/dates';
import { call, toApiError, withBatch } from '../../api/client';
import type { CallFn } from '../../api/atomic';
import { formatDate } from '../../components/dates';
import { plural } from '../../components/text';
import { Button, Modal } from '../../components/ui';
import type { DatesUndo } from '../projects/gantt/gantt-write';
import { keepDurations, planKeep, tasksLosingDays, undoKeep, type KeepPlan, type LostDays, type LostProject } from './lost-days';

export const SEARCHING = 'Recherche des tâches qui perdent des jours de travail…';
export const KEEP = 'Garder leur durée…';
export const KEEP_LEAD = 'Leurs dates n’ont pas bougé : il reste moins de jours pour le même travail. Pour garder la durée, leur fin recule, et les tâches qui les attendent sont repoussées si besoin.';
export const READ_ONLY = 'Vous ne pouvez pas changer ce projet : prévenez la personne qui le tient.';

const count = (l: LostDays): number => l.projects.reduce((n, p) => n + p.tasks.length, 0);
export const lostText = (l: LostDays): string => {
  const n = count(l);
  const where = l.projects.length > 1 ? ` dans ${l.projects.length} projets` : ` dans « ${l.projects[0]!.name} »`;
  return `${plural(n, 'tâche perd', 'tâches perdent')} des jours de travail${where}.`;
};
const unreadText = (n: number): string => (n === 0 ? '' : `${plural(n, 'projet n’a pas pu être lu', 'projets n’ont pas pu être lus')} : vérifiez-${n > 1 ? 'les' : 'le'}.`);
const spanText = (s: { start: string; end: string }): string => (s.start === s.end ? formatDate(s.end) : `${formatDate(s.start)} au ${formatDate(s.end)}`);

type Found = { before: WorkcalState; after: WorkcalState; lost: LostDays };
type Done = { text: string; undos: DatesUndo[]; refs: Map<string, string>; failed?: string };

/** `check` : à appeler après chaque enregistrement ; `node` : à poser sous le bouton d'enregistrement. `only` : le projet dont les jours se règlent. */
export function useLostDays(only?: string): { check(before: WorkcalState, after: WorkcalState): Promise<void>; node: ReactNode } {
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const turn = useRef(0);
  /** Jours d'avant le premier enregistrement dont la recherche n'a pas encore répondu. */
  const waiting = useRef<WorkcalState | null>(null);

  /** Rend vrai s'il reste quelque chose à montrer. */
  const find = async (before: WorkcalState, after: WorkcalState): Promise<boolean> => {
    const mine = ++turn.current;
    setSearching(true);
    try {
      const lost = await tasksLosingDays(call as CallFn, before, after, toIsoDate(new Date()), only);
      const some = count(lost) + lost.unread > 0;
      if (mine === turn.current) {
        waiting.current = null;
        setFound(some ? { before, after, lost } : null);
      }
      return some;
    } catch (e) {
      if (mine === turn.current) setError(`Les tâches qui perdent des jours n’ont pas pu être cherchées : ${toApiError(e).message}`);
      return false;
    } finally {
      if (mine === turn.current) setSearching(false);
    }
  };
  // Une première recherche restée sans suite compte encore : deux fermetures ajoutées l'une après l'autre se comparent à l'état d'avant les deux.
  const check = (before: WorkcalState, after: WorkcalState) => {
    setDone(null);
    setError('');
    waiting.current ??= found?.before ?? before;
    return find(waiting.current, after).then(() => undefined);
  };
  const keep = async (plans: readonly KeepPlan[], tasks: number): Promise<string | null> => {
    const refs = new Map(found!.lost.projects.flatMap((p) => [...p.ctx.projectItemIds].map((id) => [id, p.ctx.refOf(id)] as const)));
    const out = await keepDurations(call as CallFn, withBatch, plans.flatMap((p) => p.writes), (id) => refs.get(id) ?? '');
    if (!out.ok) {
      const why = `Rien n’a été écrit. ${out.why}`;
      // Les dates ont changé entre-temps : la liste est relue, la fenêtre reste ouverte s'il y a encore à choisir.
      if (!(await find(found!.before, found!.after))) {
        setError(why);
        setOpen(false);
      }
      return why;
    }
    const followers = plans.reduce((n, p) => n + p.followers.length, 0);
    setDone({ text: `${plural(tasks, 'tâche garde sa durée', 'tâches gardent leur durée')}${followers > 0 ? `, ${plural(followers, 'suivante repoussée', 'suivantes repoussées')}` : ''}.`, undos: out.undos, refs });
    setFound(null);
    setOpen(false);
    return null;
  };
  const undo = async () => {
    const why = await undoKeep(withBatch, done!.undos, (id) => done!.refs.get(id) ?? '');
    setDone(why === null ? { text: 'Annulé : les dates sont celles d’avant.', undos: [], refs: new Map() } : { ...done!, failed: `Rien n’a été remis. ${why}` });
  };

  const node = (
    <div role="status" className="workdays-lost" data-testid="workdays-lost">
      {searching && <p className="muted">{SEARCHING}</p>}
      {error && <p className="workdays-problem">{error}</p>}
      {!searching && found && (
        <div className="banner banner-warning">
          {found.lost.projects.length > 0 && (
            <>
              <p>
                <strong>{lostText(found.lost)}</strong> Leurs dates n’ont pas bougé.
              </p>
              <Button onClick={() => setOpen(true)}>{KEEP}</Button>{' '}
              <Button variant="ghost" onClick={() => setFound(null)}>
                Laisser ainsi
              </Button>
            </>
          )}
          {found.lost.unread > 0 && <p>{unreadText(found.lost.unread)}</p>}
        </div>
      )}
      {done && (
        <p>
          {done.text} {done.failed && <span className="workdays-problem">{done.failed}</span>}{' '}
          {done.undos.length > 0 && (
            <Button size="sm" onClick={() => void undo()}>
              Annuler
            </Button>
          )}
        </p>
      )}
      {open && found && <KeepDialog lost={found.lost} onKeep={keep} onClose={() => setOpen(false)} />}
    </div>
  );
  return { check, node };
}

export function KeepDialog({ lost, onKeep, onClose }: { lost: LostDays; onKeep(plans: readonly KeepPlan[], tasks: number): Promise<string | null>; onClose(): void }) {
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosenOf = (p: LostProject) => new Set(p.writable ? p.tasks.filter((t) => t.to && !unticked.has(t.id)).map((t) => t.id) : []);
  const rows = lost.projects.map((p) => {
    const chosen = chosenOf(p);
    return { p, chosen, plan: planKeep(p, chosen) };
  });
  const n = rows.reduce((sum, r) => sum + r.chosen.size, 0);
  const tick = (ids: readonly string[], on: boolean) =>
    setUnticked((old) => {
      const next = new Set(old);
      for (const id of ids) if (on) next.delete(id);
      else next.add(id);
      return next;
    });
  const apply = async () => {
    if (busy || n === 0) return;
    setBusy(true);
    setError('');
    const why = await onKeep(rows.map((r) => r.plan), n);
    if (why === null) return;
    setBusy(false);
    setError(why);
  };
  return (
    <Modal
      wide
      title="Garder la durée des tâches"
      onClose={onClose}
      ownQuestion
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          <Button variant="primary" disabled={busy || n === 0} onClick={() => void apply()} data-testid="workdays-keep">
            {n === 0 ? 'Garder la durée' : `Garder la durée de ${plural(n, 'tâche', 'tâches')}`}
          </Button>
        </>
      }
    >
      <p>{KEEP_LEAD}</p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {rows.map(({ p, plan }) => (
        <section key={p.id} aria-label={p.name} data-testid="workdays-lost-project">
          <h3>{p.name}</h3>
          {!p.writable && <p className="muted">{READ_ONLY}</p>}
          <table className="table" aria-label={`Tâches de « ${p.name} » qui perdent des jours`}>
            <thead>
              <tr>
                <th scope="col">
                  <input type="checkbox" aria-label={`Tout choisir dans « ${p.name} »`} checked={p.writable && p.tasks.every((t) => !unticked.has(t.id))} disabled={!p.writable || busy} onChange={(e) => tick(p.tasks.map((t) => t.id), e.target.checked)} />
                </th>
                <th scope="col">Tâche</th>
                <th scope="col">Jours de travail</th>
                <th scope="col">Aujourd’hui</th>
                <th scope="col">Avec la même durée</th>
              </tr>
            </thead>
            <tbody>
              {p.tasks.map((t) => (
                <tr key={t.id}>
                  <td>
                    <input type="checkbox" aria-label={`Garder la durée de ${t.ref}`} checked={p.writable && t.to !== null && !unticked.has(t.id)} disabled={!p.writable || t.to === null || busy} onChange={(e) => tick([t.id], e.target.checked)} />
                  </td>
                  <td>
                    <span className="ref">{t.ref}</span> {t.title}
                    {t.who && <div className="muted small">{t.who}</div>}
                  </td>
                  <td>
                    {t.before - t.lost} au lieu de {t.before}
                  </td>
                  <td>{spanText(t.from)}</td>
                  <td>{plan.spans.get(t.id) ? spanText(plan.spans.get(t.id)!) : t.to ? spanText(t.to) : 'hors de 2000 à 2999'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {plan.followers.length > 0 && (
            <>
              <p>{plural(plan.followers.length, 'suivante repoussée', 'suivantes repoussées')} :</p>
              <ul>
                {plan.followers.map((f) => (
                  <li key={f.ref}>
                    <span className="ref">{f.ref}</span> {f.title} : {spanText(f.to)}, au lieu de {spanText(f.from)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {plan.notes.map((line) => (
            <p key={line} className="muted">
              {line}
            </p>
          ))}
        </section>
      ))}
    </Modal>
  );
}
