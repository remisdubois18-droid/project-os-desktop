/**
 * La fiche se compose là où on la voit (D-911) : on y glisse un genre de champ, on déplace un champ d'une section à l'autre, on range les
 * sections, on renomme sur place, et un clic règle à côté. Même découpage que la fiche d'un élément (`formSections` du noyau) ; ici une
 * section repliée reste ouverte, pour qu'on puisse y poser un champ. Sans section, glisser change l'ordre des champs.
 */
import { useState, type ReactNode } from 'react';
import { FIELD_TYPES, type FieldDef, type FieldType, type ObjectTypeDef } from '../../../core/contracts/method';
import { isWideField } from '../../../core/domain/fields';
import { formSections, type FormSectionView } from '../../../core/domain/method-model';
import { changeFieldType } from '../../../core/studio/editing';
import { addFieldAt, duplicateField, moveSection, placeField, placeFieldAt, placeSectionAt, removeSection, sectionFromField, stepField, unplacedFields, updateSection } from '../../../core/studio/form-layout';
import { FieldInput } from '../../components/FieldInput';
import { InlineNameInput, RENAME_HINT, useInlineName } from '../../components/inline-name';
import { useSortDrag, type SortItem, type SortSpot } from '../../components/sort/use-sort-drag';
import { Button, FormField } from '../../components/ui';
import { FIELD_TYPE_LABELS } from './labels';
import './studio-souris.css';

const NEW_SECTION = '+section';
const SECTIONS = '+sections';
/** Un genre de champ sorti de la palette, avant d'avoir une clé. */
const NEW = 'nouveau:';

export interface SheetComposerProps {
  type: ObjectTypeDef;
  onChange: (type: ObjectTypeDef) => void;
  /** Retire le champ de la méthode, avec ses mentions ; absent : le geste n'est pas offert. */
  onRemoveField?: ((key: string) => void) | undefined;
  /** Refus du dernier retrait. */
  refusal?: string | undefined;
  /** Ouvre tous les réglages du champ (choix d'une liste, conditions, formule…). */
  onOpenField?: ((key: string) => void) | undefined;
  /** Fiche du projet : elle ne reçoit pas de fichier (D-731). */
  noFile?: boolean | undefined;
}

type Picked = { kind: 'field' | 'section'; key: string };

