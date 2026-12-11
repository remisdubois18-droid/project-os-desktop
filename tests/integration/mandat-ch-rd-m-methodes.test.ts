/**
 * Mandat D-288, tranche CH-RD-M (décision D-294, suite de D-293 Q27) — type « Réserve » dans les méthodes fournies, sur une
 * application réelle (base temporaire), par clé :
 *
 * - ajout par `methods.importDefinition` (bibliothèque, jamais installée d'office) ou présence d'office (`builtin.phases` 1.4.0 dans
 *   un espace neuf ; espace existant : la 1.3.0 reste intacte et la 1.4.0 s'ajoute à la réouverture) ;
 * - projet neuf : décision « Validé avec réserves » par `phases.decide`, réserve et action créées par le vrai déroulé de CH-RD
 *   (`ReserveFollowRun`, vrai client de l'interface par un pont d'essai, comme `mandat-ch-rd-reserves`), lien posé, provenance
 *   retrouvée (`followedFrom`) ;
 * - projet en version précédente migré : plan sans bloquant ni perte, puis le même geste marche ;
 * - projet existant non migré : garde sa version, ses éléments, et la méthode reste non éligible.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { InvokeOptions, ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item, Link, MilestoneDecision } from '../../src/core/contracts/entities';
import type { Condition, FieldDef, MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { decisionOrigin, decisionPlace, followedFrom, followTypes, latestDecision, NO_RESERVE_TYPE, reserveLines } from '../../src/core/quality/reserve-follow';
import { testEnv, type TestEnv } from '../helpers/backend';

/* Code de l'interface chargé à l'exécution : `tsconfig.node.json` n'a pas les types du DOM (comme `mandat-ch-rd-reserves`). */
const RUNTIME = { client: '../../src/renderer/api/client', follow: '../../src/renderer/components/reserve-follow' };
type Row = { line: string; reserve: Item | null; action: Item | null; link: Link | null };
type Snapshot = { phase: string; rows: Row[]; failed: { index: number; step: string; error: string } | null };
type Run = { create(i: unknown): Promise<Snapshot> };

let current: BackendApp | null = null;
const bridge = {
  platform: process.platform,
  invoke: async (method: string, params: unknown, options?: InvokeOptions) => current!.invoke(method, params, options),
  on: () => () => undefined,
} as unknown as ProjectOsBridge;
(globalThis as unknown as { window: { projectOs: ProjectOsBridge } }).window = { projectOs: bridge };

let newRun: () => Run;
let resetExpectedAccount: () => void;
beforeAll(async () => {
  const client = (await import(RUNTIME.client)) as { call: unknown; resetExpectedAccount: () => void };
  resetExpectedAccount = client.resetExpectedAccount;
  const f = (await import(RUNTIME.follow)) as { ReserveFollowRun: new (c: unknown) => Run };
  newRun = () => new f.ReserveFollowRun(client.call);
});

/** [clé, version précédente, version nouvelle]. */
const ONZE = [
  ['pret.etapes', '2.2.0', '2.3.0'],
  ['pret.cinq_temps', '2.2.0', '2.3.0'],
  ['pret.iterations_courtes', '2.2.0', '2.3.0'],
  ['pret.flux', '2.2.0', '2.3.0'],
  ['pret.cycle_v', '2.2.0', '2.3.0'],
  ['pret.services', '2.2.0', '2.3.0'],
  ['pret.agile', '1.2.0', '1.3.0'],
  ['pret.agilepm', '1.2.0', '1.3.0'],
  ['pret.safe', '1.2.0', '1.3.0'],
  ['pret.hybride', '1.2.0', '1.3.0'],
  ['builtin.phases', '1.3.0', '1.4.0'],
] as const;

const fournie = (key: string, version: string): MethodDefinition | undefined =>
  [...METHOD_LIBRARY.map((e) => e.definition), ...BUILTIN_METHODS].find((d) => d.key === key && d.version === version);

type FieldValue = string | number | boolean | string[] | null;

