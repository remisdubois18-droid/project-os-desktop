/**
 * Calculs que les essais ne gardaient pas (audit de la version 2, CV-06) : une faute glissée exprès à chacun de ces endroits
 * laissait tous les essais verts.
 */
import { describe, expect, it } from 'vitest';
import { readDriveFile } from '../../src/core/connectors/google/drive';
import { requestUrl } from '../../src/core/connectors/writeback/types';
import { isBaselineSnapshot } from '../../src/core/domain/baselines';
import { insertScalar } from '../../src/core/documents/template-slots';
import { lineEstimate } from '../../src/core/finance/budget-outlook';
import { isPurgedEventData } from '../../src/core/trash';
import { cellPatch } from '../../src/renderer/features/projects/tasks/list-edit';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { Item } from '../../src/core/contracts/entities';

describe('coût final estimé d’une ligne du budget', () => {
  const vide = { quote: null, entered: null, planned: null, committed: null, actual: null };
  it('le payé dépasse une valeur saisie : relevé au payé, et l’écran le dit', () => {
    expect(lineEstimate({ ...vide, entered: 100, actual: 150 })).toEqual({ forecast: 150, estimateSource: 'actual', forecastRaised: true });
  });
  it('le payé dépasse un montant que personne n’a saisi : rien n’est « relevé »', () => {
    expect(lineEstimate({ ...vide, planned: 100, actual: 150 })).toEqual({ forecast: 150, estimateSource: 'actual', forecastRaised: false });
    expect(lineEstimate({ ...vide, actual: 150 })).toEqual({ forecast: 150, estimateSource: 'actual', forecastRaised: false });
  });
  it('le payé égal à la valeur saisie la garde', () => {
    expect(lineEstimate({ ...vide, entered: 150, actual: 150 })).toEqual({ forecast: 150, estimateSource: 'entered', forecastRaised: false });
  });
});

describe('référence enregistrée relue', () => {
  const item = { id: 'a', ref: 'A-1', typeKey: 'action', title: 'T', state: null, start: null, due: '2027-03-01', fields: {} };
  const jalon = { phaseKey: 'p', label: 'P', plannedEnd: '2027-03-01' };
  it('juste, avec ou sans jalons', () => {
    expect(isBaselineSnapshot({ items: [item] })).toBe(true);
    expect(isBaselineSnapshot({ items: [item], milestones: null })).toBe(true);
    expect(isBaselineSnapshot({ items: [item], milestones: [jalon] })).toBe(true);
  });
  it.each([
    ['pas un objet', null],
    ['une liste', []],
    ['sans éléments', { milestones: [jalon] }],
    ['jalons qui ne sont pas une liste', { items: [item], milestones: 'x' }],
    ['élément sans titre', { items: [{ ...item, title: undefined }] }],
    ['échéance qui n’est pas un jour', { items: [{ ...item, due: 'demain' }] }],
    ['un élément juste, un élément faux', { items: [item, { ...item, fields: null }] }],
    ['jalon sans libellé', { items: [item], milestones: [{ ...jalon, label: 3 }] }],
  ])('%s : refusée', (_nom, snapshot) => {
    expect(isBaselineSnapshot(snapshot)).toBe(false);
  });
});

describe('contenu effacé définitivement', () => {
  it('seulement le jeton, et lui seul', () => {
    expect(isPurgedEventData({ purged: '2027-01-01' })).toBe(true);
    for (const autre of [null, 'purged', {}, { purged: 1 }, { purged: 'x', title: 'Autre donnée' }]) expect(isPurgedEventData(autre)).toBe(false);
  });
});

describe('adresse d’une requête vers un outil relié', () => {
  it('chaque segment est encodé, le reste refusé', () => {
    expect(requestUrl('https://exemple.test/api', { method: 'GET', path: ['a b', 'c/d'], query: { q: 'é' } } as never)).toBe('https://exemple.test/api/a%20b/c%2Fd?q=%C3%A9');
    for (const segment of ['', '.', '..']) expect(requestUrl('https://exemple.test/api', { method: 'GET', path: ['a', segment] } as never)).toBeNull();
  });
});

describe('fichier lu d’un Drive', () => {
  const lu = (name: string) => readDriveFile({ id: 'abc', name, mimeType: 'text/plain' });
  it('nom de 1 à 1000 caractères', () => {
    expect(lu('n'.repeat(1000))?.name).toHaveLength(1000);
    expect(lu('n'.repeat(1001))).toBeNull();
    expect(lu('')).toBeNull();
  });
});

describe('emplacement d’un modèle', () => {
  it('une donnée déjà reliée garde son emplacement ; une liste ou une autre donnée ne compte pas', () => {
    const liste = { slot: 'liste', kind: 'list', typeKey: 'risque', label: 'Risques', filter: null, columns: [] };
    const autre = { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Nom' };
    const choix = { source: 'project.code', label: 'Code' };
    const premier = insertScalar([liste, autre] as never, new Set(), choix as never);
    expect(premier.bindings).toHaveLength(3);
    expect(premier.text).not.toBe('{{liste}}');
    expect(premier.text).not.toBe('{{nom}}');
    expect(insertScalar(premier.bindings, new Set(), choix as never)).toEqual(premier);
  });
});

describe('case d’une liste modifiée ailleurs entre-temps', () => {
  const item = { typeKey: 'action', phase: 'cadrage', fields: { phase: 'autre' } } as unknown as Item;
  it('la phase se compare à la phase de l’élément, jamais à un champ du même nom', () => {
    expect(cellPatch(simpleMethod, 'phase', 'realisation', 'cadrage')(item)).toEqual({ phase: 'realisation' });
    expect(cellPatch(simpleMethod, 'phase', 'realisation', 'autre')(item)).toHaveProperty('why');
  });
});
