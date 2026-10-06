/**
 * Contrôle des chevauchements entre chantiers (scripts/controle) : fonctions pures. Les jeux d'essai reproduisent les
 * cas réels relevés par l'audit du 2026-09-27 (éditeur de formules B / G, UC-36 attribué à H, statut « intégré »
 * alors que la branche porte du travail non intégré).
 */
import { describe, expect, it } from 'vitest';
import {
  COORD,
  VERDICTS,
  activeOwners,
  aggregateNameStatus,
  splitTransients,
  applyKnown,
  checkRegistry,
  checkTracking,
  computeVerdict,
  detectAttributionOverlaps,
  detectBaseDuplicates,
  detectBranchOverlaps,
  exitCodeOf,
  exportedNames,
  directoryPattern,
  globsOverlap,
  inScope,
  knownCovers,
  matchesGlob,
  mergeConflictFindings,
  nameStem,
  parseFiche,
  parseMarkdownTables,
  parseRegistry,
  parseUcList,
  relaxUntouched,
  renderReport,
  splitOwners,
  type BranchData,
  type Fiche,
  type Finding,
} from '../../scripts/controle/overlaps-lib.mjs';

const REGISTRY = `# Registre

## Chantiers

| Id | Nom | Branche | Fiche | État | Remarque |
|---|---|---|---|---|---|
| B | Studio v1 | \`claude/chantier-b-studio\` | \`docs/chantiers/B-studio.md\` | clos | fichiers transférés à G |
| G | Studio 2 | \`claude/chantier-g-studio-2\` | \`docs/chantiers/G-studio-2.md\` | actif | |
| H | Import | \`claude/chantier-h-import\` | \`docs/chantiers/H-import.md\` | actif | |
| COORD | Coordination | \`claude/cool-curie-c6snmd\` | — | actif | |

## Responsabilités

| Id | UC | Fonction | Responsable | Branche | État | Fichiers ou interfaces | Preuve |
|---|---|---|---|---|---|---|---|
| UC11.saisie-formules | UC-11 | Éditeur guidé des formules | G | \`claude/chantier-g-studio-2\` | intégré | \`src/core/studio/expression-editing.ts\` | \`0f3b248\` |
| UC06.import-csv | UC-06 | Import CSV | H | \`claude/chantier-h-import\` | en développement | \`src/core/imports/csv.ts\`, \`imports.preview\` | \`1a56150\` |
| UC36.comptes | UC-36 | Comptes et droits | — | — | non attribué | — | décision R-03 |

## Chevauchements connus

| Id | Objet | Chemins ou fonctions | Responsables | État | Décision ou action |
|---|---|---|---|---|---|
| CH-01 | Éditeur de formules en double | \`src/core/studio/expression-builder.ts\` | B, G | corrigé sur branche | vérifier à l'intégration de G |
| CH-09 | Dépendances | \`package.json\` | A, D | accepté | attribution conditionnelle |
`;

const FICHE_G = `# Chantier G

- **Branche** : \`claude/chantier-g-studio-2\`
- **UC** : UC-08 (édition de la mise en page des formulaires), UC-11 (saisie des formules), UC-13 (publication
  éclairée), demandes E-3 et D-3

## Fichiers attribués (seuls modifiables)

- \`src/core/contracts/api/studio.ts\`, \`src/core/studio/**\`, \`src/backend/modules/studio/**\`
- \`src/renderer/features/studio/**\`
- \`tests/unit/studio*.test.ts\`, \`tests/integration/studio*.test.ts\`, \`tests/e2e/studio*.spec.ts\`
- \`docs/chantiers/G-studio-2.md\`

Le contrat de méthode reste la propriété de la coordination : aucune modification de \`src/core/contracts/method.ts\`.

## Résultats attendus
`;

const FICHE_B = FICHE_G.replace(/chantier G/g, 'chantier B').replace('G-studio-2.md', 'B-studio.md');
const FICHE_H = `# Chantier H

- **UC** : UC-06 (« Les données et documents importés sont prévisualisés »)

## Fichiers attribués (seuls modifiables)

- \`src/core/contracts/api/imports.ts\` (méthodes \`imports.*\`)
- \`src/core/imports/**\` (logique pure)
- \`tests/unit/imports*.test.ts\`, fichiers de test sous \`tests/fixtures/imports/\`
- \`package.json\` / \`package-lock.json\` uniquement pour une bibliothèque XLSX après revue de licence
`;