/** Valeur fictive d'un champ, selon son type (Claire Martin, texte d'exemple). */
function fictive(f: FieldDef): FieldValue | undefined {
  switch (f.type) {
    case 'text':
    case 'longtext':
      return 'Texte d’exemple';
    case 'person':
      return 'Claire Martin';
    case 'date':
      return '2026-12-08';
    case 'number':
      return 1;
    case 'boolean':
      return true;
    case 'enum':
      return f.options?.[0]?.key;
    default:
      return undefined;
  }
}

/** Champs cités par des conditions `filled` (récursif). */
function filledFields(c: Condition | undefined, out: string[] = []): string[] {
  if (!c) return out;
  const x = c as { op: string; field?: string; conditions?: Condition[]; condition?: Condition };
  if (x.op === 'filled' && x.field) out.push(x.field);
  for (const s of x.conditions ?? []) filledFields(s, out);
  if (x.condition) filledFields(x.condition, out);
  return out;
}

/** Valeurs de champ imposées par des conditions `eq` (récursif ; `state` et `category` exclus). */
function eqFields(c: Condition | undefined, out: Record<string, FieldValue> = {}): Record<string, FieldValue> {
  if (!c) return out;
  const x = c as unknown as { op: string; field?: string; value?: unknown; conditions?: Condition[] };
  if (x.op === 'eq' && x.field && x.field !== 'state' && x.field !== 'category') out[x.field] = x.value as FieldValue;
  for (const s of x.conditions ?? []) eqFields(s, out);
  return out;
}

/** États visés par une condition (`state` in/eq, ou `category` in/eq). */
function wantedStates(def: MethodDefinition, typeKey: string, c: Condition | undefined): string[] {
  const wf = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === typeKey)!.workflow)!;
  const parts: { op: string; field?: string; value?: unknown; values?: unknown[] }[] = [];
  const walk = (k: Condition | undefined) => {
    if (!k) return;
    const x = k as { op: string; field?: string; conditions?: Condition[] };
    if (x.field === 'state' || x.field === 'category') parts.push(x as never);
    for (const s of x.conditions ?? []) walk(s);
  };
  walk(c);
  if (parts.length === 0) return wf.states.map((s) => s.key);
  return wf.states
    .filter((s) =>
      parts.every((p) => {
        const v = p.field === 'state' ? s.key : s.category;
        return p.op === 'in' ? (p.values ?? []).includes(v) : p.op === 'eq' ? p.value === v : true;
      }),
    )
    .map((s) => s.key);
}

/** Mène un élément vers l'un des états voulus, par les transitions offertes (chemin le plus court sur le jeu de statuts). */
async function reach(app: BackendApp, def: MethodDefinition, item: Item, targets: string[]): Promise<void> {
  const wf = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === item.typeKey)!.workflow)!;
  let cur = item;
  for (let step = 0; step < 6 && !targets.includes(cur.state ?? ''); step += 1) {
    const offered = (await app.call('items.availableTransitions', { id: cur.id })).map((x) => x.to);
    // Largeur d'abord sur le jeu de statuts (transitions déclarées, ou libres).
    const next = (from: string) => (wf.transitions ? wf.transitions.filter((x) => x.from.includes(from)).map((x) => x.to) : wf.states.map((s) => s.key));
    const dist = new Map<string, number>(targets.map((k) => [k, 0]));
    for (let changed = true; changed; ) {
      changed = false;
      for (const s of wf.states) {
        const best = Math.min(...next(s.key).map((n) => dist.get(n) ?? Infinity)) + 1;
        if (best < (dist.get(s.key) ?? Infinity)) (dist.set(s.key, best), (changed = true));
      }
    }
    const to = offered.filter((o) => dist.has(o)).sort((a, b) => dist.get(a)! - dist.get(b)!)[0];
    if (!to) return;
    // Champs exigés par la transition (conditions « renseigné ») : remplis d'abord, comme le ferait la personne.
    const tr = (wf.transitions ?? []).find((x) => x.to === to && x.from.includes(cur.state ?? ''));
    const type = def.objectTypes.find((t) => t.key === cur.typeKey)!;
    const need = Object.fromEntries(
      (tr?.conditions ?? []).flatMap((c) => filledFields(c)).flatMap((k) => {
        const f = type.fields.find((x) => x.key === k);
        const v = f ? fictive(f) : undefined;
        return v === undefined || cur.fields[k] !== undefined ? [] : [[k, v]];
      }),
    ) as Record<string, FieldValue>;
    if (Object.keys(need).length > 0) cur = await app.call('items.update', { id: cur.id, rev: cur.rev, fields: need });
    cur = await app.call('items.transition', { id: cur.id, rev: cur.rev, to, comment: 'Fait (essai)' });
  }
}

