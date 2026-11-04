/**
 * Mesure (lecture seule du dépôt) : validation, simulation, empreinte et évaluation des conditions du noyau sur une
 * méthode volumineuse (30 phases, 200 livrables, 100 règles, 50 réunions, 4 niveaux de criticité), avec les vrais types.
 * Puis essais de robustesse : imbrication profonde, clé __proto__, document de taille limite.
 * Bundlé par esbuild hors du dépôt ; aucun fichier du dépôt n'est écrit.
 */
import { performance } from 'node:perf_hooks';
import type { Condition, FieldDef, MethodDefinition, ObjectTypeDef, PhaseCheck, PhaseDef, RuleDef, TransitionDef, ViewDef, WorkflowDef } from '../../../../../../home/user/project-os-desktop/src/core/contracts/method';
import type { Item } from '../../../../../../home/user/project-os-desktop/src/core/contracts/entities';
import { validateMethodDefinition } from '../../../../../../home/user/project-os-desktop/src/core/domain/method-validation';
import { evaluateCondition } from '../../../../../../home/user/project-os-desktop/src/core/domain/conditions';
import { evaluateMilestone } from '../../../../../../home/user/project-os-desktop/src/core/domain/phases';
import { evaluateRules } from '../../../../../../home/user/project-os-desktop/src/core/domain/rules';
import { transitionOptions } from '../../../../../../home/user/project-os-desktop/src/core/domain/workflow';
import { findType, findWorkflow } from '../../../../../../home/user/project-os-desktop/src/core/domain/method-model';
import { simulateMethod } from '../../../../../../home/user/project-os-desktop/src/core/studio/simulation';
import { starterPublicationIssues } from '../../../../../../home/user/project-os-desktop/src/core/studio/starter-items';
import { validateMeetingsConfig } from '../../../../../../home/user/project-os-desktop/src/core/meetings/config';
import { canonicalJson } from '../../../../../../home/user/project-os-desktop/src/core/domain/canonical';
import { checksumOf } from '../../../../../../home/user/project-os-desktop/src/backend/util/hash';
import { parsePack, buildPack, serializePack } from '../../../../../../home/user/project-os-desktop/src/core/studio/pack';

const CRIT = ['faible', 'moyenne', 'haute', 'critique'];
const pad = (n: number) => String(n).padStart(3, '0');

function workflowFor(key: string, label: string, withConditions: boolean, fieldKeys: string[]): WorkflowDef {
  const states = [
    { key: 'a_faire', label: 'À faire', category: 'todo' as const },
    { key: 'en_cours', label: 'En cours', category: 'active' as const },
    { key: 'bloque', label: 'Bloqué', category: 'active' as const, blocked: true },
    { key: 'en_relecture', label: 'En relecture', category: 'active' as const },
    { key: 'valide', label: 'Validé', category: 'done' as const },
    { key: 'abandonne', label: 'Abandonné', category: 'cancelled' as const },
  ];
  const transitions: TransitionDef[] = [
    { from: ['a_faire'], to: 'en_cours' },
    { from: ['en_cours'], to: 'bloque' },
    { from: ['bloque'], to: 'en_cours' },
    { from: ['en_cours'], to: 'en_relecture', ...(withConditions ? { conditions: [{ op: 'filled', field: fieldKeys[0]! }] } : {}) },
    { from: ['en_relecture'], to: 'en_cours' },
    {
      from: ['en_relecture'],
      to: 'valide',
      ...(withConditions
        ? {
            conditions: [
              { op: 'all', conditions: [{ op: 'filled', field: fieldKeys[0]! }, { op: 'any', conditions: [{ op: 'in', field: 'criticite', values: ['faible', 'moyenne'] }, { op: 'filled', field: fieldKeys[1]! }] }] },
            ] as Condition[],
            derogable: true,
          }
        : {}),
    },
    { from: '*', to: 'abandonne', commentRequired: true },
  ];
  return { key, label, initial: 'a_faire', states, transitions };
}

