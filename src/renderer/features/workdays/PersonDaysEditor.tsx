/**
 * Formulaire des jours d'une personne (CAL-c, D-136 Q6) : rythme daté (une ou deux semaines, matin ou après-midi seulement), jours non
 * travaillés, jours travaillés exceptionnels. Aucun motif. Composant d'affichage : le brouillon vient d'en haut, rien n'est écrit ici.
 */
import { useState } from 'react';
import { MoreHelp } from '../../components/MoreHelp';
import { Button } from '../../components/ui';
import {
  DAY_KIND_LABELS,
  PART_LABELS,
  WEEKDAY_LABELS,
  emptyRhythm,
  emptySpan,
  type DayKind,
  type PersonDraft,
  type RhythmDraft,
  type SpanDraft,
} from './people-workdays-messages';

const replace = <T,>(list: T[], i: number, value: T): T[] => list.map((x, j) => (j === i ? value : x));
const without = <T,>(list: T[], i: number): T[] => list.filter((_, j) => j !== i);

export function SpanRows({ title, hint, list, onChange, disabled, id }: { title: string; hint: string; list: SpanDraft[]; onChange: (next: SpanDraft[]) => void; disabled: boolean; id: string }) {
  return (
    <section className="workdays-block" aria-labelledby={`${id}-h`} data-testid={id}>
      <h3 id={`${id}-h`} aria-level={2}>{title}</h3>
      <p className="muted">{hint}</p>
      {list.length === 0 && <p className="muted">Aucun.</p>}
      <ul className="workdays-rows">
        {list.map((s, i) => (
          <li key={i} className="workdays-row">
            <label>
              <span>Du</span> <input type="date" aria-label={`${title} : début ${i + 1}`} value={s.from} disabled={disabled} onChange={(e) => onChange(replace(list, i, { ...s, from: e.target.value }))} />
            </label>
            <label>
              <span>au</span> <input type="date" aria-label={`${title} : fin ${i + 1}`} value={s.to} disabled={disabled} onChange={(e) => onChange(replace(list, i, { ...s, to: e.target.value }))} />
            </label>
            <label>
              <span className="sr-only">Partie de la journée</span>
              <select aria-label={`${title} : partie ${i + 1}`} value={s.part} disabled={disabled} onChange={(e) => onChange(replace(list, i, { ...s, part: e.target.value as SpanDraft['part'] }))}>
                {(Object.keys(PART_LABELS) as SpanDraft['part'][]).map((p) => (
                  <option key={p} value={p}>
                    {PART_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" disabled={disabled} aria-label={`${title} : retirer la ligne ${i + 1}`} onClick={() => onChange(without(list, i))}>
              Retirer
            </Button>
          </li>
        ))}
      </ul>
      <Button size="sm" disabled={disabled} aria-label={`${title} : ajouter une ligne`} onClick={() => onChange([...list, emptySpan()])}>
        Ajouter une ligne
      </Button>
    </section>
  );
}

function WeekRow({ index, kinds, onChange, disabled, label }: { index: number; kinds: DayKind[]; onChange: (next: DayKind[]) => void; disabled: boolean; label: string }) {
  return (
    <div className="workdays-week" role="group" aria-label={label}>
      {WEEKDAY_LABELS.map((day, d) => (
        <label key={day} className="workdays-weekday">
          <span>{day}</span>
          <select aria-label={`${label} : ${day.toLowerCase()} (rythme ${index + 1})`} value={kinds[d]} disabled={disabled} onChange={(e) => onChange(replace(kinds, d, e.target.value as DayKind))}>
            {(Object.keys(DAY_KIND_LABELS) as DayKind[]).map((k) => (
              <option key={k} value={k}>
                {DAY_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}

function RhythmRow({ index, r, onChange, onRemove, disabled }: { index: number; r: RhythmDraft; onChange: (next: RhythmDraft) => void; onRemove: () => void; disabled: boolean }) {
  const n = index + 1;
  return (
    <li className="workdays-rhythm" data-testid={`workdays-rhythm-${n}`}>
      <div className="workdays-row">
        <label>
          <span>À partir du</span> <input type="date" aria-label={`Rythme ${n} : à partir du`} value={r.from} disabled={disabled} onChange={(e) => onChange({ ...r, from: e.target.value })} />
        </label>
        <label>
          <input type="checkbox" aria-label={`Rythme ${n} : comme l’équipe`} checked={r.sameAsTeam} disabled={disabled} onChange={(e) => onChange({ ...r, sameAsTeam: e.target.checked })} /> <span>Comme l’équipe</span>
        </label>
        <Button size="sm" disabled={disabled} aria-label={`Retirer le rythme ${n}`} onClick={onRemove}>
          Retirer
        </Button>
      </div>
      {!r.sameAsTeam && <RhythmWeeks index={index} r={r} disabled={disabled} onChange={onChange} />}
    </li>
  );
}

/** Jours travaillés d'une semaine, ou de deux qui alternent. */
export function RhythmWeeks({ index, r, onChange, disabled }: { index: number; r: RhythmDraft; onChange: (next: RhythmDraft) => void; disabled: boolean }) {
  const n = index + 1;
  return (
    <>
      <label>
        <input type="checkbox" aria-label={`Rythme ${n} : deux semaines`} checked={r.two} disabled={disabled} onChange={(e) => onChange({ ...r, two: e.target.checked })} /> <span>Rythme de deux semaines</span>
      </label>
      {r.two && (
        <label>
          <span>Lundi de la première semaine</span> <input type="date" aria-label={`Rythme ${n} : lundi de la première semaine`} value={r.anchor} disabled={disabled} onChange={(e) => onChange({ ...r, anchor: e.target.value })} />
        </label>
      )}
      <WeekRow index={index} kinds={r.weeks[0]} label={r.two ? 'Première semaine' : 'Semaine'} disabled={disabled} onChange={(w) => onChange({ ...r, weeks: [w, r.weeks[1]] })} />
      {r.two && <WeekRow index={index} kinds={r.weeks[1]} label="Deuxième semaine" disabled={disabled} onChange={(w) => onChange({ ...r, weeks: [r.weeks[0], w] })} />}
    </>
  );
}

export function PersonDaysEditor({ draft, onChange, disabled }: { draft: PersonDraft; onChange: (next: PersonDraft) => void; disabled: boolean }) {
  // Audit de simplicité (S4, D-450) : le geste courant (noter un jour non travaillé) en tête ; le rythme et les jours travaillés
  // quand même sont repliés, et s'ouvrent d'eux-mêmes dès que la personne en a (l'ouverture reste acquise ensuite).
  const has = draft.rhythms.length > 0 || draft.worked.length > 0;
  const [open, setOpen] = useState(has);
  if (has && !open) setOpen(true);
  return (
    <div className="workdays-editor">
      <SpanRows id="workdays-off" title="Jours non travaillés" hint="Une période, ou une demi-journée : le matin ou l’après-midi seulement." list={draft.off} disabled={disabled} onChange={(off) => onChange({ ...draft, off })} />
      <details className="workdays-more" data-testid="workdays-more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>Rythme de la semaine et jours travaillés quand même</summary>
        <section className="workdays-block" aria-labelledby="workdays-rhythm-h" data-testid="workdays-rhythms">
          <h3 id="workdays-rhythm-h" aria-level={2}>Rythme de la semaine</h3>
          <MoreHelp lead="Sans rythme propre, ce sont les jours de l’équipe.">
            <p>Un nouveau rythme vaut à partir de sa date : le passé garde l’ancien.</p>
          </MoreHelp>
          {draft.rhythms.length === 0 && <p className="muted">Aucun rythme propre.</p>}
          <ul className="workdays-rows">
            {draft.rhythms.map((r, i) => (
              <RhythmRow key={i} index={i} r={r} disabled={disabled} onChange={(next) => onChange({ ...draft, rhythms: replace(draft.rhythms, i, next) })} onRemove={() => onChange({ ...draft, rhythms: without(draft.rhythms, i) })} />
            ))}
          </ul>
          <Button size="sm" disabled={disabled} onClick={() => onChange({ ...draft, rhythms: [...draft.rhythms, emptyRhythm()] })}>
            Ajouter un rythme
          </Button>
        </section>
        <SpanRows id="workdays-worked" title="Jours travaillés quand même" hint="Un jour que le rythme ou l’équipe ferme, et que vous travaillez." list={draft.worked} disabled={disabled} onChange={(worked) => onChange({ ...draft, worked })} />
      </details>
    </div>
  );
}
