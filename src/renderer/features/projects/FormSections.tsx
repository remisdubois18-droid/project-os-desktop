/**
 * Rendu des sections d'un formulaire (UC-08) : fiche d'un objet et fiche projet (écart EC-10). Les sections viennent
 * du noyau (`formSections`, `projectFormSections`) ; une section repliée s'ouvre d'elle-même si l'un de ses champs est
 * en erreur. Présentation seulement : aucun champ n'est masqué.
 */
import { Fragment, type ReactNode } from 'react';
import type { FieldDef } from '../../../core/contracts/method';
import type { FormSectionView } from '../../../core/domain/method-model';

export function FormSections({
  sections,
  renderField,
  hasError,
}: {
  sections: FormSectionView[];
  renderField: (field: FieldDef) => ReactNode;
  hasError: (field: FieldDef) => boolean;
}) {
  return (
    <>
      {sections.map((section) => {
        const grid = <div className="form-grid">{section.fields.map((f) => renderField(f))}</div>;
        if (section.label === null) return <Fragment key={section.key}>{grid}</Fragment>;
        const description = section.description && <p className="small muted">{section.description}</p>;
        return section.collapsed ? (
          <details key={section.key} className="form-section" data-section={section.key} open={section.fields.some(hasError) || undefined}>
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
    </>
  );
}