const fiches = (): Record<string, Fiche> => ({ B: parseFiche(FICHE_B), G: parseFiche(FICHE_G), H: parseFiche(FICHE_H) });
const codes = (fs: Finding[]) => fs.map((f) => f.code);

describe('lecture du texte', () => {
  it('cas d’usage : listes, suites abrégées, plages, sans confondre les demandes E-3', () => {
    expect(parseUcList('UC-08 (formulaires), UC-11 (formules), UC-13, E-3, D-3')).toEqual(['UC-08', 'UC-11', 'UC-13']);
    expect(parseUcList('UC-07, 08 (vues), 09 (déclaratif), 10, 11 (formules)')).toEqual(['UC-07', 'UC-08', 'UC-09', 'UC-10', 'UC-11']);
    expect(parseUcList('UC-23 à UC-28')).toEqual(['UC-23', 'UC-24', 'UC-25', 'UC-26', 'UC-27', 'UC-28']);
    expect(parseUcList('UC-03 (complet), UC-37 (écran d’audit, intégrité)')).toEqual(['UC-03', 'UC-37']);
  });

  it('responsables : un seul identifiant par nom, plusieurs signalés, tiret = aucun', () => {
    expect(splitOwners('Coordination / B')).toEqual([COORD, 'B']);
    expect(splitOwners('**G**')).toEqual(['G']);
    expect(splitOwners('B, G et H')).toEqual(['B', 'G', 'H']);
    expect(splitOwners('—')).toEqual([]);
    expect(splitOwners('Non attribué')).toEqual([]);
  });

  it('tableaux Markdown : cellules en code contenant « | », intitulés conservés', () => {
    const [t] = parseMarkdownTables('## S\n\n| Id | Motif |\n|---|---|\n| X | `a|b` et \\| |\n\ntexte');
    expect(t!.section).toBe('S');
    expect(t!.rows[0]!.cells).toEqual({ Id: 'X', Motif: '`a|b` et |' });
    expect(t!.rows[0]!.line).toBe(5);
  });

  it('fiche : ligne UC et puces de « Fichiers attribués » seulement, attribution conditionnelle repérée', () => {
    const g = parseFiche(FICHE_G);
    expect(g.ucs).toEqual(['UC-08', 'UC-11', 'UC-13']);
    expect(g.patterns.map((p) => p.pattern)).toContain('src/core/studio/**');
    expect(g.patterns.map((p) => p.pattern)).not.toContain('src/core/contracts/method.ts');
    const h = parseFiche(FICHE_H);
    expect(h.patterns.find((p) => p.pattern === 'package.json')?.conditional).toBe(true);
    // Un dossier cité avec « / » final couvre son contenu (faux positif corrigé : tests/fixtures/imports/legacy.ts).
    expect(h.patterns.find((p) => p.pattern === 'tests/fixtures/imports/**')?.conditional).toBe(false);
    expect(directoryPattern('tests/fixtures/imports/')).toBe('tests/fixtures/imports/**');
    expect(matchesGlob('tests/fixtures/imports/legacy.ts', directoryPattern('tests/fixtures/imports/'))).toBe(true);
  });

  it('noms exportés : déclarations seulement, pas les réexportations', () => {
    const names = exportedNames('export function previewFormula() {}\nexport const EXPRESSION_KINDS = [];\nexport type X = 1;\nexport * from "./a";\nexport { b } from "./b";');
    expect([...names].sort()).toEqual(['EXPRESSION_KINDS', 'X', 'previewFormula']);
    expect(nameStem('src/core/studio/expression-builder.ts')).toBe('expression');
    expect(nameStem('src/renderer/features/studio/FormulaEditor.tsx')).toBe('formula');
  });
});

describe('motifs de chemins', () => {
  it('`**` traverse les dossiers, `*` non, accolades développées', () => {
    expect(matchesGlob('src/core/studio/a/b.ts', 'src/core/studio/**')).toBe(true);
    expect(matchesGlob('tests/unit/studio-2.test.ts', 'tests/unit/studio*.test.ts')).toBe(true);
    expect(matchesGlob('tests/unit/x/studio.test.ts', 'tests/unit/studio*.test.ts')).toBe(false);
    expect(matchesGlob('tests/e2e/finance.spec.ts', 'tests/e2e/{risks,finance}.spec.ts')).toBe(true);
  });

  it('recouvrement : témoins et fichiers connus', () => {
    expect(globsOverlap('tests/e2e/studio.spec.ts', 'tests/e2e/studio*.spec.ts')).toBe(true);
    expect(globsOverlap('src/core/studio/**', 'src/core/imports/**')).toBe(false);
    expect(globsOverlap('src/**/studio/*.ts', 'src/core/*/form-layout.ts')).toBe(false);
    expect(globsOverlap('src/**/studio/*.ts', 'src/core/*/form-layout.ts', ['src/core/studio/form-layout.ts'])).toBe(true);
  });
});