export function SheetComposer({ type, onChange, onRemoveField, refusal, onOpenField, noFile }: SheetComposerProps) {
  const kinds = noFile ? FIELD_TYPES.filter((k) => k !== 'file') : FIELD_TYPES;
  const [wanted, setPicked] = useState<Picked | null>(null);
  const names = useInlineName();
  const sections = formSections(type);
  const placed = type.form?.sections ?? [];
  /** Section de la méthode, ou `null` : sans section, ou « Autres informations ». */
  const sectionOf = (zone: string) => (placed.some((s) => s.key === zone) ? zone : null);
  const field = wanted?.kind === 'field' ? type.fields.find((f) => f.key === wanted.key) : undefined;
  const section = wanted?.kind === 'section' ? placed.find((s) => s.key === wanted.key) : undefined;

  /** Applique le geste ; une section que le geste vide disparaît : c'est dit. */
  const apply = (next: ObjectTypeDef, words: string): string => {
    // Reposé à sa place, ou une flèche au bord : rien à annuler ensuite.
    if (JSON.stringify([next.fields, next.form]) === JSON.stringify([type.fields, type.form])) return '';
    const gone = placed.filter((s) => !next.form?.sections.some((x) => x.key === s.key)).map((s) => `« ${s.label} »`);
    onChange(next);
    return gone.length > 0 ? `${words} Section ${gone.join(', ')} retirée : elle n’a plus de champ.` : words;
  };
  const placeWords = (next: ObjectTypeDef, key: string): string => {
    const at = formSections(next).find((s) => s.fields.some((f) => f.key === key));
    if (!at) return '';
    return `« ${next.fields.find((f) => f.key === key)!.label} » : place ${at.fields.findIndex((f) => f.key === key) + 1} sur ${at.fields.length}${at.label ? ` dans « ${at.label} »` : ''}.`;
  };

  const add = (kind: FieldType, zone: string | null, index: number): string => {
    const made = addFieldAt(type, FIELD_TYPE_LABELS[kind], kind, zone === NEW_SECTION || zone === null ? null : sectionOf(zone), index);
    const next = zone === NEW_SECTION ? (sectionFromField(made.type, made.fieldKey)?.type ?? made.type) : made.type;
    setPicked({ kind: 'field', key: made.fieldKey });
    // Le nom proposé est celui du genre : on le remplace aussitôt.
    names.start(`f:${made.fieldKey}`);
    return apply(next, `Champ ajouté. ${placeWords(next, made.fieldKey)}`);
  };

  const drop = (item: SortItem, spot: SortSpot): string => {
    if (item.kind === 'section') {
      const key = item.id.slice(2);
      return apply(placeSectionAt(type, key, Math.min(spot.index, placed.length - 1)), `Section « ${item.label} » déplacée.`);
    }
    if (item.kind === 'new') return add(item.id.slice(NEW.length) as FieldType, spot.zone, spot.index);
    const key = item.id.slice(2);
    setPicked({ kind: 'field', key });
    if (spot.zone === NEW_SECTION) {
      const made = sectionFromField(type, key);
      if (!made) return '';
      names.start(`s:${made.sectionKey}`);
      return apply(made.type, `Section ajoutée. ${placeWords(made.type, key)}`);
    }
    const next = placeFieldAt(type, key, sectionOf(spot.zone), spot.index);
    return apply(next, placeWords(next, key));
  };

  const sort = useSortDrag({
    onDrop: drop,
    onStep: (item, delta) => {
      const key = item.id.slice(2);
      const next = item.kind === 'section' ? moveSection(type, key, delta) : stepField(type, key, delta);
      return apply(next, item.kind === 'section' ? `Section « ${item.label} » : place ${(next.form?.sections.findIndex((s) => s.key === key) ?? 0) + 1} sur ${placed.length}.` : placeWords(next, key));
    },
  });

  const setField = (next: FieldDef) => onChange({ ...type, fields: type.fields.map((f) => (f.key === next.key ? next : f)) });
  /** Nom d'une case : texte cliquable, ou champ de saisie pendant qu'on le change. */
  const nameOf = (id: string, label: string, what: string, picked: boolean, rename: (label: string) => void, pick: () => void, mark?: ReactNode) =>
    names.editing === id ? (
      <InlineNameInput
        value={label}
        label={`Nouveau nom ${what} « ${label} »`}
        onRename={rename}
        onDone={(keyboard) => {
          names.stop(keyboard);
        }}
      />
    ) : (
      <button type="button" className="composer-name" data-sort-through="" aria-pressed={picked} title={RENAME_HINT} {...names.openers(id)} onClick={sort.unlessDragged(pick)}>
        {label || '(sans libellé)'}
        {mark}
      </button>
    );

  const fieldBox = (f: FieldDef) => {
    const item: SortItem = { id: `f:${f.key}`, kind: 'field', label: f.label || '(sans libellé)' };
    const picked = field?.key === f.key;
    const pick = () => setPicked({ kind: 'field', key: f.key });
    return (
      <div key={f.key} className={isWideField(f) ? 'composer-field span-2' : 'composer-field'} data-sort-wide={isWideField(f) || undefined} data-picked={picked || undefined} {...sort.itemProps(item.id)} {...sort.grab(item)}>
        <div className="composer-head">
          {sort.grip(item, `Déplacer le champ « ${item.label} »`)}
          {nameOf(item.id, f.label, 'du champ', picked, (label) => setField({ ...f, label }), pick, f.required && <span className="composer-required"> *</span>)}
        </div>
        {/* Le champ se regarde ; un clic dessus règle, il ne saisit rien. */}
        <div className="composer-input" onClick={sort.unlessDragged(pick)}>
          <div inert>
            <FieldInput def={f} id={`studio-preview-${type.key}-${f.key}`} value={undefined} onChange={() => undefined} disabled />
          </div>
        </div>
      </div>
    );
  };

  const grid = (s: FormSectionView) => (
    <div className="form-grid composer-grid" data-sort-side="" {...sort.zoneProps(s.key, 'field new')}>
      {s.fields.map(fieldBox)}
      {s.fields.length === 0 && <p className="muted small span-2">Aucun champ : glissez-en un ici, ou cliquez sur un genre de champ.</p>}
    </div>
  );

  return (
    <div className="composer" {...sort.rootProps}>
      <div className="composer-palette" role="group" aria-label="Champs à ajouter">
        <span className="composer-palette-title">Ajouter un champ</span>
        {kinds.map((kind) => {
          const item: SortItem = { id: `${NEW}${kind}`, kind: 'new', label: FIELD_TYPE_LABELS[kind] };
          return (
            <button key={kind} type="button" className="composer-chip" title="Glisser dans la fiche, ou cliquer pour ajouter à la fin" {...sort.grab(item)} onClick={sort.unlessDragged(() => sort.say(add(kind, null, type.fields.length)))}>
              {item.label}
            </button>
          );
        })}
      </div>
      <section className="studio-preview studio-form-preview" aria-label={`Aperçu du formulaire ${type.label}`}>
        <div className="studio-subtitle">Fiche « {type.label} »</div>
        <FormField label={type.titleLabel || 'Titre'} htmlFor={`studio-preview-${type.key}-title`} required>
          <input id={`studio-preview-${type.key}-title`} disabled value="" />
        </FormField>
        <div {...sort.zoneProps(SECTIONS, 'section')}>
          {sections.map((s) => {
            if (s.label === null) return <div key={s.key}>{grid(s)}</div>;
            const own = sectionOf(s.key) !== null;
            const item: SortItem = { id: `s:${s.key}`, kind: 'section', label: s.label || '(sans intitulé)' };
            return (
              <fieldset key={s.key} className="form-section composer-section" data-section={s.key} data-picked={section?.key === s.key || undefined} {...(own ? { ...sort.itemProps(item.id), 'data-sort-wide': '' } : {})}>
                <legend>
                  {own ? (
                    <span className="composer-head">
                      {sort.grip(item, `Déplacer la section « ${item.label} »`)}
                      {nameOf(item.id, s.label, 'de la section', section?.key === s.key, (label) => onChange(updateSection(type, s.key, { label })), () => setPicked({ kind: 'section', key: s.key }))}
                    </span>
                  ) : (
                    s.label
                  )}
                </legend>
                {s.collapsed && <p className="small muted">Repliée à l’ouverture de la fiche.</p>}
                {s.description && <p className="small muted">{s.description}</p>}
                {grid(s)}
              </fieldset>
            );
          })}
        </div>
        {type.fields.length > 0 && (
          <div className="composer-new-section" {...sort.zoneProps(NEW_SECTION, 'field new')}>
            Glissez un champ ici pour ouvrir une nouvelle section
          </div>
        )}
      </section>
      <aside className="composer-panel" aria-label="Réglages de la case choisie">
        {refusal && (
          <p role="alert" className="banner banner-warning">
            {refusal}
          </p>
        )}
        {field ? (
          <FieldPanel
            key={field.key}
            field={field}
            kinds={kinds}
            sections={placed}
            at={placed.find((s) => s.fields.includes(field.key))?.key ?? ''}
            onField={setField}
            onPlace={(key) => sort.say(apply(placeField(type, field.key, key || null), `« ${field.label} » déplacé.`))}
            onDuplicate={() => {
              const copy = duplicateField(type, field.key);
              if (!copy) return;
              onChange(copy.type);
              setPicked({ kind: 'field', key: copy.fieldKey });
              names.start(`f:${copy.fieldKey}`);
            }}
            onOpen={onOpenField && (() => onOpenField(field.key))}
            onRemove={onRemoveField && (() => onRemoveField(field.key))}
          />
        ) : section ? (
          <>
            <h4>Section « {section.label} »</h4>
            <div className="studio-label">
              <label htmlFor="composer-section-label">Nom de la section</label>
              <input id="composer-section-label" value={section.label} maxLength={120} onChange={(e) => onChange(updateSection(type, section.key, { label: e.target.value }))} />
            </div>
            <div className="studio-label">
              <label htmlFor="composer-section-description">Phrase sous le nom (facultatif)</label>
              <textarea id="composer-section-description" rows={2} value={section.description ?? ''} maxLength={500} onChange={(e) => onChange(updateSection(type, section.key, { description: e.target.value || undefined }))} />
            </div>
            <label className="checkbox">
              <input type="checkbox" checked={section.collapsed === true} onChange={(e) => onChange(updateSection(type, section.key, { collapsed: e.target.checked }))} />
              Repliée quand la fiche s’ouvre
            </label>
            <div className="composer-gestures">
              <Button size="sm" variant="danger" onClick={() => onChange(removeSection(type, section.key))}>
                Retirer cette section
              </Button>
            </div>
            <p className="hint small">Ses champs restent dans la fiche, sous « Autres informations ».</p>
          </>
        ) : (
          <p className="muted small">
            Glissez un champ pour le déplacer. Cliquez sur un champ ou sur une section pour les régler ici. Double-cliquez sur un nom pour le changer.
            {placed.length > 0 && unplacedFields(type).length > 0 && ' « Autres informations » réunit les champs sans section.'}
          </p>
        )}
      </aside>
      {sort.layer}
    </div>
  );
}

