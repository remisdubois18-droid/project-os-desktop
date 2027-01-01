/**
 * Onglet « Formations » (D-801, D-802 ; UC-16) : les sessions et leurs places, puis où en est chaque personne pour chaque formation. Inscrire,
 * noter les présences et sortir la feuille à signer se font d'ici.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useMemo, useState } from 'react';
import { toIsoDate } from '../../../core/domain/dates';
import { findType } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { PERSON_STATUS_LABELS, resolveTrainingConfig, sessionClashes, sessionClashText, sessionsToClose, toConvoke, trainingFigures, trainingOverview, type CourseRow, type PersonCell, type PersonStatus, type SessionClash, type SessionRow } from '../../../core/training';
import { formatDate } from '../../components/dates';
import { KeyFigures } from '../../components/KeyFigures';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { SpaceCard } from '../../components/SpaceCard';
import { plural } from '../../components/text';
import { Badge, Button, EmptyState, FormField, Tabs } from '../../components/ui';
import type { ProjectContext } from '../types';
import { AttendanceDialog } from './AttendanceDialog';
import { ConvokeDialog } from './ConvokeDialog';
import { EnrollDialog } from './EnrollDialog';

const TONES: Record<PersonStatus, string> = { trained: 'success', undated: 'warning', redo: 'danger', registered: 'info', pending: 'warning', to_place: 'warning', absent: 'warning' };

/** Ce que compare chaque titre (D-1544). Places : les sessions où il en reste le plus d'abord. */
const SESSION_SORTS: SortColumns<SessionRow> = {
  ref: { value: (s) => s.ref },
  date: { value: (s) => (s.date ? [s.date, s.hours ?? ''] : null) },
  seats: { value: (s) => (s.cancelled ? null : s.left), first: -1 },
};
/** Une formation se range par ce qu'elle demande : à refaire, à placer, à noter, puis ce qui est prévu et ce qui est suivi. */
const CELL_ORDER: readonly PersonStatus[] = ['redo', 'absent', 'to_place', 'pending', 'undated', 'registered', 'trained'];
type PersonLine = { person: string; cells: Record<string, PersonCell> };
const cellValue = (c: PersonCell | undefined) => (c ? [CELL_ORDER.indexOf(c.status), c.validUntil ?? c.date ?? '9999-12-31'] : null);
const peopleSorts = (courses: readonly CourseRow[]): SortColumns<PersonLine> => ({
  person: { value: (p) => p.person },
  ...Object.fromEntries(courses.map((c) => [`course ${c.id}`, { value: (p: PersonLine) => cellValue(p.cells[c.id]) }])),
});
const NO_PEOPLE: readonly (PersonLine & { missing: number })[] = [];

function useOverview(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const state = useMemo(() => resolveTrainingConfig(def), [def]);
  const today = toIsoDate(new Date());
  const overview = useMemo(() => (state.config ? trainingOverview(def, state.config, ctx.items, today) : null), [def, state, ctx.items, today]);
  const clashes = useMemo(() => (overview ? sessionClashes(overview) : new Map<string, SessionClash[]>()), [overview]);
  return { state, today, overview, clashes };
}

const datesOf = (s: Pick<SessionRow, 'date' | 'end'>) => (!s.date ? 'Date à fixer' : s.end ? `du ${formatDate(s.date)} au ${formatDate(s.end)}` : formatDate(s.date));

function Seats({ s }: { s: SessionRow }) {
  if (s.seats === null) return <>{plural(s.taken, 'personne inscrite', 'personnes inscrites', 'Personne')}</>;
  return (
    <>
      {s.taken} sur {s.seats}
      <div className="small">{s.left! < 0 ? <span className="training-over">{-s.left!} de trop</span> : s.left === 0 ? 'Complet' : plural(s.left!, 'place libre', 'places libres')}</div>
    </>
  );
}