describe('attributions et registre', () => {
  it('B clos ne compte plus ; B et G actifs sur les mêmes chemins = bloquant', () => {
    const registry = parseRegistry(REGISTRY);
    expect(detectAttributionOverlaps(activeOwners(registry, fiches()))).toEqual([]);
    const reopened = { ...registry, chantiers: registry.chantiers.map((c) => (c.id === 'B' ? { ...c, state: 'actif' } : c)) };
    const found = detectAttributionOverlaps(activeOwners(reopened, fiches()));
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((f) => f.severity === 'bloquant' && f.owners.join() === 'B,G')).toBe(true);
  });

  it('attribution conditionnelle partagée = information', () => {
    const owners = [
      { id: 'A', patterns: [{ pattern: 'package.json', line: 1, conditional: true }] },
      { id: 'D', patterns: [{ pattern: 'package.json', line: 1, conditional: true }] },
    ];
    expect(detectAttributionOverlaps(owners).map((f) => f.severity)).toEqual(['information']);
  });

  it('registre conforme : aucun constat', () => {
    expect(checkRegistry(parseRegistry(REGISTRY), fiches())).toEqual([]);
  });

  it('défauts : identifiant en double, responsables multiples ou inconnus, état incohérent, chantier clos', () => {
    const text = REGISTRY.replace(
      '| UC36.comptes |',
      [
        '| UC11.saisie-formules | UC-11 | Autre éditeur | H | — | prévu | — | — |',
        '| UC08.sections | UC-08 | Éditeur de sections | Coordination / G | — | en développement | — | — |',
        '| UC12.simulation | UC-12 | Simulation | Z | — | intégré | — | — |',
        '| UC13.depreciation | UC-13 | Dépréciation | B | — | en développement | — | — |',
        '| UC99.vide | UC-10 | Sans responsable | — | — | prévu | — | — |',
        '| UC36.comptes |',
      ].join('\n'),
    );
    const found = checkRegistry(parseRegistry(text), fiches());
    expect(codes(found)).toEqual(
      expect.arrayContaining(['RESPONSABILITE_DOUBLE', 'RESPONSABLE_MULTIPLE', 'RESPONSABLE_INCONNU', 'RESPONSABLE_CLOS', 'RESPONSABLE_MANQUANT']),
    );
    expect(found.filter((f) => f.code === 'RESPONSABILITE_DOUBLE')[0]!.severity).toBe('bloquant');
  });

  it('UC confié hors de la fiche du responsable (UC-36 à H) et fichier hors attribution', () => {
    const text = REGISTRY.replace('| UC36.comptes | UC-36 | Comptes et droits | — | — | non attribué | — | décision R-03 |', '| UC36.comptes | UC-36 | Comptes et droits | H | — | prévu | `src/core/accounts/model.ts` | — |');
    const found = checkRegistry(parseRegistry(text), fiches());
    expect(found.map((f) => [f.code, f.severity])).toEqual(
      expect.arrayContaining([
        ['UC_HORS_FICHE', 'à examiner'],
        ['FICHIER_HORS_ATTRIBUTION', 'à examiner'],
      ]),
    );
  });

  it('UC revendiqué par deux fiches actives sans découpage au registre', () => {
    const f = fiches();
    f.H = { ...f.H!, ucs: ['UC-06', 'UC-11'] };
    const found = checkRegistry(parseRegistry(REGISTRY), f);
    expect(found.find((x) => x.code === 'UC_PARTAGE')?.message).toContain('UC-11');
  });
});

