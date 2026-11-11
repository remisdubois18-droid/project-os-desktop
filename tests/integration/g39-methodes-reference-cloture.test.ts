// Intégration g39 (revue des méthodes de référence) : les 8 méthodes neuves mènent un vrai projet jusqu’à la clôture ; 1.0.0 → 2.0.0 sans impasse ; export/import à empreinte égale.
/**
 * Revue adverse G39 — les 8 méthodes neuves menées jusqu’à la clôture par l’API, migration 1.0.0 → 2.0.0, export/import.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NEW: [string, string][] = [
  ['pret.etapes', '2.0.0'], ['pret.cinq_temps', '2.0.0'], ['pret.iterations_courtes', '2.0.0'], ['pret.flux', '2.0.0'],
  ['pret.cycle_v', '2.0.0'], ['pret.services', '2.0.0'], ['pret.agilepm', '1.0.0'], ['pret.safe', '1.0.0'],
];
const lib = (key: string, version: string): J => METHOD_LIBRARY.find((e) => e.definition.key === key && e.definition.version === version)!.definition as J;

let env: TestEnv | undefined;
afterEach(() => { env?.cleanup(); env = undefined; });
async function workspace(name = 'ws', settings = 'reglages'): Promise<BackendApp> {
  env ??= testEnv();
  const app = env.makeApp({ settingsDir: join(env.root, settings) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, name), name });
  return app;
}

let CUR: J = {};
function condValue(key: string): unknown {
  let found: unknown;
  const walk = (o: any): void => { if (found !== undefined || !o || typeof o !== 'object') return; if (o.field === key && o.op === 'eq' && 'value' in o) { found = o.value; return; } if (o.field === key && o.op === 'in' && Array.isArray(o.values)) { found = o.values[0]; return; } for (const v of Object.values(o)) walk(v); };
  walk(CUR.phases); walk(CUR.objectTypes); walk(CUR.workflows);
  return found;
}
function sample(f: J, titleCounter = 0): unknown {
  switch (f.type) {
    case 'text': return 'x' + titleCounter;
    case 'longtext': return 'Texte d’essai';
    case 'number': { const lo = f.min ?? 1; const hi = f.max ?? lo + 5; return Math.min(Math.max(lo, 1), hi); }
    case 'boolean': return true;
    case 'date': return '2026-03-01';
    case 'enum': { const c = condValue(f.key); return f.options.some((o: J) => o.key === c) ? c : (f.defaultValue ?? f.options[0].key); }
    case 'multienum': return [f.options[0].key];
    case 'person': return 'Alex';
    case 'url': return 'https://example.org';
    default: return undefined;
  }
}
const LAST: Record<string, string> = {};
const fieldsOf = (fs: J[]): J => {
  const o: J = {};
  for (const f of fs) { if (f.type === 'reference') { if (LAST[f.refType]) o[f.key] = LAST[f.refType]; continue; } if (f.formula) continue; const v = sample(f); if (v !== undefined) o[f.key] = v; }
  return o;
};

/** Chemin le plus court de l’état initial vers un état de catégorie `done`. */
function pathToDone(def: J, typeKey: string): string[] | null {
  const t = def.objectTypes.find((x: J) => x.key === typeKey);
  const wf = def.workflows.find((w: J) => w.key === t?.workflow);
  if (!wf) return null;
  const cat = (s: string) => wf.states.find((x: J) => x.key === s)?.category;
  const q: [string, string[]][] = [[wf.initial, []]];
  const seen = new Set([wf.initial]);
  while (q.length) {
    const [s, p] = q.shift()!;
    if (cat(s) === 'done') return p;
    if (!wf.transitions || wf.transitions.length === 0) { const d = wf.states.find((x: J) => x.category === 'done'); return d ? [d.key] : null; }
    for (const tr of wf.transitions) {
      if (tr.typeKeys && !tr.typeKeys.includes(typeKey)) continue;
      const from = tr.from === '*' || tr.from.includes(s);
      if (from && !seen.has(tr.to)) { seen.add(tr.to); q.push([tr.to, [...p, tr.to]]); }
    }
  }
  return null;
}

