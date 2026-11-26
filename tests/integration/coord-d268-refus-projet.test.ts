/**
 * COORD-FUITES-D268, fuite 2 (UC-08 ; règle des fuites de D-267) contre le vrai serveur : un refus, une écriture de service refusée
 * ou l'aperçu de ses propres permissions ne distinguent plus un projet qui existe sans figurer dans la liste du compte d'un
 * identifiant de projet qui n'existe pas. Un compte qui liste le projet garde le message actuel, nom réel compris. La vue d'un
 * gestionnaire (`access.effective`) et le mode individuel ne changent pas. Attendus écrits en dur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { PosError } from '../../src/core/contracts/errors';
import { newId } from '../../src/core/domain/ids';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

const METHOD = pilotageSimpleMethod();
const WS = { kind: 'workspace' } as const;
type Scope = typeof WS | { kind: 'project'; projectId: string };
const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const MASKED = '(projet non visible)';

async function team() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await a.call('methods.importDefinition', { definition: METHOD });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: METHOD.key, fields: {} });
  const beta = await a.call('projects.create', { name: 'Bêta secret', methodKey: METHOD.key, fields: {} });
  const admin = (await a.call('access.enableTeam', { confirm: true, accountName: 'Marc Petit' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: Scope = WS) => {
    await a.call('access.selectAccount', { accountId: admin.id });
    const acc = await a.call('access.createAccount', { name });
    const r = await a.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await a.call('access.assign', { accountId: acc.id, roleId: r.id, scope });
    await a.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { a, alpha, beta, admin, member, s: a.requireSession() };
}

const failure = (p: Promise<unknown>) =>
  p.then(
    () => {
      throw new Error('un refus était attendu');
    },
    (e: PosError) => ({ code: e.code, message: e.message, details: e.details }),
  );
const denials = (a: BackendApp) => a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'access_denial'")!.n;

/** Les trois appels de la fiche, sur un projet donné. */
const CALLS = (projectId: string, dir: string): [string, unknown][] => [
  ['finance.budget', { projectId }],
  ['finance.exportBudget', { projectId, format: 'pdf', targetPath: join(dir, 'budget.pdf') }],
  ['finance.setCapacity', { projectId, resource: 'Marie Durand', capacity: 5 }],
];
const LABELS: Record<string, string> = {
  'finance.budget': 'Lire le budget',
  'finance.exportBudget': 'Exporter le budget (exige aussi « Lire le budget » ; avec l’historique des dépassements, « Lire l’historique » des lignes)',
  'finance.setCapacity': 'Modifier une capacité du projet',
};

