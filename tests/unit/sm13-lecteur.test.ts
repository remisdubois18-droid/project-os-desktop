/**
 * SM-13 — lecteur unique (`src/core/domain/method-reader.ts`) : quel schéma juge une entrée, « clé inconnue », phrase unique,
 * lecture de structure d'un brouillon (les huit lignes du point 4 de la fiche), forme minimale, modèle interprété.
 * Critères (2), (3), (4), (5), (14) du plan.
 */
import { describe, expect, it } from 'vitest';
import { MethodDefinitionSchema, type MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { interpretMethod, minimalForm, readDeclared, readDraft, storedFormatRefusal, UNKNOWN_FORMAT_SENTENCE } from '../../src/core/domain/method-reader';
import { validateMethodDefinition, validateMethodDraft } from '../../src/core/domain/method-validation';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const FOURNIES: readonly MethodDefinition[] = [...BUILTIN_METHODS, ...METHOD_LIBRARY.filter((e) => !["pret.agilepm", "pret.safe"].includes(e.definition.key)).map((e) => e.definition)];
const PHRASE = 'Cette méthode a été créée par une version plus récente de Project OS : mettez Project OS à jour pour l’importer. Rien n’a été modifié.';
type Json = Record<string, any>;

function baseV1(): Json {
  return {
    format: 'project-os/method',
    formatVersion: 1,
    key: 'user.sm13',
    version: '1.0.0',
    name: 'Méthode SM-13',
    description: '',
    projectFields: [{ key: 'criticite', label: 'Criticité', type: 'enum', options: [{ key: 'standard', label: 'Standard' }, { key: 'elevee', label: 'Élevée' }] }],
    objectTypes: [{ key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: ['action'], fields: [], workflow: 'wf' }],
    workflows: [{ key: 'wf', label: 'Étapes', initial: 'a_faire', states: [{ key: 'a_faire', label: 'À faire', category: 'todo' }, { key: 'fait', label: 'Fait', category: 'done' }] }],
    phases: [
      { key: 'cadrage', label: 'Cadrage', exit: { label: 'Fin du cadrage', checks: [{ kind: 'all_items', typeKeys: ['action'], scope: 'phase', condition: { op: 'eq', field: 'category', value: 'done' }, message: 'Actions terminées.' }], derogable: true, deciderRole: 'sponsor' }, suggestedDurationDays: 20 },
      { key: 'realisation', label: 'Réalisation' },
    ],
    projectRoles: [{ key: 'sponsor', label: 'Sponsor' }],
    views: [{ key: 'liste', label: 'Liste', kind: 'list', typeKeys: ['action'] }],
    closure: { checks: [] },
  };
}
const mut = (f: (d: Json) => void, de: () => Json = baseV1): Json => {
  const d = de();
  f(d);
  return d;
};
/** v2 dont chaque endroit porte un membre neuf (pour les clés inconnues à chaque profondeur). */
function fullV2(): Json {
  return mut((d) => {
    d.formatVersion = 2;
    d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'action', obligation: 'required' }];
    d.conditionalRules = [{ id: 'regle_un', label: 'Règle', when: { op: 'all', conditions: [{ op: 'at_least', field: 'criticite', value: 'elevee' }] }, then: [{ do: 'require', target: { kind: 'deliverable', id: 'doc_note' } }] }];
    d.phases[0].points = [{ id: 'pt_revue', label: 'Revue', level: 'info', checks: [{ kind: 'min_items', typeKeys: ['action'], scope: 'phase', min: 1, message: 'Une action.' }] }];
  });
}
const problemesV1 = (entree: unknown) => {
  const r = MethodDefinitionSchema.safeParse(entree);
  return r.success ? [] : r.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
};
const messages = (r: { ok: boolean; issues?: { message: string }[] }) => (r.ok ? [] : r.issues!.map((i) => i.message));