async function mkItem(app: BackendApp, def: J, projectId: string, typeKey: string, problems: string[], methodElement?: string, extra: J = {}): Promise<J | null> {
  const t = def.objectTypes.find((x: J) => x.key === typeKey);
  if (!t) { problems.push(`type ${typeKey} absent`); return null; }
  let item: J;
  try {
    item = await app.call('items.create', { projectId, typeKey, title: 'Essai ' + typeKey, fields: { ...fieldsOf(t.fields), ...extra }, ...(methodElement ? { methodElement } : {}) } as never) as J;
  } catch (e: any) { problems.push(`items.create ${typeKey}: ${e.code} ${e.message} ${JSON.stringify(e.details ?? "").slice(0,400)}`); return null; }
  LAST[typeKey] = item.id;
  const path = pathToDone(def, typeKey);
  if (!path) { problems.push(`type ${typeKey}: aucun chemin vers « fait »`); return item; }
  for (const to of path) {
    try { item = await app.call('items.transition', { id: item.id, rev: item.rev, to, comment: 'essai' } as never) as J; }
    catch (e: any) { problems.push(`transition ${typeKey}→${to}: ${e.code} ${e.message}`); return item; }
  }
  return item;
}

async function projectFields(def: J): Promise<J> { return fieldsOf(def.projectFields); }

async function run(app: BackendApp, def: J, projectId: string, problems: string[]): Promise<void> {
  for (const k of Object.keys(LAST)) delete LAST[k];
  const created = new Set<string>();
  for (let guard = 0; guard < 25; guard++) {
    const ov = (await app.call('phases.overview', { projectId })) as J;
    if (!ov.current) break;
    const phase = def.phases.find((p: J) => p.key === ov.current);
    const types = new Set<string>(phase.deliverableTypes ?? []);
    for (const c of [...(phase.exit?.checks ?? []), ...((phase.points ?? []).flatMap((p: J) => p.checks ?? []))]) for (const k of c.typeKeys ?? []) types.add(k);
    for (const d of def.deliverables ?? []) if (d.phase === ov.current) types.add(d.typeKey);
    for (const k of types) {
      const n = Math.max(1, ...[...(phase.exit?.checks ?? []), ...((phase.points ?? []).flatMap((p: J) => p.checks ?? []))].filter((c: J) => c.typeKeys?.includes(k) && c.min).map((c: J) => c.min));
      const vals: J[] = [];
      for (const c of [...(phase.exit?.checks ?? []), ...((phase.points ?? []).flatMap((p: J) => p.checks ?? []))]) if (c.typeKeys?.includes(k)) { const w = (o: any): void => { if (!o || typeof o !== 'object') return; if (o.op === 'eq' && o.field !== 'category' && 'value' in o) vals.push({ [o.field]: o.value }); for (const v of Object.values(o)) w(v); }; w(c.condition); }
      for (let i = 0; i < n; i++) { const tag = `${ov.current}/${k}/${i}`; if (created.has(tag)) continue; created.add(tag); await mkItem(app, def, projectId, k, problems); }
      for (const v of vals) { const tag = `${ov.current}/${k}/${JSON.stringify(v)}`; if (created.has(tag)) continue; created.add(tag); await mkItem(app, def, projectId, k, problems, undefined, v); }
    }
    for (const d of def.deliverables ?? []) if (d.phase === ov.current) { const tag = 'd:' + d.id; if (!created.has(tag)) { created.add(tag); await mkItem(app, def, projectId, d.typeKey, problems, d.id); } }
    const mt = def.objectTypes.filter((t: J) => t.traits.includes('meeting')).map((t: J) => t.key);
    if (mt.length === 0 && (def.expectedMeetings ?? []).length) problems.push('réunions attendues mais aucun type « réunion »');
    for (const m of def.expectedMeetings ?? []) if (m.phase === ov.current && mt[0]) { const tag = 'm:' + m.id; if (!created.has(tag)) { created.add(tag); await mkItem(app, def, projectId, mt[0], problems, m.id); } }
    const rev = async () => ((await app.call('projects.get', { id: projectId })) as J).project.rev;
    const ov2 = (await app.call('phases.overview', { projectId })) as J;
    for (const p of ov2.points ?? []) {
      if (p.state === 'decided' || p.state === 'approved') continue;
      try { await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: ov.current, pointKey: p.key, kind: 'approved' }); }
      catch (e: any) { problems.push(`[${ov.current}] point ${p.key} approved: ${e.code} ${e.message} | checks KO: ${p.checks.filter((c: J) => !c.ok).map((c: J) => c.message + ' ' + c.detail).join(' ; ')}`);
        try { await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: ov.current, pointKey: p.key, kind: 'derogation', comment: 'exception justifiée essai' }); } catch (e2: any) { problems.push(`   ni exception: ${e2.code} ${e2.message}`); } }
    }
    try { await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: ov.current, kind: 'approved' }); }
    catch (e: any) {
      const o = (await app.call('phases.overview', { projectId })) as J;
      problems.push(`[${ov.current}] sortie approved: ${e.code} ${e.message} | KO: ${o.checks.filter((c: J) => !c.ok).map((c: J) => c.message + ' ' + c.detail).join(' ; ')} | pointsManquants: ${JSON.stringify(o.missingPoints)}`);
      try { await app.call('phases.decide', { projectId, rev: await rev(), phaseKey: ov.current, kind: 'derogation', comment: 'exception justifiée essai' }); } catch (e2: any) { problems.push(`   ni exception: ${e2.code} ${e2.message}`); return; }
    }
  }
  for (const d of def.deliverables ?? []) if (d.phase == null) await mkItem(app, def, projectId, d.typeKey, problems, d.id);
  const mt0 = def.objectTypes.find((t: J) => t.traits.includes('meeting'))?.key;
  for (const m of def.expectedMeetings ?? []) if (m.phase == null && mt0) await mkItem(app, def, projectId, mt0, problems, m.id);
  const cl = (await app.call('projects.closureOverview', { id: projectId })) as J;
  const rev = ((await app.call('projects.get', { id: projectId })) as J).project.rev;
  try { await app.call('projects.close', { id: projectId, rev, kind: 'approved', comment: 'Bilan d’essai' }); }
  catch (e: any) {
    problems.push(`clôture approved: ${e.code} ${e.message} | KO: ${cl.checks.filter((c: J) => !c.ok).map((c: J) => c.message + ' ' + c.detail).join(' ; ')}`);
    try { await app.call('projects.close', { id: projectId, rev, kind: 'derogation', comment: 'exception justifiée essai' }); } catch (e2: any) { problems.push(`   ni exception: ${e2.code} ${e2.message}`); }
  }
  const fin = ((await app.call('projects.get', { id: projectId })) as J).project;
  if (fin.status !== 'closed') problems.push(`statut final ${fin.status}`);
}