/** Condition de règle de profondeur 3 (all/any/not, comparaisons, in, comparaison entre champs). */
function ruleCondition(i: number, f: string[]): Condition {
  return {
    op: 'any',
    conditions: [
      { op: 'not', condition: { op: 'eq', field: 'criticite', value: CRIT[i % 4]! } },
      {
        op: 'all',
        conditions: [
          { op: 'filled', field: f[0]! },
          { op: 'gte', field: f[3]!, otherField: f[2]! },
          { op: 'any', conditions: [{ op: 'lte', field: f[4]!, value: 100 + i }, { op: 'in', field: 'state', values: ['valide', 'abandonne'] }] },
        ],
      },
    ],
  };
}

interface Shape { types: 'options' | 'types' }

/** Variante A (`options`) : un type « Livrable » dont le champ « sorte » a 200 options, 200 prérequis de jalon.
 *  Variante B (`types`) : 200 types d'objet « livrable » distincts (trait deliverable), cités par les phases. */
export function bigMethod(shape: Shape): MethodDefinition {
  const projectFields: FieldDef[] = [
    { key: 'criticite', label: 'Criticité', type: 'enum', required: true, options: CRIT.map((k) => ({ key: k, label: k })) },
    { key: 'chef', label: 'Chef de projet', type: 'person' },
    { key: 'budget', label: 'Budget', type: 'number', min: 0 },
    { key: 'date_debut', label: 'Début', type: 'date' },
  ];
  const commonFields = (): FieldDef[] => [
    { key: 'responsable', label: 'Responsable', type: 'person' },
    { key: 'description', label: 'Description', type: 'longtext' },
    { key: 'debut', label: 'Début', type: 'date' },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'charge', label: 'Charge', type: 'number', min: 0 },
    { key: 'criticite', label: 'Criticité', type: 'enum', options: CRIT.map((k) => ({ key: k, label: k })) },
    { key: 'duree', label: 'Durée', type: 'number', formula: { op: 'days_between', from: { field: 'debut' }, to: { field: 'echeance' } } },
  ];
  const fkeys = ['responsable', 'description', 'debut', 'echeance', 'charge'];
  const objectTypes: ObjectTypeDef[] = [];
  const workflows: WorkflowDef[] = [];
  const views: ViewDef[] = [];
  // 10 types de travail, 10 règles chacun = 100 règles
  const workKinds = ['action', 'decision', 'risque', 'anomalie', 'exigence', 'cas_test', 'changement', 'reserve', 'jalon_suivi', 'reunion'];
  workKinds.forEach((k, ti) => {
    const rules: RuleDef[] = Array.from({ length: 10 }, (_, r) => ({
      key: `regle_${r}`,
      condition: ruleCondition(ti * 10 + r, fkeys),
      severity: r % 3 === 0 ? 'error' : 'warning',
      message: `Règle ${ti * 10 + r} du type ${k}.`,
    }));
    // Les règles « error » ne doivent pas être impossibles : any(not eq…, …) est satisfaisable.
    objectTypes.push({
      key: k,
      label: k,
      pluralLabel: `${k}s`,
      refPrefix: `T${ti}`,
      traits: k === 'reunion' ? ['meeting'] : k === 'action' ? ['action'] : k === 'decision' ? ['decision'] : [],
      fields: commonFields(),
      workflow: `wf_${k}`,
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', description: 'description' },
      rules,
    });
    workflows.push(workflowFor(`wf_${k}`, `Étapes ${k}`, true, fkeys));
    views.push({ key: `liste_${k}`, label: `Liste ${k}`, kind: 'list', typeKeys: [k], columns: ['ref', 'title', 'state', 'responsable', 'echeance'] });
    views.push({ key: `kanban_${k}`, label: `Tableau ${k}`, kind: 'kanban', typeKeys: [k] });
  });

  const phases: PhaseDef[] = [];
  if (shape.types === 'options') {
    objectTypes.push({
      key: 'livrable',
      label: 'Livrable',
      pluralLabel: 'Livrables',
      refPrefix: 'L',
      traits: ['deliverable', 'document'],
      fields: [
        { key: 'sorte', label: 'Sorte de livrable', type: 'enum', required: true, options: Array.from({ length: 200 }, (_, i) => ({ key: `liv_${pad(i)}`, label: `Livrable ${i}` })) },
        ...commonFields(),
      ],
      workflow: 'wf_livrable',
      roles: { start: 'debut', due: 'echeance', assignee: 'responsable', description: 'description' },
    });
    workflows.push(workflowFor('wf_livrable', 'Étapes livrable', true, fkeys));
    views.push({ key: 'liste_livrable', label: 'Livrables', kind: 'list', typeKeys: ['livrable'], columns: ['ref', 'title', 'state', 'sorte', 'echeance'] });
    for (let p = 0; p < 30; p++) {
      // 200 livrables répartis : 6 ou 7 par phase, chacun un prérequis min_items.
      const checks: PhaseCheck[] = [];
      for (let d = 0; d < 200; d++) {
        if (d % 30 !== p) continue;
        checks.push({
          kind: 'min_items',
          typeKeys: ['livrable'],
          scope: 'project',
          min: 1,
          condition: { op: 'all', conditions: [{ op: 'eq', field: 'sorte', value: `liv_${pad(d)}` }, { op: 'eq', field: 'category', value: 'done' }] },
          message: `Livrable ${d} validé.`,
        });
      }
      checks.push({ kind: 'all_items', typeKeys: ['action'], scope: 'phase', condition: { op: 'in', field: 'category', values: ['done', 'cancelled'] }, message: 'Actions de la phase closes.' });
      checks.push({ kind: 'project', condition: { op: 'filled', field: 'criticite' }, message: 'Criticité renseignée.' });
      phases.push({ key: `phase_${pad(p)}`, label: `Étape ${p}`, deliverableTypes: ['livrable', 'action'], exit: { label: `Jalon ${p}`, checks, derogable: true }, suggestedDurationDays: 20 });
    }
  } else {
    for (let d = 0; d < 200; d++) {
      objectTypes.push({
        key: `livrable_${pad(d)}`,
        label: `Livrable ${d}`,
        pluralLabel: `Livrables ${d}`,
        refPrefix: `L${d}`,
        traits: ['deliverable'],
        fields: commonFields(),
        workflow: 'wf_livrable',
        roles: { start: 'debut', due: 'echeance', assignee: 'responsable', description: 'description' },
      });
    }
    workflows.push(workflowFor('wf_livrable', 'Étapes livrable', true, fkeys));
    views.push({ key: 'liste_livrables', label: 'Livrables', kind: 'list', typeKeys: Array.from({ length: 200 }, (_, d) => `livrable_${pad(d)}`), columns: ['ref', 'title', 'state'] });
    for (let p = 0; p < 30; p++) {
      const own = Array.from({ length: 200 }, (_, d) => d).filter((d) => d % 30 === p).map((d) => `livrable_${pad(d)}`);
      phases.push({
        key: `phase_${pad(p)}`,
        label: `Étape ${p}`,
        deliverableTypes: [...own, 'action'],
        exit: { checks: [{ kind: 'all_items', typeKeys: own, scope: 'project', condition: { op: 'eq', field: 'category', value: 'done' }, message: 'Livrables validés.' }] },
      });
    }
  }

  const meetingTypes = Array.from({ length: 50 }, (_, m) => ({
    key: `reunion_${pad(m)}`,
    label: `Réunion ${m}`,
    description: 'Type de réunion d’essai.',
    agenda: ['Avancement', 'Décisions', 'Risques', 'Prochaines étapes'],
    sections: [
      { key: 'participants', kind: 'participants', title: 'Participants' },
      { key: 'odj', kind: 'agenda', title: 'Ordre du jour' },
      { key: 'faits', kind: 'facts', title: 'Points examinés' },
      { key: 'valide', kind: 'validated', title: 'Validé' },
      { key: 'attente', kind: 'pending', title: 'En attente' },
      { key: 'livrables', kind: 'items', title: 'Livrables', items: { typeKey: 'action', states: ['en_cours'] } },
    ],
  }));
  const starterItems = Array.from({ length: 50 }, (_, s) => ({ key: `depart_${pad(s)}`, typeKey: 'action', title: `Action de départ ${s}`, phase: `phase_${pad(s % 30)}` }));

  return {
    format: 'project-os/method',
    formatVersion: 1,
    key: 'user.essai_volumineux',
    version: '1.0.0',
    name: 'Méthode volumineuse d’essai',
    description: 'Jeu de mesure (30 étapes, 200 livrables, 100 règles, 50 réunions, 4 criticités).',
    projectFields,
    objectTypes,
    workflows,
    phases,
    views,
    closure: { checks: [{ kind: 'project', condition: { op: 'filled', field: 'chef' }, message: 'Chef de projet désigné.' }] },
    modules: { meetings: { meetingTypes }, starter: { items: starterItems } },
  };
}