describe('SM-13 (2) (3) (14) : modèle interprété', () => {
  it('(2) pour chacune des méthodes fournies, le modèle porte la définition stockée telle quelle, sans la copier ni la modifier', () => {
    // Témoin des méthodes d'avant le format 2 : les six 2.0.0 (SM-31, SM-32) sont au format 2, lues par les essais sm31-*.
    expect(FOURNIES).toHaveLength(118); // + Kanban 2.7.0 (D-1497) ; + Événement 1.2.0 et Services 2.7.0 (D-1376, D-1377) ; + Tableau libre 1.3.0, Kanban 2.6.0, Management de projet 2.5.0 et Cycle en V 2.7.0 (D-1231, D-1232) ; + quatre versions de D-1110 à D-1116 ; + phases 1.17.0 et huit des dix versions de D-870 à D-873 ; + cinq méthodes par type de projet (D-809) et cinq versions avec les enseignements (D-811) ; + Scrum 2.6.0, Agile itératif 1.6.0 et Hybride 1.6.0 (D-803) ; + simple 1.17.0 et phases 1.15.0 (revue du 28/12) ; + Scrum 2.5.0, Agile itératif 1.5.0 et Hybride 1.5.0 (D-709) ; + builtin.simple 1.16.0 et builtin.phases 1.14.0 (D-674) ; + builtin.simple 1.15.0 et builtin.phases 1.13.0 (mots-finaux) ; + huit des dix versions de la bibliothèque et builtin.blank 1.2.0 (suite de STU-08) ; + builtin.phases 1.12.0 (STU-08) ; + builtin.simple 1.14.0 (STU-08) ; + builtin.simple 1.13.0 et builtin.phases 1.11.0 (S6, D-443) ; + builtin.simple 1.12.0 et builtin.phases 1.10.0 (D-393) ; + builtin.simple 1.11.0 et builtin.phases 1.9.0 (D-386) ; 41 + huit des dix versions de D-294 et builtin.phases 1.4.0, + builtin.simple 1.7.0 et builtin.phases 1.5.0 (audit du 2026-12-11), + builtin.simple 1.8.0 et builtin.phases 1.6.0 (D-335), + builtin.simple 1.9.0 et builtin.phases 1.7.0 (D-352), + builtin.simple 1.10.0 et builtin.phases 1.8.0 (D-362) (agilepm et safe sont exclus de FOURNIES, l. 14) : voir D-265, D-271 et D-294
    for (const def of FOURNIES.filter((d) => d.formatVersion === 1)) {
      const avant = canonicalJson(def);
      const model = interpretMethod(def);
      expect(model.definition, def.key).toBe(def);
      expect(canonicalJson(model.definition), def.key).toBe(avant);
      expect(canonicalJson(def), `${def.key} : définition modifiée par l’interprétation`).toBe(avant);
      expect(model.formatVersion).toBe(1);
      // Partie v1 du modèle = définition : étapes, sorties et clôture, dans l'ordre, prérequis par référence.
      expect(model.phases.map((p) => p.key)).toEqual(def.phases.map((p) => p.key));
      model.phases.forEach((p, i) => {
        expect(p.phase).toBe(def.phases[i]);
        expect(p.exit?.checks ?? null).toBe(def.phases[i]!.exit?.checks ?? null);
        expect(p.exit?.label ?? null).toBe(def.phases[i]!.exit?.label ?? null);
        expect(p.exit?.derogable ?? false).toBe(def.phases[i]!.exit?.derogable ?? false);
        expect(p.exit?.deciderRole ?? null).toBe(def.phases[i]!.exit?.deciderRole ?? null);
        expect(p.points).toEqual([]);
      });
      expect(model.closure?.checks ?? null).toBe(def.closure?.checks ?? null);
    }
  });

  it('valeurs par défaut : une sortie v1 est un point « obligatoire » qui garde son exception et son décideur ; ni document, ni réunion, ni règle, ni criticité ; jours du calendrier', () => {
    const def = baseV1() as MethodDefinition;
    const m = interpretMethod(def);
    expect(m.durationUnit).toBe('calendar');
    expect(m.projectCriticality).toBeNull();
    expect(m.deliverables).toEqual([]);
    expect(m.deliverableCategories).toEqual([]);
    expect(m.expectedMeetings).toEqual([]);
    expect(m.conditionalRules).toEqual([]);
    expect(m.phases[0]!.exit).toMatchObject({ kind: 'exit', phaseKey: 'cadrage', id: null, level: 'required', derogable: true, deciderRole: 'sponsor', appliesByDefault: true, label: 'Fin du cadrage' });
    expect(m.phases[1]!.exit).toBeNull();
    expect(m.closure).toMatchObject({ kind: 'closure', phaseKey: null, level: 'required', derogable: false, deciderRole: null, appliesByDefault: true });
    expect(Object.keys(def)).not.toContain('durationUnit');
  });

  it('(3) une v1 dont seul `formatVersion` vaut 2 : valide, même modèle', () => {
    for (const def of FOURNIES) {
      const v2 = { ...def, formatVersion: 2 as const };
      expect(readDeclared(v2).ok, def.key).toBe(true);
      expect(validateMethodDefinition(v2).ok, def.key).toBe(true);
      const { definition: _a, formatVersion: _b, ...m1 } = interpretMethod(def);
      const { definition: _c, formatVersion: _d, ...m2 } = interpretMethod(v2);
      expect(canonicalJson(m2)).toBe(canonicalJson(m1));
    }
  });

  it('(14) `durationUnit` relu « work » et « calendar » ; les membres v2 sont rendus par le modèle ; un point de `points[]` garde son niveau', () => {
    expect(interpretMethod(mut((d) => Object.assign(d, { formatVersion: 2, durationUnit: 'work' })) as MethodDefinition).durationUnit).toBe('work');
    expect(interpretMethod(mut((d) => Object.assign(d, { formatVersion: 2, durationUnit: 'calendar' })) as MethodDefinition).durationUnit).toBe('calendar');
    const def = fullV2() as MethodDefinition;
    const m = interpretMethod(def);
    expect(m.formatVersion).toBe(2);
    expect(m.deliverables).toBe(def.deliverables);
    expect(m.conditionalRules).toBe(def.conditionalRules);
    expect(m.phases[0]!.points).toHaveLength(1);
    expect(m.phases[0]!.points[0]).toMatchObject({ kind: 'point', phaseKey: 'cadrage', id: 'pt_revue', level: 'info', label: 'Revue', derogable: false, appliesByDefault: true });
  });

  it('cache : deux lectures d’une même version rendent le même modèle', () => {
    const def = baseV1() as MethodDefinition;
    expect(interpretMethod(def)).toBe(interpretMethod(def));
    expect(interpretMethod(structuredClone(def))).not.toBe(interpretMethod(def));
  });
});

