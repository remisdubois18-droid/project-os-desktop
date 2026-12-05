/**
 * EQUIPE-DROITS, G0 — contrat de la grille fine des droits (D-274 (1) du propriétaire : « Aucun / Voir / Modifier /
 * Valider, sujet par sujet »). Contrat seulement : quatre niveaux ordonnés, seize sujets, schéma strict, règle de lecture
 * d'une grille enregistrée (ce qui n'est pas compris n'accorde rien), paramètres de `access.shareProject`, et ce que G0
 * ne change pas dans le catalogue.
 */
import { describe, expect, it } from 'vitest';
import {
  ACCESS_GRID_FORMAT,
  ACCESS_GRID_LINES,
  ACCESS_LEVELS,
  accessGridLevel,
  accessGridSchema,
  accessLevelAtLeast,
  accessParams,
  parseStoredAccessGrid,
  type AccessAssignment,
  type AccessGrid,
  type ProjectSharesView,
} from '../../src/core/contracts/api/access';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { TRAITS } from '../../src/core/contracts/method';
import { buildRules } from '../../src/core/access';
import { ACCESS_LEVEL_LABELS, GRID_ELEMENT_LINE_ORDER, GRID_LINES, GRID_LINE_DOMAINS, gridLineOfTraits } from '../../src/core/access/domains';

const grid = (cells: Record<string, unknown>, extra: Record<string, unknown> = {}): unknown => ({ format: ACCESS_GRID_FORMAT, version: 1, cells, ...extra });
const ok = (g: unknown) => accessGridSchema.safeParse(g).success;
const P = '01JD0000000000000000000001';
const A = '01JD0000000000000000000002';

/** Paul aide Marc sur le budget d'Alpha : il voit les actions, tient le budget, vise les temps, ne voit rien d'autre. */
const PAUL: AccessGrid = { format: 'project-os/access-grid', version: 1, cells: { actions: 'view', budget: 'edit', temps: 'validate' } };

describe('G0 : quatre niveaux, seize sujets', () => {
  it('les quatre niveaux de la décision, dans l’ordre ; chacun comprend les précédents', () => {
    expect(ACCESS_LEVELS).toEqual(['none', 'view', 'edit', 'validate']);
    expect(ACCESS_LEVEL_LABELS).toEqual({ none: 'Aucun', view: 'Voir', edit: 'Modifier', validate: 'Valider' });
    for (const [i, a] of ACCESS_LEVELS.entries()) for (const [j, b] of ACCESS_LEVELS.entries()) expect(accessLevelAtLeast(a, b), `${a} ≥ ${b}`).toBe(i >= j);
  });

  it('seize sujets, clés uniques, bornes cohérentes ; chaque sujet a son libellé', () => {
    const keys = ACCESS_GRID_LINES.map((l) => l.key);
    expect(keys).toEqual(['projet', 'phases', 'actions', 'decisions', 'risques', 'changements', 'livrables', 'budget', 'temps', 'reunions', 'enregistrements', 'documents', 'autres', 'historique', 'import', 'ia']);
    expect(new Set(keys).size).toBe(keys.length);
    for (const l of ACCESS_GRID_LINES) expect(accessLevelAtLeast(l.max, l.min), l.key).toBe(true);
    expect(Object.keys(GRID_LINE_DOMAINS).sort()).toEqual([...keys].sort());
    expect(GRID_LINES.map((l) => l.key)).toEqual(keys);
    for (const l of GRID_LINES) expect(l.label.length > 0 && l.summary.length > 0, l.key).toBe(true);
    // Seule la fiche du projet ne descend pas sous Voir ; « Valider » n'existe que là où il y a quelque chose à valider.
    expect(ACCESS_GRID_LINES.filter((l) => l.min !== 'none').map((l) => [l.key, l.min])).toEqual([['projet', 'view']]);
    expect(ACCESS_GRID_LINES.filter((l) => l.max !== 'validate').map((l) => [l.key, l.max])).toEqual([['projet', 'edit'], ['enregistrements', 'edit'], ['historique', 'view'], ['import', 'edit'], ['ia', 'edit']]);
    expect(GRID_LINES.filter((l) => l.validates !== undefined).map((l) => l.key)).toEqual(ACCESS_GRID_LINES.filter((l) => l.max === 'validate').map((l) => l.key));
  });

  it('un type, une ligne : chaque trait de la méthode a sa ligne ; sans trait connu, « Autres éléments »', () => {
    const lineOf = Object.fromEntries(TRAITS.map((t) => [t, gridLineOfTraits([t])]));
    expect(lineOf).toEqual({ action: 'actions', decision: 'decisions', meeting: 'reunions', risk: 'risques', milestone: 'phases', deliverable: 'livrables', change: 'changements', cost: 'budget', document: 'documents' });
    expect(gridLineOfTraits([])).toBe('autres');
    expect(gridLineOfTraits(['inconnu'])).toBe('autres');
    // Plusieurs traits : la première ligne de l'ordre l'emporte, quel que soit l'ordre des traits du type.
    expect(gridLineOfTraits(['action', 'meeting'])).toBe('reunions');
    expect(gridLineOfTraits(['cost', 'action'])).toBe('actions');
    expect(gridLineOfTraits(['milestone', 'deliverable'])).toBe('livrables');
    expect(new Set(GRID_ELEMENT_LINE_ORDER).size).toBe(TRAITS.length);
  });
});