function time<T>(label: string, runs: number, fn: () => T): { median: number; p95: number; last: T } {
  const ts: number[] = [];
  let last!: T;
  fn(); // chauffe
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    last = fn();
    ts.push(performance.now() - t0);
  }
  ts.sort((a, b) => a - b);
  const median = ts[Math.floor(ts.length / 2)]!;
  const p95 = ts[Math.min(ts.length - 1, Math.floor(ts.length * 0.95))]!;
  console.log(`${label.padEnd(72)} médiane ${median.toFixed(2).padStart(9)} ms   p95 ${p95.toFixed(2).padStart(9)} ms  (${runs} essais)`);
  return { median, p95, last };
}

function makeItems(def: MethodDefinition, perType: number, deliverables: number): Item[] {
  const items: Item[] = [];
  let n = 0;
  const states = ['a_faire', 'en_cours', 'en_relecture', 'valide', 'abandonne'];
  const base = (typeKey: string, i: number): Item => ({
    id: `id_${n++}`,
    projectId: 'p1',
    typeKey,
    ref: `R-${n}`,
    title: `Élément ${n}`,
    state: states[i % states.length]!,
    fields: { responsable: i % 4 === 0 ? null : 'Camille', description: 'x', debut: '2026-01-01', echeance: i % 5 === 0 ? '2025-12-01' : '2026-03-01', charge: i % 300, criticite: CRIT[i % 4]! },
    phase: def.phases[i % def.phases.length]?.key ?? null,
    origin: { kind: 'manual' },
    createdAt: '2026-01-01T00:00:00.000Z',
    createdBy: 'essai',
    updatedAt: '2026-01-01T00:00:00.000Z',
    updatedBy: 'essai',
    rev: 1,
    deletedAt: null,
  });
  for (const t of def.objectTypes) {
    if (t.key.startsWith('livrable')) continue;
    for (let i = 0; i < perType; i++) items.push(base(t.key, i));
  }
  const livTypes = def.objectTypes.filter((t) => t.key.startsWith('livrable'));
  for (let i = 0; i < deliverables; i++) {
    const t = livTypes[i % livTypes.length]!;
    const it = base(t.key, i);
    if (t.key === 'livrable') it.fields.sorte = `liv_${pad(i % 200)}`;
    items.push(it);
  }
  return items;
}