/**
 * Décide « Validé avec réserves » sur la première étape : un point de validation de l'étape d'abord (format 2), sinon sa sortie.
 * Les prérequis non remplis sont satisfaits comme le ferait le chef de projet : champs du projet renseignés, éléments créés et
 * menés à l'état voulu (données fictives).
 */
async function decideWithReserves(app: BackendApp, projectId: string, def: MethodDefinition, reserves: string): Promise<{ d: MilestoneDecision; at: string }> {
  const phase = def.phases[0]!;
  const rev = async () => (await app.call('projects.get', { id: projectId })).project.rev;
  const candidates: { pointKey?: string }[] = [...(phase.points ?? []).map((p) => ({ pointKey: p.id })), {}];
  const errors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    for (const c of candidates) {
      try {
        const view = await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: phase.key, ...c, kind: 'approved_with_reserves', reserves });
        const d = latestDecision(view.decisions, { phaseKey: phase.key, pointKey: c.pointKey ?? null, kind: 'approved_with_reserves' })!;
        return { d, at: c.pointKey ? `point ${c.pointKey}` : 'sortie' };
      } catch (e) {
        errors.push(`${String((e as Error).message)} ${JSON.stringify((e as { issues?: unknown }).issues ?? (e as { details?: unknown }).details ?? '')}`);
      }
    }
    if (attempt === 1) break;
    // Seconde passe : prérequis de la sortie remplis.
    const checks = (phase.exit?.checks ?? []) as { kind: string; condition?: Condition; typeKeys?: string[]; min?: number }[];
    const fields: Record<string, FieldValue> = {};
    for (const k of checks.filter((x) => x.kind === 'project')) {
      for (const key of filledFields(k.condition)) {
        const f = def.projectFields.find((x) => x.key === key);
        const v = f ? fictive(f) : undefined;
        if (v !== undefined) fields[key] = v;
      }
    }
    if (Object.keys(fields).length > 0) await app.call('projects.update', { id: projectId, rev: await rev(), fields });
    for (const k of checks.filter((x) => x.kind === 'min_items' || x.kind === 'all_items')) {
      const typeKey = k.typeKeys![0]!;
      const type = def.objectTypes.find((t) => t.key === typeKey)!;
      const required = Object.fromEntries(type.fields.filter((f) => f.required).map((f) => [f.key, fictive(f) ?? null])) as Record<string, FieldValue>;
      for (let n = 0; n < (k.kind === 'min_items' ? (k.min ?? 1) : 0); n += 1) {
        const it = await app.call('items.create', { projectId, typeKey, title: `Élément ${typeKey} ${n + 1}`, fields: { ...required, ...eqFields(k.condition) } });
        await reach(app, def, it, wantedStates(def, typeKey, k.condition));
      }
    }
    // Documents et réunions obligatoires de l'étape (format 2) : un élément qui les porte, mené à un état « fait ».
    const v2 = def as MethodDefinition & {
      deliverables?: { id: string; phase: string | null; typeKey: string; obligation: string }[];
      expectedMeetings?: { id: string; phase: string | null; obligation: string }[];
    };
    const meetingType = def.objectTypes.find((t) => t.traits.includes('meeting'))?.key;
    const carried = [
      ...(v2.deliverables ?? []).filter((d) => d.phase === phase.key && d.obligation === 'required').map((d) => ({ id: d.id, typeKey: d.typeKey })),
      ...(meetingType ? (v2.expectedMeetings ?? []).filter((m) => m.phase === phase.key && m.obligation === 'required').map((m) => ({ id: m.id, typeKey: meetingType })) : []),
    ];
    for (const c of carried) {
      const type = def.objectTypes.find((x) => x.key === c.typeKey)!;
      const required = Object.fromEntries(type.fields.filter((f) => f.required).map((f) => [f.key, fictive(f) ?? null])) as Record<string, FieldValue>;
      const it = await app.call('items.create', { projectId, typeKey: c.typeKey, title: `Élément ${c.id}`, methodElement: c.id, fields: required });
      await reach(app, def, it, wantedStates(def, c.typeKey, { op: 'eq', field: 'category', value: 'done' } as Condition));
    }
  }
  throw new Error(`Aucune décision « Validé avec réserves » possible : ${errors.join(' | ')}`);
}

