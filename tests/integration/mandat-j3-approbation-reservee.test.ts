/**
 * Mandat D-288, tranche J3 (EXT-A-1, EXT-A-2, EXT-A-6 à EXT-A-9, S04-d ; D-289 Q3 et Q4) : approbation réservée au rôle décideur,
 * en mode individuel (D-313) : poste seul, la personne du poste décide, avec la trace ; une seule garde (`assertReservedDecider`,
 * `phases.ts`) pour la sortie, le point et la clôture (balayage des points d'entrée).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

type Json = Record<string, any>;
let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const RESERVED = { approval: 'reserved' as const, deciderRole: 'sponsor', delegateRoles: ['suppleant'] };

/** Première étape : sortie réservée (prérequis non remplis, exception permise) et point « Go MEP » réservé ; clôture réservée. */
function methode(opts: { reserved?: boolean } = {}): MethodDefinition {
  const reserved = opts.reserved ?? true;
  const d = structuredClone(phasesMethod) as MethodDefinition & { formatVersion?: number };
  const r = reserved ? RESERVED : { deciderRole: 'sponsor' };
  return {
    ...d,
    key: reserved ? 'user.go_mep' : 'user.go_mep_indicatif',
    version: '1.0.0',
    name: 'Go MEP strict',
    formatVersion: 2,
    projectRoles: [
      { key: 'sponsor', label: 'Sponsor' },
      { key: 'suppleant', label: 'Suppléant' },
      { key: 'chef', label: 'Chef de projet' },
    ],
    phases: d.phases.map((p, i) => (i === 0 ? { ...p, exit: { ...p.exit!, ...r }, points: [{ id: 'pt_go', label: 'Go MEP', level: 'info', checks: [], ...r }] } : p)),
  } as MethodDefinition;
}
/** Sans étape : seule la clôture, réservée. */
function methodeCloture(): MethodDefinition {
  return { ...methode(), key: 'user.cloture_reservee', phases: [], closure: { checks: [], ...RESERVED } };
}

async function projet(def: MethodDefinition) {
  await app.call('methods.importDefinition', { definition: def });
  return app.call('projects.create', { name: 'Mise en production', methodKey: def.key, methodVersion: def.version });
}

const rev = async (id: string) => (await app.call('projects.get', { id })).project.rev;
const phaseKey = phasesMethod.phases[0]!.key;
const decisionRows = (projectId: string) => app.requireSession().db.all<Json>('SELECT * FROM milestone_decisions WHERE project_id = ?', projectId);
const eventCount = (projectId: string) => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', projectId)!.n;
const lastData = async (projectId: string, action: string) => (await app.call('history.list', { projectId })).find((e) => e.action === action)!.data as Json & { summary: string };
async function refus(p: Promise<unknown>): Promise<{ code: string; message: string }> {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('appel accepté');
}
/**
 * Un refus n'écrit rien : aucune décision, aucun événement, révision inchangée. `rights` : refus des droits de l'espace (service
 * d'accès, avant le noyau), qui inscrit déjà son propre événement d'audit « refusé » (règle d'EQUIPE-DROITS, inchangée) : on compte
 * alors les seules lignes de décision du jalon.
 */
async function sansEcriture(projectId: string, attempt: () => Promise<unknown>, code = 'FORBIDDEN', rights = false): Promise<string> {
  const events = () => (rights ? app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE project_id = ? AND action IN ('milestone_decided', 'closed', 'milestone_proof')`, projectId)!.n : eventCount(projectId));
  const before = { rows: decisionRows(projectId).length, events: events(), rev: await rev(projectId) };
  const err = await refus(attempt());
  expect(err.code).toBe(code);
  expect({ rows: decisionRows(projectId).length, events: events(), rev: await rev(projectId) }).toEqual(before);
  return err.message;
}

describe('EXT-A-8 : personne nommée au rôle, ou attribution sans compte', () => {
  it('poste seul : la personne du poste décide, avec la trace « station » (et « aucun décideur attribué » si personne n’est nommé)', async () => {
    const project = await projet(methode());
    const id = project.id;
    const o = await app.call('phases.overview', { projectId: id });
    expect(o.approval).toMatchObject({ canDecide: true, as: 'station', reason: null, role: { key: 'sponsor', person: null } });
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, pointKey: 'pt_go', kind: 'approved' });
    let data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'station', holder: null, unassigned: true });
    expect(data.summary).toBe('Point « Go MEP » : validé — aucun décideur attribué (rôle « Sponsor »)');
    // Nommé : la personne du poste décide encore (un seul poste, pas de compte) ; l'écart se trace par le nom, comme avant.
    await app.call('phases.assignRole', { projectId: id, roleKey: 'sponsor', person: 'Marie Martin' });
    await app.call('phases.decide', { projectId: id, rev: await rev(id), phaseKey, kind: 'derogation', comment: 'Pour Marie' });
    data = await lastData(id, 'milestone_decided');
    expect(data.reservedApproval).toEqual({ roleKey: 'sponsor', label: 'Sponsor', as: 'station', holder: 'Marie Martin' });
    expect(data.expectedDecider).toMatchObject({ person: 'Marie Martin', comparedBy: 'name' });
  });
});

describe('EXT-A-9 : balayage des points d’entrée', () => {
  /** Fichiers source du produit (src/**), hors rendu. */
  function sources(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) sources(p, out);
      else if (/\.(ts|tsx)$/.test(name)) out.push(p);
    }
    return out;
  }
  it('un seul `INSERT INTO milestone_decisions` ; trois appels de `recordDecision(`, chacun précédé de la garde dans sa méthode', () => {
    const root = join(__dirname, '..', '..', 'src');
    const writers = sources(root).filter((f) => /INSERT\s+(OR\s+\w+\s+)?INTO\s+milestone_decisions|UPDATE\s+milestone_decisions\s+SET|DELETE\s+FROM\s+milestone_decisions/.test(readFileSync(f, 'utf8')));
    expect(writers.map((f) => f.slice(root.length + 1).replace(/\\/g, '/'))).toEqual(['backend/modules/core/phases.ts']);
    const text = readFileSync(join(root, 'backend', 'modules', 'core', 'phases.ts'), 'utf8');
    expect(text.match(/INSERT INTO milestone_decisions/g)).toHaveLength(1);
    const lines = text.split('\n');
    const calls = lines.map((l, i) => [l, i] as const).filter(([l]) => l.includes('this.recordDecision('));
    expect(calls).toHaveLength(3);
    const owners = new Set<string>();
    for (const [, i] of calls) {
      // Début de la méthode qui appelle : la dernière déclaration de méthode (deux espaces d'indentation) au-dessus de l'appel.
      let start = i;
      while (start > 0 && !/^ {2}(private |public )?[a-zA-Z]+\(/.test(lines[start]!)) start--;
      const body = lines.slice(start, i).join('\n');
      owners.add(/^ {2}(?:private |public )?([a-zA-Z]+)\(/.exec(lines[start]!)![1]!);
      expect(body).toContain('this.assertReservedDecider(');
      expect(body.indexOf('this.assertReservedDecider(')).toBeLessThan(body.lastIndexOf('this.validateDecision(') < 0 ? Infinity : body.lastIndexOf('this.validateDecision('));
    }
    expect([...owners].sort()).toEqual(['close', 'decide', 'decidePoint']);
  });
});