describe('COORD-FUITES-D268, fuite 2 — un refus ne dit plus si le projet existe', () => {
  it('lecture, export et écriture de cible projet : projet non listé et identifiant inexistant rendent la même erreur ; projet listé : message actuel, nom réel', async () => {
    const s = await team();
    // Léa lit tout Alpha (elle le liste) et rien de Bêta ; elle n'a aucune permission de budget.
    const lea = await s.member('Léa', [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS }, { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: WS }], { kind: 'project', projectId: s.alpha.id });
    const ghost = newId();
    const call = (m: string, p: unknown) => (s.a.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
    for (const [i, [method, params]] of CALLS(s.beta.id, env!.root).entries()) {
      const unlisted = await failure(call(method, params));
      const missing = await failure(call(method, CALLS(ghost, env!.root)[i]![1]));
      expect(missing, method).toEqual(unlisted);
      expect(unlisted, method).toEqual({
        code: 'FORBIDDEN',
        message: `Opération refusée : le compte « Léa » n’a pas la permission « ${LABELS[method]} » (${method}) sur le projet « ${MASKED} » — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.`,
        details: { capability: method, label: LABELS[method], account: { id: lea.id, name: 'Léa' }, projectId: null },
      });
      // Projet listé : message actuel, nom réel et identifiant.
      expect(await failure(call(method, CALLS(s.alpha.id, env!.root)[i]![1])), method).toEqual({
        code: 'FORBIDDEN',
        message: `Opération refusée : le compte « Léa » n’a pas la permission « ${LABELS[method]} » (${method}) sur le projet « Alpha » — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.`,
        details: { capability: method, label: LABELS[method], account: { id: lea.id, name: 'Léa' }, projectId: s.alpha.id },
      });
    }
  }, 60_000);

  it('rôle à règle sur tout l’espace, et permission limitée à un type sur le projet non visible (m1) : ni type, ni règle, ni « introuvable » ne distinguent les deux cas', async () => {
    const s = await team();
    // Rôle à règle : « Lire le budget » sur tout l'espace, sous condition (une cible de projet n'a pas d'objet).
    const regle = await s.member('Régis', [{ grant: { kind: 'capability', method: 'finance.budget' }, scope: WS, rule: { op: 'eq', field: 'title', value: 'Visible' } }]);
    const ghost = newId();
    const unlisted = await failure(s.a.call('finance.budget', { projectId: s.beta.id }));
    expect(await failure(s.a.call('finance.budget', { projectId: ghost }))).toEqual(unlisted);
    expect(unlisted).toEqual({
      code: 'FORBIDDEN',
      message: `Opération refusée : le compte « Régis » n’a pas la permission « Lire le budget » (finance.budget) sur le projet « ${MASKED} » — la règle du rôle « Rôle de Régis » porte sur un objet, et cette opération n’en vise aucun. Demandez-la à une personne qui gère les droits de l’espace.`,
      details: { capability: 'finance.budget', label: 'Lire le budget', account: { id: regle.id, name: 'Régis' }, projectId: null },
    });

    // Création limitée au type « action » de Bêta, sous règle : Tia ne liste pas Bêta (aucune lecture).
    const tia = await s.member('Tia', [{ grant: { kind: 'capability', method: 'items.create' }, scope: { kind: 'type', typeKey: 'action', projectId: s.beta.id }, rule: { op: 'eq', field: 'title', value: 'Permis' } }]);
    const expected = {
      code: 'FORBIDDEN',
      message: `Opération refusée : le compte « Tia » n’a pas la permission « Créer un objet » (items.create) sur le projet « ${MASKED} » — accordée seulement sur les objets de type « action » du projet « ${MASKED} ». Demandez-la à une personne qui gère les droits de l’espace.`,
      details: { capability: 'items.create', label: 'Créer un objet', account: { id: tia.id, name: 'Tia' }, projectId: null },
    };
    // Règle non remplie (type couvert), puis type non couvert, puis identifiant inexistant : une seule réponse.
    expect(await failure(s.a.call('items.create', { projectId: s.beta.id, typeKey: 'action', title: 'Refusé' }))).toEqual(expected);
    expect(await failure(s.a.call('items.create', { projectId: s.beta.id, typeKey: 'decision', title: 'Refusé' }))).toEqual(expected);
    expect(await failure(s.a.call('items.create', { projectId: ghost, typeKey: 'action', title: 'Refusé' }))).toEqual(expected);
    // La décision réelle n'a pas changé : la création permise par la règle passe.
    expect((await s.a.call('items.create', { projectId: s.beta.id, typeKey: 'action', title: 'Permis' })).title).toBe('Permis');
  }, 60_000);

  it('la trace du refus garde le projet réel et le vrai message (l’administrateur garde la cible)', async () => {
    const s = await team();
    await s.member('Léa', [READS], { kind: 'project', projectId: s.alpha.id });
    const refused = await failure(s.a.call('finance.setCapacity', { projectId: s.beta.id, resource: 'Marie Durand', capacity: 5 }));
    expect(refused.message).toContain(MASKED);
    const row = s.s.db.get<{ project_id: string | null; data: string }>("SELECT project_id, data FROM events WHERE entity_kind = 'access_denial' ORDER BY seq DESC LIMIT 1")!;
    expect(row.project_id).toBe(s.beta.id);
    expect((JSON.parse(row.data) as { capability: string }).capability).toBe('finance.setCapacity');
  }, 60_000);
});

describe('COORD-FUITES-D268, fuite 2 — aperçu de ses propres permissions (B1)', () => {
  it('`access.myPermissions` : projet non listé et identifiant inexistant rendent le même aperçu ; gestionnaire et mode individuel inchangés', async () => {
    const s = await team();
    const ghost = newId();
    // Mode équipe, vue du compte lui-même.
    const lea = await s.member('Léa', [READS], { kind: 'project', projectId: s.alpha.id });
    const n = denials(s.a);
    const unlisted = await s.a.call('access.myPermissions', { projectId: s.beta.id });
    const missing = await s.a.call('access.myPermissions', { projectId: ghost });
    expect(unlisted.target).toEqual({ kind: 'project', projectId: s.beta.id, projectName: MASKED });
    expect(missing.target).toEqual({ kind: 'project', projectId: ghost, projectName: MASKED });
    expect({ ...missing, target: null }).toEqual({ ...unlisted, target: null });
    expect(JSON.stringify(missing)).not.toContain('Bêta secret');
    expect(missing.capabilities.find((c) => c.method === 'finance.budget')).toMatchObject({ decision: 'partial', explanation: 'Accordée seulement pour le projet « Alpha » (rôle « Rôle de Léa »).' });
    // Projet listé : nom réel, inchangé.
    expect((await s.a.call('access.myPermissions', { projectId: s.alpha.id })).target).toEqual({ kind: 'project', projectId: s.alpha.id, projectName: 'Alpha' });
    expect(denials(s.a)).toBe(n);

    // Vue d'un gestionnaire (`access.effective` d'un autre compte) : noms réels, et « Projet introuvable. » gardé.
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    expect((await s.a.call('access.effective', { accountId: lea.id, projectId: s.beta.id })).target).toEqual({ kind: 'project', projectId: s.beta.id, projectName: 'Bêta secret' });
    expect(await failure(s.a.call('access.effective', { accountId: lea.id, projectId: ghost }))).toMatchObject({ code: 'NOT_FOUND', message: 'Projet introuvable.' });
    expect(await failure(s.a.call('access.effective', { accountId: ghost }))).toMatchObject({ code: 'NOT_FOUND', message: 'Compte introuvable.' });
  }, 60_000);

  it('mode individuel : un identifiant de projet inexistant reste « Projet introuvable. »', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    expect(await failure(a.call('access.myPermissions', { projectId: newId() }))).toMatchObject({ code: 'NOT_FOUND', message: 'Projet introuvable.' });
  }, 60_000);
});