interface FieldPanelProps {
  field: FieldDef;
  kinds: readonly FieldType[];
  sections: readonly { key: string; label: string }[];
  /** Section du champ ; vide : aucune. */
  at: string;
  onField: (field: FieldDef) => void;
  onPlace: (section: string) => void;
  onDuplicate: () => void;
  onOpen?: (() => void) | undefined;
  onRemove?: (() => void) | undefined;
}

/** L'essentiel d'un champ ; le reste s'ouvre dans « Champs ». */
function FieldPanel({ field, kinds, sections, at, onField, onPlace, onDuplicate, onOpen, onRemove }: FieldPanelProps) {
  return (
    <>
      <h4>Champ « {field.label} »</h4>
      <div className="studio-label">
        <label htmlFor="composer-field-label">Nom du champ</label>
        <input id="composer-field-label" value={field.label} maxLength={120} onChange={(e) => onField({ ...field, label: e.target.value })} />
      </div>
      <div className="studio-label">
        <label htmlFor="composer-field-type">Genre</label>
        <select id="composer-field-type" value={field.type} onChange={(e) => onField(changeFieldType(field, e.target.value as FieldType))}>
          {kinds.map((t) => (
            <option key={t} value={t}>
              {FIELD_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      {!field.formula && field.type !== 'file' && (
        <label className="checkbox">
          <input
            type="checkbox"
            checked={field.required === true}
            onChange={(e) => {
              const { required: _r, requiredWhen: _w, ...rest } = field;
              onField(e.target.checked ? { ...rest, required: true } : rest);
            }}
          />
          Toujours obligatoire
        </label>
      )}
      <div className="studio-label">
        <label htmlFor="composer-field-help">Aide sous le champ</label>
        <textarea
          id="composer-field-help"
          rows={2}
          value={field.description ?? ''}
          maxLength={2000}
          onChange={(e) => {
            const { description: _d, ...rest } = field;
            onField(e.target.value ? { ...rest, description: e.target.value } : rest);
          }}
        />
      </div>
      {sections.length > 0 && (
        <div className="studio-label">
          <label htmlFor="composer-field-section">Dans la section</label>
          <select id="composer-field-section" value={at} onChange={(e) => onPlace(e.target.value)}>
            <option value="">Autres informations</option>
            {sections.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label || s.key}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="composer-gestures">
        {onOpen && (
          <Button size="sm" onClick={onOpen}>
            Tous ses réglages
          </Button>
        )}
        <Button size="sm" onClick={onDuplicate}>
          Dupliquer
        </Button>
        {onRemove && (
          <Button size="sm" variant="danger" onClick={onRemove}>
            Retirer ce champ
          </Button>
        )}
      </div>
    </>
  );
}
