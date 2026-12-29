/** Fenêtres d'un déploiement (D-780) : noter une étape sur une ou plusieurs lignes, signaler un blocage, changer de vague, ajouter des lignes. */
import { useMemo, useState, type ReactNode } from 'react';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findType } from '../../../core/domain/method-model';
import { gridItems, skippedSteps } from '../../../core/rollout/compute';
import type { RolloutGrid } from '../../../core/rollout/config';
import { equipmentToFollow, equipmentValue } from '../../../core/rollout/equipment';
import { plural } from '../../components/text';
import { Button, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { readRows, ROWS_MAX, type NewRow, type StepChange } from './rollout-run';
import type { RolloutGestures } from './use-rollout';

export interface DialogProps {
  ctx: ProjectContext;
  grid: RolloutGrid;
  gestures: RolloutGestures;
  items: readonly Item[];
  onClose: () => void;
  /** Le geste est fait : la sélection se vide. */
  onDone: () => void;
}

const nameOf = (items: readonly Item[]): string => (items.length === 1 ? `« ${items[0]!.title} »` : plural(items.length, 'ligne', 'lignes'));

function Frame({ title, label, ready, gestures, onClose, onRun, children }: { title: string; label: string; ready: boolean; gestures: RolloutGestures; onClose: () => void; onRun: () => void; children: ReactNode }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!ready || gestures.busy} aria-busy={gestures.busy} onClick={onRun}>
            {label}
          </Button>
        </>
      }
    >
      {children}
      {gestures.error && (
        <p className="error small" role="alert">
          {gestures.error}
        </p>
      )}
    </Modal>
  );
}

type Choice = StepChange['kind'];

