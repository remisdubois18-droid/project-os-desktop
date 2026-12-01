/**
 * EQUIPE-DROITS, étape 2, point 1 — matrice de parité de la recette « le compte lit chaque élément du projet » (inventaire n° 14).
 *
 * Avant l'étape, la recette était écrite quatre fois côté serveur. La matrice fige la réponse de chaque copie, relevée sur la tête
 * `6cfcf8dac` (aucun code changé), pour chaque compte des essais et chaque projet, vivants puis supprimés compris :
 *   1. `readsWholeProject` (access, PIL : fiche exigée, lectures dérivées « invité » comprises) ;
 *   2. `readsAllItems` (access : permissions ordinaires seules, sans la fiche ; supprimés sur demande) ;
 *   3. `readsAllLiveItems` (access : la copie 2 sur les vivants) ;
 *   4. `readsEachItem` (points d'avancement : décisions à blanc `items.get`, élément par élément).
 * Les attentes (`ATTENDU`) sont des littéraux : elles ne changent pas dans les commits suivants. Seules les sondes (`sondes`)
 * suivent le code : après le point 2, les copies 2 et 3 sont l'aide unique appelée avec les options de leurs neuf appels.
 * Règle de l'étape : aucune réponse ne passe de « non » à « oui ».
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessAccount, AccessPermission } from '../../src/core/contracts/api/access';
import type { Condition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readType = (typeKey: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey } });
const ME: Condition = { op: 'eq', field: 'responsable', value: '@moi' };
const TYPES = ['action', 'decision', 'reunion'];

type Scope = { kind: 'workspace' } | { kind: 'project'; projectId: string };
type Answer = 'oui' | 'non' | 'erreur';
/** Réponses d'une copie : `[Travaux vivants, Travaux supprimés compris, Alpha vivants, Alpha supprimés compris, Vide vivants, Abîmé vivants]`. */
const COPIES = ['1 readsWholeProject', '2 readsAllItems', '3 readsAllLiveItems', '4 readsEachItem'] as const;
type Copy = (typeof COPIES)[number];

/**
 * Réponses relevées sur la tête `6cfcf8dac`, avant tout changement. `—` : la copie 1 et la copie 3 ne connaissent que les vivants ;
 * la copie 4 décide pour le compte choisi sur le poste (ni compte nul, ni compte désactivé). `erreur` : la copie lève.
 * Écarts entre les copies (écrits au journal de la fiche) : fiche exigée par la seule copie 1 (Zoé ; Léa, Pia, Tia, Uma, Ugo sur
 * « Vide ») ; lecture dérivée « invité » comptée par les copies 1 et 4, pas par 2 et 3 (Uma) ; ligne illisible lue par la copie 1
 * (Tom ; erreur pour Tor), jamais par 2, 3 et 4 hors raccourci ; projet vide : « oui » des copies 2, 3 et 4 pour tout compte ;
 * mode individuel : « oui » des copies 1 et 4, réponse du compte nul pour 2 et 3 (jamais atteintes hors équipe par le filtre).
 */