describe('suivi', () => {
  it('STATUS attribue UC-36 à H alors que la fiche H ne porte que UC-06', () => {
    const status = '| UC | Intitulé | Tranche | Responsable | État | Preuve |\n|---|---|---|---|---|---|\n| UC-06 | Importer | H | H | en développement | — |\n| UC-36 | Comptes | Vague 5 | H | en conception | — |';
    const found = checkTracking({ statusText: status, registry: parseRegistry(REGISTRY), fiches: fiches() });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ code: 'STATUT_CONTRADICTOIRE', severity: 'à examiner', owners: ['H'] });
    expect(found[0]!.message).toContain('UC-36');
  });

  it('suivi : un chantier clos encore désigné responsable est signalé pour information', () => {
    const status = '| UC | Intitulé | Tranche | Responsable | État | Preuve |\n|---|---|---|---|---|---|\n| UC-11 | Règles | T3 | Coordination / B | vérifié | — |';
    const found = checkTracking({ statusText: status, registry: parseRegistry(REGISTRY), fiches: fiches() });
    expect(found.map((f) => [f.code, f.severity])).toEqual([['RESPONSABLE_CLOS_SUIVI', 'information']]);
  });

  it('registre des livraisons : « clos, intégré » contredit par des commits non intégrés ; « non intégrée » respecté', () => {
    const livraisons = '| Chantier | Session | Branche | État au 2026-09-27T00:20Z |\n|---|---|---|---|\n| A — résilience | s | b | clos, intégré |\n| D — documents | s | b | relancé, actif ; relance `a08bbba` non intégrée |\n| G — Studio 2 | s | b | compte rendu final, intégration en cours |';
    const registry = parseRegistry(REGISTRY.replace('| COORD | Coordination |', '| A | Résilience | `claude/chantier-a-resilience` | — | à intégrer | |\n| D | Documents | `claude/chantier-d-documents` | — | à intégrer | |\n| COORD | Coordination |'));
    const found = checkTracking({ trackingDocs: [{ name: 'LIVRAISONS.md', text: livraisons }], registry, fiches: fiches(), ahead: { A: 6, D: 2, G: 5 } });
    expect(found.map((f) => [f.code, f.owners[0]])).toEqual([['STATUT_CONTRADICTOIRE', 'A']]);
    expect(found[0]!.message).toContain('LIVRAISONS.md ligne 3');
  });

  it('README « intégré » alors que la branche porte des commits non intégrés ; chantier clos non intégré', () => {
    const readme = '| Chantier | Fiche | Branche | Session Cloud | UC | État |\n|---|---|---|---|---|---|\n| G — Studio 2 | f | b | s | UC-08 | **intégré** le 2026-09-26 |\n| H — Import | f | b | s | UC-06 | lancé |';
    const found = checkTracking({ readmeText: readme, registry: parseRegistry(REGISTRY), fiches: fiches(), ahead: { G: 5, H: 2, B: 1 } });
    expect(found.map((f) => [f.code, f.owners[0]])).toEqual([
      ['STATUT_CONTRADICTOIRE', 'G'],
      ['CLOS_NON_INTEGRE', 'B'],
    ]);
  });
});