describe('SM-13 (4) : quel schéma juge une entrée (« tel que déclaré »)', () => {
  it('la phrase unique, exacte, seule : `formatVersion` 3 et 99', () => {
    expect(UNKNOWN_FORMAT_SENTENCE).toBe(PHRASE);
    for (const n of [3, 99]) {
      const r = readDeclared(mut((d) => (d.formatVersion = n)));
      expect(r).toEqual({ ok: false, unknownFormat: true, issues: [{ path: '', message: PHRASE }] });
      const v = validateMethodDefinition(mut((d) => (d.formatVersion = n)));
      expect(v.ok).toBe(false);
      expect(v.issues).toEqual([{ path: '', message: PHRASE }]);
      expect((v as { unknownFormat?: boolean }).unknownFormat).toBe(true);
      expect(storedFormatRefusal(mut((d) => (d.formatVersion = n)))).toBe(PHRASE);
    }
    // Même une entrée par ailleurs fautive : la phrase reste le seul problème rendu.
    expect(messages(readDeclared(mut((d) => Object.assign(d, { formatVersion: 3, phases: 'a', name: '' }))))).toEqual([PHRASE]);
  });

  it('une clé inconnue dans une entrée déclarée 2, à chaque profondeur : la phrase unique, seule', () => {
    const cas: [string, (d: Json) => void][] = [
      ['racine', (d) => (d.cleFuture = 1)],
      ['document attendu', (d) => (d.deliverables[0].cleFuture = 1)],
      ['étape', (d) => (d.phases[1].cleFuture = 1)],
      ['point', (d) => (d.phases[0].points[0].cleFuture = 1)],
      ['sortie', (d) => (d.phases[0].exit.cleFuture = 1)],
      ['prérequis de point', (d) => (d.phases[0].points[0].checks[0].cleFuture = 1)],
      ['prérequis de sortie', (d) => (d.phases[0].exit.checks[0].cleFuture = 1)],
      ['condition de prérequis', (d) => (d.phases[0].exit.checks[0].condition.cleFuture = 1)],
      ['règle', (d) => (d.conditionalRules[0].cleFuture = 1)],
      ['condition de règle', (d) => (d.conditionalRules[0].when.conditions[0].cleFuture = 1)],
      ['condition de règle (bloc)', (d) => (d.conditionalRules[0].when.cleFuture = 1)],
      ['effet', (d) => (d.conditionalRules[0].then[0].cleFuture = 1)],
      ['cible', (d) => (d.conditionalRules[0].then[0].target.cleFuture = 1)],
      ['sorte', (d) => (d.objectTypes[0].cleFuture = 1)],
      ['clé inconnue et faute ordinaire ensemble', (d) => Object.assign(d, { cleFuture: 1, name: '' })],
    ];
    for (const [nom, pose] of cas) {
      const r = readDeclared(mut(pose, fullV2));
      expect(r, nom).toEqual({ ok: false, unknownFormat: true, issues: [{ path: '', message: PHRASE }] });
    }
    // Version enregistrée : seul le numéro de format est contrôlé à la lecture (jamais la structure).
    expect(storedFormatRefusal(mut((d) => (d.cleFuture = 1), fullV2))).toBeNull();
    expect(storedFormatRefusal(baseV1())).toBeNull();
    expect(storedFormatRefusal(mut((d) => delete d.formatVersion))).toBeNull();
    expect(storedFormatRefusal(mut((d) => Object.assign(d, { format: 'autre/chose', formatVersion: 3 })))).toBeNull();
    expect(storedFormatRefusal(null)).toBeNull();
  });

  it('JAMAIS la phrase pour une définition seulement mal formée : mêmes problèmes que le schéma v1', () => {
    const cas: [string, unknown][] = [
      ['absent', mut((d) => delete d.formatVersion)],
      ['0', mut((d) => (d.formatVersion = 0))],
      ['-1', mut((d) => (d.formatVersion = -1))],
      ['1.5', mut((d) => (d.formatVersion = 1.5))],
      ['2.5', mut((d) => (d.formatVersion = 2.5))],
      ['« 2 »', mut((d) => (d.formatVersion = '2'))],
      ['« 3 »', mut((d) => (d.formatVersion = '3'))],
      ['autre format', mut((d) => (d.format = 'x'))],
      ['autre format, version 3', mut((d) => Object.assign(d, { format: 'autre/chose', formatVersion: 3 }))],
      ['autre format, version 2', mut((d) => Object.assign(d, { format: 'autre/chose', formatVersion: 2 }))],
      ['null', null],
      ['tableau', [baseV1()]],
      ['texte', 'méthode'],
      ['nombre', 3],
      ['objet vide', {}],
      ['v1 fautive : libellé vide', mut((d) => (d.phases[0].label = ' '))],
      ['v1 : clé inconnue', mut((d) => (d.cleFuture = 1))],
      ['v1 : min sur all_items', mut((d) => (d.phases[0].exit.checks[0].min = 1))],
    ];
    for (const [nom, entree] of cas) {
      const attendu = problemesV1(entree);
      expect(attendu.length, nom).toBeGreaterThan(0);
      for (const juge of [readDeclared, readDraft]) {
        const r = juge(entree);
        expect(r.ok, nom).toBe(false);
        if (!r.ok) {
          expect(r.unknownFormat, nom).toBe(false);
          expect(r.issues, nom).toEqual(attendu);
          expect(JSON.stringify(r.issues), nom).not.toContain('plus récente');
        }
      }
      const v = validateMethodDefinition(entree);
      expect(v.issues, nom).toEqual(attendu);
      expect((v as { unknownFormat?: boolean }).unknownFormat, nom).toBeUndefined();
    }
    // « Tel que déclaré » seulement : une déclarée 1 qui porte un membre v2 (même vide) garde le message v1 d'aujourd'hui
    // (le juge d'un brouillon, lui, l'accepte : lignes 3 du tableau, plus bas).
    for (const pose of [(d: Json) => (d.deliverables = []), (d: Json) => (d.durationUnit = 'work'), (d: Json) => (d.phases[0].color = 'blue')]) {
      const entree = mut(pose);
      expect(readDeclared(entree)).toEqual({ ok: false, unknownFormat: false, issues: problemesV1(entree) });
      expect(validateMethodDefinition(entree).issues).toEqual(problemesV1(entree));
    }
  });

  it('une faute ordinaire dans une déclarée 2 : problèmes ordinaires, mêmes textes que la v1 pour les parties communes', () => {
    const libelle = readDeclared(mut((d) => (d.phases[0].label = ' '), fullV2));
    expect(libelle).toEqual({ ok: false, unknownFormat: false, issues: [{ path: 'phases.0.label', message: 'Libellé obligatoire.' }] });
    const cle = readDeclared(mut((d) => (d.objectTypes[0].key = 'Bad Key'), fullV2));
    expect(messages(cle)).toEqual(problemesV1(mut((d) => (d.objectTypes[0].key = 'Bad Key'))).map((i) => i.message));
    const niveau = readDeclared(mut((d) => (d.phases[0].points[0].level = 'blocking'), fullV2));
    expect(niveau.ok).toBe(false);
    expect(!niveau.ok && niveau.unknownFormat).toBe(false);
    expect(!niveau.ok && niveau.issues[0]!.path).toBe('phases.0.points.0.level');
    // `min` sur un prérequis `all_items` : clé connue d'une AUTRE option de la même union, donc une faute ordinaire.
    for (const pose of [(d: Json) => (d.phases[0].exit.checks[0].min = 1), (d: Json) => (d.phases[0].points[0].checks[0].condition = { op: 'filled', field: 'x', value: 1 })]) {
      const r = readDeclared(mut(pose, fullV2));
      expect(r.ok).toBe(false);
      expect(!r.ok && r.unknownFormat).toBe(false);
      expect(messages(r)).not.toContain(PHRASE);
    }
    const info = readDeclared(mut((d) => (d.phases[0].exit.level = 'info'), fullV2));
    expect(!info.ok && info.unknownFormat).toBe(false);
    expect(messages(info).join(' ')).toMatch(/toujours « obligatoires »/);
  });
});