function run(shape: Shape) {
  console.log(`\n=== Variante ${shape.types === 'options' ? 'A : 1 type Livrable, 200 sortes, 200 prérequis' : 'B : 200 types de livrable'} ===`);
  const def = bigMethod(shape);
  const text = JSON.stringify(def);
  const v0 = validateMethodDefinition(def);
  console.log(`Taille JSON : ${(text.length / 1024).toFixed(1)} Kio ; types ${def.objectTypes.length}, workflows ${def.workflows.length}, phases ${def.phases.length}, vues ${def.views.length}, règles ${def.objectTypes.reduce((s, t) => s + (t.rules?.length ?? 0), 0)}, prérequis ${def.phases.reduce((s, p) => s + (p.exit?.checks.length ?? 0), 0)}`);
  console.log(`Validation : ok=${v0.ok} ; ${v0.ok ? 0 : v0.issues.length} problème(s) ${v0.ok ? '' : JSON.stringify(v0.issues.slice(0, 3))}`);
  const sim = simulateMethod(def);
  console.log(`Simulation : ${sim.findings.length} constat(s) (${[...new Set(sim.findings.map((f) => f.rule))].join(', ')})`);
  console.log(`Éléments de départ : ${starterPublicationIssues(def).length} problème(s) ; réunions : ${validateMeetingsConfig(def.modules!.meetings).issues.length} problème(s)`);

  time('JSON.parse (lecture d’une version stockée)', 30, () => JSON.parse(text));
  time('validateMethodDefinition (zod + cohérence croisée)', 30, () => validateMethodDefinition(def));
  time('validateMethodDefinition sur JSON relu (comme import/publication)', 30, () => validateMethodDefinition(JSON.parse(text)));
  time('simulateMethod (simulateur, aussi à chaque modification à l’écran)', 30, () => simulateMethod(def));
  time('canonicalJson (critère « modifié » de DraftEditor, à chaque rendu)', 30, () => canonicalJson(def));
  time('checksumOf (empreinte SHA-256 canonique)', 30, () => checksumOf(def));
  time('blocs de modules (départ + réunions)', 30, () => [starterPublicationIssues(def), validateMeetingsConfig(def.modules!.meetings)]);
  time('« publication » métier ≈ valider + simuler + blocs + empreinte', 20, () => {
    const v = validateMethodDefinition(JSON.parse(text));
    return [v.ok, starterPublicationIssues(def).length, validateMeetingsConfig(def.modules!.meetings).issues.length, checksumOf(def)];
  });
  const pack = serializePack(buildPack(def, { author: 'essai', exportedAt: '2026-11-03T00:00:00.000Z', software: { name: 'Project OS', version: '0.9.0' } }, checksumOf));
  time(`parsePack (import d’un pack de ${(pack.length / 1024).toFixed(0)} Kio : JSON + empreinte + validation)`, 20, () => parsePack(pack, checksumOf));

  for (const [perType, deliverables] of [[50, 400], [200, 2000]] as const) {
    const items = makeItems(def, perType, deliverables);
    console.log(`-- Projet d’essai : ${items.length} éléments (${perType} par type de travail, ${deliverables} livrables)`);
    time(`  evaluateMilestone × ${def.phases.length} phases + clôture (prérequis de jalon)`, 10, () => {
      let failing = 0;
      for (const ph of def.phases) for (const r of evaluateMilestone(ph.exit, { def, items, projectName: 'P', projectFields: { criticite: 'haute', chef: 'C' }, phaseKey: ph.key })) if (!r.ok) failing++;
      evaluateMilestone(def.closure, { def, items, projectName: 'P', projectFields: { criticite: 'haute', chef: 'C' }, phaseKey: null });
      return failing;
    });
    time(`  evaluateRules sur ${items.length} éléments (100 règles réparties)`, 10, () => {
      let e = 0;
      for (const it of items) {
        const t = findType(def, it.typeKey)!;
        e += evaluateRules(t, { title: it.title, state: it.state, fields: it.fields }).errors.length;
      }
      return e;
    });
    time(`  transitionOptions sur ${items.length} éléments (conditions de passage)`, 10, () => {
      let allowed = 0;
      for (const it of items) {
        const t = findType(def, it.typeKey)!;
        const wf = findWorkflow(def, it.typeKey)!;
        for (const o of transitionOptions(wf, { title: it.title, state: it.state, fields: it.fields }, t.fields, t.key)) if (o.allowed) allowed++;
      }
      return allowed;
    });
  }
}

