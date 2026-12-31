/**
 * « Noter la journée » (D-1341) : une seule fenêtre pour la météo, les effectifs, les travaux, les livraisons et les incidents d'un jour.
 * Seuls les champs changés s'enregistrent, avec la version lue à l'ouverture : la saisie d'une autre personne n'est jamais écrasée.
 */
import { useId, useRef, useState } from 'react';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import type { FieldDef, ObjectTypeDef } from '../../../core/contracts/method';
import { CREW_COMPANY_CHARS, CREW_LINES_MAX, crewFrom, readCrew, companyKey, siteDayTitle, writeCrew, type CrewDraft, type SiteDay, type SitelogConfig, type SitelogField } from '../../../core/sitelog';
import { isIsoDate } from '../../../core/domain/dates';
import { startValue } from '../../../core/domain/fields';
import { MIN_DATE } from '../../../core/domain/workdays';
import { call } from '../../api/client';
import { formatDate } from '../../components/dates';
import { focusWhenReady } from '../../components/focus-when-ready';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

const WEATHER: readonly SitelogField[] = ['morningField', 'afternoonField', 'lowField', 'highField', 'lostHoursField'];
const TEXTS: readonly SitelogField[] = ['workField', 'deliveriesField', 'incidentsField'];
const BLANK: CrewDraft = { company: '', people: '' };

/** Ce qui a été écrit dans la fenêtre, à reporter sur une journée déjà notée. */
export interface DayTyped {
  values: Record<string, string>;
  rows: CrewDraft[];
}
/** D-1521 : un accident touche à la santé, un vol à une infraction. Le conseil vient de l'écran : il vaut pour les méthodes déjà en service. */
const hintOf = (key: SitelogField, described: string | undefined) => (key === 'incidentsField' ? [described, 'Sans le nom ni la blessure d’une personne.'].filter(Boolean).join(' ') : described);
const filled = (rows: readonly CrewDraft[]) => rows.filter((r) => r.company.trim() || r.people.trim());