describe('SM-13 (5) : juge d’un brouillon — les huit lignes du point 4', () => {
  const phrase = { ok: false, unknownFormat: true, issues: [{ path: '', message: PHRASE }] };

  it('ligne 1 — entier supérieur à 2 : phrase unique', () => {
    expect(readDraft(mut((d) => (d.formatVersion = 3)))).toEqual(phrase);
    expect(readDraft(mut((d) => (d.formatVersion = 99), fullV2))).toEqual(phrase);
  });

  it('ligne 2 — déclarée 1, acceptée par le schéma v1 : v1, inchangée (toutes les méthodes fournies, égalité profonde)', () => {
    for (const def of FOURNIES) {
      const avant = canonicalJson(def);
      const r = readDraft(def);
      expect(r.ok, def.key).toBe(true);
      if (r.ok) expect(r.definition).toEqual(def);
      expect(canonicalJson(def)).toBe(avant);
    }
  });

  it('ligne 3 — déclarée 1 qui porte un membre v2 connu : acceptée en 2 ; membre vide : 1, membre retiré ; fautive : problèmes ordinaires du schéma v2', () => {
    const neuf = readDraft(mut((d) => (d.durationUnit = 'work')));
    expect(neuf.ok && neuf.definition.formatVersion).toBe(2);
    expect(neuf.ok && neuf.definition.durationUnit).toBe('work');
    const point = readDraft(mut((d) => (d.phases[0].points = fullV2().phases[0].points)));
    expect(point.ok && point.definition.formatVersion).toBe(2);
    const vide = readDraft(mut((d) => (d.deliverables = [])));
    expect(vide.ok).toBe(true);
    if (vide.ok) {
      expect(vide.definition.formatVersion).toBe(1);
      expect('deliverables' in vide.definition).toBe(false);
      expect(vide.definition).toEqual(baseV1());
    }
    const fautive = readDraft(mut((d) => (d.deliverables = [{ id: 'doc_a', label: '', phase: null, typeKey: 'action', obligation: 'required' }])));
    expect(fautive).toEqual({ ok: false, unknownFormat: false, issues: [{ path: 'deliverables.0.label', message: 'Libellé obligatoire.' }] });
  });

  it('ligne 4 — déclarée 1, clé inconnue seule ou toute autre faute v1 : message v1 d’aujourd’hui', () => {
    for (const pose of [(d: Json) => (d.cleFuture = 1), (d: Json) => (d.phases[1].cleFuture = 1), (d: Json) => (d.name = ''), (d: Json) => (d.phases[0].exit.checks[0].min = 1), (d: Json) => (d.workflows[0].states[0].zz = 1)]) {
      const entree = mut(pose);
      expect(readDraft(entree)).toEqual({ ok: false, unknownFormat: false, issues: problemesV1(entree) });
    }
  });

  it('ligne 5 — déclarée 1, membre v2 connu ET clé inconnue : phrase unique', () => {
    expect(readDraft(mut((d) => Object.assign(d, { durationUnit: 'work', cleFuture: 1 })))).toEqual(phrase);
    expect(readDraft(mut((d) => (d.deliverables = [{ id: 'doc_a', label: 'A', phase: null, typeKey: 'action', obligation: 'required', cleFuture: 1 }])))).toEqual(phrase);
  });

  it('ligne 6 — déclarée 2, clé inconnue (seule, ou avec un membre neuf) : phrase unique, jamais rétrogradée en 1', () => {
    expect(readDraft(mut((d) => Object.assign(d, { formatVersion: 2, cleFuture: 1 })))).toEqual(phrase);
    expect(readDraft(mut((d) => (d.cleFuture = 1), fullV2))).toEqual(phrase);
    expect(readDraft(mut((d) => (d.phases[0].points[0].checks[0].cleFuture = 1), fullV2))).toEqual(phrase);
  });

  it('ligne 7 — déclarée 2 sans clé inconnue : acceptée en 2 ; sans membre v2 : 1 ; fautive : problèmes ordinaires', () => {
    const pleine = readDraft(fullV2());
    expect(pleine.ok && pleine.definition).toEqual(fullV2());
    const nue = readDraft(mut((d) => (d.formatVersion = 2)));
    expect(nue.ok && nue.definition).toEqual(baseV1());
    expect(readDraft(mut((d) => (d.phases[0].label = ' '), fullV2))).toEqual({ ok: false, unknownFormat: false, issues: [{ path: 'phases.0.label', message: 'Libellé obligatoire.' }] });
  });

  it('ligne 8 — cas restants (absent, 0, texte, autre `format`) : schéma v1, messages d’aujourd’hui (même avec un membre v2)', () => {
    for (const pose of [(d: Json) => delete d.formatVersion, (d: Json) => (d.formatVersion = 0), (d: Json) => (d.formatVersion = '2'), (d: Json) => (d.format = 'x'), (d: Json) => Object.assign(d, { formatVersion: '2', durationUnit: 'work' })]) {
      const entree = mut(pose);
      expect(readDraft(entree)).toEqual({ ok: false, unknownFormat: false, issues: problemesV1(entree) });
    }
  });

  it('entrées difformes : des problèmes, jamais une exception', () => {
    const difformes: unknown[] = [
      mut((d) => (d.phases = 'a')),
      mut((d) => (d.phases = [null])),
      mut((d) => (d.phases[0].points = 3)),
      mut((d) => (d.conditionalRules = {})),
      mut((d) => (d.phases = 'a'), fullV2),
      mut((d) => (d.phases = [null]), fullV2),
      mut((d) => (d.phases[0].points = 3), fullV2),
      mut((d) => (d.conditionalRules = {}), fullV2),
      mut((d) => (d.conditionalRules = [{ id: 'r', when: null, then: 3 }]), fullV2),
      mut((d) => (d.deliverables = [null, 3, 'a']), fullV2),
      [baseV1()],
      [fullV2()],
      null,
      undefined,
      3,
      'a',
    ];
    for (const entree of difformes) {
      for (const juge of [readDraft, readDeclared, validateMethodDraft, validateMethodDefinition]) {
        const r = juge(entree) as { ok: boolean; issues?: { message: string }[] };
        expect(r.ok, JSON.stringify(entree)?.slice(0, 80)).toBe(false);
        expect(r.issues!.length).toBeGreaterThan(0);
        expect(r.issues!.map((i) => i.message)).not.toContain(PHRASE);
      }
    }
  });
});

