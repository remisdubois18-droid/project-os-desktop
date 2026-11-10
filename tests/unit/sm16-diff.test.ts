/**
 * SM-16 — « Ce qui change » : calcul pur des différences entre deux versions d'une méthode (`domain/method-diff.ts`) et leurs
 * mots (`studio/diff.ts`). Critères (1) à (7), (9), (10) de `docs/chantiers/SM-16-STUDIO-CE-QUI-CHANGE.md`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { readDeclared } from '../../src/core/domain/method-reader';
import { changeLines, compareWithPrevious, limitNote, previousVersion, summaryLine } from '../../src/core/studio/diff';
import { atelier, ID_ATELIER } from '../fixtures/studio-diff/atelier';
import { methodeVolumineuse } from '../fixtures/studio-volumineuse';

const clone = <T>(x: T): T => structuredClone(x);
const text = (a: MethodDefinition, b: MethodDefinition) => {
  const c = diffMethods(a, b);
  return [summaryLine(c), ...changeLines(c), limitNote(c) ?? ''].join('\n');
};
const deepFreeze = <T>(x: T): T => {
  if (x && typeof x === 'object') {
    Object.values(x).forEach(deepFreeze);
    Object.freeze(x);
  }
  return x;
};

describe('SM-16 (1) — Méthode Atelier 1.0.0 → 1.1.0', () => {
  it('les deux versions sont des définitions valides du lecteur', () => {
    expect(readDeclared(atelier('1.0.0')).ok).toBe(true);
    expect(readDeclared(atelier('1.1.0')).ok).toBe(true);
  });
  it('la phrase du plan, mot pour mot', () => {
    const c = diffMethods(atelier('1.0.0'), atelier('1.1.0'));
    expect(summaryLine(c)).toBe('+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée');
  });
  it('le détail nomme chaque élément par son nom affiché', () => {
    const lines = changeLines(diffMethods(atelier('1.0.0'), atelier('1.1.0'))).join('\n');
    expect(lines).toContain('Charte de projet');
    expect(lines).toContain('Compte rendu de comité');
    expect(lines).toContain('Comité de pilotage');
    expect(lines).toContain('Budget élevé');
    expect(lines).toContain('Validation du cadrage');
    expect(lines).toContain('niveau : obligatoire → pour information');
  });
  it('deux versions identiques : « Aucune différence. », et ne modifie pas ses entrées', () => {
    const a = deepFreeze(atelier('1.0.0'));
    const c = diffMethods(a, clone(a));
    expect(c.changes).toEqual([]);
    expect(summaryLine(c)).toBe('Aucune différence.');
    expect(changeLines(c)).toEqual([]);
  });
});

describe('SM-16 (2) — étape renommée', () => {
  it('même clé, autre libellé : un seul changement « renommée », jamais un retrait suivi d’un ajout', () => {
    const b = atelier('1.0.0');
    b.phases[0]!.label = 'Lancement';
    const c = diffMethods(atelier('1.0.0'), b);
    expect(c.changes.filter((x) => x.kind === 'step')).toHaveLength(1);
    expect(c.changes[0]).toMatchObject({ kind: 'step', change: 'renamed', name: 'Lancement', before: 'Cadrage' });
    expect(summaryLine(c)).toBe('~ 1 étape renommée');
    expect(changeLines(c).join('\n')).toContain('avant « Cadrage »');
  });
  it('autre clé : retirée puis ajoutée (aucune fausse continuité, ARB-I-12)', () => {
    const b = atelier('1.0.0');
    b.phases[0]!.key = 'etp_neuve_k9';
    const s = summaryLine(diffMethods(atelier('1.0.0'), b));
    expect(s).toContain('+ 1 nouvelle étape, − 1 étape supprimée');
    expect(s).not.toContain('renommée');
  });
  it('l’ordre des étapes communes change : une ligne', () => {
    const b = atelier('1.0.0');
    b.phases.reverse();
    const c = diffMethods(atelier('1.0.0'), b);
    expect(summaryLine(c)).toBe('~ ordre des étapes modifié');
  });
  it('une étape ajoutée et une retirée au singulier et au pluriel, jamais « (s) »', () => {
    const b = atelier('1.0.0');
    b.phases.push({ key: 'etp_x_k4', label: 'Suivi' }, { key: 'etp_y_k5', label: 'Audit' });
    const s = summaryLine(diffMethods(atelier('1.0.0'), b));
    expect(s).toBe('+ 2 nouvelles étapes');
    expect(s).not.toContain('(s)');
  });
});

describe('SM-16 (4) — aucun identifiant technique', () => {
  it('ni clé ni identifiant des deux versions dans le texte produit', () => {
    const b = atelier('1.1.0');
    b.phases[0]!.label = 'Lancement';
    b.deliverables![0]!.phase = 'etp_realisation_k2';
    b.deliverables![0]!.obligation = 'optional';
    b.projectFields.push({ key: 'champ_neuf_c9', label: 'Sponsor', type: 'text' });
    const out = text(atelier('1.0.0'), b);
    for (const id of [...ID_ATELIER, 'champ_neuf_c9']) expect(out, id).not.toContain(id);
    expect(out).toContain('étape : Cadrage → Réalisation');
    expect(out).toContain('obligation : obligatoire → facultatif');
  });
  it('un élément sans libellé est nommé par son rang, jamais par son identifiant', () => {
    const a = atelier('1.0.0');
    const b = atelier('1.0.0');
    delete a.conditionalRules![1]!.label;
    delete b.conditionalRules![1]!.label;
    b.conditionalRules![1]!.then = [];
    const out = text(a, b);
    expect(out).toContain('Règle de la méthode n° 2');
    expect(out).not.toContain('rgl_risque_z2');
  });
  it('un document dont l’étape n’existe plus est situé sans clé', () => {
    const a = atelier('1.0.0');
    const b = atelier('1.0.0');
    b.deliverables![0]!.phase = 'etp_fantome_k8';
    const out = text(a, b);
    expect(out).toContain('Note de cadrage');
    expect(out).not.toContain('etp_fantome_k8');
  });
});

describe('SM-16 (5) — v2 par identifiant', () => {
  it('document renommé, déplacé : un seul changement', () => {
    const b = atelier('1.0.0');
    b.deliverables![1]!.label = 'Plan de management';
    const c = diffMethods(atelier('1.0.0'), b);
    expect(c.changes).toHaveLength(1);
    expect(c.changes[0]).toMatchObject({ kind: 'document', change: 'renamed', name: 'Plan de management', before: 'Plan de projet' });
  });
  it('catégorie de document, champ du projet et type d’élément : ajoutés et retirés', () => {
    const b = atelier('1.0.0');
    b.deliverableCategories = [{ id: 'cat_k1', label: 'Pilotage' }];
    b.projectFields = [];
    b.objectTypes.push({ key: 'sorte_neuve_s2', label: 'Jalon neuf', pluralLabel: 'Jalons neufs', refPrefix: 'J', traits: [], fields: [] } as never);
    const c = diffMethods(atelier('1.0.0'), b);
    const s = summaryLine(c);
    expect(s).toContain('+ 1 nouveau type d’élément');
    expect(s).toContain('− 1 champ supprimé');
    expect(s).toContain('+ 1 nouvelle catégorie de document');
  });
  it('un champ d’une sorte modifié : nommé avec sa sorte', () => {
    const b = atelier('1.0.0');
    b.objectTypes[0]!.fields[0]!.label = 'Détail';
    const out = text(atelier('1.0.0'), b);
    expect(out).toContain('Détail');
    expect(out).toContain('Tâche');
    expect(out).not.toMatch(/\bdesc\b/);
  });
  it('un point ajouté, un point retiré, l’exception justifiée', () => {
    const b = atelier('1.0.0');
    b.phases[1]!.points = [{ id: 'pt_neuf_p7', label: 'Revue finale', level: 'required', derogable: true, checks: [] }];
    const out = text(atelier('1.0.0'), b);
    expect(out).toContain('+ 1 nouveau point de validation');
    expect(out).toContain('− 1 point de validation supprimé');
  });
  it('la sortie d’une étape (v1 comme v2) est une validation, rattachée à son étape', () => {
    const b = atelier('1.0.0');
    b.phases[2]!.exit = { label: 'Fin du projet', checks: [], derogable: true } as never;
    const c = diffMethods(atelier('1.0.0'), b);
    expect(summaryLine(c)).toBe('+ 1 nouveau point de validation');
    expect(changeLines(c).join('\n')).toContain('Fin du projet');
  });
  it('réglages : nom de la méthode, unité des durées, criticité, tableau de bord', () => {
    const b = atelier('1.0.0');
    b.name = 'Atelier 2';
    (b as { durationUnit?: string }).durationUnit = 'work';
    b.dashboard = { cards: [{ kind: 'builtin', key: 'avancement' }] };
    const out = text(atelier('1.0.0'), b);
    expect(out).toContain('Atelier 2');
    expect(out).toContain('jours de travail');
    expect(out).toContain('Tableau de bord');
  });
});

describe('SM-16 (6) — v1 : prérequis par position et par contenu, limite écrite', () => {
  const v1 = (n: number, msg = 'Un livrable est validé.'): MethodDefinition => ({
    format: 'project-os/method',
    formatVersion: 1,
    key: 'm',
    version: `1.${n}.0`,
    name: 'M',
    description: '',
    projectFields: [],
    objectTypes: [],
    workflows: [],
    phases: [{ key: 'cadrage', label: 'Cadrage', exit: { label: 'Validation du cadrage', checks: [{ kind: 'project', condition: { op: 'filled', field: 'objectif' }, message: msg }] } }],
    views: [],
  });
  it('un prérequis modifié (même position) : validation modifiée, limite dite', () => {
    const c = diffMethods(v1(0), v1(1, 'Un autre message.'));
    expect(summaryLine(c)).toBe('~ 1 validation modifiée');
    expect(changeLines(c).join('\n')).toContain('1 prérequis modifié');
    expect(limitNote(c)).toBe('Les prérequis d’une validation n’ont pas de nom : un prérequis déplacé est compté comme modifié.');
  });
  it('prérequis ajouté et retiré', () => {
    const b = v1(1);
    b.phases[0]!.exit!.checks.push({ kind: 'project', condition: { op: 'filled', field: 'budget' }, message: 'Le budget est saisi.' });
    expect(changeLines(diffMethods(v1(0), b)).join('\n')).toContain('1 prérequis ajouté');
    expect(changeLines(diffMethods(b, v1(0))).join('\n')).toContain('1 prérequis retiré');
  });
  it('pas de limite dite quand aucune validation n’est touchée par ses prérequis', () => {
    const c = diffMethods(atelier('1.0.0'), atelier('1.1.0'));
    expect(summaryLine(c)).toContain('validation modifiée');
    expect(limitNote(c)).toBeNull();
  });
  it('la clôture est une validation du projet', () => {
    const b = v1(1);
    b.closure = { label: 'Clôture du projet', checks: [] };
    const out = text(v1(1), b);
    expect(out).toContain('Clôture du projet');
  });
});

describe('SM-16 (7) — version précédente', () => {
  const v = (version: string, status: 'draft' | 'published' | 'deprecated') => ({ version, status });
  it('la plus haute version diffusée inférieure à celle qu’on regarde, jamais un brouillon', () => {
    const all = [v('1.0.0', 'published'), v('1.1.0', 'deprecated'), v('1.2.0', 'draft'), v('2.0.0', 'published')];
    expect(previousVersion(all, '2.0.0')).toBe('1.1.0');
    expect(previousVersion(all, '1.2.0')).toBe('1.1.0');
    expect(previousVersion(all, '1.1.0')).toBe('1.0.0');
    expect(previousVersion(all, '1.0.0')).toBeNull();
  });
  it('comparaison par nombres, non par texte (1.10.0 est après 1.9.0)', () => {
    expect(previousVersion([v('1.9.0', 'published'), v('1.10.0', 'published')], '1.10.0')).toBe('1.9.0');
    expect(previousVersion([v('1.9.0', 'published'), v('1.10.0', 'published')], '1.11.0')).toBe('1.10.0');
  });
  it('aucune autre version : null', () => {
    expect(previousVersion([], '1.0.0')).toBeNull();
    expect(previousVersion([v('1.0.0', 'draft')], '1.0.0')).toBeNull();
  });
});

describe('SM-16 (9) — méthode volumineuse', () => {
  it('×3 en v2 : 100 ms au plus (médiane de cinq passes)', () => {
    const a = methodeVolumineuse({ types: 'options', facteur: 3, v2: true });
    const b = clone(a);
    b.deliverables = b.deliverables!.slice(5).concat({ id: 'doc_neuf_n1', label: 'Neuf', phase: null, typeKey: a.objectTypes[0]!.key, obligation: 'optional' });
    b.conditionalRules![3]!.then = [];
    b.phases[2]!.label = 'Renommée';
    const t: number[] = [];
    let c = diffMethods(a, b);
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      c = diffMethods(a, b);
      summaryLine(c);
      changeLines(c);
      t.push(performance.now() - t0);
    }
    t.sort((x, y) => x - y);
    expect(summaryLine(c)).toContain('5 documents supprimés');
    expect(t[2]!).toBeLessThanOrEqual(100);
  });
});

describe('SM-16 (10) — pureté', () => {
  it('ni React, ni client de l’API, ni zod dans les deux modules', () => {
    for (const f of ['src/core/domain/method-diff.ts', 'src/core/studio/diff.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/from ['"](react|zod)/);
      expect(src, f).not.toMatch(/api\/client|renderer\//);
    }
  });
});

describe('SM-16 (11) — aucun appel neuf : seulement deux lectures existantes', () => {
  const versions = [
    { version: '1.0.0', status: 'published' },
    { version: '1.1.0', status: 'draft' },
  ];
  const deps = (calls: string[], defs: Record<string, MethodDefinition> = { '1.0.0': atelier('1.0.0') }) => ({
    list: async () => {
      calls.push('methods.list');
      return versions;
    },
    get: async (v: string) => {
      calls.push(`methods.get ${v}`);
      const d = defs[v];
      if (!d) throw new Error('absente');
      return d;
    },
  });
  it('versions connues : une seule lecture, celle de la version précédente', async () => {
    const calls: string[] = [];
    const r = await compareWithPrevious(deps(calls), '1.1.0', atelier('1.1.0'), versions);
    expect(calls).toEqual(['methods.get 1.0.0']);
    expect(r.previous).toBe('1.0.0');
    expect(r.changes && summaryLine(r.changes)).toBe('+ 2 nouveaux documents, − 1 réunion supprimée, ~ 3 règles de la méthode modifiées, ~ 1 validation modifiée');
  });
  it('versions inconnues : la liste, puis la version précédente', async () => {
    const calls: string[] = [];
    await compareWithPrevious(deps(calls), '1.1.0', atelier('1.1.0'));
    expect(calls).toEqual(['methods.list', 'methods.get 1.0.0']);
  });
  it('première version : aucune lecture de définition, rien à comparer', async () => {
    const calls: string[] = [];
    const r = await compareWithPrevious(deps(calls), '1.0.0', atelier('1.0.0'), versions);
    expect(calls).toEqual([]);
    expect(r).toEqual({ previous: null, changes: null });
  });
  it('une lecture qui échoue rejette : l’écran dit la phrase sans bloquer', async () => {
    await expect(compareWithPrevious(deps([], {}), '1.1.0', atelier('1.1.0'), versions)).rejects.toThrow();
  });
});
