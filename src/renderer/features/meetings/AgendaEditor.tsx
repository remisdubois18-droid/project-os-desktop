/**
 * Ordre du jour d'une réunion en préparation : intitulé, temps prévu, but et intervenant de chaque point (D-565), rangement à la
 * souris ou au clavier, total comparé à la durée de la réunion, et reprise des points laissés par la réunion précédente (D-566).
 */
import { useEffect, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { AGENDA_DURATION_MAX, AGENDA_PURPOSES, clockLabel, type AgendaPoint, type AgendaPurpose, type MeetingDetail, type Preparation } from '../../../core/contracts/api/meetings';
import { findType } from '../../../core/domain/method-model';
import { AGENDA_PURPOSE_LABELS, agendaPlanWords, agendaText, agendaTotals, minutesLabel, plannedStarts } from '../../../core/meetings/agenda-plan';
import { meetingPlace } from '../../../core/meetings/place';
import { call } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { dayInWords, formatDate } from '../../components/dates';
import { Sign } from '../../components/icons';
import { afterLeaveGuards } from '../../components/leave-guard';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';
import { hoursText } from './BeforeSession';
import { readRecoveryCopy, refusedWords, useAddQueue, useStepGuard } from './common';
import { privateTextOf } from './PrivateNotes';
import './agenda.css';

/** Minutes saisies : `null` pour un champ vide, `undefined` si ce n'est pas un temps possible. */
export function durationToSend(raw: string): number | null | undefined {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 && n <= AGENDA_DURATION_MAX ? n : undefined;
}

/** Ordre après avoir déposé `moved` à la place de `target`. */
export function orderAfterDrop(ids: readonly string[], moved: string, target: string): string[] {
  const from = ids.indexOf(moved);
  const to = ids.indexOf(target);
  if (from < 0 || to < 0 || from === to) return [...ids];
  const next = ids.filter((id) => id !== moved);
  next.splice(to, 0, moved);
  return next;
}

/** Ce que le retrait d'un point fait perdre, en mots ; `null` : rien, le point se retire sans question. */
export function pointLossWords(p: { title: string; notes: string; unsaved: string; privateNote: string; proposals: number }): string | null {
  const texts = [p.notes.trim() && 'ses notes', p.unsaved.trim() && p.unsaved !== p.notes && 'des notes pas encore enregistrées', p.privateNote.trim() && 'votre note privée'].filter(Boolean);
  const words = [
    ...(texts.length ? [`Seront effacés avec « ${p.title} » : ${texts.join(', ')}. Ce geste ne s’annule pas.`] : []),
    ...(p.proposals === 1 ? ['Une proposition faite depuis ce point est gardée, mais ne citera plus ce point.'] : []),
    ...(p.proposals > 1 ? [`${p.proposals} propositions faites depuis ce point sont gardées, mais ne citeront plus ce point.`] : []),
  ];
  return words.length ? words.join('\n') : null;
}

/** Changements à envoyer : seulement ce que la personne a touché ; le reste a pu changer ailleurs pendant la saisie. */
export function pointChanges(opened: PointFields, now: PointFields): Partial<PointFields> {
  return Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== opened[k as keyof PointFields])) as Partial<PointFields>;
}
interface PointFields {
  title: string;
  durationMin: number | null;
  purpose: AgendaPurpose | null;
  presenter: string | null;
}

