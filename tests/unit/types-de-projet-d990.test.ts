/** D-990 et D-991 : le type du projet, et les façons de le commencer. */
import { describe, expect, it } from 'vitest';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { offeredTypes, PROJECT_TYPES, typeOfMethod, type TypeSources } from '../../src/core/project-types';
import { latestLibraryEntry, libraryChoices } from '../../src/core/studio/library';

const simple = { key: 'builtin.simple', name: 'Méthode simple' };
const base: TypeSources = { methods: [simple], library: libraryChoices([simple]), defaultKey: simple.key, templates: [], derivedFrom: new Map() };
const modele = (title: string, methodKey: string) => ({ id: title, title, methodKey, methodName: 'Une méthode', items: 3 });
const achat = 'pret.achat_materiel';
const du = (sources: Partial<TypeSources>, key: string) => offeredTypes({ ...base, ...sources }).find((t) => t.type.key === key);

describe('types de projet', () => {
  it('chaque type désigne une méthode fournie, et chaque méthode écrite pour un type de projet en a un', () => {
    for (const t of PROJECT_TYPES) if (t.methodKey !== null) expect(latestLibraryEntry(t.methodKey), t.label).toBeDefined();
    for (const e of METHOD_LIBRARY.filter((x) => x.projectType)) expect(typeOfMethod(e.definition).key, e.definition.name).not.toBe('autre');
  });

  it('un espace neuf propose tous les types ; « Autre projet » vient en dernier, avec la méthode proposée d’office', () => {
    const types = offeredTypes(base);
    expect(types.map((t) => t.type.key)).toEqual(PROJECT_TYPES.map((t) => t.key));
    expect(types.at(-1)!.starts).toEqual([{ kind: 'method', key: 'builtin.simple', name: 'Méthode simple', own: false }]);
    expect(du({}, 'achat')!.starts).toEqual([{ kind: 'library', key: achat, name: 'Achat de matériel', own: false }]);
  });

  it('la méthode déjà là, puis celle adaptée par l’équipe, puis les modèles', () => {
    const methods = [simple, { key: 'user.achats', name: 'Nos achats', derivedFromKey: achat }, { key: achat, name: 'Achat de matériel' }];
    const starts = du({ methods, library: libraryChoices(methods), templates: [modele('Postes', 'user.achats'), modele('Simple', 'builtin.simple')], derivedFrom: new Map([['user.achats', achat]]) }, 'achat')!.starts;
    expect(starts.map((s) => (s.kind === 'template' ? s.title : `${s.name}${s.own ? ' (à nous)' : ''}`))).toEqual(['Achat de matériel', 'Nos achats (à nous)', 'Postes']);
  });

  it('un modèle dont la méthode n’a pas de type se trouve sous « Autre projet »', () => {
    expect(du({ templates: [modele('Kanban', 'pret.flux')] }, 'autre')!.starts).toHaveLength(2);
  });

  it('une méthode archivée retire son type, sauf si un modèle le sert encore', () => {
    const library = libraryChoices([simple, { key: achat }]);
    expect(du({ library }, 'achat')).toBeUndefined();
    expect(du({ library, templates: [modele('Postes', achat)] }, 'achat')!.starts.map((s) => s.kind)).toEqual(['template']);
  });
});