describe('G0 : schéma d’écriture de la grille (strict)', () => {
  it('grilles valides : Paul (budget et temps), tout à Valider, grille sans case', () => {
    expect(ok(PAUL)).toBe(true);
    expect(ok(grid(Object.fromEntries(ACCESS_GRID_LINES.map((l) => [l.key, l.max]))))).toBe(true);
    expect(ok(grid({}))).toBe(true);
    expect(ok(grid({ actions: 'none', projet: 'view' }))).toBe(true);
  });

  it('autre format, autre version, propriété inconnue : refus', () => {
    for (const bad of [grid({}, { version: 2 }), grid({}, { version: 0 }), grid({}, { version: '1' }), { format: ACCESS_GRID_FORMAT, cells: {} }, grid({}, { format: 'project-os/method' }), grid({}, { concerns: ['actions'] }), grid([] as never), null, 'grille', 3]) {
      expect(ok(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('sujet inconnu refusé à l’écriture, avec son nom', () => {
    for (const unknown of ['comptes', 'sauvegardes', 'methodes', 'portefeuille', 'Projet', ' projet', 'reunion', '__proto__', 'toString', 'constructor', '']) {
      expect(ok(JSON.parse(JSON.stringify(grid({})).replace('"cells":{}', `"cells":{${JSON.stringify(unknown)}:"view"}`))), unknown).toBe(false);
    }
    const r = accessGridSchema.safeParse(grid({ actions: 'view', inconnue: 'view' }));
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.message)).toEqual(['Sujet inconnu de la grille : « inconnue ».']);
  });

  it('niveau hors liste refusé ; une case est un niveau, jamais un objet (ni « le concerne », ni case à part pour valider)', () => {
    for (const level of ['admin', 'read', 'write', 'owner', 'custom', '', null, 1, true, { level: 'edit' }, { level: 'edit', concerns: true }, { level: 'view', validate: true }]) {
      expect(ok(grid({ actions: level })), JSON.stringify(level)).toBe(false);
    }
  });

  it('bornes de chaque sujet : jamais sous son minimum, jamais au-dessus de son maximum', () => {
    for (const line of ACCESS_GRID_LINES) {
      for (const level of ACCESS_LEVELS) {
        // `enregistrements` dépend de `reunions` : essayé avec les réunions à Valider, la dépendance a son propre cas.
        const cells = line.key === 'enregistrements' ? { reunions: 'validate', [line.key]: level } : { [line.key]: level };
        expect(ok(grid(cells)), `${line.key} = ${level}`).toBe(accessLevelAtLeast(level, line.min) && accessLevelAtLeast(line.max, level));
      }
    }
    expect(ok(grid({ projet: 'none' }))).toBe(false);
    expect(ok(grid({ historique: 'edit' }))).toBe(false);
    expect(ok(grid({ ia: 'validate' }))).toBe(false);
  });

  it('les enregistrements ne dépassent jamais les réunions', () => {
    expect(ok(grid({ enregistrements: 'view' }))).toBe(false);
    expect(ok(grid({ reunions: 'view', enregistrements: 'edit' }))).toBe(false);
    expect(ok(grid({ reunions: 'view', enregistrements: 'view' }))).toBe(true);
    expect(ok(grid({ reunions: 'edit', enregistrements: 'edit' }))).toBe(true);
    expect(ok(grid({ reunions: 'validate', enregistrements: 'none' }))).toBe(true);
  });

  it('niveau d’un sujet : la case, sinon le minimum de la ligne (Aucun partout, Voir pour la fiche du projet)', () => {
    expect(accessGridLevel(PAUL, 'budget')).toBe('edit');
    expect(accessGridLevel(PAUL, 'temps')).toBe('validate');
    expect(accessGridLevel(PAUL, 'risques')).toBe('none');
    expect(accessGridLevel(PAUL, 'projet')).toBe('view');
  });
});

describe('G0 : grille enregistrée — ce qui n’est pas compris n’accorde rien', () => {
  it('une grille valide est relue telle quelle', () => {
    expect(parseStoredAccessGrid(JSON.stringify(PAUL))).toEqual(PAUL);
  });

  it('texte illisible, valeur absente, autre version, sujet ou niveau d’une version plus récente : `null`', () => {
    for (const stored of [null, undefined, '', 'pas du JSON', '[]', 'null', '{}', JSON.stringify(grid({}, { version: 2 })), JSON.stringify(grid({ actions: 'view', futur: 'view' })), JSON.stringify(grid({ actions: 'own' })), JSON.stringify(grid({ actions: 'view' }, { concerns: ['actions'] }))]) {
      expect(parseStoredAccessGrid(stored), String(stored)).toBeNull();
    }
  });
});

describe('G0 : `access.shareProject` et résultats', () => {
  const share = accessParams['access.shareProject'];
  it('Lecture, Modification et retrait inchangés, sans grille ; l’accès personnalisé exige la sienne', () => {
    for (const level of ['read', 'write', 'none']) {
      expect(share.safeParse({ projectId: P, accountId: A, level }).success, level).toBe(true);
      expect(share.safeParse({ projectId: P, accountId: A, level, grid: PAUL }).success, `${level} + grille`).toBe(false);
    }
    expect(share.safeParse({ projectId: P, accountId: A, level: 'custom', grid: PAUL }).success).toBe(true);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'custom' }).success).toBe(false);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'custom', grid: grid({ comptes: 'edit' }) }).success).toBe(false);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'owner' }).success).toBe(false);
    expect(share.safeParse({ projectId: P, accountId: A, level: 'read', autre: 1 }).success).toBe(false);
  });

  it('types de résultat : grille facultative sur une attribution, accès personnalisés facultatifs dans la liste des accès', () => {
    const plain: AccessAssignment = { id: 'a1', accountId: A, roleId: 'systeme-lecture', scope: { kind: 'project', projectId: P }, createdAt: '', createdBy: '' };
    const custom: AccessAssignment = { ...plain, id: 'a2', roleId: 'systeme-personnalise', grid: PAUL };
    const view: ProjectSharesView = { projectId: P, ownerId: null, shares: [], candidates: [], managerReaders: [] };
    const withGrid: ProjectSharesView = { ...view, gridShares: [{ accountId: A, name: 'Paul', active: true, grid: PAUL }] };
    expect([plain.grid ?? null, custom.grid, view.gridShares ?? null, withGrid.gridShares?.[0]?.grid]).toEqual([null, PAUL, null, PAUL]);
  });

  it('catalogue inchangé par G0 : aucune méthode nouvelle, aucune « toujours permise » de plus, mêmes trois méthodes de partage', () => {
    const rules = buildRules(API_MODULE_PARAMS);
    expect(Object.keys(accessParams)).toHaveLength(34);
    // 96 : `backup.checkDirectory` ajoutée par SAV-FINALISATION T-B (SAV-6b, passage P-6 annoncé à EQUIPE-DROITS, CH-313).
    expect([...rules.values()].filter((r) => r.status === 'always')).toHaveLength(96);
    expect([...rules.values()].filter((r) => r.status === 'default')).toEqual([]);
    for (const m of ['access.projectShares', 'access.shareProject', 'access.transferProjectOwner']) {
      expect(rules.get(m), m).toMatchObject({ nature: 'admin', group: 'access', status: 'precise', target: { kind: 'project', param: 'projectId' } });
    }
  });
});
