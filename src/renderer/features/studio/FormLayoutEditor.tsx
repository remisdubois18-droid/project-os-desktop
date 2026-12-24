/**
 * Mise en page du formulaire d'un type (UC-08) : sections (ajouter, renommer, décrire, replier, réordonner,
 * retirer), placement des champs, champs non placés visibles, aperçu fidèle à la fiche (`formSections` du noyau,
 * mêmes classes que l'éditeur d'élément). Réordonnancement par boutons, utilisable au clavier.
 */
import { Fragment, useState, type FormEvent, type ReactNode } from 'react';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { formSections } from '../../../core/domain/method-model';
import {
  addSection,
  disableForm,
  enableForm,
  moveFieldInSection,
  moveSection,
  placeField,
  removeSection,
  unplacedFields,
  updateSection,
} from '../../../core/studio/form-layout';
import { plural } from '../../../core/domain/text';
import { FieldInput } from '../../components/FieldInput';
import { Button, FormField } from '../../components/ui';
import { Fold } from './Fold';
import { fid } from './paths';
import { MOTS } from './mots-methodes';
import { isWideField } from '../../../core/domain/fields';

const UNPLACED = '';

/** Au-delà, la liste des champs d'une section est repliée quand on arrive sur la fiche (ERG-01 : une fiche tient en peu d'écrans). */
const SHOWN_FIELDS = 5;