/** `stepKey` : l'étape de la case touchée ; sinon la première qui reste à faire. */
export function StepDialog({ grid, gestures, items, stepKey, onClose, onDone }: DialogProps & { stepKey?: string | undefined }) {
  const today = toIsoDate(new Date());
  const [key, setKey] = useState(() => stepKey ?? grid.steps.find((s) => items.some((i) => !i.fields[s.doneField] && !skippedSteps(grid, i).includes(s.key)))?.key ?? grid.steps[0]!.key);
  const step = grid.steps.find((s) => s.key === key)!;
  const one = items.length === 1 ? items[0]! : null;
  const written = (field: string): string => (one && typeof one.fields[field] === 'string' ? (one.fields[field] as string) : '');
  const someDone = items.some((i) => !!i.fields[step.doneField]);
  const someSkipped = items.some((i) => skippedSteps(grid, i).includes(key));
  const [choice, setChoice] = useState<Choice>('done');
  const [doneOn, setDoneOn] = useState(() => written(step.doneField) || today);
  const [plannedOn, setPlannedOn] = useState(() => written(step.plannedField));
  const [follow, setFollow] = useState(true);
  // Une date déjà écrite pour l'étape choisie remplace la proposition.
  const pick = (next: string) => {
    const s = grid.steps.find((x) => x.key === next)!;
    setKey(next);
    setDoneOn(written(s.doneField) || today);
    setPlannedOn(written(s.plannedField));
    setChoice('done');
  };
  const future = choice === 'done' && doneOn > today;
  const ready = choice === 'done' ? doneOn !== '' && !future : choice !== 'planned' || plannedOn !== '';
  const somePlanned = items.some((i) => !!i.fields[step.plannedField]);
  const change: StepChange = choice === 'done' ? { kind: 'done', date: doneOn } : choice === 'planned' ? { kind: 'planned', date: plannedOn } : { kind: choice };
  const said = {
    done: `« ${step.label} » faite le ${formatDateFr(doneOn)}`,
    undone: `« ${step.label} » n’est plus faite`,
    planned: `date prévue de « ${step.label} », ${formatDateFr(plannedOn)}`,
    unplanned: `« ${step.label} » sans date prévue`,
    skipped: `« ${step.label} » sans objet`,
    needed: `« ${step.label} » de nouveau à faire`,
  }[choice];
  const radio = (kind: Choice, label: string) => (
    <label className="checkbox">
      <input type="radio" name="rollout-step-choice" checked={choice === kind} onChange={() => setChoice(kind)} />
      {label}
    </label>
  );
  return (
    <Frame title={`Noter une étape : ${nameOf(items)}`} label="Enregistrer" ready={ready} gestures={gestures} onClose={onClose} onRun={() => void gestures.step(items, key, change, follow, said).then((ok) => ok && onDone())}>
      <FormField label="Étape" htmlFor="rollout-step">
        <select id="rollout-step" value={key} data-autofocus onChange={(e) => pick(e.target.value)}>
          {grid.steps.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </FormField>
      <fieldset className="rollout-choices">
        <legend>Que voulez-vous noter ?</legend>
        {radio('done', 'Elle est faite')}
        {choice === 'done' && (
          <FormField label="Faite le" htmlFor="rollout-done" error={future ? 'Une étape faite ne peut pas porter une date à venir.' : undefined}>
            <input id="rollout-done" type="date" max={today} value={doneOn} onChange={(e) => setDoneOn(e.target.value)} />
          </FormField>
        )}
        {radio('planned', 'Sa date prévue')}
        {choice === 'planned' && (
          <FormField label="Prévue le" htmlFor="rollout-planned">
            <input id="rollout-planned" type="date" value={plannedOn} onChange={(e) => setPlannedOn(e.target.value)} />
          </FormField>
        )}
        {somePlanned && radio('unplanned', 'Plus de date prévue : l’effacer')}
        {someDone && radio('undone', 'Elle n’est pas faite : effacer la date')}
        {grid.skippedField !== undefined && radio('skipped', 'Elle est sans objet ici')}
        {someSkipped && radio('needed', 'Elle est de nouveau à faire')}
      </fieldset>
      <label className="checkbox">
        <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
        Mettre aussi le statut à jour
      </label>
      <p className="muted small">En cours dès la première étape faite, terminé après la dernière, rouvert si une étape n’est plus faite. Une ligne bloquée le reste tant que ses étapes ne sont pas toutes faites.</p>
    </Frame>
  );
}

export function BlockDialog({ ctx, grid, gestures, items, onClose, onDone }: DialogProps) {
  const one = items.length === 1 ? items[0]! : null;
  const [reason, setReason] = useState(() => (one && grid.reasonField && typeof one.fields[grid.reasonField] === 'string' ? (one.fields[grid.reasonField] as string) : ''));
  // Les raisons déjà écrites dans la grille : la même s'écrit toujours pareil.
  const known = [...new Set(gridItems(grid, ctx.items).flatMap((i) => (grid.reasonField && typeof i.fields[grid.reasonField] === 'string' ? [(i.fields[grid.reasonField] as string).trim()] : [])).filter(Boolean))];
  return (
    <Frame title={`Signaler un blocage : ${nameOf(items)}`} label="Signaler" ready={reason.trim() !== ''} gestures={gestures} onClose={onClose} onRun={() => void gestures.block(items, reason.trim()).then((ok) => ok && onDone())}>
      <FormField label="Raison du blocage" htmlFor="rollout-reason" required hint={grid.reasonField ? 'Elle s’affiche dans la grille et au tableau de bord.' : 'Elle s’écrit dans l’historique de la ligne.'}>
        <input id="rollout-reason" type="text" maxLength={500} list="rollout-reasons" data-autofocus value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <datalist id="rollout-reasons">
        {known.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </Frame>
  );
}

export function WaveDialog({ grid, gestures, items, waves, onClose, onDone }: DialogProps & { waves: readonly Item[] }) {
  const first = items[0]?.fields[grid.waveField ?? ''];
  const [wave, setWave] = useState(() => (typeof first === 'string' && waves.some((w) => w.id === first) ? first : (waves[0]?.id ?? '')));
  const chosen = waves.find((w) => w.id === wave);
  return (
    <Frame
      title={`Changer de vague : ${nameOf(items)}`}
      label="Changer de vague"
      ready
      gestures={gestures}
      onClose={onClose}
      onRun={() => void gestures.wave(items, chosen?.id ?? null, chosen ? `dans « ${chosen.title} »` : 'sans vague').then((ok) => ok && onDone())}
    >
      <WaveChoice id="rollout-wave" waves={waves} value={wave} onChange={setWave} />
    </Frame>
  );
}

/** Au-delà d'un an, une date se règle dans la fiche. */
const SHIFT_MAX = 366;

export function ShiftDialog({ gestures, items, onClose, onDone }: DialogProps) {
  const [typed, setTyped] = useState('');
  const days = Number(typed);
  const good = typed.trim() !== '' && Number.isInteger(days) && days !== 0 && Math.abs(days) <= SHIFT_MAX;
  return (
    <Frame title={`Décaler les dates prévues : ${nameOf(items)}`} label="Décaler" ready={good} gestures={gestures} onClose={onClose} onRun={() => void gestures.shift(items, days).then((ok) => ok && onDone())}>
      <FormField label="Nombre de jours" htmlFor="rollout-shift" required hint="Plus tard : 7. Plus tôt : -7." error={typed.trim() !== '' && !good ? `Écrivez un nombre entier de jours, ${SHIFT_MAX} au plus, autre que zéro.` : undefined}>
        <input id="rollout-shift" type="number" step={1} min={-SHIFT_MAX} max={SHIFT_MAX} data-autofocus value={typed} onChange={(e) => setTyped(e.target.value)} />
      </FormField>
      <p className="muted small">Seules les étapes encore à faire bougent. Une étape prévue un jour de travail reste sur un jour de travail.</p>
    </Frame>
  );
}

function WaveChoice({ id, waves, value, onChange }: { id: string; waves: readonly Item[]; value: string; onChange: (id: string) => void }) {
  return (
    <FormField label="Vague" htmlFor={id}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Sans vague</option>
        {waves.map((w) => (
          <option key={w.id} value={w.id}>
            {w.title}
          </option>
        ))}
      </select>
    </FormField>
  );
}

const RECEIVED_SHOWN = 8;

export function AddRowsDialog({ ctx, grid, gestures, waves, onClose, onDone }: Omit<DialogProps, 'items'> & { waves: readonly Item[] }) {
  const type = findType(ctx.method.definition, grid.typeKey)!;
  const kind = type.fields.find((f) => f.key === grid.kindField);
  const place = type.fields.find((f) => f.key === grid.placeField);
  const placeIsText = place?.type === 'text';
  const [text, setText] = useState('');
  const [kindKey, setKindKey] = useState('');
  const [where, setWhere] = useState('');
  const [wave, setWave] = useState('');
  const read = readRows(text, gridItems(grid, ctx.items).map((i) => i.title), placeIsText);
  const received = useMemo(() => equipmentToFollow(ctx.method.definition, grid, ctx.items), [ctx.method.definition, grid, ctx.items]);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [allShown, setAllShown] = useState(false);
  // Un matériel remis ou suivi par une autre personne pendant la saisie n'est plus à choisir.
  const picked = received.filter((e) => chosen.has(e.id));
  const rows: NewRow[] = [...picked.map((e) => ({ title: e.name.slice(0, 500), place: null, own: equipmentValue(ctx.method.definition, grid, e.id) })), ...read.rows];
  const tooMany = rows.length > ROWS_MAX;
  const fields: FieldValues = { ...(kind && kindKey ? { [kind.key]: kindKey } : {}), ...(place && where.trim() ? { [place.key]: where.trim() } : {}), ...(grid.waveField && wave ? { [grid.waveField]: wave } : {}) };
  return (
    <Frame
      title={`Ajouter : ${type.pluralLabel.toLocaleLowerCase('fr')}`}
      label={rows.length > 1 ? `Ajouter ${rows.length} lignes` : 'Ajouter'}
      ready={rows.length > 0 && !tooMany && read.tooLong === 0}
      gestures={gestures}
      onClose={onClose}
      onRun={() => void gestures.add(rows, fields).then((ok) => ok && onDone())}
    >
      {received.length > 0 && (
        <fieldset className="rollout-received">
          <legend>Matériel reçu, pas encore suivi ici</legend>
          <label className="checkbox">
            <input type="checkbox" checked={picked.length === received.length} onChange={(e) => setChosen(new Set(e.target.checked ? received.map((x) => x.id) : []))} />
            Tout choisir : une ligne pour chacun
          </label>
          {received.slice(0, allShown ? undefined : RECEIVED_SHOWN).map((e) => (
            <label key={e.id} className="checkbox">
              <input type="checkbox" checked={chosen.has(e.id)} onChange={(ev) => setChosen((now) => new Set(ev.target.checked ? [...now, e.id] : [...now].filter((x) => x !== e.id)))} />
              {e.name}
            </label>
          ))}
          {!allShown && received.length > RECEIVED_SHOWN && (
            <Button size="sm" variant="ghost" onClick={() => setAllShown(true)}>
              Montrer les {received.length - RECEIVED_SHOWN} autres
            </Button>
          )}
        </fieldset>
      )}
      <FormField
        label={received.length > 0 ? 'Autres noms, un par ligne' : 'Noms, un par ligne'}
        htmlFor="rollout-names"
        required={received.length === 0}
        hint={placeIsText ? 'Vous pouvez coller une colonne d’un tableur. Une seconde colonne donne le lieu ou le service.' : 'Vous pouvez coller une colonne d’un tableur.'}
        error={tooMany ? `${rows.length} lignes : ${ROWS_MAX} au plus à la fois.` : read.tooLong > 0 ? 'Un nom dépasse 500 signes : raccourcissez-le.' : undefined}
      >
        <textarea id="rollout-names" rows={8} data-autofocus value={text} onChange={(e) => setText(e.target.value)} />
      </FormField>
      {read.already.length > 0 && (
        <p className="small" role="status">
          {plural(read.already.length, 'nom déjà suivi ou écrit deux fois, laissé de côté', 'noms déjà suivis ou écrits deux fois, laissés de côté')} : {read.already.slice(0, 5).join(', ')}
          {read.already.length > 5 ? '…' : '.'}
        </p>
      )}
      <div className="rollout-fields">
        {kind && (
          <FormField label={kind.label} htmlFor="rollout-kind">
            <select id="rollout-kind" value={kindKey} onChange={(e) => setKindKey(e.target.value)}>
              <option value="">À préciser</option>
              {(kind.options ?? []).map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {place && (
          <FormField label={place.label} htmlFor="rollout-place">
            {placeIsText ? (
              <input id="rollout-place" type="text" value={where} onChange={(e) => setWhere(e.target.value)} />
            ) : (
              <select id="rollout-place" value={where} onChange={(e) => setWhere(e.target.value)}>
                <option value="">À préciser</option>
                {(place.options ?? []).map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
          </FormField>
        )}
        {grid.waveField && waves.length > 0 && <WaveChoice id="rollout-add-wave" waves={waves} value={wave} onChange={setWave} />}
      </div>
    </Frame>
  );
}