const ATTENDU: Record<string, Record<Copy, readonly (Answer | '—')[]>> = {
  'mode individuel': {
    '1 readsWholeProject': ['oui', '—', 'oui', '—', 'oui', 'oui'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'oui', 'oui', 'oui', 'oui', 'oui'],
  },
  'aucun compte': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['—', '—', '—', '—', '—', '—'],
  },
  'Marc': {
    '1 readsWholeProject': ['oui', '—', 'oui', '—', 'oui', 'oui'],
    '2 readsAllItems': ['oui', 'oui', 'oui', 'oui', 'oui', 'non'],
    '3 readsAllLiveItems': ['oui', '—', 'oui', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'oui', 'oui', 'oui', 'oui', 'oui'],
  },
  'Léa': {
    '1 readsWholeProject': ['oui', '—', 'oui', '—', 'non', 'non'],
    '2 readsAllItems': ['oui', 'oui', 'oui', 'oui', 'oui', 'non'],
    '3 readsAllLiveItems': ['oui', '—', 'oui', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'oui', 'oui', 'oui', 'oui', 'non'],
  },
  'Wil': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'oui', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['non', 'non', 'non', 'non', 'oui', 'non'],
  },
  'Pia': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['non', 'non', 'non', 'non', 'oui', 'non'],
  },
  'Tia': {
    '1 readsWholeProject': ['oui', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['oui', 'oui', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['oui', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'oui', 'non', 'non', 'oui', 'non'],
  },
  'Zoé': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['oui', 'oui', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['oui', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'oui', 'non', 'non', 'oui', 'non'],
  },
  'Eve': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'oui', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['non', 'non', 'non', 'non', 'oui', 'non'],
  },
  'Ugo': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['non', 'non', 'non', 'non', 'oui', 'non'],
  },
  'Uma': {
    '1 readsWholeProject': ['oui', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'oui', 'non', 'non', 'oui', 'non'],
  },
  'Nadia': {
    '1 readsWholeProject': ['oui', '—', 'oui', '—', 'oui', 'oui'],
    '2 readsAllItems': ['oui', 'oui', 'oui', 'oui', 'oui', 'non'],
    '3 readsAllLiveItems': ['oui', '—', 'oui', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'oui', 'oui', 'oui', 'oui', 'oui'],
  },
  'Paul': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['—', '—', '—', '—', '—', '—'],
  },
  'Tom': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'oui'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['non', 'non', 'non', 'non', 'oui', 'non'],
  },
  'Tor': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'erreur'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['non', 'non', 'non', 'non', 'oui', 'non'],
  },
  'Rex': {
    '1 readsWholeProject': ['non', '—', 'non', '—', 'non', 'non'],
    '2 readsAllItems': ['non', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['non', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['non', 'non', 'non', 'non', 'oui', 'non'],
  },
  Liv: {
    '1 readsWholeProject': ['oui', '—', 'non', '—', 'oui', 'non'],
    '2 readsAllItems': ['oui', 'non', 'non', 'non', 'oui', 'non'],
    '3 readsAllLiveItems': ['oui', '—', 'non', '—', 'oui', 'non'],
    '4 readsEachItem': ['oui', 'non', 'non', 'non', 'oui', 'non'],
  },
};

interface World {
  app: BackendApp;
  projects: { travaux: string; alpha: string; vide: string; abime: string };
  accounts: Map<string, AccessAccount>;
  /** Réponses relevées avant d'activer l'équipe (mode individuel). */
  individual: Record<Copy, (Answer | '—')[]>;
}
let env: TestEnv;
let w: World;

async function world(): Promise<World> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const vide = await app.call('projects.create', { name: 'Vide', methodKey: 'builtin.simple' });
  const action = (projectId: string, title: string, responsable: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { responsable } });
  const dePia = await action(travaux.id, 'Action de Pia', 'Pia');
  const deBruno = await action(travaux.id, 'Action de Bruno', 'Bruno');
  const decision = await app.call('items.create', { projectId: travaux.id, typeKey: 'decision', title: 'Décision' });
  const gone = await action(travaux.id, 'Action supprimée de Bruno', 'Bruno');
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  const meeting = await app.call('meetings.schedule', { projectId: travaux.id, title: 'Copil', date: '2026-12-10' });
  await action(alpha.id, 'Action d’Alpha', 'Bruno');
  await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision d’Alpha' });
  // « Abîmé » : une action saine et une action dont la fiche est illisible (JSON corrompu en base).
  const abime = await app.call('projects.create', { name: 'Abîmé', methodKey: 'builtin.simple' });
  await action(abime.id, 'Action saine', 'Tor');
  const broken = await action(abime.id, 'Action abîmée', 'Tor');
  app.requireSession().db.run("UPDATE items SET fields = '{' WHERE id = ?", broken.id);
  const projects = { travaux: travaux.id, alpha: alpha.id, vide: vide.id, abime: abime.id };
  await app.call('report.list', { projectId: travaux.id });
  const individual = releveDe(app, projects, null, true);

  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, grants: { permissions: AccessPermission[]; scope?: Scope }[]) => {
    const acc = await app.call('access.createAccount', { name });
    for (const [i, g] of grants.entries()) {
      const role = await app.call('access.createRole', { name: `Rôle ${i + 1} de ${name}`, permissions: g.permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: g.scope ?? WS });
    }
    return acc;
  };
  const onTravaux: Scope = { kind: 'project', projectId: travaux.id };
  const all = [{ grant: READ, scope: WS }, { grant: WRITE, scope: WS }] satisfies AccessPermission[];
  await member('Léa', [{ permissions: all, scope: onTravaux }, { permissions: all, scope: { kind: 'project', projectId: alpha.id } }]);
  await member('Wil', [{ permissions: [{ grant: cap('items.list'), scope: WS }, group('projects')] }, { permissions: [readType('action')], scope: onTravaux }]);
  await member('Pia', [{ permissions: [group('projects'), { grant: cap('items.get'), scope: WS, rule: ME }], scope: onTravaux }]);
  await member('Tia', [{ permissions: [group('projects'), ...TYPES.map(readType)], scope: onTravaux }]);
  await member('Zoé', [{ permissions: TYPES.map(readType), scope: onTravaux }]);
  await member('Eve', [{ permissions: [group('projects'), { grant: READ, scope: { kind: 'object', objectId: dePia.id } }] }]);
  const ugo = await member('Ugo', [{ permissions: [group('projects')], scope: onTravaux }]);
  const uma = await member('Uma', [{ permissions: [group('projects'), readType('action'), readType('decision')], scope: onTravaux }]);
  await member('Nadia', [{ permissions: [{ grant: READ, scope: WS }] }]);
  const paul = await member('Paul', [{ permissions: [{ grant: READ, scope: WS }] }]);
  await app.call('access.updateAccount', { id: paul.id, rev: paul.rev, active: false });
  // Liv : chaque élément vivant de Travaux, un par un (portée « élément ») — pas l'action supprimée.
  const one = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });
  await member('Liv', [{ permissions: [group('projects'), ...[dePia.id, deBruno.id, decision.id, meeting.meeting.id].map(one)] }]);
  const onAbime: Scope = { kind: 'project', projectId: abime.id };
  await member('Tom', [{ permissions: [group('projects'), ...TYPES.map(readType)], scope: onAbime }]);
  await member('Tor', [{ permissions: [group('projects'), { grant: cap('items.get'), scope: WS, rule: ME }], scope: onAbime }]);
  // Rex : règle remplie par une cible sans valeurs (« responsable différent de Bruno ») ; il ne lit pas l'action de Bruno.
  await member('Rex', [{ permissions: [group('projects'), { grant: cap('items.get'), scope: WS, rule: { op: 'neq', field: 'responsable', value: 'Bruno' } }], scope: onTravaux }]);
  for (const guest of [ugo, uma]) await app.call('meetings.addParticipant', { meetingId: meeting.meeting.id, accountId: guest.id });
  await app.call('access.selectAccount', { accountId: owner.id });
  const accounts = new Map((await app.call('access.accounts')).map((a) => [a.name, a]));
  return { app, projects, accounts, individual };
}

