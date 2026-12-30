/** Programme d'un événement, jour par jour : une colonne par salle, une ligne par heure (D-1111). Ce qui n'a ni date ni heure lisible est dit à part. */
import type { CSSProperties } from 'react';
import { hourText } from '../../../core/domain/hours-text';
import { clashText, type Moment, type ProgrammeDay, type ProgrammeOverview } from '../../../core/guests/programme';
import { dayInWords, formatDate } from '../../components/dates';
import { plural } from '../../components/text';

export type ExpectedAt = (momentId: string) => number | null;

function MomentCell({ m, open, expected }: { m: Moment; open: (id: string) => void; expected: ExpectedAt }) {
  const clash = clashText(m);
  const people = expected(m.id);
  return (
    <div className="programme-moment" data-moment={m.ref}>
      <button type="button" className="link-button" onClick={() => open(m.id)}>
        {m.title}
      </button>
      <span className="small">
        {m.hours}
        {m.draft && m.stateLabel ? `, ${m.stateLabel.toLowerCase()}` : ''}
      </span>
      {m.speaker && <span className="small muted">Animé par {m.speaker}</span>}
      {people !== null && people > 0 && <span className="small muted">{plural(people, 'personne attendue', 'personnes attendues')}</span>}
      {clash && <span className="small programme-clash">{clash}</span>}
    </div>
  );
}

function Aside({ title, moments, open }: { title: string; moments: readonly Moment[]; open: (id: string) => void }) {
  if (moments.length === 0) return null;
  return (
    <div className="small programme-aside">
      <strong>{title}</strong>
      <ul>
        {moments.map((m) => (
          <li key={m.id}>
            <button type="button" className="link-button" onClick={() => open(m.id)}>
              {m.title}
            </button>
            {[m.hours && `« ${m.hours} »`, m.room].filter(Boolean).length > 0 && ` (${[m.hours && `« ${m.hours} »`, m.room].filter(Boolean).join(', ')})`}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Day({ day, open, expected }: { day: ProgrammeDay; open: (id: string) => void; expected: ExpectedAt }) {
  return (
    <section className="card programme-day" aria-label={formatDate(day.date)} data-day={day.date}>
      <h3>{dayInWords(day.date)}</h3>
      {day.times.length > 0 && (
        <div className="table-wrap">
          <table className="table programme-grid" style={{ '--programme-rooms': day.rooms.length } as CSSProperties}>
            <caption className="sr-only">Programme du {formatDate(day.date)}, par salle</caption>
            <thead>
              <tr>
                <th scope="col">Heure</th>
                {day.rooms.map((r) => (
                  <th scope="col" key={r}>
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {day.times.map((t, row) => (
                <tr key={t}>
                  <th scope="row">{hourText(t)}</th>
                  {day.rooms.map((room) => {
                    const cell = day.cells.find((c) => c.room === room && c.row <= row && row < c.row + c.rows);
                    if (!cell) return <td key={room} />;
                    // La case commencée plus haut tient déjà cette ligne.
                    if (cell.row !== row) return null;
                    return (
                      <td key={room} rowSpan={cell.rows} data-room={room}>
                        {cell.moments.map((m) => (
                          <MomentCell key={m.id} m={m} open={open} expected={expected} />
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Aside title="Horaire à préciser :" moments={day.untimed} open={open} />
    </section>
  );
}

export function ProgrammeGrid({ programme, open, expected }: { programme: ProgrammeOverview; open: (id: string) => void; expected: ExpectedAt }) {
  return (
    <>
      {programme.clashes > 0 && (
        <p className="programme-clash" role="note">
          {plural(programme.clashes, 'croisement à revoir', 'croisements à revoir')} : la même salle, ou la même personne, au même moment.
        </p>
      )}
      {programme.days.map((d) => (
        <Day key={d.date} day={d} open={open} expected={expected} />
      ))}
      <Aside title="Date à fixer :" moments={programme.undated} open={open} />
    </>
  );
}
