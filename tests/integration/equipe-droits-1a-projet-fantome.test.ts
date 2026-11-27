/**
 * EQUIPE-DROITS, étape 1a, fuite n° 11 (UC-08 ; COORD D3, limite L2 ; règle des fuites de D-267) contre le vrai noyau : une
 * écriture de service (connecteur, import, assistant) sur un projet **inexistant** rend le même refus, mot pour mot et de même
 * code, que sur un projet que le compte de l'opération ne lit pas — sur les trois chemins de service du noyau (`items.create`,
 * `links.create`, `proposals.create`). Avant : « Projet introuvable. » (`ProjectService.get`, appelé avant la décision de
 * service). Un compte qui liste tous les projets, le mode individuel et un appel hors opération de service gardent
 * « Projet introuvable. ». Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { PosError } from '../../src/core/contracts/errors';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const WS = { kind: 'workspace' } as const;
const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const MASKED = '(projet non visible)';
type Kind = 'import' | 'connector' | 'assistant';

async function team() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await a.call('projects.create', { name: 'Bêta secret', methodKey: 'builtin.simple' });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: typeof WS | { kind: 'project'; projectId: string }) => {
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    return acc;
  };
  return { a, alpha, beta, admin, member, s: a.requireSession() };
}

const thrown = (fn: () => unknown): { code: string; message: string } => {
  try {
    fn();
  } catch (e) {
    return { code: (e as PosError).code, message: (e as PosError).message };
  }
  throw new Error('un refus était attendu');
};
const op = (acc: { id: string; name: string }, kind: Kind) => ({ kind, operationId: newId(), accountId: acc.id, accountName: acc.name });

const LABELS: Record<Kind, string> = { import: 'l’import', connector: 'la synchronisation d’un connecteur', assistant: 'une demande à l’assistant' };

describe('EQUIPE-DROITS 1a, n° 11 — projet fantôme sur le chemin des écritures de service', () => {
  it('`items.create`, `proposals.create`, `links.create` : projet inexistant et projet non lu, même code et même message ; rien n’est écrit', async () => {
    const w = await team();
    // Léa lit tout Alpha et rien de Bêta.
    const lea = await w.member('Léa', [READS], { kind: 'project', projectId: w.alpha.id });
    const ghost = newId();
    const events = () => w.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const n = events();
    const refusal = (label: string, method: string, kind: Kind) => ({
      code: 'FORBIDDEN',
      message: `Écriture refusée pendant ${LABELS[kind]} : le compte « Léa » n’a pas la permission « ${label} » (${method}) sur le projet « ${MASKED} » — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.`,
    });

    const item = (projectId: string) => thrown(() => w.s.runServiceOperation(op(lea, 'import'), () => w.s.items.create({ projectId, typeKey: 'action', title: 'Refusé' })));
    expect(item(w.beta.id)).toEqual(refusal('Créer un objet', 'items.create', 'import'));
    expect(item(ghost)).toEqual(item(w.beta.id));

    const proposal = (projectId: string) =>
      thrown(() => w.s.runServiceOperation(op(lea, 'assistant'), () => w.s.proposals.create({ projectId, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'Refusée' } })));
    expect(proposal(w.beta.id).code).toBe('FORBIDDEN');
    expect(proposal(w.beta.id).message).toContain(`sur le projet « ${MASKED} »`);
    expect(proposal(ghost)).toEqual(proposal(w.beta.id));

    // Lien : le refus du projet fantôme est celui de la décision de service sur une cible « projet » de Bêta (non lu).
    const link = (projectId: string) =>
      thrown(() => w.s.runServiceOperation(op(lea, 'connector'), () => w.s.links.create({ projectId, fromId: newId(), toId: newId(), kind: 'relates_to' })));
    const dry = w.s.checkServiceWrite({ operation: op(lea, 'connector'), action: 'link', method: 'links.create', target: { projectId: w.beta.id } });
    expect(dry.allowed).toBe(false);
    expect(link(ghost)).toEqual({ code: 'FORBIDDEN', message: (dry as { message: string }).message });
    expect(link(ghost).message).toContain(`sur le projet « ${MASKED} »`);
    expect(link(ghost).message).not.toMatch(/introuvable/);

    expect(events()).toBe(n);
  }, 60_000);

  it('témoins : compte qui liste tous les projets, appel hors opération de service, mode individuel — « Projet introuvable. » gardé', async () => {
    const w = await team();
    const ghost = newId();
    // L'administrateur liste tous les projets.
    expect(thrown(() => w.s.runServiceOperation(op(w.admin, 'import'), () => w.s.items.create({ projectId: ghost, typeKey: 'action', title: 'X' })))).toEqual({ code: 'NOT_FOUND', message: 'Projet introuvable.' });
    // Lecteur de tout l'espace, sans aucune écriture : il liste tous les projets, donc « introuvable », pas un refus.
    const tout = await w.member('Tout', [READS], WS);
    const writes: (() => unknown)[] = [
      () => w.s.items.create({ projectId: ghost, typeKey: 'action', title: 'X' }),
      () => w.s.proposals.create({ projectId: ghost, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'X' } }),
      () => w.s.links.create({ projectId: ghost, fromId: newId(), toId: newId(), kind: 'relates_to' }),
    ];
    for (const fn of writes) {
      expect(thrown(() => w.s.runServiceOperation(op(tout, 'import'), fn))).toEqual({ code: 'NOT_FOUND', message: 'Projet introuvable.' });
    }
    // Hors opération de service (le dispatcher a déjà décidé) : le noyau garde son message.
    expect(thrown(() => w.s.items.create({ projectId: ghost, typeKey: 'action', title: 'X' }))).toEqual({ code: 'NOT_FOUND', message: 'Projet introuvable.' });
    // Projet lu sans le droit d'écrire : message actuel, nom réel (rien ne change).
    const paul = await w.member('Paul', [READS], { kind: 'project', projectId: w.alpha.id });
    expect(thrown(() => w.s.runServiceOperation(op(paul, 'import'), () => w.s.items.create({ projectId: w.alpha.id, typeKey: 'action', title: 'X' }))).message).toContain('sur le projet « Alpha »');
  }, 60_000);

  it('mode individuel : une écriture de service sur un projet inexistant reste « Projet introuvable. »', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Seul' });
    const s = a.requireSession();
    const me = { id: s.actor.id, name: s.actor.name };
    expect(thrown(() => s.runServiceOperation(op(me, 'import'), () => s.items.create({ projectId: newId(), typeKey: 'action', title: 'X' })))).toEqual({ code: 'NOT_FOUND', message: 'Projet introuvable.' });
  }, 60_000);
});
