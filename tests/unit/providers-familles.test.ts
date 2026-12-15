/**
 * Familles des connecteurs dans la section « Services d’IA » (tranche CF0 de la fiche `connecteurs-familles`) : fonctions
 * pures de `src/renderer/features/providers/connector-families.ts` — famille principale et autres familles
 * (`alsoFamilies`), texte de la colonne « Famille », regroupement par famille dans l'ordre de `CONNECTOR_FAMILIES`.
 */
import { describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, CONNECTOR_FAMILIES, type ConnectorFamily } from '../../src/core/connectors/catalog';
import { connectorFamilyText, familiesOfConnector, groupConnectorsByFamily } from '../../src/renderer/features/providers/connector-families';

const entry = (id: string, family: ConnectorFamily, alsoFamilies?: ConnectorFamily[]) => ({ id, family, ...(alsoFamilies ? { alsoFamilies } : {}) });

describe('familles d’un connecteur', () => {
  it('principale d’abord, puis les autres sans doublon, dans l’ordre des familles', () => {
    expect(familiesOfConnector(entry('a', 'Développement'))).toEqual(['Développement']);
    expect(familiesOfConnector(entry('b', 'Développement', ['Gestion de projet', 'Développement', 'Messagerie', 'Gestion de projet']))).toEqual(['Développement', 'Messagerie', 'Gestion de projet']);
  });

  it('texte de la colonne « Famille » : la principale seule, ou « (aussi : …) »', () => {
    expect(connectorFamilyText(entry('a', 'Fichiers'))).toBe('Fichiers');
    expect(connectorFamilyText(entry('b', 'Développement', ['Gestion de projet']))).toBe('Développement (aussi : Gestion de projet)');
    expect(connectorFamilyText(entry('c', 'Agendas', ['Fichiers', 'Messagerie']))).toBe('Agendas (aussi : Messagerie, Fichiers)');
  });
});

describe('regroupement par famille', () => {
  it('ordre des familles, ordre du catalogue dans un groupe, un connecteur dans un seul groupe, aucune famille vide', () => {
    const groups = groupConnectorsByFamily([entry('x', 'Fichiers'), entry('y', 'Messagerie'), entry('z', 'Fichiers', ['Messagerie'])]);
    expect(groups.map((g) => [g.family, g.entries.map((e) => e.id)])).toEqual([
      ['Messagerie', ['y']],
      ['Fichiers', ['x', 'z']],
    ]);
  });

  it('catalogue réel : chaque entrée rangée une fois, sous sa famille principale ; toutes les familles du catalogue couvertes', () => {
    const groups = groupConnectorsByFamily(CONNECTOR_CATALOG);
    const ids = groups.flatMap((g) => g.entries.map((e) => e.id));
    expect([...ids].sort()).toEqual(CONNECTOR_CATALOG.map((e) => e.id).sort());
    for (const g of groups) for (const e of g.entries) expect(e.family).toBe(g.family);
    expect(groups.map((g) => g.family)).toEqual(CONNECTOR_FAMILIES.filter((f) => CONNECTOR_CATALOG.some((e) => e.family === f)));
    expect(groups.map((g) => g.family)).toEqual([...CONNECTOR_FAMILIES]);
    const agendas = groups.find((g) => g.family === 'Agendas')!.entries.map((e) => e.id);
    expect(agendas).toEqual(CONNECTOR_CATALOG.filter((e) => e.family === 'Agendas').map((e) => e.id));
  });
});
