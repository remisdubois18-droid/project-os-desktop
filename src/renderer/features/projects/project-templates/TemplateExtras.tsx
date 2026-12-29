/**
 * Réunions et automatismes d'un modèle de projet (D-994, D-995). Une réunion se compose ici ; un automatisme vient du projet d'origine ou de la
 * méthode, et se règle ensuite dans le projet.
 */
import { useMemo, useState, type FormEvent } from 'react';
import { FLOWS_PER_PROJECT_MAX } from '../../../../core/contracts/api/flows';
import { MEETING_MODALITY_LABELS, MEETING_MODALITY_UNSET, type MeetingModality, type RepeatUnit } from '../../../../core/contracts/api/meetings';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { flowText, offeredFlows } from '../../../../core/domain/method-flows';
import { findType, typesWithTrait } from '../../../../core/domain/method-model';
import { plural } from '../../../../core/domain/text';
import { meetingTypeOf, resolveMeetingsConfig } from '../../../../core/meetings/config';
import { SERIES_MAX } from '../../../../core/meetings/recurrence';
import {
  addMeeting, dayLabel, mapFlowNames, PROJECT_TEMPLATE_MEETINGS_MAX, removeFlow, removeMeeting, setFlowOn, setMeeting, withExtras,
  type ProjectTemplateContent, type ProjectTemplateMeeting,
} from '../../../../core/project-templates';
import { Button, FormField, Modal } from '../../../components/ui';
import { readDay, shownDay } from './TemplateItemDialog';

/** Un modèle n'a pas de date : le rythme se dit sans jour de la semaine. */
const RHYTHMS: readonly { unit: RepeatUnit; interval: number; words: string }[] = [
  { unit: 'week', interval: 1, words: 'Chaque semaine' },
  { unit: 'week', interval: 2, words: 'Toutes les deux semaines' },
  { unit: 'month_weekday', interval: 1, words: 'Chaque mois, le même jour de la semaine' },
  { unit: 'month', interval: 1, words: 'Chaque mois, à la même date' },
  { unit: 'month_weekday', interval: 3, words: 'Tous les trois mois' },
  { unit: 'day', interval: 1, words: 'Chaque jour de travail' },
];
const UNITS: Readonly<Record<RepeatUnit, string>> = { day: 'jours de travail', week: 'semaines', month: 'mois', month_weekday: 'mois' };
const rhythmKey = (r: { unit: RepeatUnit; interval: number }): string => `${r.unit}-${r.interval}`;
const rhythmWords = (r: { unit: RepeatUnit; interval: number }): string => RHYTHMS.find((x) => rhythmKey(x) === rhythmKey(r))?.words ?? `Tous les ${r.interval} ${UNITS[r.unit]}`;

const clock = (time: string): string => time.replace(':', ' h ');
const meetingWords = (m: ProjectTemplateMeeting): string =>
  [m.day === undefined ? 'date à choisir' : dayLabel(m.day), m.hours && `de ${clock(m.hours.start)} à ${clock(m.hours.end)}`, m.repeat && `${rhythmWords(m.repeat).toLocaleLowerCase('fr')}, ${m.repeat.count} fois`, m.participants.length > 0 && plural(m.participants.length, 'participant', 'participants')].filter(Boolean).join(', ');

