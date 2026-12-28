/**
 * Les trois zones de l'éditeur de modèles (D-755) : blocs et données à gauche, page au centre, réglages à droite. Un éditeur (Word, Excel,
 * PowerPoint) garde son état auprès de sa page et pose ses blocs et ses réglages dans les zones de côté.
 */
import { createContext, useContext, useEffect, useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CHARTER_FONTS } from '../../../../core/documents/charter';
import { Sign } from '../../../components/icons';
import { BLOCK_DRAG } from '../../../components/rich-editor/page/drag-types';

export interface Zones {
  blocks: HTMLElement | null;
  settings: HTMLElement | null;
  /** Bloc choisi dans une diapositive : ses réglages doivent se voir. */
  onChosen?: (key: string | null) => void;
}
export const EditorZones = createContext<Zones>({ blocks: null, settings: null });

export function Zone({ at, children }: { at: 'blocks' | 'settings'; children: ReactNode }) {
  const host = useContext(EditorZones)[at];
  return host ? createPortal(children, host) : null;
}

export interface PaletteBlock {
  key: string;
  label: string;
  icon: Parameters<typeof Sign>[0]['kind'];
  onAdd: () => void;
  /** Pourquoi ce bloc ne s'ajoute pas maintenant. */
  off?: string | undefined;
}

/** Blocs à poser : un clic les ajoute à la suite, un glisser les pose où l'on veut. */
export function Palette({ blocks, title = 'Blocs à glisser' }: { blocks: readonly PaletteBlock[]; title?: string }) {
  return (
    <Zone at="blocks">
      <section className="template-palette" aria-label="Blocs" data-testid="template-palette">
        <h2>{title}</h2>
        <ul>
          {blocks.map((b) => (
            <li key={b.key}>
              <button type="button" draggable={!b.off} disabled={!!b.off} title={b.off} data-block={b.key} onMouseDown={(e) => { if (e.detail > 1) e.preventDefault(); }} onDragStart={(e) => {
                e.dataTransfer.setData(BLOCK_DRAG, b.key);
                e.dataTransfer.effectAllowed = 'copy';
              }} onClick={b.onAdd}>
                <Sign kind={b.icon} />
                {b.label}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Zone>
  );
}

/** Groupe de réglages, dans la zone de droite. */
export function Settings({ title, children, testId, first = false, chosen = null }: { title: string; children: ReactNode; testId?: string; /** Élément choisi : devant les autres réglages. */ first?: boolean; /** Bloc choisi, pour montrer ces réglages s'ils sont cachés. */ chosen?: string | null }) {
  const { onChosen } = useContext(EditorZones);
  useEffect(() => {
    if (chosen === null) return;
    onChosen?.(chosen);
    return () => onChosen?.(null);
  }, [chosen, onChosen]);
  return (
    <Zone at="settings">
      <section className="template-settings" aria-label={title} data-testid={testId} data-first={first || undefined}>
        <h2>{title}</h2>
        {children}
      </section>
    </Zone>
  );
}

/** Une ligne de réglage : son nom, puis son champ. */
export function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="template-row">
      {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
      {children}
    </div>
  );
}

export type Choice = readonly [value: string, label: string];

/** Quelques choix côte à côte, un seul pris. */
export function Segments({ label, value, options, onChange }: { label: string; value: string | undefined; options: readonly Choice[]; onChange: (value: string) => void }) {
  return (
    <Row label={label}>
      <span className="template-segments" role="group" aria-label={label}>
        {options.map(([key, name]) => (
          <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{name}</button>
        ))}
      </span>
    </Row>
  );
}

export function Choose({ label, value, options, onChange }: { label: string; value: string; options: readonly Choice[]; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <Row label={label} htmlFor={id}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </Row>
  );
}

/** Polices d'une composition ; `usual` : celle de Project OS, quand rien n'est choisi. */
export function FontChoices({ fonts, usual, onChange }: { fonts: { title: string; text: string } | undefined; usual: string; onChange: (next: { title: string; text: string }) => void }) {
  const now = fonts ?? { title: usual, text: usual };
  const options = (name: string): Choice[] => [...new Set([name, ...CHARTER_FONTS])].map((f) => [f, f] as const);
  return (
    <>
      <Choose label="Police des titres" value={now.title} options={options(now.title)} onChange={(title) => onChange({ ...now, title })} />
      <Choose label="Police du texte" value={now.text} options={options(now.text)} onChange={(text) => onChange({ ...now, text })} />
    </>
  );
}

/** Mesure tapée : elle ne s'applique que si elle est possible, et le champ reprend la valeur en place quand on le quitte. */
export function Measure({ label, value, unit, min, max, step = 1, onChange }: { label: string; value: number; unit: string; min: number; max: number; step?: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <Row label={label} htmlFor={id}>
      <span className="template-measure">
        <input id={id} key={value} type="number" min={min} max={max} step={step} defaultValue={value} data-no-insert onBlur={(e) => {
          const next = Number(e.target.value);
          if (e.target.value !== '' && next >= min && next <= max && next !== value) onChange(next);
          else e.target.value = String(value);
        }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <span className="small muted">{unit}</span>
      </span>
    </Row>
  );
}

/** Une couleur parmi quelques-unes ; `null` : aucune. */
export function Colors({ label, value, options, none, other, onChange }: { label: string; value: string | null; options: readonly { value: string; label: string }[]; /** Nom du choix « aucune ». */ none?: string; other?: string; onChange: (value: string | null) => void }) {
  const name = useId();
  const known = value === null || options.some((o) => o.value === value);
  return (
    <fieldset className="template-accents template-colors">
      <legend>{label}</legend>
      {none && (
        <label title={none} className="is-none">
          <input type="radio" name={name} checked={value === null} onChange={() => onChange(null)} />
          <span aria-hidden="true" />
          <span className="sr-only">{none}</span>
        </label>
      )}
      {[...options, ...(known ? [] : [{ value: value!, label: 'Couleur actuelle' }])].map((o) => (
        <label key={o.value} title={o.label}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span aria-hidden="true" style={{ background: `#${o.value}` }} />
          <span className="sr-only">{o.label}</span>
        </label>
      ))}
      {other && <input type="color" className="template-accent-other" aria-label={other} title={other} value={`#${(value ?? '000000').toLowerCase()}`} onChange={(e) => onChange(e.target.value.slice(1).toUpperCase())} />}
    </fieldset>
  );
}