describe.each(ONZE)('%s : %s → %s', (key, vAvant, vNouv) => {
  let env: TestEnv;
  let app: BackendApp;
  const bibliotheque = key.startsWith('pret.');

  beforeAll(async () => {
    env = testEnv();
    app = env.makeApp();
    current = app;
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  }, 120_000);
  afterAll(() => {
    current = null;
    env?.cleanup();
  });

  const ids = async () => (await app.call('methods.list')).map((m) => `${m.key}@${m.version}`);

  it('la version neuve est fournie : ajoutée depuis la bibliothèque (jamais d’office) ou présente d’office (méthode par phases)', async () => {
    current = app;
    const neuve = fournie(key, vNouv);
    expect(neuve, `${key}@${vNouv}`).toBeDefined();
    if (bibliotheque) {
      expect(await ids()).not.toContain(`${key}@${vNouv}`);
      await app.call('methods.importDefinition', { definition: fournie(key, vAvant)! });
      await app.call('methods.importDefinition', { definition: neuve! });
    }
    const liste = await ids();
    expect(liste).toContain(`${key}@${vAvant}`);
    expect(liste).toContain(`${key}@${vNouv}`);
    const rec = await app.call('methods.get', { key, version: vNouv });
    expect(rec.status).toBe('published');
    expect(followTypes(rec.definition).ok).toBe(true);
  }, 60_000);

  it('projet neuf : « Validé avec réserves », réserve et action créées par le déroulé, liées, provenance retrouvée', async () => {
    current = app;
    resetExpectedAccount();
    // builtin.phases : la version courante est la 1.5.0 depuis l'audit du 2026-12-11 ; l'essai vise la 1.4.0 de ce lot.
    const p = await app.call('projects.create', { name: 'Projet neuf', methodKey: key, methodVersion: vNouv });
    expect(p.methodVersion).toBe(vNouv); // `builtin.phases` sans version : la plus récente, d'office
    const def = (await app.call('methods.get', { key, version: vNouv })).definition;
    const types = followTypes(def);
    if (!types.ok) throw new Error(types.reason);
    const { d } = await decideWithReserves(app, p.id, def, '- Former les agents\n- Corriger le libellé');
    const origin = decisionOrigin(d, decisionPlace(def, d));
    const s = await newRun().create({ projectId: p.id, reserveType: types.reserveType, actionType: types.actionTypes[0]!, origin, lines: reserveLines(d.reserves!).lines });
    expect(s.failed).toBeNull();
    expect(s.phase).toBe('done');
    const items = await app.call('items.list', { projectId: p.id });
    const reserves = items.filter((i) => i.typeKey === 'reserve');
    expect(reserves.map((r) => [r.ref, r.title, r.state])).toEqual([
      ['RS-1', 'Former les agents', 'ouverte'],
      ['RS-2', 'Corriger le libellé', 'ouverte'],
    ]);
    const actions = items.filter((i) => i.typeKey === types.actionTypes[0]!.key && i.title.startsWith('Lever la réserve'));
    expect(actions).toHaveLength(2);
    const initial = def.workflows.find((w) => w.key === types.actionTypes[0]!.workflow)!.initial;
    expect(actions.every((a) => a.state === initial)).toBe(true);
    const links = (await app.call('links.list', { projectId: p.id })).filter((l) => l.kind === 'relates');
    expect(links.map((l) => [l.fromId, l.toId]).sort()).toEqual(s.rows.map((r) => [r.action!.id, r.reserve!.id]).sort());
    expect(followedFrom(def, d, items).map((f) => [f.item.ref, f.status])).toEqual([
      ['RS-1', 'open'],
      ['RS-2', 'open'],
    ]);
  }, 60_000);

  it('projet en version précédente : non éligible, migré sans bloquant ni perte, puis le geste marche ; un autre resté en arrière ne change pas', async () => {
    current = app;
    resetExpectedAccount();
    const ancien = await app.call('projects.create', { name: 'Projet ancien', methodKey: key, methodVersion: vAvant });
    const reste = await app.call('projects.create', { name: 'Projet resté', methodKey: key, methodVersion: vAvant });
    const avantDef = (await app.call('methods.get', { key, version: vAvant })).definition;
    expect(followTypes(avantDef)).toEqual({ ok: false, reason: NO_RESERVE_TYPE });
    const action = followTypes((await app.call('methods.get', { key, version: vNouv })).definition);
    if (!action.ok) throw new Error(action.reason);
    await app.call('items.create', { projectId: ancien.id, typeKey: action.actionTypes[0]!.key, title: 'Action d’avant' });
    const garde = await app.call('items.create', { projectId: reste.id, typeKey: action.actionTypes[0]!.key, title: 'Action restée' });
    const avant = (await app.call('items.list', { projectId: ancien.id })).map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields }));

    const plan = await app.call('projects.migrationPlan', { id: ancien.id, toVersion: vNouv });
    expect(plan.blocking).toEqual([]);
    expect(plan.dataLoss).toEqual([]);
    expect(plan.stateMappings).toEqual([]);
    expect(plan.types.find((t) => t.typeKey === 'reserve')).toMatchObject({ change: 'added', itemCount: 0 });
    expect(plan.types.filter((t) => t.change === 'removed')).toEqual([]);
    const fresh = (await app.call('projects.get', { id: ancien.id })).project;
    const { project } = await app.call('projects.migrate', { id: ancien.id, rev: fresh.rev, toVersion: vNouv });
    expect(project.methodVersion).toBe(vNouv);
    expect((await app.call('items.list', { projectId: ancien.id })).map((i) => ({ id: i.id, ref: i.ref, title: i.title, state: i.state, fields: i.fields }))).toEqual(avant);

    const def = (await app.call('methods.get', { key, version: vNouv })).definition;
    const types = followTypes(def);
    if (!types.ok) throw new Error(types.reason);
    const { d } = await decideWithReserves(app, ancien.id, def, 'Vérifier les droits');
    const s = await newRun().create({ projectId: ancien.id, reserveType: types.reserveType, actionType: types.actionTypes[0]!, origin: decisionOrigin(d, decisionPlace(def, d)), lines: ['Vérifier les droits'] });
    expect(s.phase).toBe('done');
    expect(followedFrom(def, d, await app.call('items.list', { projectId: ancien.id })).map((f) => f.item.title)).toEqual(['Vérifier les droits']);

    // Le projet resté en arrière : même version, mêmes éléments, aucune réserve.
    const r = (await app.call('projects.get', { id: reste.id })).project;
    expect(r.methodVersion).toBe(vAvant);
    const restes = await app.call('items.list', { projectId: reste.id });
    expect(restes.map((i) => [i.id, i.rev, i.title])).toEqual([[garde.id, garde.rev, 'Action restée']]);
  }, 120_000);

  if (!bibliotheque) {
    it('espace existant (sans la 1.4.0) : à la réouverture, la 1.4.0 s’ajoute, la 1.3.0 reste intacte, le projet existant ne change pas', async () => {
      const e2 = testEnv();
      try {
        // Espace créé par une installation d'avant cette tranche : le catalogue des méthodes fournies n'a pas encore la 1.4.0
        // (retirée du catalogue le temps de la création, puis remise ; une version publiée ne se supprime pas de la base).
        const catalogue = BUILTIN_METHODS as MethodDefinition[];
        // Audit FUN-01 (D-312) : les versions plus récentes que la 1.4.0 (1.5.0) sont retirées de même, puis remises.
        const plusRecentes = (d: MethodDefinition) => d.key === key && d.version.localeCompare(vNouv, undefined, { numeric: true }) >= 0;
        const retirees = catalogue.map((d, i) => [d, i] as const).filter(([d]) => plusRecentes(d));
        for (const [, i] of [...retirees].reverse()) catalogue.splice(i, 1);
        let a = e2.makeApp();
        try {
          await a.call('workspace.create', { directory: join(e2.workspacesDir, 'ws'), name: 'Espace d’avant' });
        } finally {
          for (const [d, i] of retirees) catalogue.splice(i, 0, d);
        }
        const liste = async () => (await a.call('methods.list')).map((m) => `${m.key}@${m.version}`);
        expect(await liste()).not.toContain(`${key}@${vNouv}`);
        const before = await a.call('methods.get', { key, version: vAvant });
        const p = await a.call('projects.create', { name: 'Projet d’avant', methodKey: key });
        expect(p.methodVersion).toBe(vAvant);
        const items = await a.call('items.list', { projectId: p.id });
        a.dispose();
        a = e2.makeApp();
        await a.reopenLast();
        expect(await liste()).toContain(`${key}@${vNouv}`);
        expect((await a.call('methods.get', { key, version: vAvant })).checksum).toBe(before.checksum);
        const after = (await a.call('projects.get', { id: p.id })).project;
        expect([after.methodVersion, after.rev]).toEqual([vAvant, p.rev]);
        expect(await a.call('items.list', { projectId: p.id })).toEqual(items);
        a.dispose();
      } finally {
        e2.cleanup();
      }
    }, 120_000);
  }
});