export function TemplateExtras({ content, def, editing, setEditing, onChange }: {
  content: ProjectTemplateContent;
  def: MethodDefinition;
  /** Réunion ouverte : son rang, ou une nouvelle. Le planning en ouvre aussi. */
  editing: number | 'new' | null;
  setEditing: (at: number | 'new' | null) => void;
  onChange: (next: ProjectTemplateContent) => void;
}) {
  const meetings = content.meetings ?? [];
  const flows = content.flows ?? [];
  const canMeet = typesWithTrait(def, 'meeting').length > 0;
  const offered = useMemo(() => offeredFlows(def).filter((f) => !(content.flows ?? []).some((x) => x.name === f.name)), [def, content.flows]);
  const roleLabel = new Map(content.roles.map((r) => [r.key, r.label || 'Rôle sans nom']));
  const tooMany = flows.length + offered.length > FLOWS_PER_PROJECT_MAX;
  const isFull = meetings.length >= PROJECT_TEMPLATE_MEETINGS_MAX;
  return (
    <>
      {canMeet && (
        <section aria-labelledby="pte-meetings">
          <div className="project-template-head">
            <h2 id="pte-meetings">Réunions</h2>
            <Button size="sm" disabled={isFull} title={isFull ? `Un modèle a ${PROJECT_TEMPLATE_MEETINGS_MAX} réunions au plus.` : undefined} onClick={() => setEditing('new')}>Ajouter une réunion</Button>
          </div>
          <p className="small muted">Créées avec le projet, à leur jour, avec leur ordre du jour et leurs participants.</p>
          {meetings.length > 0 && (
            <ul className="project-template-extras">
              {meetings.map((m, n) => (
                <li key={n} data-template-meeting={m.title}>
                  <span><button type="button" className="link-button" onClick={() => setEditing(n)}>{m.title}</button> <span className="small muted">{meetingWords(m)}</span></span>
                  <Button size="sm" variant="ghost" aria-label={`Retirer la réunion ${m.title}`} onClick={() => onChange(removeMeeting(content, n))}>Retirer</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {(flows.length > 0 || offered.length > 0) && (
        <section aria-labelledby="pte-flows">
          <div className="project-template-head">
            <h2 id="pte-flows">Automatismes</h2>
            {offered.length > 0 && (
              <Button size="sm" disabled={tooMany} title={tooMany ? `Un modèle a ${FLOWS_PER_PROJECT_MAX} automatismes au plus.` : undefined} onClick={() => onChange(withExtras(content, { flows: [...flows, ...offered.map(({ name, spec }) => ({ name, spec }))] }))}>
                {offered.length > 1 ? `Ajouter les ${offered.length} de la méthode` : 'Ajouter celui de la méthode'}
              </Button>
            )}
          </div>
          <p className="small muted">Créés en dernier : ils n’agissent pas sur ce que le modèle apporte. Ils se règlent dans le projet.</p>
          {flows.length > 0 && (
            <ul className="project-template-extras">
              {flows.map((f, n) => (
                <li key={n} data-template-flow={f.name}>
                  <span>{f.name || 'Sans nom'} <span className="small muted">{flowText(mapFlowNames(f.spec, (r) => roleLabel.get(r) ?? r), def)}</span></span>
                  <label className="checkbox small"><input type="checkbox" checked={f.off !== true} onChange={(e) => onChange(setFlowOn(content, n, e.target.checked))} /> En marche</label>
                  <Button size="sm" variant="ghost" aria-label={`Retirer l’automatisme ${f.name || n + 1}`} onClick={() => onChange(removeFlow(content, n))}>Retirer</Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {editing !== null && (
        <MeetingDialog
          content={content}
          def={def}
          meeting={editing === 'new' ? null : meetings[editing]!}
          onClose={() => setEditing(null)}
          onApply={(m) => {
            onChange(editing === 'new' ? addMeeting(content, m) : setMeeting(content, editing, m));
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function MeetingDialog({ content, def, meeting, onApply, onClose }: { content: ProjectTemplateContent; def: MethodDefinition; meeting: ProjectTemplateMeeting | null; onApply: (m: ProjectTemplateMeeting) => void; onClose: () => void }) {
  const { config } = resolveMeetingsConfig(def);
  const [title, setTitle] = useState(meeting?.title ?? '');
  const [meetingType, setMeetingType] = useState(meetingTypeOf(config, meeting?.meetingType).key);
  const [phase, setPhase] = useState(meeting ? (meeting.phase ?? '') : (def.phases[0]?.key ?? ''));
  const [day, setDay] = useState(meeting ? (meeting.day === undefined ? '' : shownDay(meeting.day)) : '1');
  const [start, setStart] = useState(meeting?.hours?.start ?? '');
  const [end, setEnd] = useState(meeting?.hours?.end ?? '');
  const [modality, setModality] = useState<MeetingModality | ''>(meeting?.modality ?? '');
  const [rhythm, setRhythm] = useState(meeting?.repeat ? rhythmKey(meeting.repeat) : '');
  const [count, setCount] = useState(String(meeting?.repeat?.count ?? 6));
  const [roles, setRoles] = useState<ReadonlySet<string>>(new Set(meeting?.participants.map((p) => p.role)));
  const [agenda, setAgenda] = useState((meeting ? meeting.agenda.map((p) => p.title) : (meetingTypeOf(config, null).agenda ?? [])).join('\n'));
  // L'ordre du jour proposé suit le type de réunion tant qu'il n'a pas été changé.
  const pickType = (key: string) => {
    const proposed = (k: string): string => (meetingTypeOf(config, k).agenda ?? []).join('\n');
    if (!meeting && agenda === proposed(meetingType)) setAgenda(proposed(key));
    setMeetingType(key);
  };
  const rhythms = meeting?.repeat && !RHYTHMS.some((r) => rhythmKey(r) === rhythmKey(meeting.repeat!)) ? [...RHYTHMS, { ...meeting.repeat, words: rhythmWords(meeting.repeat) }] : RHYTHMS;

  const on = readDay(day);
  // La plupart des méthodes exigent la date d'une réunion : sans jour, le projet ne pourrait pas être créé.
  const type = findType(def, meeting?.typeKey ?? typesWithTrait(def, 'meeting')[0]!.key);
  const needsDay = type?.fields.find((f) => f.key === type.roles?.date)?.required === true;
  const times = Number(count);
  const dayWrong = day.trim() === '' ? needsDay : on === null;
  const hoursWrong = (start !== '' || end !== '') && !(start !== '' && end > start);
  const repeats = rhythms.find((r) => rhythmKey(r) === rhythm && on !== null);
  const countWrong = repeats !== undefined && !(Number.isInteger(times) && times >= 2 && times <= SERIES_MAX);
  const lines = agenda.split('\n').map((l) => l.trim().slice(0, 500)).filter(Boolean);
  const canApply = title.trim() !== '' && !dayWrong && !hoursWrong && !countWrong && lines.length <= 200;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!canApply) return;
    const before = [...(meeting?.agenda ?? [])];
    onApply({
      typeKey: meeting?.typeKey ?? typesWithTrait(def, 'meeting')[0]!.key,
      title: title.trim(),
      meetingType,
      phase: phase || null,
      ...(meeting?.methodElement !== undefined ? { methodElement: meeting.methodElement } : {}),
      fields: meeting?.fields ?? {},
      people: meeting?.people ?? {},
      ...(on !== null ? { day: on } : {}),
      ...(start && end ? { hours: { start, end } } : {}),
      ...(modality ? { modality } : {}),
      ...(repeats ? { repeat: { unit: repeats.unit, interval: repeats.interval, count: times } } : {}),
      participants: [...(meeting?.participants ?? []).filter((p) => roles.has(p.role)), ...content.roles.filter((r) => roles.has(r.key) && !meeting?.participants.some((p) => p.role === r.key)).map((r) => ({ role: r.key }))],
      // Un point gardé garde sa durée, son but et la personne qui le présente.
      agenda: lines.map((l) => {
        const at = before.findIndex((p) => p.title === l);
        return at === -1 ? { title: l } : before.splice(at, 1)[0]!;
      }),
    });
  };
  return (
    <Modal
      title={meeting ? 'Modifier la réunion' : 'Ajouter une réunion'}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="template-meeting" disabled={!canApply}>{meeting ? 'Appliquer' : 'Ajouter'}</Button>
        </>
      }
    >
      <form id="template-meeting" className="form-grid" onSubmit={submit}>
        <div className="span-2">
          <FormField label="Titre" htmlFor="ptm-title" required>
            <input id="ptm-title" value={title} maxLength={500} data-autofocus onChange={(e) => setTitle(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Type de réunion" htmlFor="ptm-type">
          <select id="ptm-type" value={meetingType} onChange={(e) => pickType(e.target.value)}>
            {config.meetingTypes.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </FormField>
        {def.phases.length > 0 && (
          <FormField label="Étape" htmlFor="ptm-phase">
            <select id="ptm-phase" value={phase} onChange={(e) => setPhase(e.target.value)}>
              <option value="">Hors étape</option>
              {def.phases.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </FormField>
        )}
        <FormField label="Jour" htmlFor="ptm-day" required={needsDay} hint={`1 est le début du projet.${needsDay ? '' : ' Vide : la date se choisira dans le projet.'}`} error={dayWrong ? 'Écrivez un nombre entier, sauf 0.' : undefined}>
          <input id="ptm-day" type="number" step={1} value={day} onChange={(e) => setDay(e.target.value)} />
        </FormField>
        <FormField label="Modalité" htmlFor="ptm-modality">
          <select id="ptm-modality" value={modality} onChange={(e) => setModality(e.target.value as MeetingModality | '')}>
            <option value="">{MEETING_MODALITY_UNSET}</option>
            {Object.entries(MEETING_MODALITY_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </FormField>
        <FormField label="Début" htmlFor="ptm-start" error={hoursWrong ? 'Donnez un début, et une fin après lui.' : undefined}>
          <input id="ptm-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </FormField>
        <FormField label="Fin" htmlFor="ptm-end">
          <input id="ptm-end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </FormField>
        <FormField label="Répétition" htmlFor="ptm-rhythm" hint={on === null ? 'Donnez un jour pour la répéter.' : undefined}>
          <select id="ptm-rhythm" value={on === null ? '' : rhythm} disabled={on === null} onChange={(e) => setRhythm(e.target.value)}>
            <option value="">Ne se répète pas</option>
            {rhythms.map((r) => <option key={rhythmKey(r)} value={rhythmKey(r)}>{r.words}</option>)}
          </select>
        </FormField>
        {repeats && (
          <FormField label="Nombre de réunions" htmlFor="ptm-count" error={countWrong ? `De 2 à ${SERIES_MAX}.` : undefined}>
            <input id="ptm-count" type="number" min={2} max={SERIES_MAX} value={count} onChange={(e) => setCount(e.target.value)} />
          </FormField>
        )}
        <fieldset className="span-2 project-template-choices">
          <legend>Participants</legend>
          {content.roles.length === 0 ? <p className="small muted">Ajoutez d’abord des rôles au modèle.</p> : (
            <div className="project-template-types">
              {content.roles.map((r) => (
                <label className="checkbox" key={r.key}>
                  <input
                    type="checkbox"
                    checked={roles.has(r.key)}
                    onChange={(e) => {
                      const next = new Set(roles);
                      if (e.target.checked) next.add(r.key);
                      else next.delete(r.key);
                      setRoles(next);
                    }}
                  />{' '}
                  {r.label || 'Rôle sans nom'}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div className="span-2">
          <FormField label="Ordre du jour" htmlFor="ptm-agenda" hint="Un point par ligne.">
            <textarea id="ptm-agenda" rows={5} value={agenda} onChange={(e) => setAgenda(e.target.value)} />
          </FormField>
        </div>
      </form>
    </Modal>
  );
}