describe('SM-13 (5) : forme minimale', () => {
  it('v1 inchangée : toutes les méthodes fournies, égalité profonde, entrée jamais modifiée', () => {
    for (const def of FOURNIES) {
      const avant = canonicalJson(def);
      expect(minimalForm(def), def.key).toEqual(def);
      expect(canonicalJson(def)).toBe(avant);
    }
  });

  it('un membre neuf (dont `durationUnit: "work"`) → 2 ; son retrait, un tableau vide ou `durationUnit: "calendar"` → 1', () => {
    const avec = (pose: (d: Json) => void) => minimalForm(mut(pose) as MethodDefinition);
    expect(avec((d) => (d.durationUnit = 'work')).formatVersion).toBe(2);
    expect(avec((d) => (d.phases[0].color = 'blue')).formatVersion).toBe(2);
    expect(avec((d) => (d.phases[0].exit.checks[0].id = 'pre_un')).formatVersion).toBe(2);
    expect(avec((d) => (d.closure.id = 'pt_cloture')).formatVersion).toBe(2);
    expect(avec((d) => (d.projectCriticality = { field: 'criticite' })).formatVersion).toBe(2);
    expect(avec((d) => (d.phases[0].exit.appliesByDefault = true)).formatVersion).toBe(2);
    expect(avec((d) => (d.phases[0].exit.description = 'Texte')).formatVersion).toBe(2);
    // `level: 'required'` d'une sortie n'est pas retiré : il compte comme un membre neuf.
    const niveau = avec((d) => Object.assign(d, { formatVersion: 2 }) && (d.phases[0].exit.level = 'required'));
    expect(niveau.formatVersion).toBe(2);
    expect((niveau.phases[0]!.exit as Json).level).toBe('required');
    // Retraits de la liste fermée.
    for (const pose of [
      (d: Json) => Object.assign(d, { formatVersion: 2 }),
      (d: Json) => Object.assign(d, { formatVersion: 2, durationUnit: 'calendar' }),
      (d: Json) => Object.assign(d, { formatVersion: 2, deliverableCategories: [], deliverables: [], expectedMeetings: [], conditionalRules: [] }),
      (d: Json) => Object.assign(d, { formatVersion: 2 }) && (d.phases[1].points = []),
      (d: Json) => (d.durationUnit = 'calendar'),
    ]) {
      expect(avec(pose)).toEqual(baseV1());
    }
    // Un tableau vide est retiré même quand la méthode reste en 2.
    const reste = avec((d) => Object.assign(d, { formatVersion: 2, durationUnit: 'work', deliverables: [] }));
    expect(reste.formatVersion).toBe(2);
    expect('deliverables' in reste).toBe(false);
  });

  it('idempotente ; n’écrit pas dans son entrée', () => {
    for (const de of [baseV1, fullV2, () => mut((d) => Object.assign(d, { formatVersion: 2, deliverables: [], durationUnit: 'calendar' }))]) {
      const entree = de() as MethodDefinition;
      const avant = canonicalJson(entree);
      const une = minimalForm(entree);
      expect(canonicalJson(entree)).toBe(avant);
      expect(minimalForm(une)).toEqual(une);
      expect(canonicalJson(minimalForm(une))).toBe(canonicalJson(une));
    }
  });

  it('définition stockée d’une forme inattendue : jamais d’exception, rien d’inventé', () => {
    for (const etrange of [mut((d) => delete d.formatVersion), mut((d) => (d.phases = 'a')), mut((d) => (d.phases = [null, 3])), mut((d) => (d.closure = 4)), {}]) {
      expect(() => minimalForm(etrange as never)).not.toThrow();
      expect(minimalForm(etrange as never)).toEqual(etrange);
    }
    // Définition stockée déclarée 2 qui porte une clé inconnue de ce poste (version d'une révision plus récente du format 2) :
    // jamais rétrogradée en 1, clé gardée ; un membre vide est retiré comme ailleurs.
    const future = mut((d) => Object.assign(d, { formatVersion: 2, cleFuture: 1, deliverables: [] }));
    expect(minimalForm(future as never)).toEqual(mut((d) => Object.assign(d, { formatVersion: 2, cleFuture: 1 })));
  });

  it('PROPRIÉTÉ : tout brouillon rendu en 1 est accepté par le schéma v1', () => {
    const membres: [string, (d: Json) => void][] = [
      ['durationUnit calendar', (d) => (d.durationUnit = 'calendar')],
      ['durationUnit work', (d) => (d.durationUnit = 'work')],
      ['deliverables vide', (d) => (d.deliverables = [])],
      ['deliverables', (d) => (d.deliverables = fullV2().deliverables)],
      ['catégories vides', (d) => (d.deliverableCategories = [])],
      ['réunions vides', (d) => (d.expectedMeetings = [])],
      ['règles vides', (d) => (d.conditionalRules = [])],
      ['points vides', (d) => (d.phases[1].points = [])],
      ['points', (d) => (d.phases[0].points = fullV2().phases[0].points)],
      ['couleur', (d) => (d.phases[1].color = 'red')],
      ['id de clôture', (d) => (d.closure.id = 'pt_c')],
      ['niveau de sortie', (d) => (d.phases[0].exit.level = 'required')],
      ['id de prérequis', (d) => (d.phases[0].exit.checks[0].id = 'pre_a')],
    ];
    let enUn = 0;
    // Toutes les paires de membres, déclarées 1 puis 2.
    for (let i = 0; i < membres.length; i++) {
      for (let j = i; j < membres.length; j++) {
        for (const fv of [1, 2]) {
          const entree = mut((d) => {
            d.formatVersion = fv;
            membres[i]![1](d);
            membres[j]![1](d);
          });
          const r = readDraft(entree);
          expect(r.ok, `${membres[i]![0]} + ${membres[j]![0]} (${fv})`).toBe(true);
          if (!r.ok) continue;
          if (r.definition.formatVersion === 1) {
            enUn++;
            expect(MethodDefinitionSchema.safeParse(r.definition).success, `${membres[i]![0]} + ${membres[j]![0]}`).toBe(true);
          } else {
            expect(MethodDefinitionSchema.safeParse({ ...r.definition, formatVersion: 1 }).success, 'rendu en 2 sans membre v2').toBe(false);
          }
        }
      }
    }
    expect(enUn).toBeGreaterThan(20);
  });
});