/** Champs d'une section. Ouverte ou repliée, la liste le reste quand un champ y entre, en sort ou change de rang. */
function SectionFields({ count, folded, children }: { count: number; folded: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(!folded);
  return (
    <Fold title={`${plural(count, 'champ', 'champs')} dans cette section`} open={open} onToggle={setOpen}>
      {children}
    </Fold>
  );
}

/** Aperçu de la fiche : même découpage et mêmes éléments que l'éditeur d'élément, en lecture seule. */
function FormPreview({ type }: { type: ObjectTypeDef }) {
  return (
    <section className="studio-preview studio-form-preview" aria-label={`Aperçu du formulaire ${type.label}`}>
      <div className="studio-subtitle">Aperçu de la fiche « {type.label} »</div>
      <FormField label={type.titleLabel || 'Titre'} htmlFor={`studio-preview-${type.key}-title`} required>
        <input id={`studio-preview-${type.key}-title`} disabled value="" />
      </FormField>
      {formSections(type).map((section) => {
        const grid = (
          <div className="form-grid">
            {section.fields.map((f) => (
              <div key={f.key} className={isWideField(f) ? 'span-2' : ''}>
                <FormField label={f.label} htmlFor={`studio-preview-${type.key}-${f.key}`} required={f.required} hint={f.formula ? 'Calculé' : f.description}>
                  <FieldInput def={f} id={`studio-preview-${type.key}-${f.key}`} value={undefined} onChange={() => undefined} disabled />
                </FormField>
              </div>
            ))}
          </div>
        );
        if (section.label === null) return <Fragment key={section.key}>{grid}</Fragment>;
        const description = section.description && <p className="small muted">{section.description}</p>;
        return section.collapsed ? (
          <details key={section.key} className="form-section" data-section={section.key}>
            <summary>{section.label}</summary>
            {description}
            {grid}
          </details>
        ) : (
          <fieldset key={section.key} className="form-section" data-section={section.key}>
            <legend>{section.label}</legend>
            {description}
            {grid}
          </fieldset>
        );
      })}
    </section>
  );
}

export function FormLayoutEditor({
  type,
  ti,
  onChange,
  idBase,
}: {
  type: ObjectTypeDef;
  ti: number;
  onChange: (type: ObjectTypeDef) => void;
  /** Chemin des identifiants (erreurs cliquables) ; par défaut le formulaire du type `ti` (`projectForm` : fiche projet, EC-10). */
  idBase?: readonly (string | number)[];
}) {
  const base = idBase ?? (['objectTypes', ti, 'form'] as const);
  const unplaced = unplacedFields(type);
  const [label, setLabel] = useState('');
  const [first, setFirst] = useState('');
  const sections = type.form?.sections ?? [];
  // Relevé une fois, à l'arrivée : les champs que la personne est en train de ranger ne se replient jamais sous ses yeux.
  const [long] = useState(() => new Set(sections.filter((s) => s.fields.length > SHOWN_FIELDS).map((s) => s.key)));
  const fieldLabel = (key: string) => type.fields.find((f) => f.key === key)?.label ?? key;
  const firstField = first && type.fields.some((f) => f.key === first) ? first : unplaced[0] ?? type.fields[0]?.key ?? '';

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !firstField) return;
    onChange(addSection(type, label, [firstField]));
    setLabel('');
    setFirst('');
  };

  const placeSelect = (fieldKey: string, current: string | null) => (
    <select
      aria-label={`Section du champ ${fieldLabel(fieldKey)}`}
      value={current ?? UNPLACED}
      onChange={(e) => onChange(placeField(type, fieldKey, e.target.value || null))}
    >
      <option value={UNPLACED}>(non placé — « Autres informations »)</option>
      {sections.map((s) => (
        <option key={s.key} value={s.key}>
          {s.label || s.key}
        </option>
      ))}
    </select>
  );

  if (type.fields.length === 0) return <p className="muted" id={fid(...base)}>Ajoutez des champs pour composer le formulaire.</p>;

  return (
    <div className="studio-form-layout" id={fid(...base)}>
      {!type.form ? (
        <div className="studio-row">
          <span className="muted">Aucune section : la fiche présente les champs dans leur ordre.</span>
          <Button size="sm" onClick={() => onChange(enableForm(type))}>
            Organiser en sections
          </Button>
        </div>
      ) : (
        <>
          <p className="muted small">
            Une section regroupe des champs sous un intitulé. Les champs non placés restent affichés dans « Autres informations » : la mise en page ne
            masque rien. Une section repliée s’ouvre d’elle-même si l’un de ses champs est en erreur.
          </p>
          <div id={fid(...base, 'sections')}>
            {sections.map((s, j) => {
              const sb = [...base, 'sections', j] as const;
              return (
                <fieldset key={s.key} className="studio-card" id={fid(...sb)} data-section={s.key}>
                  <legend>Section {s.label || '(sans intitulé)'}</legend>
                  <div className="studio-card-actions">
                    <code className="studio-key" title={MOTS.shortNameStable}>
                      {s.key}
                    </code>
                    <Button size="sm" variant="ghost" aria-label={`Monter la section ${s.label}`} disabled={j === 0} onClick={() => onChange(moveSection(type, s.key, -1))}>
                      ↑
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Descendre la section ${s.label}`}
                      disabled={j === sections.length - 1}
                      onClick={() => onChange(moveSection(type, s.key, 1))}
                    >
                      ↓
                    </Button>
                    <Button size="sm" variant="danger" aria-label={`Retirer la section ${s.label}`} onClick={() => onChange(removeSection(type, s.key))}>
                      Retirer
                    </Button>
                  </div>
                  <div className="studio-grid">
                    <div className="studio-label">
                      <label htmlFor={fid(...sb, 'label')}>Intitulé de la section</label>
                      <input id={fid(...sb, 'label')} value={s.label} maxLength={120} onChange={(e) => onChange(updateSection(type, s.key, { label: e.target.value }))} />
                    </div>
                    <div className="studio-label">
                      <label htmlFor={fid(...sb, 'description')}>Description (facultatif)</label>
                      <input
                        id={fid(...sb, 'description')}
                        value={s.description ?? ''}
                        maxLength={500}
                        onChange={(e) => onChange(updateSection(type, s.key, { description: e.target.value || undefined }))}
                      />
                    </div>
                    <label className="checkbox studio-check">
                      <input type="checkbox" id={fid(...sb, 'collapsed')} checked={s.collapsed === true} onChange={(e) => onChange(updateSection(type, s.key, { collapsed: e.target.checked }))} />
                      Repliée à l’ouverture
                    </label>
                  </div>
                  <SectionFields count={s.fields.length} folded={long.has(s.key)}>
                    <ol className="studio-list" id={fid(...sb, 'fields')} aria-label={`Champs de la section ${s.label}`}>
                      {s.fields.map((k, n) => (
                        <li key={k} className="studio-row">
                          <span className="studio-grow">
                            {fieldLabel(k)} {!type.fields.some((f) => f.key === k) && <span className="muted small">(champ absent)</span>}
                          </span>
                          <Button size="sm" variant="ghost" aria-label={`Monter le champ ${fieldLabel(k)} dans la section`} disabled={n === 0} onClick={() => onChange(moveFieldInSection(type, s.key, k, -1))}>
                            ↑
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Descendre le champ ${fieldLabel(k)} dans la section`}
                            disabled={n === s.fields.length - 1}
                            onClick={() => onChange(moveFieldInSection(type, s.key, k, 1))}
                          >
                            ↓
                          </Button>
                          {placeSelect(k, s.key)}
                        </li>
                      ))}
                    </ol>
                  </SectionFields>
                  {s.fields.length === 1 && <p className="hint small">Une section contient au moins un champ : déplacer ce champ retire la section.</p>}
                </fieldset>
              );
            })}
          </div>
          <div className="studio-subtitle">Champs non placés ({unplaced.length})</div>
          {unplaced.length === 0 ? (
            <p className="muted small">Tous les champs sont placés dans une section.</p>
          ) : (
            <ul className="studio-list" aria-label="Champs non placés">
              {unplaced.map((k) => (
                <li key={k} className="studio-row">
                  <span className="studio-grow">{fieldLabel(k)}</span>
                  {placeSelect(k, null)}
                </li>
              ))}
            </ul>
          )}
          <form className="studio-add" onSubmit={add} aria-label={`Ajouter une section — ${type.label}`}>
            <div className="studio-label">
              <label htmlFor={fid(...base, 'new-label')}>Intitulé de la nouvelle section</label>
              <input id={fid(...base, 'new-label')} value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} />
            </div>
            <div className="studio-label">
              <label htmlFor={fid(...base, 'new-field')}>Premier champ de la section</label>
              <select id={fid(...base, 'new-field')} value={firstField} onChange={(e) => setFirst(e.target.value)}>
                {type.fields.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" disabled={!label.trim() || !firstField}>
              Ajouter la section
            </Button>
          </form>
          <Button size="sm" variant="danger" onClick={() => onChange(disableForm(type))}>
            Retirer la mise en page
          </Button>
        </>
      )}
      <FormPreview type={type} />
    </div>
  );
}
