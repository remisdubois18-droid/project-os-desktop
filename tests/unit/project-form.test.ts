/**
 * Sections de la fiche projet (écart EC-10, réponse D-B1) : contrat `projectForm`, validation commune aux
 * formulaires, rendu par le noyau, aides d'édition du Studio.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { projectFormSections } from '../../src/core/domain/method-model';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
// Fiche à quatre champs sans mise en page : la Méthode simple 1.8.0 (la 1.9.0 de D-352 a une section « Cadrage »).
import { simpleMethod_1_8_0 as simpleMethod } from '../../src/core/methods/builtin';
import { addSection, disableForm, enableForm, projectLayoutType, withProjectFields, withProjectForm } from '../../src/core/studio/form-layout';

const withForm = (projectForm: MethodDefinition['projectForm']): MethodDefinition => ({ ...simpleMethod, key: 'user.fiche', ...(projectForm ? { projectForm } : {}) });

describe('contrat et validation', () => {
  it('sans mise en page : rien ne change, un seul groupe sans titre', () => {
    expect(validateMethodDefinition(simpleMethod).ok).toBe(true);
    const sections = projectFormSections(simpleMethod);
    expect(sections.map((s) => [s.label, s.fields.map((f) => f.key)])).toEqual([[null, ['objectif', 'responsable', 'date_debut', 'date_fin']]]);
  });

  it('sections déclarées puis « Autres informations » pour les champs non cités : rien n’est masqué', () => {
    const def = withForm({ sections: [{ key: 'calendrier', label: 'Calendrier', fields: ['date_debut', 'date_fin'], collapsed: true }] });
    expect(validateMethodDefinition(def).ok).toBe(true);
    expect(projectFormSections(def).map((s) => [s.label, s.collapsed, s.fields.map((f) => f.key)])).toEqual([
      ['Calendrier', true, ['date_debut', 'date_fin']],
      ['Autres informations', false, ['objectif', 'responsable']],
    ]);
  });

  it('champ absent, champ cité deux fois, section en double : refusés, chemins `projectForm`', () => {
    const def = withForm({
      sections: [
        { key: 's', label: 'A', fields: ['objectif', 'inconnu'] },
        { key: 's', label: 'B', fields: ['objectif'] },
      ],
    });
    const issues = validateMethodDefinition(def).issues.filter((i) => i.path?.startsWith('projectForm'));
    expect(issues.map((i) => [i.path, i.message])).toEqual([
      ['projectForm.sections', 'Section de formulaire en double : s.'],
      ['projectForm.sections[0].fields', 'La section « A » cite un champ absent : inconnu.'],
      ['projectForm.sections[1].fields', 'Le champ « objectif » figure dans plusieurs sections du formulaire.'],
    ]);
  });
});

describe('aides d’édition du Studio (éditeur de sections unique)', () => {
  it('organiser la fiche projet puis reporter la mise en page dans la méthode', () => {
    let def: MethodDefinition = { ...simpleMethod, key: 'user.fiche' };
    def = withProjectForm(def, addSection(enableForm(projectLayoutType(def)), 'Calendrier', ['date_debut', 'date_fin']));
    expect(def.projectForm?.sections.map((s) => [s.label, s.fields])).toEqual([
      ['Informations générales', ['objectif', 'responsable']],
      ['Calendrier', ['date_debut', 'date_fin']],
    ]);
    expect(validateMethodDefinition(def).ok).toBe(true);
    // Mise en page retirée : le bloc disparaît.
    const bare = withProjectForm(def, disableForm(projectLayoutType(def)));
    expect('projectForm' in bare).toBe(false);
  });

  it('champ de projet supprimé : retiré des sections, section vidée retirée, méthode toujours valide', () => {
    let def = withProjectForm({ ...simpleMethod, key: 'user.fiche' }, addSection(enableForm(projectLayoutType(simpleMethod)), 'Calendrier', ['date_fin']));
    def = withProjectFields(def, def.projectFields.filter((f) => f.key !== 'date_fin'));
    expect(def.projectForm?.sections.map((s) => s.label)).toEqual(['Informations générales']);
    expect(validateMethodDefinition(def).ok).toBe(true);
    def = withProjectFields(def, []);
    expect('projectForm' in def).toBe(false);
  });
});