function Course({ ctx, course, clashes, may, onEnroll, onAttend, onConvoke }: { ctx: ProjectContext; course: CourseRow; clashes: ReadonlyMap<string, SessionClash[]>; may: { session: string | null; register: boolean }; onEnroll: (session: string) => void; onAttend: (s: SessionRow) => void; onConvoke: (s: SessionRow) => void }) {
  const sessionName = (may.session && findType(ctx.method.definition, may.session)?.label) ?? 'Session';
  const sort = useTableSort(`sessions ${course.id}`, course.sessions, SESSION_SORTS);
  const trained = course.people.filter((p) => p.cell.status === 'trained').length;
  const waiting = course.people.filter((p) => p.cell.status === 'to_place' || p.cell.status === 'absent');
  const undated = course.people.filter((p) => p.cell.status === 'undated');
  const redo = course.people.filter((p) => p.cell.status === 'redo' || p.cell.soon);
  const names = (list: CourseRow['people']) => list.map((p) => p.person).join(', ');
  return (
    <section className="card training-course" aria-labelledby={`training-${course.id}`} data-course={course.ref}>
      <div className="training-course-head">
        <h3 id={`training-${course.id}`}>
          <button type="button" className="link-button" onClick={() => ctx.openItem(course.id)}>
            <span className="ref">{course.ref}</span> {course.title}
          </button>
        </h3>
        {!course.cancelled && (
          <div className="training-gestures">
            {may.register && (
              <Button size="sm" aria-label={`Inscrire des personnes à ${course.title}`} onClick={() => onEnroll('')}>
                Inscrire…
              </Button>
            )}
            {may.session && (
              <Button size="sm" variant="ghost" aria-label={`+ ${sessionName} de ${course.title}`} onClick={() => ctx.createItem(may.session!, sessionPreset(ctx, course))}>
                + {sessionName}
              </Button>
            )}
          </div>
        )}
      </div>
      <p className="small training-note">
        {course.people.length === 0 ? 'Personne n’est encore concerné.' : `Formation suivie par ${trained} sur ${plural(course.people.length, 'personne', 'personnes')}.`}
        {course.validityMonths !== null && ` À refaire après ${course.validityMonths} mois.`}
      </p>
      {waiting.length > 0 && (
        <p className="small" data-training="to-place">
          <strong>À placer :</strong> {names(waiting)}
        </p>
      )}
      {undated.length > 0 && (
        <p className="small" data-training="undated">
          <strong>Date à noter :</strong> {names(undated)}. Sans date, on ne sait pas quand refaire la formation.
        </p>
      )}
      {redo.length > 0 && (
        <p className="small" data-training="redo">
          <strong>À refaire :</strong> {redo.map((p) => `${p.person} (${p.cell.status === 'redo' ? 'depuis' : 'avant'} le ${formatDate(p.cell.validUntil!)})`).join(', ')}
        </p>
      )}
      {course.sessions.length > 0 && (
        <div className="table-wrap">
          <table className="table training-table">
            <caption className="sr-only">Sessions de {course.title}</caption>
            <thead>
              <tr>
                <SortTh by={sort} id="ref">Session</SortTh>
                <SortTh by={sort} id="date">Date et lieu</SortTh>
                <SortTh by={sort} id="seats">Places</SortTh>
                <th scope="col">Gestes</th>
              </tr>
            </thead>
            <tbody>
              {sort.rows.map((s) => {
                const toNote = s.registrations.filter((r) => r.status === 'pending').length;
                return (
                  <tr key={s.id} data-session={s.ref} data-cancelled={s.cancelled || undefined}>
                    <td>
                      <button type="button" className="link-button" onClick={() => ctx.openItem(s.id)}>
                        <span className="ref">{s.ref}</span> {s.title}
                      </button>
                      {s.cancelled && <span className="muted"> (annulée)</span>}
                      {s.trainer && <div className="small muted">Qui forme : {s.trainer}</div>}
                      {s.registrations.length > 0 && (
                        <details className="small">
                          <summary>
                            Voir les personnes<span className="sr-only"> de {s.ref}</span>
                          </summary>
                          <ul>
                            {s.registrations.map((r) => (
                              <li key={r.id}>
                                <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                                  {r.person}
                                </button>
                                {r.status === 'trained' ? ' (formation suivie)' : r.status === 'absent' ? ' (absence)' : r.calledOn ? ` (convocation du ${formatDate(r.calledOn)})` : ''}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </td>
                    <td>
                      {datesOf(s)}
                      {(s.hours || s.place) && <div className="small muted">{[s.hours, s.place].filter(Boolean).join(', ')}</div>}
                      {clashes.get(s.id)?.map((c) => (
                        <div key={c.id} className={`small ${c.sure ? 'training-over' : 'muted'}`} data-clash={c.ref}>
                          {sessionClashText(c)}
                        </div>
                      ))}
                    </td>
                    <td>{s.cancelled ? <span className="muted">—</span> : <Seats s={s} />}</td>
                    <td>
                      {!s.cancelled && (
                        <div className="training-gestures">
                          {may.register && !s.past && s.left !== null && s.left <= 0 ? null : may.register && !s.past ? (
                            <Button size="sm" aria-label={`Inscrire à la session ${s.ref}`} onClick={() => onEnroll(s.id)}>
                              Inscrire…
                            </Button>
                          ) : null}
                          {may.register && toConvoke(s).length > 0 && (
                            <Button size="sm" variant="ghost" aria-label={`Convoquer les personnes de ${s.ref}`} onClick={() => onConvoke(s)}>
                              Convoquer…
                            </Button>
                          )}
                          {may.register && s.registrations.length > 0 && (!s.date || s.date <= toIsoDate(new Date())) && (
                            <Button size="sm" variant={toNote > 0 ? 'secondary' : 'ghost'} aria-label={`Noter les présences de ${s.ref}`} onClick={() => onAttend(s)}>
                              Présences…
                            </Button>
                          )}
                          {s.registrations.length > 0 && <RegisterExportButton register="training" project={ctx.project} session={s} />}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function sessionPreset(ctx: ProjectContext, course: CourseRow) {
  const { config } = resolveTrainingConfig(ctx.method.definition);
  return { title: course.title, fields: { [config!.sessions.courseField]: course.id } };
}

function Cell({ ctx, cell, person, course }: { ctx: ProjectContext; cell: PersonCell | undefined; person: string; course: CourseRow }) {
  if (!cell) return <span className="muted">—</span>;
  const label = PERSON_STATUS_LABELS[cell.status];
  const when =
    cell.status === 'trained' ? [cell.date && `le ${formatDate(cell.date)}`, cell.soon && `à refaire avant le ${formatDate(cell.validUntil!)}`] : cell.status === 'redo' ? [`depuis le ${formatDate(cell.validUntil!)}`] : cell.status === 'registered' || cell.status === 'pending' ? [cell.date && `le ${formatDate(cell.date)}`] : [];
  return (
    <>
      <button type="button" className="training-cell" aria-label={`${person}, ${course.title} : ${label}`} onClick={() => ctx.openItem(cell.registrationId)}>
        <Badge tone={cell.soon ? 'warning' : TONES[cell.status]}>{label}</Badge>
      </button>
      {when.filter(Boolean).map((w, i) => (
        <div key={i} className="small muted">
          {w}
        </div>
      ))}
    </>
  );
}

export function TrainingTab({ ctx }: { ctx: ProjectContext }) {
  const { state, today, overview: o, clashes } = useOverview(ctx);
  const [tab, setTab] = useState<'courses' | 'people'>('courses');
  const [show, setShow] = useState<'' | 'missing'>('');
  const [enrolling, setEnrolling] = useState<{ course: string; session: string } | null>(null);
  const [attending, setAttending] = useState<string | null>(null);
  const [convoking, setConvoking] = useState<string | null>(null);
  const sorts = useMemo(() => peopleSorts(o?.courses ?? []), [o]);
  const people = useMemo(() => (show === 'missing' ? (o?.people ?? NO_PEOPLE).filter((p) => p.missing > 0) : (o?.people ?? NO_PEOPLE)), [o, show]);
  const sort = useTableSort(`training-people ${ctx.project.id}`, people, sorts);
  const config = state.config;
  if (!config || !o) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Réglage des formations à corriger dans la méthode :</strong>
        <ul>
          {state.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  const def = ctx.method.definition;
  const writable = (typeKey: string) => itemWritable(ctx.project, def, typeKey);
  const may = { session: writable(config.sessions.typeKey) ? config.sessions.typeKey : null, register: writable(config.registrations.typeKey) };
  const courses = o.courses.filter((c) => !c.cancelled);
  const course = enrolling && o.courses.find((c) => c.id === enrolling.course);
  const session = attending && o.courses.flatMap((c) => c.sessions).find((s) => s.id === attending);
  const calling = convoking ? o.courses.flatMap((c) => c.sessions.map((s) => ({ course: c, session: s }))).find((x) => x.session.id === convoking) : undefined;
  return (
    <section className="training-tab" aria-labelledby="training-title">
      <h2 id="training-title" className="sr-only">
        Formations
      </h2>
      <PageActions>
        {writable(config.courses.typeKey) && (
          <Button variant="primary" data-shortcut="new" onClick={() => ctx.createItem(config.courses.typeKey)}>
            + {findType(def, config.courses.typeKey)!.label}
          </Button>
        )}
        {o.courses.length > 0 && <RegisterExportButton register="training" project={ctx.project} />}
      </PageActions>
      <MoreHelp lead="Inscrivez les personnes à former, même avant de connaître la session.">
        <p>Une absence garde sa place dans la session. La personne reste à placer : inscrivez-la à une autre date. Une formation à refaire est signalée 60 jours avant.</p>
      </MoreHelp>
      {o.courses.length === 0 ? (
        <EmptyState title="Aucune formation dans ce projet.">Ajoutez une formation, puis ses sessions et les personnes à former.</EmptyState>
      ) : (
        <>
          {o.people.length > 0 && <KeyFigures figures={trainingFigures(o)} label="Formations en bref" testId="formations" />}
          <Tabs
            tabs={[
              { key: 'courses', label: `Par formation (${o.courses.length})` },
              { key: 'people', label: `Par personne (${o.people.length})` },
            ]}
            active={tab}
            onChange={setTab}
            label="Formations ou personnes"
          >
            {tab === 'courses' ? (
              <div className="training-courses">
                {o.courses.map((c) => (
                  <Course key={c.id} ctx={ctx} course={c} clashes={clashes} may={may} onEnroll={(s) => setEnrolling({ course: c.id, session: s })} onAttend={(s) => setAttending(s.id)} onConvoke={(s) => setConvoking(s.id)} />
                ))}
              </div>
            ) : o.people.length === 0 ? (
              <p className="muted">Personne n’est encore inscrit.</p>
            ) : (
              <>
                <div className="training-head">
                  <FormField label="Montrer" htmlFor="training-show">
                    <select id="training-show" value={show} onChange={(e) => setShow(e.target.value as '' | 'missing')}>
                      <option value="">Toutes les personnes</option>
                      <option value="missing">Pas encore à jour</option>
                    </select>
                  </FormField>
                </div>
                {people.length === 0 ? (
                  <p className="muted">Tout le monde est à jour.</p>
                ) : (
                  <div className="table-wrap">
                    <table className="table training-people">
                      <caption className="sr-only">Où en est chaque personne pour chaque formation</caption>
                      <thead>
                        <tr>
                          <SortTh by={sort} id="person">Personne</SortTh>
                          {courses.map((c) => (
                            <SortTh by={sort} id={`course ${c.id}`} key={c.id}>
                              {c.title}
                            </SortTh>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sort.rows.map((p) => (
                          <tr key={p.person} data-person={p.person}>
                            <th scope="row">{p.person}</th>
                            {courses.map((c) => (
                              <td key={c.id} data-status={p.cells[c.id]?.status}>
                                <Cell ctx={ctx} cell={p.cells[c.id]} person={p.person} course={c} />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </Tabs>
        </>
      )}
      {course && <EnrollDialog ctx={ctx} config={config} overview={o} course={course} session={enrolling.session} onClose={() => setEnrolling(null)} />}
      {session && <AttendanceDialog ctx={ctx} config={config} session={session} today={today} onClose={() => setAttending(null)} />}
      {calling && <ConvokeDialog ctx={ctx} config={config} course={calling.course.title} session={calling.session} today={today} onClose={() => setConvoking(null)} />}
    </section>
  );
}

/** Encart du tableau de bord : les chiffres de l'onglet, puis les présences à noter et les formations à refaire. */
export function TrainingCard({ ctx }: { ctx: ProjectContext }) {
  const { overview: o, clashes } = useOverview(ctx);
  const courses = o?.courses.filter((c) => !c.cancelled) ?? [];
  const lines = o
    ? [
        ...courses.flatMap((c) => {
          const n = c.people.filter((p) => p.cell.status === 'redo').length;
          return n > 0 ? [{ id: c.id, text: `${c.title} : à refaire pour ${plural(n, 'personne', 'personnes')}`, danger: true }] : [];
        }),
        // Une fois par paire : la première des deux sessions le dit.
        ...courses.flatMap((c) => c.sessions).flatMap((s) => {
          const others = (clashes.get(s.id) ?? []).filter((x) => x.sure && s.ref.localeCompare(x.ref, 'fr', { numeric: true }) < 0);
          return others.length > 0 ? [{ id: s.id, text: `${s.title} : mêmes personnes, en même temps que ${others.map((x) => x.ref).join(', ')}` }] : [];
        }),
        ...sessionsToClose(o).map((s) => ({ id: s.id, text: `${s.title} : présences à noter${s.date ? ` (${formatDate(s.date)})` : ''}` })),
        ...courses.flatMap((c) => c.sessions.filter((s) => !s.cancelled && !s.past && s.left !== null && s.left < 0).map((s) => ({ id: s.id, text: `${s.title} : ${plural(-s.left!, 'personne', 'personnes')} de trop` }))),
      ]
    : [];
  return (
    <SpaceCard
      title="Formations"
      testId="formations"
      figures={o ? trainingFigures(o) : []}
      lines={lines}
      nothing={!!o && o.courses.length === 0}
      empty={o ? 'Aucune présence à noter, aucune formation à refaire.' : 'Réglage de la méthode à corriger dans le Studio.'}
      more="Voir les formations"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('training')}
    />
  );
}