describe('branches', () => {
  // Situation réelle de G à 5039a09 (base 72fb098) face à l'assemblage qui avait intégré la reprise de B.
  const g: BranchData = {
    id: 'G',
    ref: 'origin/claude/chantier-g-studio-2',
    mergeBase: '72fb09843de4f0322fe67d5cdd21ff24af9d9166',
    ahead: 1,
    changed: [
      { status: 'A', path: 'src/core/studio/expression-builder.ts' },
      { status: 'A', path: 'src/core/studio/form-layout.ts' },
      { status: 'M', path: 'src/core/studio/simulation.ts' },
      { status: 'M', path: 'src/renderer/features/studio/SimulationPanel.tsx' },
      { status: 'A', path: 'tests/unit/studio-2.test.ts' },
    ],
    baseChanged: [
      { status: 'A', path: 'src/core/studio/expression-editing.ts' },
      { status: 'A', path: 'src/core/studio/form-layout.ts' },
      { status: 'M', path: 'src/core/studio/simulation.ts' },
      { status: 'M', path: 'src/renderer/features/studio/SimulationPanel.tsx' },
      { status: 'M', path: 'src/core/studio/editing.ts' },
      { status: 'M', path: 'docs/STATUS.md' },
    ],
    exports: new Map([
      ['previewFormula', new Set(['src/core/studio/expression-builder.ts'])],
      ['analyzeFormula', new Set(['src/core/studio/expression-builder.ts'])],
    ]),
  };
  const baseExports = new Map([
    ['previewFormula', new Set(['src/core/studio/expression-editing.ts'])],
    ['checkExpression', new Set(['src/core/studio/expression-editing.ts'])],
  ]);
  const owners = () => activeOwners(parseRegistry(REGISTRY), fiches());

  it('reproduit les signes du doublon B / G : ajout double, modifications concurrentes, voisins, symbole', () => {
    const found = detectBranchOverlaps({ owners: owners(), branches: [g], baseExports });
    const summary = found.map((f) => `${f.code}:${f.paths[0]}`);
    expect(summary).toEqual(
      expect.arrayContaining([
        'AJOUT_DOUBLE:src/core/studio/form-layout.ts',
        'MODIF_CONCURRENTE:src/core/studio/simulation.ts',
        'MODIF_CONCURRENTE:src/renderer/features/studio/SimulationPanel.tsx',
        'AJOUT_VOISIN:src/core/studio/expression-builder.ts',
        'SYMBOLE_DOUBLE:src/core/studio/expression-builder.ts',
        'ATTRIBUE_MODIFIE_AILLEURS:src/core/studio/editing.ts',
      ]),
    );
    expect(found.find((f) => f.code === 'AJOUT_DOUBLE')?.severity).toBe('bloquant');
    expect(found.find((f) => f.code === 'SYMBOLE_DOUBLE')?.message).toContain('previewFormula');
    expect(found.some((f) => f.code === 'HORS_ATTRIBUTION')).toBe(false);
  });

  it('fichier modifié hors attribution, et même fichier modifié par deux branches non intégrées', () => {
    const h: BranchData = {
      id: 'H',
      ref: 'origin/claude/chantier-h-import',
      mergeBase: 'd7c7763000000000000000000000000000000000',
      ahead: 2,
      changed: [
        { status: 'M', path: 'src/core/imports/plan.ts' },
        { status: 'M', path: 'src/renderer/features/studio/SimulationPanel.tsx' },
      ],
      baseChanged: [],
      exports: new Map([['previewFormula', new Set(['src/core/imports/plan.ts'])]]),
    };
    const found = detectBranchOverlaps({ owners: owners(), branches: [g, h], baseExports: new Map() });
    expect(found.filter((f) => f.code === 'HORS_ATTRIBUTION').map((f) => f.paths[0])).toEqual(['src/renderer/features/studio/SimulationPanel.tsx']);
    const between = found.filter((f) => f.owners.join() === 'G,H').map((f) => f.code);
    expect(between).toEqual(expect.arrayContaining(['MODIF_CONCURRENTE', 'SYMBOLE_DOUBLE']));
  });

  it('branche sans commit non intégré : rien à signaler', () => {
    expect(detectBranchOverlaps({ owners: owners(), branches: [{ ...g, ahead: 0 }], baseExports })).toEqual([]);
  });

  it('chemins touchés par une suite de commits : création, modification, suppression finale', () => {
    // Sortie de git log, commits les plus récents d'abord.
    const log = ['M\tsrc/a.ts', 'D\tsrc/b.ts', 'D\tsrc/d.ts', '', 'A\tsrc/a.ts', 'M\tsrc/c.ts', 'M\tsrc/d.ts', '', 'A\tsrc/b.ts', 'M\tsrc/c.ts'].join('\n');
    expect(aggregateNameStatus(log)).toEqual([
      { path: 'src/a.ts', status: 'A' },
      { path: 'src/b.ts', status: 'D', transient: true },
      { path: 'src/d.ts', status: 'D' },
      { path: 'src/c.ts', status: 'M' },
    ]);
    // Suite D, A, D (premier changement : suppression) : fichier qui existait avant la série, jamais transitoire (MC88-C-2).
    expect(aggregateNameStatus(['D\tsrc/e.ts', '', 'A\tsrc/e.ts', '', 'D\tsrc/e.ts'].join('\n'))).toEqual([{ path: 'src/e.ts', status: 'D' }]);
  });

  it('chemin créé puis supprimé dans la même série (fichier renommé avant l’intégration) : information seulement (MC88)', () => {
    // Cas de U : essai ajouté hors attribution, puis renommé dans ses fichiers ; `--no-renames` donne D + A.
    const log = ['D\ttests/unit/ux-charte-contrastes.test.ts', 'A\ttests/unit/ui-charte-contrastes.test.ts', '', 'A\ttests/unit/ux-charte-contrastes.test.ts'].join('\n');
    const split = splitTransients(aggregateNameStatus(log), () => false);
    expect(split).toEqual({ changed: [{ path: 'tests/unit/ui-charte-contrastes.test.ts', status: 'A' }], transients: ['tests/unit/ux-charte-contrastes.test.ts'] });
    const u = { id: 'U', ref: 'origin/claude/chantier-u-ergonomie', mergeBase: 'b', ahead: 2, ...split, baseChanged: [], exports: new Map() };
    const own = [{ id: 'U', patterns: [{ pattern: 'tests/unit/ui-*.test.ts', line: 1, conditional: false }] }];
    expect(detectBranchOverlaps({ owners: own, branches: [u], baseExports: new Map() }).map((f) => [f.code, f.severity, f.paths[0]])).toEqual([
      ['CHEMIN_TRANSITOIRE', 'information', 'tests/unit/ux-charte-contrastes.test.ts'],
    ]);
    // Même suite A … D, mais chemin présent à la base commune (créé aussi par l'assemblage, fusionné dans la branche
    // avant la suppression) : la branche supprime un fichier existant, constat bloquant (MC88-C-1).
    const atBase = splitTransients(aggregateNameStatus(log), (p) => p === 'tests/unit/ux-charte-contrastes.test.ts');
    expect(atBase.transients).toEqual([]);
    expect(atBase.changed).toContainEqual({ path: 'tests/unit/ux-charte-contrastes.test.ts', status: 'D' });
    const found = detectBranchOverlaps({ owners: own, branches: [{ ...u, ...atBase }], baseExports: new Map() });
    expect(found.map((f) => [f.code, f.severity, f.paths[0]])).toEqual([['HORS_ATTRIBUTION', 'bloquant', 'tests/unit/ux-charte-contrastes.test.ts']]);
    // Supprimer un fichier qui existait avant la série reste un changement : hors attribution, il est signalé.
    const removed = aggregateNameStatus(['D\ttests/unit/autre.test.ts', '', 'M\ttests/unit/autre.test.ts'].join('\n'));
    expect(removed).toEqual([{ path: 'tests/unit/autre.test.ts', status: 'D' }]);
    const other = detectBranchOverlaps({ owners: own, branches: [{ ...u, changed: removed, transients: [] }], baseExports: new Map() });
    expect(other.map((f) => [f.code, f.paths[0]])).toEqual([['HORS_ATTRIBUTION', 'tests/unit/autre.test.ts']]);
  });

  it('conflits textuels d’une fusion à blanc : bloquants', () => {
    const found = mergeConflictFindings('F', 'origin/claude/chantier-f-portefeuille', ['tests/e2e/portfolio.spec.ts']);
    expect(found).toEqual([expect.objectContaining({ code: 'CONFLIT_FUSION', severity: 'bloquant', owners: ['F', COORD], paths: ['tests/e2e/portfolio.spec.ts'] })]);
  });

  it('noms déclarés deux fois dans l’assemblage', () => {
    const found = detectBaseDuplicates(new Map([['formatSize', new Set(['src/renderer/features/documents/common.ts', 'src/renderer/features/meetings/common.ts'])], ['seul', new Set(['a.ts'])]]));
    expect(found.map((f) => f.code)).toEqual(['SYMBOLE_DOUBLE_ASSEMBLAGE']);
  });
});