describe('COORD-FUITES-D268, fuite 2 — écritures de service (B5)', () => {
  it('import : création dans un projet non listé et dans un projet inexistant, même refus ; type et règle ne se voient pas ; projet listé : nom réel', async () => {
    const s = await team();
    const lea = await s.member('Léa', [READS], { kind: 'project', projectId: s.alpha.id });
    const tia = await s.member('Tia', [{ grant: { kind: 'capability', method: 'items.create' }, scope: { kind: 'type', typeKey: 'action', projectId: s.beta.id }, rule: { op: 'eq', field: 'title', value: 'Permis' } }]);
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    const op = (acc: { id: string; name: string }, kind: 'import' | 'connector') => ({ kind, operationId: newId(), accountId: acc.id, accountName: acc.name });
    const subject = { title: 'Refusé', state: null, fields: {} };
    const dry = (acc: { id: string; name: string }, kind: 'import' | 'connector', projectId: string, typeKey = 'action') =>
      s.s.checkServiceWrite({ operation: op(acc, kind), action: 'create', method: 'items.create', target: { projectId, typeKey, subject } });
    const ghost = newId();

    const expectedLea = {
      allowed: false,
      message: `Écriture refusée pendant l’import : le compte « Léa » n’a pas la permission « Créer un objet » (items.create) sur le projet « ${MASKED} » — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.`,
      details: { capability: 'items.create', account: { id: lea.id, name: 'Léa' }, operation: 'import' },
    };
    expect(dry(lea, 'import', s.beta.id)).toEqual(expectedLea);
    expect(dry(lea, 'import', ghost)).toEqual(expectedLea);
    // Écriture réelle par le noyau (projet non listé) : même refus, rien n'est écrit.
    let thrown: PosError | null = null;
    try {
      s.s.runServiceOperation(op(lea, 'import'), () => s.s.items.create({ projectId: s.beta.id, typeKey: 'action', title: 'Refusé' }));
    } catch (e) {
      thrown = e as PosError;
    }
    expect(thrown).toMatchObject({ code: 'FORBIDDEN', message: expectedLea.message });
    expect(await s.a.call('items.list', { projectId: s.beta.id })).toEqual([]);

    // Tia (connecteur) : type couvert sous règle non remplie, type non couvert, projet inexistant : une seule réponse.
    const expectedTia = {
      allowed: false,
      message: `Écriture refusée pendant la synchronisation d’un connecteur : le compte « Tia » n’a pas la permission « Créer un objet » (items.create) sur le projet « ${MASKED} » — accordée seulement sur les objets de type « action » du projet « ${MASKED} ». Demandez-la à une personne qui gère les droits de l’espace.`,
      details: { capability: 'items.create', account: { id: tia.id, name: 'Tia' }, operation: 'connector' },
    };
    expect(dry(tia, 'connector', s.beta.id)).toEqual(expectedTia);
    expect(dry(tia, 'connector', s.beta.id, 'decision')).toEqual(expectedTia);
    expect(dry(tia, 'connector', ghost)).toEqual(expectedTia);

    // Projet listé par le compte de l'opération : message actuel, nom réel et type.
    const reader = await s.member('Paul', [READS], { kind: 'project', projectId: s.alpha.id });
    await s.a.call('access.selectAccount', { accountId: s.admin.id });
    expect(dry(reader, 'import', s.alpha.id)).toEqual({
      allowed: false,
      message: 'Écriture refusée pendant l’import : le compte « Paul » n’a pas la permission « Créer un objet » (items.create) sur le projet « Alpha » (type « action ») — aucun rôle attribué à ce compte ne l’accorde. Demandez-la à une personne qui gère les droits de l’espace.',
      details: { capability: 'items.create', account: { id: reader.id, name: 'Paul' }, operation: 'import' },
    });
  }, 60_000);
});
