/** Navigation depuis une erreur de validation ou une alerte de simulation vers le contrôle concerné. */
import { describe, expect, it } from 'vitest';
import { fid, pathSegments, targetOf } from '../../src/renderer/features/studio/paths';

describe('chemins de l’éditeur de méthode', () => {
  it('accepte la notation de la validation croisée et celle de zod', () => {
    expect(pathSegments('objectTypes[0].fields[2].key')).toEqual(['objectTypes', '0', 'fields', '2', 'key']);
    expect(pathSegments('objectTypes.0.fields.2.key')).toEqual(['objectTypes', '0', 'fields', '2', 'key']);
    expect(pathSegments(undefined)).toEqual([]);
  });
  it('choisit l’onglet, l’élément sélectionné et les contrôles candidats', () => {
    expect(targetOf('objectTypes[1].rules[0]')).toEqual({
      tab: 'types',
      typeIndex: 1,
      typeSection: 'rules',
      ids: ['studio-objectTypes-1-rules-0-label', 'studio-objectTypes-1-rules-0-message', 'studio-objectTypes-1-rules-0', 'studio-objectTypes-1-rules', 'studio-objectTypes-1', 'studio-objectTypes'],
    });
    expect(targetOf('workflows[2].transitions[0].conditions')).toMatchObject({ tab: 'workflows', workflowIndex: 2 });
    expect(targetOf('views[0].columns').tab).toBe('views');
    expect(targetOf('phases').tab).toBe('phases');
    expect(targetOf('projectFields[0].options').tab).toBe('projectFields');
    expect(targetOf('name')).toEqual({ tab: 'general', ids: ['studio-name'] });
    expect(targetOf(undefined)).toEqual({ tab: 'general', ids: [] });
    expect(fid('objectTypes', 0, 'label')).toBe('studio-objectTypes-0-label');
  });
  it('Studio 2 : blocs de modules, sections de formulaire et formules', () => {
    expect(targetOf('modules.risks.levels.2.min')).toEqual({
      tab: 'modules',
      ids: ['studio-modules-risks-levels-2-min', 'studio-modules-risks-levels-2', 'studio-modules-risks-levels', 'studio-modules-risks', 'studio-modules'],
    });
    expect(targetOf('objectTypes[0].form.sections[1].fields')).toMatchObject({ tab: 'types', typeIndex: 0, ids: expect.arrayContaining(['studio-objectTypes-0-form-sections-1-fields']) });
    expect(targetOf('objectTypes[3].fields[2].formula').ids[0]).toBe(fid('objectTypes', 3, 'fields', 2, 'formula'));
  });
});