/** `changed` : vrai tant que ce formulaire a une saisie à perdre. */
function PointForm({ point: latest, people, changed, onDone }: { point: AgendaPoint; people: readonly string[]; changed: RefObject<boolean>; onDone: () => void }) {
  // Valeurs à l'ouverture : le point peut changer ailleurs pendant la saisie.
  const [point] = useState(latest);
  const [title, setTitle] = useState(point.title);
  const [duration, setDuration] = useState(point.durationMin ? String(point.durationMin) : '');
  const [purpose, setPurpose] = useState<AgendaPurpose | ''>(point.purpose ?? '');
  const [presenter, setPresenter] = useState(point.presenter ?? '');
  const { run, error, busy } = useRunner();
  const minutes = durationToSend(duration);
  // RCI-05 (audit du 21/12/2026) : point en cours de modification : quitter la rubrique, l'étape ou ce point demande confirmation.
  changed.current = title !== point.title || duration !== (point.durationMin ? String(point.durationMin) : '') || purpose !== (point.purpose ?? '') || presenter !== (point.presenter ?? '');
  useStepGuard(changed.current);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (minutes === undefined) return;
    const changes = pointChanges({ title: point.title, durationMin: point.durationMin ?? null, purpose: point.purpose ?? null, presenter: point.presenter ?? null }, { title, durationMin: minutes, purpose: purpose || null, presenter: presenter.trim() || null });
    if (Object.keys(changes).length === 0 || (await run(() => call('meetings.updateAgendaPoint', { id: latest.id, ...changes })))) onDone();
  };
  /** Échap = « Annuler » ; une saisie à perdre fait poser la question. */
  const leave = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (changed.current) afterLeaveGuards(onDone);
    else onDone();
  };
  const id = `agenda-${latest.id}`;
  return (
    <form className="agenda-form" onSubmit={save} onKeyDown={leave} data-agenda-form>
      <div className="agenda-form-title">
        <label htmlFor={`${id}-title`}>Intitulé du point</label>
        <input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} autoFocus />
      </div>
      <div>
        <label htmlFor={`${id}-duration`}>Durée (minutes)</label>
        <input id={`${id}-duration`} type="number" min={1} max={AGENDA_DURATION_MAX} value={duration} onChange={(e) => setDuration(e.target.value)} aria-invalid={minutes === undefined ? true : undefined} />
      </div>
      <div>
        <label htmlFor={`${id}-purpose`}>But</label>
        <select id={`${id}-purpose`} value={purpose} onChange={(e) => setPurpose(e.target.value as AgendaPurpose | '')}>
          <option value="">Non précisé</option>
          {AGENDA_PURPOSES.map((p) => (
            <option key={p} value={p}>
              {AGENDA_PURPOSE_LABELS[p]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-presenter`}>Intervenant</label>
        <input id={`${id}-presenter`} list={`${id}-people`} value={presenter} onChange={(e) => setPresenter(e.target.value)} maxLength={200} />
        <datalist id={`${id}-people`}>
          {people.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      </div>
      <div className="agenda-form-actions">
        <Button data-shortcut="save" size="sm" variant="primary" type="submit" disabled={busy || !title.trim() || minutes === undefined}>
          Enregistrer
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Annuler
        </Button>
      </div>
      <ErrorBanner error={error} />
    </form>
  );
}

/** Points laissés par la réunion précédente : repris d'un clic, marqués « reportés » là-bas. */
function CarryBanner({ carry, meetingId }: { carry: NonNullable<Preparation['carry']>; meetingId: string }) {
  const { run, error, busy } = useRunner();
  const n = carry.points.length;
  return (
    <div className="agenda-carry" role="status" data-agenda-carry>
      <div>
        <p>
          <strong>{plural(n, 'point non traité', 'points non traités')}</strong> à la réunion {carry.meeting.ref}
          {carry.meeting.date ? ` du ${formatDate(carry.meeting.date)}` : ''}
        </p>
        <p className="muted small">{carry.points.map((p) => p.title).join(' · ')}</p>
      </div>
      <Button
        disabled={busy}
        onClick={() => void run(() => call('meetings.carryOver', { meetingId, pointIds: carry.points.map((p) => p.id) }), `${plural(n, 'point repris', 'points repris')} à l’ordre du jour`)}
      >
        {n === 1 ? 'Reprendre ce point' : 'Reprendre ces points'}
      </Button>
      <ErrorBanner error={error} />
    </div>
  );
}

/** Temps prévu de tous les points ; dit s'il dépasse la réunion. */
function AgendaTotal({ detail }: { detail: MeetingDetail }) {
  const t = agendaTotals(detail.agenda, detail.hours);
  if (!t.planned) return null;
  return (
    <p className={t.over ? 'agenda-total is-over' : 'agenda-total'} data-agenda-total>
      Durée prévue : <strong>{minutesLabel(t.planned)}</strong>
      {t.meeting !== null && ` sur ${minutesLabel(t.meeting)}`}
      {t.over > 0 && ` : ${minutesLabel(t.over)} de trop pour cette réunion`}
      {t.without > 0 && <span className="muted"> ({plural(t.without, 'point sans durée', 'points sans durée')})</span>}
    </p>
  );
}

export function AgendaEditor({ detail, ctx, carry }: { detail: MeetingDetail; ctx: ProjectContext; carry: Preparation['carry'] }) {
  const meetingId = detail.meeting.id;
  const points = detail.agenda;
  const editable = detail.editable.agenda;
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const editingChanged = useRef(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const { run, error, busy } = useRunner();
  const adder = useRunner();
  const typed = useRef('');
  typed.current = `${title}${duration}`;
  const adds = useAddQueue<{ text: string; duration: string; minutes: number | null }>(
    async (sent) => !!(await adder.run(() => call('meetings.addAgendaPoint', { meetingId, title: sent.text, ...(sent.minutes ? { durationMin: sent.minutes } : {}) }), 'Point ajouté à l’ordre du jour')),
    (sent) => {
      if (typed.current) return false;
      setTitle(sent.text);
      setDuration(sent.duration);
      return true;
    },
  );
  // RCI-05 : intitulé d'un nouveau point tapé et pas encore ajouté : quitter la rubrique ou l'étape demande confirmation.
  useStepGuard(title.trim() !== '');
  const list = useRef<HTMLElement>(null);
  // Le bouton employé se grise ou disparaît : la main revient au même bouton du même point, sinon à son voisin.
  const back = useRef<{ targets: string[]; points: readonly AgendaPoint[] } | null>(null);
  useEffect(() => {
    if (!back.current || busy) return;
    const held = document.activeElement;
    if (!held || held === document.body) {
      const target = back.current.targets.map((t) => list.current?.querySelector<HTMLElement>(`[data-agenda-tool="${t}"]:not(:disabled)`)).find(Boolean);
      (target ?? list.current?.querySelector<HTMLElement>('#meetings-new-point'))?.focus();
    }
    if (back.current.points !== points) back.current = null;
  }, [busy, points, editing]);
  const comeBack = (...targets: string[]) => (back.current = { targets, points });
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  const people = detail.participants.map((p) => p.name);
  const starts = plannedStarts(points, detail.hours);
  const minutes = durationToSend(duration);

  const closeEdit = () => {
    editingChanged.current = false;
    if (editing) comeBack(`edit:${editing}`);
    setEditing(null);
  };
  const move = (id: string, direction: 'up' | 'down') => {
    comeBack(`${direction}:${id}`, `${direction === 'up' ? 'down' : 'up'}:${id}`);
    void run(() => call('meetings.moveAgendaPoint', { id, direction }));
  };
  /** Ouvre un point ; celui qui est déjà ouvert se referme : question s'il a changé (le nouveau point commencé, lui, reste). */
  const edit = (id: string) => (editing !== null && editingChanged.current ? afterLeaveGuards(() => setEditing(id)) : setEditing(id));
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (minutes === undefined || !title.trim()) return;
    setTitle('');
    setDuration('');
    await adds.add({ text: title, duration, minutes });
  };
  const drop = (e: DragEvent, target: string) => {
    // Pas un point de l'ordre du jour : un fichier, pris par la réunion (D-930).
    if (!dragged) return;
    e.preventDefault();
    const moved = dragged;
    setDragged(null);
    setOver(null);
    if (!moved || moved === target) return;
    const ids = orderAfterDrop(points.map((p) => p.id), moved, target);
    void run(() => call('meetings.reorderAgenda', { meetingId, ids }));
  };
  const copy = () =>
    void run(
      () =>
        // L'écran n'a pas accès au presse-papiers (D-582) : la copie passe par le programme principal.
        call('shell.copyText', {
          text: agendaText({
            title: detail.meeting.title,
            when: detail.date ? `${dayInWords(detail.date)}${detail.hours ? `, ${hoursText(detail.hours)}` : ''}` : null,
            place: meetingPlace(findType(ctx.method.definition, detail.meeting.typeKey), detail.meeting.fields) || null,
            points,
            hours: detail.hours,
          }),
        }),
      'Ordre du jour copié : collez-le dans votre message',
    );
  const remove = async (p: AgendaPoint) => {
    // Lus au moment du geste : la note privée n'est pas dans la réunion, et des notes (privées ou non) tapées en séance sans être
    // enregistrées ne sont que dans leur copie de secours. Lecture impossible : l'erreur est dite, rien n'est retiré.
    const read = await run(async () => ({ priv: await call('meetings.privateNotes', { meetingId }), copy: await readRecoveryCopy(`notes:${p.id}`), privCopy: await readRecoveryCopy(`private:${p.id}`) }));
    if (!read) return;
    const loss = pointLossWords({
      title: p.title,
      notes: p.notes,
      unsaved: read.copy?.value ?? '',
      privateNote: `${privateTextOf(read.priv, p.id)}${read.privCopy?.value ?? ''}`,
      proposals: detail.proposals.filter((x) => x.agendaId === p.id).length,
    });
    if (loss && !(await askConfirm({ title: 'Retirer ce point ?', message: loss, confirmLabel: 'Retirer le point', cancelLabel: 'Garder le point' }))) return;
    const at = points.findIndex((x) => x.id === p.id);
    comeBack(...[points[at + 1], points[at - 1]].filter((x) => !!x).map((x) => `remove:${x.id}`));
    await run(() => call('meetings.removeAgendaPoint', { id: p.id }), 'Point retiré');
  };

  return (
    <section ref={list} className="meetings-block" aria-labelledby="meetings-agenda-h">
      <div className="agenda-head">
        <h3 id="meetings-agenda-h">Ordre du jour</h3>
        {points.length > 0 && (
          <Button size="sm" variant="ghost" onClick={copy} data-agenda-copy>
            Copier l’ordre du jour
          </Button>
        )}
      </div>
      {editable && carry && <CarryBanner carry={carry} meetingId={meetingId} />}
      <ErrorBanner error={error} />
      {points.length === 0 ? (
        <p className="muted">Aucun point pour l’instant. Ajoutez des points libres ou reprenez des éléments du projet (bloc « Éléments du projet à proposer », plus bas).</p>
      ) : (
        <ol className="meetings-agenda agenda-list">
          {points.map((p, i) => {
            const linked = p.itemId ? byId.get(p.itemId) : undefined;
            const words = agendaPlanWords(p);
            const canDrag = editable && editing !== p.id && points.length > 1;
            return (
              <li
                key={p.id}
                data-agenda-title={p.title}
                className={over === p.id && dragged !== p.id ? 'is-target' : dragged === p.id ? 'is-dragged' : undefined}
                draggable={canDrag}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', p.title);
                  setDragged(p.id);
                }}
                onDragOver={(e) => {
                  if (!dragged) return;
                  e.preventDefault();
                  if (over !== p.id) setOver(p.id);
                }}
                onDrop={(e) => drop(e, p.id)}
                onDragEnd={() => {
                  setDragged(null);
                  setOver(null);
                }}
              >
                <span className="agenda-rank">
                  {i + 1}
                  {starts[i] && <span className="agenda-start">{clockLabel(starts[i]!)}</span>}
                </span>
                {editing === p.id ? (
                  <PointForm point={p} people={people} changed={editingChanged} onDone={closeEdit} />
                ) : (
                  <>
                    <span className="agenda-main">
                      <span className="meetings-agenda-title">{p.title}</span>
                      {words && (
                        <span className="agenda-plan" data-agenda-plan>
                          {words}
                        </span>
                      )}
                      {p.carriedFrom && <Badge tone="info">Repris de la réunion précédente</Badge>}
                      {p.uncertain && <Badge tone="warning">Point incertain</Badge>}
                    </span>
                    <span className="meetings-agenda-tools">
                      {linked && (
                        <Button size="sm" variant="ghost" onClick={() => ctx.openItem(linked.id)} aria-label={`Ouvrir ${linked.ref}`}>
                          Ouvrir {linked.ref}
                        </Button>
                      )}
                      {editable && (
                        <>
                          <Button size="sm" variant="ghost" disabled={busy || i === 0} data-agenda-tool={`up:${p.id}`} onClick={() => move(p.id, 'up')} aria-label={`Monter le point « ${p.title} »`}>
                            <Sign kind="up" />
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy || i === points.length - 1} data-agenda-tool={`down:${p.id}`} onClick={() => move(p.id, 'down')} aria-label={`Descendre le point « ${p.title} »`}>
                            <Sign kind="down" />
                          </Button>
                          <Button size="sm" variant="ghost" data-agenda-tool={`edit:${p.id}`} onClick={() => edit(p.id)} aria-label={`Modifier le point « ${p.title} »`}>
                            Modifier
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy} data-agenda-tool={`remove:${p.id}`} onClick={() => void remove(p)} aria-label={`Retirer le point « ${p.title} »`}>
                            Retirer
                          </Button>
                        </>
                      )}
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <AgendaTotal detail={detail} />
      {editable && (
        <form className="agenda-add" onSubmit={add}>
          <div className="agenda-form-title">
            <label htmlFor="meetings-new-point">Nouveau point</label>
            <input id="meetings-new-point" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} placeholder="Intitulé du point" />
          </div>
          <div>
            <label htmlFor="meetings-new-duration">Minutes</label>
            <input id="meetings-new-duration" type="number" min={1} max={AGENDA_DURATION_MAX} value={duration} onChange={(e) => setDuration(e.target.value)} aria-invalid={minutes === undefined ? true : undefined} />
          </div>
          <Button type="submit" disabled={!title.trim() || minutes === undefined}>
            Ajouter le point
          </Button>
          <ErrorBanner error={adder.error} />
          {adds.refused.length > 0 && <p role="alert">{refusedWords(adds.refused)}</p>}
        </form>
      )}
    </section>
  );
}