describe.each(NEW)('REVUE G39 : %s@%s menée jusqu’à la clôture', (key, version) => {
  it('projet réel jusqu’à la clôture, sans blocage à tort', async () => {
    const def = lib(key, version); CUR = def;
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: def as MethodDefinition });
    const p = (await app.call('projects.create', { name: 'Essai revue', methodKey: key, methodVersion: version, fields: await projectFields(def) })) as J;
    const problems: string[] = [];
    await run(app, def, p.id, problems);
    console.log(`PROBLEMES ${key}@${version}:\n` + (problems.join('\n') || '(aucun)'));
    expect(problems).toEqual([]);
  }, 180_000);
});

describe.each(NEW.filter(([, v]) => v === '2.0.0'))('REVUE G39 : migration %s 1.0.0 → 2.0.0', (key) => {
  it('un projet 1.0.0 avancé passe en 2.0.0 sans impasse puis va à la clôture', async () => {
    const v1 = lib(key, '1.0.0'); const v2 = lib(key, '2.0.0'); CUR = v1;
    const app = await workspace();
    await app.call('methods.importDefinition', { definition: v1 as MethodDefinition });
    const p = (await app.call('projects.create', { name: 'Migrer', methodKey: key, methodVersion: '1.0.0', fields: await projectFields(v1) })) as J;
    const problems: string[] = [];
    // un élément de chaque type, laissé dans l’état initial, plus un fait
    for (const t of v1.objectTypes) { try { await mkItem(app, v1, p.id, t.key, problems); } catch (e: any) { problems.push(`v1 items.create ${t.key}: ${e.message}`); } }
    // avancer la 1re étape en 1.0.0
    const ov = (await app.call('phases.overview', { projectId: p.id })) as J;
    try { await app.call('phases.decide', { projectId: p.id, rev: ((await app.call('projects.get', { id: p.id })) as J).project.rev, phaseKey: ov.current, kind: 'approved' }); } catch { try { await app.call('phases.decide', { projectId: p.id, rev: ((await app.call('projects.get', { id: p.id })) as J).project.rev, phaseKey: ov.current, kind: 'derogation', comment: 'exception justifiée essai' }); } catch (e: any) { problems.push(`v1 décision: ${e.message}`); } }
    await app.call('methods.importDefinition', { definition: v2 as MethodDefinition });
    const plan = (await app.call('projects.migrationPlan', { id: p.id, toVersion: '2.0.0' })) as J;
    console.log(`PLAN ${key}: types=${JSON.stringify(plan.types.filter((t: J) => t.change !== 'kept'))} champs=${JSON.stringify(plan.fields.map((f: J) => f.fieldKey + ':' + f.change))} etats=${JSON.stringify(plan.stateMappings.map((s: J) => [s.typeKey, s.fromState, s.suggested]))} violations=${plan.ruleViolations.length} perte=${plan.dataLoss.length} blocking=${JSON.stringify(plan.blocking ?? plan.blockers ?? null)} keys=${Object.keys(plan).join(',')}`);
    const stateMappings: J = {};
    for (const s of plan.stateMappings) (stateMappings[s.typeKey] ??= {})[s.fromState] = s.suggested || s.candidates[0]?.key;
    const rev = ((await app.call('projects.get', { id: p.id })) as J).project.rev;
    const resolutions: J = {};
    console.log('LEFTBEHIND ' + key + ' ' + JSON.stringify(plan.leftBehind));
    for (const lb of plan.leftBehind ?? []) resolutions[lb.key] = 'not_applicable';
    let migrated: J | null = null;
    try { migrated = (await app.call('projects.migrate', { id: p.id, rev, toVersion: '2.0.0', stateMappings, acceptDataLoss: true, resolutions } as never)) as J; }
    catch (e: any) {
      problems.push(`migrate: ${e.code} ${e.message} ${JSON.stringify(e.details ?? '').slice(0, 600)}`);
      const res: J = {};
      try { const pl2 = (await app.call('projects.migrationPlan', { id: p.id, toVersion: '2.0.0' })) as J; for (const k of Object.keys(pl2.leftBehind ?? {})) res[k] = 'not_applicable'; } catch { /* */ }
    }
    CUR = v2;
    if (migrated) {
      expect(migrated.project.methodVersion).toBe('2.0.0');
      await run(app, v2, p.id, problems);
    }
    console.log(`PROBLEMES migration ${key}:\n` + (problems.join('\n') || '(aucun)'));
    expect(problems).toEqual([]);
  }, 180_000);
});