function robustness() {
  console.log('\n=== Robustesse (entrées hostiles, aucune écriture) ===');
  const base = bigMethod({ types: 'options' });
  // 1. Condition profondément imbriquée dans une règle (not(not(not(...)))).
  for (const depth of [100, 1000, 3000, 10000, 50000]) {
    let c: Condition = { op: 'filled', field: 'responsable' };
    for (let i = 0; i < depth; i++) c = { op: 'not', condition: c };
    const def: MethodDefinition = structuredClone(base);
    def.objectTypes[0]!.rules = [{ key: 'profonde', condition: c, severity: 'warning', message: 'Profonde.' }];
    let text = '';
    const out: string[] = [];
    try { text = JSON.stringify(def); out.push(`JSON ${(text.length / 1024).toFixed(0)} Kio`); } catch (e) { out.push(`JSON.stringify: ${(e as Error).name}`); }
    try { JSON.parse(text); out.push('JSON.parse ok'); } catch (e) { out.push(`JSON.parse: ${(e as Error).name}`); }
    const t0 = performance.now();
    try { const v = validateMethodDefinition(JSON.parse(text)); out.push(`validation ok=${v.ok} (${(performance.now() - t0).toFixed(0)} ms)`); } catch (e) { out.push(`validation LÈVE ${(e as Error).name}: ${(e as Error).message.slice(0, 60)}`); }
    try { checksumOf(def); out.push('empreinte ok'); } catch (e) { out.push(`empreinte LÈVE ${(e as Error).name}`); }
    try { simulateMethod(def); out.push('simulation ok'); } catch (e) { out.push(`simulation LÈVE ${(e as Error).name}`); }
    try { evaluateCondition(c, { title: 't', state: null, fields: {} }); out.push('évaluation ok'); } catch (e) { out.push(`évaluation LÈVE ${(e as Error).name}`); }
    console.log(`profondeur ${String(depth).padStart(6)} : ${out.join(' ; ')}`);
  }
  // 2. Largeur : méthode de ~9,5 Mio (borne de transport 10 Mio) faite de champs valides : coût de validation.
  {
    const def: MethodDefinition = structuredClone(base);
    const t = def.objectTypes[0]!;
    let i = 0;
    while (JSON.stringify(def).length < 9.5 * 1024 * 1024) {
      for (let k = 0; k < 2000; k++, i++) t.fields.push({ key: `champ_${i}`, label: `Champ ${i} ${'x'.repeat(60)}`, type: 'text', description: 'y'.repeat(200) });
    }
    const text = JSON.stringify(def);
    const t0 = performance.now();
    const v = validateMethodDefinition(JSON.parse(text));
    console.log(`largeur : ${t.fields.length} champs sur un type, ${(text.length / 1024 / 1024).toFixed(1)} Mio ; validation ok=${v.ok} en ${(performance.now() - t0).toFixed(0)} ms (processus principal bloqué d’autant)`);
    const t1 = performance.now();
    simulateMethod(def);
    console.log(`         simulation en ${(performance.now() - t1).toFixed(0)} ms`);
  }
  // 2b. Messages et textes sans borne : `message` d'une condition (z.string() sans max).
  {
    const def: MethodDefinition = structuredClone(base);
    def.objectTypes[0]!.rules = [{ key: 'longue', condition: { op: 'filled', field: 'responsable', message: 'm'.repeat(4 * 1024 * 1024) }, severity: 'warning', message: 'ok' }];
    const v = validateMethodDefinition(JSON.parse(JSON.stringify(def)));
    console.log(`message de condition de 4 Mio : validation ok=${v.ok} (aucune borne de longueur sur Condition.message)`);
  }
  // 3. Clé __proto__ : JSON.parse crée une propriété propre ; schéma strict ? empreinte ?
  {
    const text = JSON.stringify(base).replace('"modules":{', '"modules":{"__proto__":{"cache":1},');
    const raw = JSON.parse(text);
    const v = validateMethodDefinition(raw);
    const keysRaw = Object.keys(raw.modules);
    const keysParsed = v.definition ? Object.keys(v.definition.modules ?? {}) : null;
    const c1 = checksumOf(raw);
    const c2 = checksumOf(JSON.parse(JSON.stringify(base)));
    console.log(`__proto__ dans modules : validation ok=${v.ok} ; clés brutes ${JSON.stringify(keysRaw)} ; clés après schéma ${JSON.stringify(keysParsed)} ; empreinte identique sans la clé = ${c1 === c2}`);
    const text2 = JSON.stringify(base).replace('"description":"Jeu', '"__proto__":{"x":1},"description":"Jeu');
    const v2 = validateMethodDefinition(JSON.parse(text2));
    console.log(`__proto__ à la racine de la méthode : validation ok=${v2.ok} ${v2.ok ? '' : JSON.stringify(v2.issues.slice(0, 1))} ; empreinte identique = ${checksumOf(JSON.parse(text2)) === c2}`);
    const text3 = JSON.stringify(base).replace('"starter":{"items":[{', '"starter":{"items":[{"__proto__":{"x":1},');
    const v3 = validateMethodDefinition(JSON.parse(text3));
    const sp = starterPublicationIssues(v3.definition ?? base);
    console.log(`__proto__ dans un élément de départ : validation ok=${v3.ok} ; problèmes de départ ${sp.length} ; empreinte identique = ${checksumOf(JSON.parse(text3)) === c2}`);
  }
  // 4. Version de format future de la définition (pas du pack).
  {
    const v = validateMethodDefinition({ ...base, formatVersion: 2 });
    console.log(`définition formatVersion 2 : ok=${v.ok} ; message : ${v.ok ? '' : v.issues.map((i) => `${i.path}: ${i.message}`).slice(0, 1).join(' ')}`);
  }
  // 5. Identifiants dupliqués et méthode vide.
  {
    const d: MethodDefinition = structuredClone(base);
    d.phases.push(structuredClone(d.phases[0]!));
    const v = validateMethodDefinition(d);
    console.log(`phase dupliquée : ok=${v.ok} ; ${v.ok ? '' : v.issues.filter((i) => /double/.test(i.message)).map((i) => i.message).join(' | ')}`);
    const empty = { format: 'project-os/method', formatVersion: 1, key: 'user.vide', version: '1.0.0', name: 'Vide', description: '', projectFields: [], objectTypes: [], workflows: [], phases: [], views: [] };
    const ve = validateMethodDefinition(empty);
    console.log(`méthode vide : ok=${ve.ok} ; simulation ${simulateMethod(empty as MethodDefinition).findings.length} constat(s) (publiable telle quelle si ok=true)`);
  }
  // 6. Suppression d'un champ utilisé par une règle (robustesse §40) et d'une phase citée.
  {
    const d: MethodDefinition = structuredClone(base);
    d.objectTypes[0]!.fields = d.objectTypes[0]!.fields.filter((f) => f.key !== 'charge');
    const v = validateMethodDefinition(d);
    console.log(`champ « charge » retiré alors que des règles le citent : ok=${v.ok} ; ${v.ok ? '' : v.issues.length + ' problème(s), ex. ' + v.issues[0]!.message}`);
    const d2: MethodDefinition = structuredClone(base);
    d2.phases = d2.phases.slice(1);
    const v2 = validateMethodDefinition(d2);
    const s2 = starterPublicationIssues(d2);
    console.log(`phase « phase_000 » retirée alors que des éléments de départ la citent : validation ok=${v2.ok} ; éléments de départ ${s2.length} problème(s)${s2[0] ? ', ex. ' + s2[0].message : ''}`);
  }
  // 7. Règle contradictoire (toujours fausse) : la validation la laisse-t-elle passer ? la simulation la signale-t-elle ?
  {
    const d: MethodDefinition = structuredClone(base);
    d.objectTypes[0]!.rules = [{ key: 'contradiction', condition: { op: 'all', conditions: [{ op: 'eq', field: 'criticite', value: 'haute' }, { op: 'eq', field: 'criticite', value: 'faible' }] }, severity: 'error', message: 'Contradiction.' }];
    const v = validateMethodDefinition(d);
    const s = simulateMethod(d).findings.filter((f) => f.rule === 'impossible_rule');
    console.log(`règle contradictoire (criticité = haute ET = faible) : validation ok=${v.ok} ; simulation impossible_rule : ${s.length} (${s[0]?.severity ?? '-'})`);
  }
}

run({ types: 'options' });
run({ types: 'types' });
robustness();
