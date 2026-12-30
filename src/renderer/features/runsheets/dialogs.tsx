/** Fenêtres d'un déroulé (D-790) : le déroulé, une étape, un décalage, une étape passée, une correction d'heure. */
import { useId, useMemo, useState, type ReactNode } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { plural } from '../../../core/domain/text';
import { nextOffset, RUNSHEET_DURATION_MAX, RUNSHEET_KIND_LABELS, RUNSHEET_OFFSET_MAX, RUNSHEET_STEP_KINDS, type PreparedStep, type Runsheet, type RunsheetStep, type RunsheetStepKind, type RunsheetTrack } from '../../../core/runsheets/model';
import { WAVE_STEP_MIN } from '../../../core/rollout/runsheet';
import { call } from '../../api/client';
import { createTitle } from '../../components/create-words';
import { PersonInput } from '../../components/PersonInput';
import { usePeople } from '../../components/people-context';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner, type Runner } from '../../components/use-runner';
import { instantOf, toDay, toTime } from './moment';

const MINUTE = 60_000;

function Frame({ title, action, runner, onClose, onSave, children, disabled = false }: { title: string; action: string; runner: Runner; onClose(): void; onSave(): void; children: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form={id} disabled={runner.busy || disabled}>
            {action}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="runsheet-form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        {children}
        <ErrorBanner error={runner.error} />
      </form>
    </Modal>
  );
}

function Moment({ label, day, time, onDay, onTime, disabled = false, hint, error }: { label: string; day: string; time: string; onDay(v: string): void; onTime(v: string): void; disabled?: boolean; hint?: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <div className="runsheet-pair">
        <FormField label={`${label} : jour`} htmlFor={`${id}-day`} error={error}>
          <input id={`${id}-day`} type="date" value={day} disabled={disabled} onChange={(e) => onDay(e.target.value)} />
        </FormField>
        <FormField label={`${label} : heure`} htmlFor={`${id}-time`}>
          <input id={`${id}-time`} type="time" value={time} disabled={disabled} onChange={(e) => onTime(e.target.value)} />
        </FormField>
      </div>
      {hint && <p className="small muted">{hint}</p>}
    </div>
  );
}

const NO_MOMENT = 'Choisissez un jour et une heure.';

export interface SheetStart {
  title: string;
  startAt: string;
  itemId: string | null;
  notes: string;
}