describe.each(NEW)('REVUE G39 : export/import %s@%s', (key, version) => {
  it('même empreinte après export puis import dans un espace vide', async () => {
    const def = lib(key, version);
    const a = await workspace('a', 'ra');
    const added = await a.call('methods.importDefinition', { definition: def as MethodDefinition });
    expect(added.warnings).toBeUndefined();
    const file = join(env!.root, 'x.json');
    await a.call('studio.exportPack', { key, version, path: file });
    const b = await workspace('b', 'rb');
    const pv = await b.call('studio.readPack', { path: file });
    expect(pv.issues).toEqual([]);
    const imp = await b.call('studio.importPack', { path: file, checksum: pv.checksum, targetKey: key });
    expect(imp.record.checksum).toBe(checksumOf(def as MethodDefinition));
  }, 60_000);
});

describe.each(NEW)('REVUE G39 : criticité extrêmes %s@%s', (key, version) => {
  it('menée à la clôture avec chaque niveau de criticité', async () => {
    const def = lib(key, version); CUR = def;
    const field = def.projectCriticality?.field;
    if (!field) { console.log('PAS DE CRITICITE ' + key); return; }
    const opts: string[] = def.projectFields.find((f: J) => f.key === field).options.map((o: J) => o.key);
    for (const lvl of [opts[0], opts[opts.length - 1]]) {
      env?.cleanup(); env = undefined;
      const app = await workspace();
      await app.call('methods.importDefinition', { definition: def as MethodDefinition });
      const p = (await app.call('projects.create', { name: 'Crit ' + lvl, methodKey: key, methodVersion: version, fields: { ...(await projectFields(def)), [field]: lvl } })) as J;
      const problems: string[] = [];
      await run(app, def, p.id, problems);
      console.log(`CRIT ${key} ${lvl}: ` + (problems.join('\n') || '(aucun)'));
      expect(problems).toEqual([]);
    }
  }, 180_000);
});