/* ------------------------------------------------------------------------------------------------ Relance 1 : D-295 */

describe('D-295 : une réserve ouverte ne change ni le tableau de bord ni le portefeuille ; « Bloquante », elle reste un blocage', () => {
  let env: TestEnv;
  let app: BackendApp;
  beforeAll(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  }, 120_000);
  afterAll(() => env?.cleanup());

  it('même pourcentage avant et après la réserve, au tableau de bord et au portefeuille', async () => {
    const TODAY = '2026-12-08';
    const p = await app.call('projects.create', { name: 'Avancement fictif', methodKey: 'builtin.phases', methodVersion: '1.4.0' });
    expect(p.methodVersion).toBe('1.4.0');
    const def = (await app.call('methods.get', { key: 'builtin.phases', version: '1.4.0' })).definition;
    const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action faite' });
    await app.call('items.transition', { id: a1.id, rev: a1.rev, to: 'terminee' });
    await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Action ouverte' });
    const read = async () => {
      const items = await app.call('items.list', { projectId: p.id });
      const c = computeCockpit(def, items, TODAY);
      const row = (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === p.id)!;
      return { cockpit: c, progress: row.progress, blocked: row.blocked };
    };
    const avant = await read();
    expect(avant.progress).toMatchObject({ applicable: true, value: { done: 1, counted: 2, ratio: 0.5 } });

    const r = await app.call('items.create', { projectId: p.id, typeKey: 'reserve', title: 'Former les agents' });
    const ouverte = await read();
    expect(ouverte.cockpit.progress).toEqual(avant.cockpit.progress);
    expect(ouverte.progress).toEqual(avant.progress);

    await app.call('items.transition', { id: r.id, rev: r.rev, to: 'bloquante' });
    const bloquante = await read();
    expect(bloquante.cockpit.progress).toEqual(avant.cockpit.progress);
    expect(bloquante.progress).toEqual(avant.progress);
    expect(bloquante.cockpit.blocked.map((e) => e.title)).toEqual(['Former les agents']);
    expect(bloquante.blocked).toMatchObject({ applicable: true, value: [{ title: 'Former les agents' }] });
  }, 60_000);
});