/** Sondes des quatre copies, sur le code de la branche. `account` : compte décidé ; la copie 4 décide pour le compte choisi sur le poste. */
function sondes(app: BackendApp) {
  type Access = { readsWholeProject(a: AccessAccount | null, p: string, options?: { withDeleted?: boolean; card?: boolean; derived?: boolean; strict?: boolean }): boolean };
  const session = app.requireSession();
  const access = accessService(session) as unknown as Access;
  const reports = session.service<{ readsEachItem(p: string, withDeleted: boolean): boolean }>('reports', () => {
    throw new Error('service des points non créé');
  });
  /** Une copie qui lève (fiche illisible relue pour une règle) : « erreur », relevée comme une réponse. */
  const say = (ask: () => boolean): Answer => {
    try {
      return ask() ? 'oui' : 'non';
    } catch {
      return 'erreur';
    }
  };
  return (account: AccessAccount | null, selected: boolean, projectId: string, withDeleted: boolean): Record<Copy, Answer | '—'> => ({
    '1 readsWholeProject': withDeleted ? '—' : say(() => access.readsWholeProject(account, projectId)),
    // Point 2 : les copies 2 et 3 sont l'aide unique, avec les options de leurs neuf appels (`access/service.ts`).
    '2 readsAllItems': say(() => access.readsWholeProject(account, projectId, { card: false, derived: false, withDeleted })),
    '3 readsAllLiveItems': withDeleted ? '—' : say(() => access.readsWholeProject(account, projectId, { card: false, derived: false })),
    '4 readsEachItem': selected ? say(() => reports.readsEachItem(projectId, withDeleted)) : '—',
  });
}

function releveDe(app: BackendApp, projects: World['projects'], account: AccessAccount | null, selected: boolean): Record<Copy, (Answer | '—')[]> {
  const probe = sondes(app);
  const out = Object.fromEntries(COPIES.map((c) => [c, [] as (Answer | '—')[]])) as Record<Copy, (Answer | '—')[]>;
  const cases: [string, boolean][] = [
    [projects.travaux, false],
    [projects.travaux, true],
    [projects.alpha, false],
    [projects.alpha, true],
    [projects.vide, false],
    [projects.abime, false],
  ];
  for (const [projectId, withDeleted] of cases) {
    const r = probe(account, selected, projectId, withDeleted);
    for (const c of COPIES) out[c].push(r[c]);
  }
  return out;
}

async function releve(name: string | null): Promise<Record<Copy, (Answer | '—')[]>> {
  const account = name === null ? null : w.accounts.get(name)!;
  let selected = account !== null;
  if (account) {
    try {
      await w.app.call('access.selectAccount', { accountId: account.id });
    } catch {
      selected = false; // compte désactivé : jamais choisi sur un poste
    }
  }
  if (!selected) await w.app.call('access.selectAccount', { accountId: w.accounts.get('Marc')!.id });
  // Un appel contrôlé pose les modules du dernier contrôle (port « invité »).
  await w.app.call('access.status');
  return releveDe(w.app, w.projects, account, selected);
}

describe('étape 2, point 1 : matrice de parité « lit chaque élément » (réponses de la tête, figées)', () => {
  beforeAll(async () => {
    w = await world();
  }, 240_000);
  afterAll(() => env?.cleanup());

  it('mode individuel (relevé avant d’activer l’équipe)', () => {
    expect(w.individual).toEqual(ATTENDU['mode individuel']);
  });
  it('aucun compte (équipe active, compte nul)', async () => {
    const got = await releve(null);
    expect(got).toEqual(ATTENDU['aucun compte']);
  });
  for (const name of ['Marc', 'Léa', 'Wil', 'Pia', 'Tia', 'Zoé', 'Eve', 'Ugo', 'Uma', 'Nadia', 'Paul', 'Tom', 'Tor', 'Rex', 'Liv']) {
    it(`${name} : chaque copie, chaque projet, vivants et supprimés`, async () => {
      const got = await releve(name);
      expect(got).toEqual(ATTENDU[name]);
    }, 60_000);
  }
});