export function DayDialog({ projectId, type, config, item, date, days, companies, today, typed, onOther, onClose }: { projectId: string; type: ObjectTypeDef; config: SitelogConfig; /** Journée lue à l'ouverture ; `null` : une nouvelle. */ item: Item | null; date: string; days: readonly SiteDay[]; /** Entreprises proposées. */ companies: readonly string[]; today: string; typed: DayTyped | undefined; /** Ouvre la journée déjà notée à cette date, avec ce qui vient d'être écrit. */ onOther: (id: string, typed: DayTyped) => void; onClose: (saved: boolean) => void }) {
  const id = useId();
  const { run, error, busy } = useRunner({ once: true });
  const startOf = (f: FieldDef | undefined): unknown => f && startValue(f);
  const def = (key: SitelogField): FieldDef | undefined => type.fields.find((f) => f.key === config[key]);
  const [first] = useState(() => {
    // Une nouvelle journée montre les valeurs de départ de la méthode : elles seraient enregistrées sans être vues.
    const start = (key: SitelogField): unknown => (item ? item.fields[config[key] ?? ''] : startOf(def(key)));
    const crew = readCrew(start('crewField'));
    const values: Record<string, string> = { dateField: date };
    for (const key of [...WEATHER, ...TEXTS]) {
      const v = start(key);
      values[key] = v === null || v === undefined ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    }
    return { values, rows: crew.lines.map((l): CrewDraft => ({ company: l.company, people: String(l.people) })), other: crew.other };
  });
  const [values, setValues] = useState(() => {
    if (!typed) return first.values;
    const all = { ...first.values };
    for (const key of WEATHER) all[key] ||= typed.values[key] ?? '';
    for (const key of TEXTS) all[key] = [all[key], typed.values[key]].filter(Boolean).join('\n');
    return all;
  });
  const [rows, setRows] = useState<CrewDraft[]>(() => {
    const more = (typed?.rows ?? []).filter((r) => !first.rows.some((x) => companyKey(x.company) === companyKey(r.company)));
    return first.rows.length + more.length > 0 ? [...first.rows, ...more] : [BLANK];
  });
  const crewBox = useRef<HTMLFieldSetElement>(null);
  const focusCrew = (find: string) => void focusWhenReady(() => [...(crewBox.current?.querySelectorAll<HTMLElement>(find) ?? [])].at(-1), { firstMs: 0 });
  const set = (key: string, v: string) => setValues((now) => ({ ...now, [key]: v }));
  const setRow = (n: number, patch: Partial<CrewDraft>) => setRows((now) => now.map((r, i) => (i === n ? { ...r, ...patch } : r)));

  const day = values.dateField!;
  const numberOf = (key: SitelogField): number | null | undefined => {
    const text = values[key]!.trim().replace(',', '.');
    return text === '' ? null : /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
  };
  const [low, high] = [numberOf('lowField'), numberOf('highField')];
  const wrong = WEATHER.find((key) => def(key)?.type === 'number' && numberOf(key) === undefined);
  const already = day === first.values.dateField && item ? undefined : days.find((d) => d.date === day && d.id !== item?.id);
  const crew = crewFrom(rows);
  const crewChanged = JSON.stringify(filled(rows)) !== JSON.stringify(first.rows);
  const otherChanged = [...WEATHER, ...TEXTS].some((key) => values[key] !== first.values[key]);
  const changed = crewChanged || otherChanged || day !== first.values.dateField;
  const dateProblem = !isIsoDate(day) ? 'Indiquez la date.' : day < MIN_DATE ? 'Vérifiez l’année.' : day > today && day !== first.values.dateField ? 'Le journal note ce qui s’est passé : choisissez aujourd’hui ou un jour passé.' : already ? `Cette journée est déjà notée (${already.ref}).` : undefined;
  const problem = wrong ? `${def(wrong)!.label} : écrivez un nombre.` : typeof low === 'number' && typeof high === 'number' && low > high ? 'La température la plus basse dépasse la plus haute.' : crewChanged ? crew.problem : null;
  // La journée d'avant, pour ses entreprises : les nombres sont à compter de nouveau.
  const before = days.find((d) => d.date !== null && d.date < day && d.crew.length > 0);

  const save = async () => {
    const fields: FieldValues = {};
    if (!item || day !== first.values.dateField) fields[config.dateField] = day;
    for (const key of [...WEATHER, ...TEXTS]) {
      if (!config[key] || values[key] === first.values[key]) continue;
      const text = values[key]!.trim();
      fields[config[key]] = text === '' ? null : def(key)!.type === 'number' ? numberOf(key)! : text;
    }
    if (config.crewField && crewChanged) fields[config.crewField] = writeCrew(crew.lines, first.other) || null;
    // Le titre suit la date tant que personne ne l'a réécrit.
    const title = item && item.title !== siteDayTitle(first.values.dateField!) ? undefined : siteDayTitle(day);
    const saved = await run(
      () => (item ? call('items.update', { id: item.id, rev: item.rev, fields, ...(title && title !== item.title ? { title } : {}) }) : call('items.create', { projectId, typeKey: type.key, title: title!, fields })),
      `Journée du ${formatDate(day)} enregistrée.`,
    );
    if (saved) onClose(true);
  };

  const input = (key: SitelogField) => {
    const f = def(key);
    if (!f) return null;
    const common = { id: `${id}-${key}`, value: values[key], disabled: busy };
    return (
      <FormField key={key} label={f.label} htmlFor={common.id} required={f.required} hint={f.type === 'longtext' ? hintOf(key, f.description) : undefined}>
        {f.type === 'enum' ? (
          <select {...common} onChange={(e) => set(key, e.target.value)}>
            <option value="">Non noté</option>
            {f.options?.map((o) => (
              <option key={o.key} value={o.key}>
                {o.label}
              </option>
            ))}
          </select>
        ) : f.type === 'number' ? (
          <input {...common} inputMode="decimal" onChange={(e) => set(key, e.target.value)} />
        ) : (
          <textarea {...common} rows={3} onChange={(e) => set(key, e.target.value)} />
        )}
      </FormField>
    );
  };

  return (
    <Modal
      wide
      unsaved={changed}
      title={item ? `Journée du ${formatDate(first.values.dateField!) || item.ref}` : 'Noter la journée'}
      onClose={() => onClose(false)}
      footer={
        <>
          {problem && (
            <p className="small" role="status">
              {problem}
            </p>
          )}
          <Button onClick={() => onClose(false)}>Annuler</Button>
          <Button variant="primary" disabled={busy || !!dateProblem || !!problem || (!!item && !changed)} onClick={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="Rien n’est enregistré." />
      <FormField label={def('dateField')!.label} htmlFor={`${id}-date`} required error={dateProblem}>
        <input id={`${id}-date`} type="date" min={MIN_DATE} max={today} value={day} disabled={busy} onChange={(e) => set('dateField', e.target.value)} />
      </FormField>
      {typed && <p className="small">Votre saisie est ajoutée à cette journée. Ce qui y était déjà noté est gardé.</p>}
      {already && !item && (
        <p>
          <Button size="sm" onClick={() =>
              onOther(already.id, {
                values: Object.fromEntries([...WEATHER, ...TEXTS].map((key) => [key, values[key] === first.values[key] ? '' : values[key]!.trim()])),
                rows: crewChanged ? filled(rows) : [],
              })
            }>
            Ouvrir la journée du {formatDate(day)}
            {(crewChanged || otherChanged) && ' avec ma saisie'}
          </Button>
        </p>
      )}
      {WEATHER.some(def) && <div className="sitelog-weather">{WEATHER.map(input)}</div>}
      {def('crewField') && (
        <fieldset className="sitelog-crew" ref={crewBox}>
          <legend>{def('crewField')!.label}</legend>
          <datalist id={`${id}-companies`}>
            {companies.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <div className="sitelog-crew-line sitelog-crew-heads" aria-hidden="true">
            <span>Entreprise</span>
            <span>Personnes</span>
          </div>
          {rows.map((r, n) => (
            <div key={n} className="sitelog-crew-line">
              <input data-company={n} aria-label={`Entreprise ${n + 1}`} list={`${id}-companies`} maxLength={CREW_COMPANY_CHARS} value={r.company} disabled={busy} onChange={(e) => setRow(n, { company: e.target.value })} />
              <input aria-label={`Personnes : ${r.company.trim() || `ligne ${n + 1}`}`} data-people inputMode="numeric" maxLength={4} value={r.people} disabled={busy} onChange={(e) => setRow(n, { people: e.target.value })} />
              <Button size="sm" variant="ghost" disabled={busy} aria-label={`Retirer ${r.company.trim() || `la ligne ${n + 1}`}`} onClick={() => {
                setRows((now) => (now.length > 1 ? now.filter((_, i) => i !== n) : [BLANK]));
                focusCrew('[data-add]');
              }}>
                Retirer
              </Button>
            </div>
          ))}
          <Button
            size="sm"
            data-add
            disabled={busy || rows.length >= CREW_LINES_MAX}
            onClick={() => {
              setRows((now) => [...now, BLANK]);
              focusCrew(`[data-company="${rows.length}"]`);
            }}
          >
            Ajouter une entreprise
          </Button>{' '}
          {before && filled(rows).length === 0 && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => {
                setRows(before.crew.map((l) => ({ company: l.company, people: '' })));
                focusCrew('.sitelog-crew-line:nth-of-type(2) [data-people]');
              }}
            >
              Reprendre les entreprises du {formatDate(before.date!)}
            </Button>
          )}
          {first.other.length > 0 && <p className="small muted">Conservé sans être compté : {first.other.join(' ; ')}</p>}
        </fieldset>
      )}
      {TEXTS.map(input)}
      {config.photosField && <p className="small muted">Les photos s’ajoutent ensuite dans la fiche de la journée.</p>}
    </Modal>
  );
}