describe('chevauchements connus, portée et verdict', () => {
  const registry = parseRegistry(REGISTRY);
  const f = (over: Partial<Finding>): Finding => ({ code: 'X', severity: 'bloquant', message: 'm', owners: [], paths: [], functionIds: [], ...over });

  it('accepté → information ; connu non résolu → reste bloquant et listé ; résolu revu → régression', () => {
    const out = applyKnown([f({ code: 'ATTRIBUTION_DOUBLE', owners: ['A', 'D'], paths: ['package.json'] })], registry.known);
    expect(out[0]).toMatchObject({ severity: 'information', known: 'CH-09' });
    // CH-01 est « corrigé sur branche » : rappelé, à confirmer par la revue, sans bloquer.
    expect(out.find((x) => x.code === 'CONNU_NON_RESOLU')).toMatchObject({ severity: 'à examiner', known: 'CH-01', owners: ['B', 'G'] });
    const open = registry.known.map((k) => (k.id === 'CH-01' ? { ...k, state: 'à résoudre' } : k));
    expect(applyKnown([], open).find((x) => x.code === 'CONNU_NON_RESOLU')).toMatchObject({ severity: 'bloquant', known: 'CH-01' });
    const resolved = registry.known.map((k) => (k.id === 'CH-01' ? { ...k, state: 'résolu' } : k));
    const again = applyKnown([f({ code: 'AJOUT_VOISIN', owners: ['G'], paths: ['src/core/studio/expression-builder.ts'] })], resolved);
    expect(again[0]!.message).toMatch(/^Régression de CH-01/);
    expect(again.some((x) => x.code === 'CONNU_NON_RESOLU')).toBe(false);
  });

  it('rattachement strict : tous les chemins couverts, codes de constat respectés', () => {
    const entry = { id: 'CH-11', objet: 'utilitaires', paths: ['src/renderer/features/history/JournalPage.tsx', 'src/renderer/features/projects/history-text.ts'], functionIds: [], codes: ['SYMBOLE_DOUBLE_ASSEMBLAGE'], owners: ['A', COORD], state: 'accepté', action: '', line: 1 };
    const duplicate = f({ code: 'SYMBOLE_DOUBLE_ASSEMBLAGE', owners: [COORD], paths: ['src/renderer/features/history/JournalPage.tsx', 'src/renderer/features/projects/history-text.ts'] });
    expect(knownCovers(entry, duplicate)).toBe(true);
    // Même fichier, autre nature de constat : pas absorbé par la dette « ACTION_LABELS ».
    expect(knownCovers(entry, f({ code: 'ATTRIBUE_MODIFIE_AILLEURS', owners: ['A', COORD], paths: ['src/renderer/features/history/JournalPage.tsx'] }))).toBe(false);
    // Un constat qui touche aussi un autre fichier n'est pas couvert.
    expect(knownCovers({ ...entry, codes: [] }, f({ owners: [COORD], paths: ['src/renderer/features/history/JournalPage.tsx', 'src/core/autre.ts'] }))).toBe(false);
  });

  it('portée : constats du chantier et défauts de structure du registre', () => {
    const all = [f({ owners: ['G'] }), f({ owners: ['H'] }), f({ code: 'REGISTRE_ETAT' })];
    expect(inScope(all, 'G')).toHaveLength(2);
    expect(inScope(all, null)).toHaveLength(3);
  });

  it('trois verdicts explicites et codes de sortie', () => {
    expect(computeVerdict([f({ severity: 'à examiner' })])).toBe(VERDICTS.none);
    expect(computeVerdict([f({})])).toBe(VERDICTS.overlap);
    expect(computeVerdict([], ['branche introuvable'])).toBe(VERDICTS.incomplete);
    expect([VERDICTS.none, VERDICTS.overlap, VERDICTS.incomplete].map(exitCodeOf)).toEqual([0, 1, 2]);
    const report = renderReport({ verdict: VERDICTS.overlap, findings: [f({ message: 'doublon' })] });
    expect(report).toContain('**Verdict : chevauchement à résoudre**');
    expect(report).toContain('Signes seulement');
  });
});