/** Créer, modifier ou copier un déroulé. `items` : éléments proposés ; absent, le lien ne se choisit pas ici. `prepare` : étapes tirées de l'élément choisi (D-819). */
export function SheetDialog({ projectId, mode, from: given, start: givenStart, items, prepare, onClose, onDone }: { projectId: string; mode: 'create' | 'edit' | 'copy'; from?: Runsheet; start: SheetStart; items?: readonly Pick<Item, 'id' | 'ref' | 'title'>[]; prepare?: (itemId: string) => { steps: PreparedStep[]; total: number }; onClose(): void; onDone(r: Runsheet): void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  // Ce qui était affiché à l'ouverture : un changement reçu entre-temps se signale à l'enregistrement, il ne s'écrase pas.
  const [{ from, start }] = useState({ from: given, start: givenStart });
  const [title, setTitle] = useState(start.title);
  const [day, setDay] = useState(toDay(start.startAt));
  const [time, setTime] = useState(toTime(start.startAt));
  const [itemId, setItemId] = useState(start.itemId ?? '');
  const [notes, setNotes] = useState(start.notes);
  const [bad, setBad] = useState('');
  const [filled, setFilled] = useState(true);
  const ready = useMemo(() => (mode === 'create' && itemId && prepare ? prepare(itemId) : null), [mode, itemId, prepare]);
  const launched = mode === 'edit' && from!.startedAt !== null;
  const save = async () => {
    // Une heure laissée telle quelle garde son instant : au passage à l'heure d'hiver, 02:30 existe deux fois.
    const startAt = instantOf(start.startAt, { day, time });
    if (startAt === null) return setBad(NO_MOMENT);
    setBad('');
    const r = await runner.run(
      () =>
        mode === 'create'
          ? call('runsheet.create', { projectId, title, startAt, itemId: itemId || null, notes, ...(filled && ready && ready.total > 0 ? { steps: ready.steps } : {}) })
          : mode === 'copy'
            ? call('runsheet.duplicate', { id: from!.id, title, startAt })
            : call('runsheet.update', { id: from!.id, rev: from!.rev, title, startAt: launched ? from!.startAt : startAt, itemId: itemId || null, notes }),
      mode === 'create' ? 'Déroulé créé' : mode === 'copy' ? 'Déroulé copié' : 'Déroulé modifié',
    );
    if (r) onDone(r);
  };
  return (
    <Frame title={mode === 'create' ? createTitle('Déroulé') : mode === 'copy' ? 'Copier le déroulé' : 'Modifier le déroulé'} action={mode === 'edit' ? 'Enregistrer' : mode === 'copy' ? 'Copier' : 'Créer le déroulé'} runner={runner} onClose={onClose} onSave={() => void save()}>
      {mode === 'copy' && <p className="muted">Toutes les étapes sont reprises, sans aucune heure réelle. Pratique pour une répétition.</p>}
      <FormField label="Nom" htmlFor={`${id}-title`} required>
        <input id={`${id}-title`} value={title} data-autofocus onChange={(e) => setTitle(e.target.value)} placeholder="Bascule de la messagerie" />
      </FormField>
      <Moment label="Début prévu" day={day} time={time} onDay={setDay} onTime={setTime} disabled={launched} error={bad} hint={launched ? 'Le déroulé est lancé : son début ne change plus.' : mode === 'edit' ? 'Changer le début déplace toutes les étapes.' : ''} />
      {mode !== 'copy' && (
        <>
          {items && (items.length > 0 || itemId) && (
            <FormField label="Élément lié" htmlFor={`${id}-item`} hint="Le déroulé se retrouve alors dans sa fiche.">
              <select id={`${id}-item`} value={itemId} onChange={(e) => setItemId(e.target.value)}>
                <option value="">Aucun</option>
                {itemId && !items.some((i) => i.id === itemId) && <option value={itemId}>{from?.itemLabel ?? 'Élément à la corbeille'}</option>}
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.ref} — {i.title}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          {ready && ready.total > 0 && (
            <div>
              <label className="runsheet-check">
                <input type="checkbox" checked={filled} onChange={(e) => setFilled(e.target.checked)} />
                Une étape par ligne de la vague
              </label>
              <p className="small muted">
                {ready.total > ready.steps.length ? `Les ${ready.steps.length} premières lignes à faire, sur ${ready.total}` : plural(ready.total, 'ligne à faire', 'lignes à faire')}, {WAVE_STEP_MIN} minutes chacune, l’une après l’autre. Vous ajustez ensuite.
              </p>
            </div>
          )}
          <FormField label="Notes" htmlFor={`${id}-notes`} hint="Numéros à appeler, conditions pour commencer…">
            <textarea id={`${id}-notes`} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
        </>
      )}
    </Frame>
  );
}

const wholeNumber = (raw: string): number | null => (/^\d{1,6}$/.test(raw.trim()) ? Number(raw) : null);

/** Ajouter ou modifier une étape. L'heure se choisit à la pendule ; dans le retour en arrière, en minutes après la décision. */
export function StepDialog({ sheet: given, track, step, onClose }: { sheet: Runsheet; track: RunsheetTrack; step?: RunsheetStep; onClose(): void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const people = usePeople();
  // Le début affiché à l'ouverture : l'écart en minutes se compte depuis lui, même s'il change entre-temps ailleurs.
  const [sheet] = useState(given);
  const base = Date.parse(sheet.startAt);
  const offset = step?.offsetMin ?? nextOffset(sheet.steps, track);
  const planned = new Date(base + offset * MINUTE).toISOString();
  const [kind, setKind] = useState<RunsheetStepKind>(step?.kind ?? 'step');
  const [title, setTitle] = useState(step?.title ?? '');
  const [day, setDay] = useState(toDay(planned));
  const [time, setTime] = useState(toTime(planned));
  const [after, setAfter] = useState(String(offset));
  const [duration, setDuration] = useState(String(step?.durationMin ?? 15));
  const [assignee, setAssignee] = useState(step?.assignee ?? '');
  const [details, setDetails] = useState(step?.details ?? '');
  const [bad, setBad] = useState<{ at?: string; duration?: string }>({});
  const begun = step !== undefined && (step.startedAt !== null || step.endedAt !== null);
  const save = async () => {
    const at = instantOf(planned, { day, time });
    const offsetMin = begun ? offset : track === 'back' ? wholeNumber(after) : at === null ? null : Math.round((Date.parse(at) - base) / MINUTE);
    const durationMin = wholeNumber(duration);
    const wrong = {
      ...(offsetMin === null ? { at: track === 'back' ? 'Écrivez un nombre de minutes.' : NO_MOMENT } : offsetMin < 0 ? { at: 'Cette heure est avant le début du déroulé.' } : offsetMin > RUNSHEET_OFFSET_MAX ? { at: 'Une étape commence au plus 30 jours après le début.' } : {}),
      ...(durationMin === null ? { duration: 'Écrivez un nombre de minutes.' } : durationMin > RUNSHEET_DURATION_MAX ? { duration: 'Une étape dure au plus 7 jours.' } : {}),
    };
    setBad(wrong);
    if (Object.keys(wrong).length > 0) return;
    const values = { title, details, assignee: assignee || null, offsetMin: offsetMin!, durationMin: durationMin! };
    const done = await runner.run(() => (step ? call('runsheet.updateStep', { id: sheet.id, stepId: step.id, rev: step.rev, ...values }) : call('runsheet.addStep', { id: sheet.id, track, kind, ...values })));
    if (done) onClose();
  };
  return (
    <Frame title={step ? 'Modifier l’étape' : track === 'back' ? 'Ajouter une étape de retour en arrière' : 'Ajouter une étape'} action={step ? 'Enregistrer' : 'Ajouter'} runner={runner} onClose={onClose} onSave={() => void save()}>
      {!step && track === 'main' && (
        <fieldset className="runsheet-kinds">
          <legend className="sr-only">Nature</legend>
          {RUNSHEET_STEP_KINDS.map((k) => (
            <label key={k}>
              <input type="radio" name={`${id}-kind`} checked={kind === k} onChange={() => setKind(k)} /> {RUNSHEET_KIND_LABELS[k]}
            </label>
          ))}
          {kind === 'gate' && <p className="small muted">À ce moment, une personne choisit : on continue, ou on revient en arrière.</p>}
        </fieldset>
      )}
      <FormField label={kind === 'gate' ? 'Question à trancher' : 'Nom'} htmlFor={`${id}-title`} required>
        <input id={`${id}-title`} value={title} data-autofocus onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'gate' ? 'La copie est-elle complète ?' : 'Couper les accès'} />
      </FormField>
      {track === 'main' ? (
        <Moment label="Prévu" day={day} time={time} onDay={setDay} onTime={setTime} disabled={begun} {...(bad.at ? { error: bad.at } : {})} />
      ) : (
        <FormField label="Minutes après la décision de revenir" htmlFor={`${id}-after`} error={bad.at}>
          <input id={`${id}-after`} type="number" min={0} value={after} disabled={begun} onChange={(e) => setAfter(e.target.value)} />
        </FormField>
      )}
      <div className="runsheet-pair">
        <FormField label="Durée (minutes)" htmlFor={`${id}-duration`} error={bad.duration}>
          <input id={`${id}-duration`} type="number" min={0} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </FormField>
        <FormField label="Responsable" htmlFor={`${id}-who`}>
          <PersonInput id={`${id}-who`} value={assignee} onChange={setAssignee} choices={people} />
        </FormField>
      </div>
      <FormField label="Consignes" htmlFor={`${id}-details`}>
        <textarea id={`${id}-details`} rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
      </FormField>
    </Frame>
  );
}

export function ShiftDialog({ sheet, step, onClose }: { sheet: Runsheet; step: RunsheetStep; onClose(): void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [minutes, setMinutes] = useState('15');
  const [sign, setSign] = useState<1 | -1>(1);
  const [bad, setBad] = useState('');
  const save = async () => {
    const n = wholeNumber(minutes);
    if (!n) return setBad('Écrivez un nombre de minutes.');
    if (n > RUNSHEET_OFFSET_MAX) return setBad('Décalez de 30 jours au plus.');
    setBad('');
    if (await runner.run(() => call('runsheet.shift', { id: sheet.id, stepId: step.id, minutes: n * sign }), 'Heures prévues décalées')) onClose();
  };
  return (
    <Frame title="Décaler la suite" action="Décaler" runner={runner} onClose={onClose} onSave={() => void save()}>
      <p className="muted">L’étape « {step.title} » et toutes les suivantes changent d’heure prévue. Celles déjà commencées ne bougent pas.</p>
      <div className="runsheet-pair">
        <FormField label="Sens" htmlFor={`${id}-sign`}>
          <select id={`${id}-sign`} value={sign} onChange={(e) => setSign(e.target.value === '1' ? 1 : -1)}>
            <option value={1}>Plus tard</option>
            <option value={-1}>Plus tôt</option>
          </select>
        </FormField>
        <FormField label="Minutes" htmlFor={`${id}-min`} error={bad}>
          <input id={`${id}-min`} type="number" min={1} value={minutes} data-autofocus onChange={(e) => setMinutes(e.target.value)} />
        </FormField>
      </div>
    </Frame>
  );
}

export function SkipDialog({ sheet, step, onClose }: { sheet: Runsheet; step: RunsheetStep; onClose(): void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [note, setNote] = useState(step.note);
  const save = async () => {
    if (await runner.run(() => call('runsheet.skipStep', { id: sheet.id, stepId: step.id, note }))) onClose();
  };
  return (
    <Frame title="Passer l’étape" action="Passer l’étape" runner={runner} onClose={onClose} onSave={() => void save()}>
      <FormField label={`Pourquoi passer « ${step.title} » ?`} htmlFor={`${id}-note`} required>
        <textarea id={`${id}-note`} rows={3} value={note} data-autofocus onChange={(e) => setNote(e.target.value)} />
      </FormField>
    </Frame>
  );
}

/** Heures réelles et note d'une étape : une heure oubliée se rattrape après coup. */
export function CorrectDialog({ sheet, step, onClose }: { sheet: Runsheet; step: RunsheetStep; onClose(): void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [start, setStart] = useState(() => (step.startedAt ? { day: toDay(step.startedAt), time: toTime(step.startedAt) } : null));
  const [end, setEnd] = useState(() => (step.endedAt ? { day: toDay(step.endedAt), time: toTime(step.endedAt) } : null));
  const [note, setNote] = useState(step.note);
  const [bad, setBad] = useState<{ start?: string; end?: string }>({});
  const oneTime = step.kind === 'gate' || step.skipped;
  const save = async () => {
    const startedAt = step.startedAt !== null && start ? instantOf(step.startedAt, start) : null;
    const endedAt = step.endedAt !== null && end ? instantOf(step.endedAt, end) : null;
    const wrong = { ...(step.startedAt !== null && startedAt === null ? { start: NO_MOMENT } : {}), ...(step.endedAt !== null && endedAt === null ? { end: NO_MOMENT } : {}) };
    setBad(wrong);
    if (Object.keys(wrong).length > 0) return;
    if (await runner.run(() => call('runsheet.correctStep', { id: sheet.id, stepId: step.id, rev: step.rev, startedAt, endedAt, note }))) onClose();
  };
  return (
    <Frame title="Heures réelles et note" action="Enregistrer" runner={runner} onClose={onClose} onSave={() => void save()}>
      <p className="muted">{step.title}</p>
      {start && !oneTime && <Moment label="Début réel" {...start} onDay={(day) => setStart({ ...start, day })} onTime={(time) => setStart({ ...start, time })} {...(bad.start ? { error: bad.start } : {})} />}
      {end && !step.skipped && <Moment label={oneTime ? 'Décision' : 'Fin réelle'} {...end} onDay={(day) => setEnd({ ...end, day })} onTime={(time) => setEnd({ ...end, time })} {...(bad.end ? { error: bad.end } : {})} />}
      <FormField label="Note" htmlFor={`${id}-note`} hint="Ce qui s’est passé, pour le bilan.">
        <textarea id={`${id}-note`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </FormField>
    </Frame>
  );
}