describe('contrôle ciblé : partie concernée seulement', () => {
  const known = (paths: string[]): Finding => ({ code: 'CONNU_NON_RESOLU', severity: 'bloquant', message: 'CH-06 — conversion', owners: ['D', 'H'], paths, functionIds: [], known: 'CH-06' });
  const branch = (paths: string[]): BranchData => ({ id: 'D', ref: 'origin/claude/chantier-d-documents', mergeBase: '61b6a3c', ahead: 1, changed: paths.map((p) => ({ status: 'M', path: p })), baseChanged: [] });

  it('chevauchement connu sur des chemins que la branche ne touche pas : à examiner, pas bloquant', () => {
    const [f] = relaxUntouched([known(['src/core/documents/sources.ts', 'src/core/imports/convert.ts'])], branch(['src/core/documents/wordml.ts']));
    expect(f).toMatchObject({ severity: 'à examiner' });
    expect(f!.message).toContain("n'en bloque pas l'intégration");
  });

  it('chemins touchés, ou entrée sans chemins : reste bloquant', () => {
    expect(relaxUntouched([known(['src/core/documents/sources.ts'])], branch(['src/core/documents/sources.ts']))[0]!.severity).toBe('bloquant');
    expect(relaxUntouched([known([])], branch(['src/core/documents/wordml.ts']))[0]!.severity).toBe('bloquant');
    expect(relaxUntouched([known(['src/core/documents/sources.ts'])], undefined)[0]!.severity).toBe('bloquant');
  });
});
