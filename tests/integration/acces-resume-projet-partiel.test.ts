/**
 * Chantier `acces-resume-projet` (sécurité ; UC-08, UC-36, R-21, R-48 Q-10 « accès partiel en lecture seule »,
 * Q-11 « éléments cachés par une règle non copiés ») : sur le poste qui détient les données réelles, en mode équipe,
 * `projects.list` ne rend au lecteur **partiel** (lecture limitée à un type ou à un objet, `projects.get` refusé)
 * qu'un **résumé projeté** du projet — identifiant, nom, méthode (ce que le point sert dans le document `project`
 * d'une copie partielle, `authority.ts` `partialCopies`), statut, et des comptes calculés sur les **seuls éléments
 * qu'il lit** — et seulement si le projet contient au moins un élément qu'il lit (comme au point, un projet sans
 * élément lisible n'est pas servi ; différence : une lecture de portée espace ou projet à règle « @moi » donne au point
 * une copie partielle, alors qu'ici ce compte ne voit pas le projet). Ni description, ni fiche du projet, ni code, ni
 * auteurs, ni dates.
 *
 * Sonde de la relecture de la fiche `uc08-visibilite` reprise sur les API réelles : Oto (un seul objet), Tia (le type
 * « action » sur tout l'espace, avec un projet sans action). Non-régression : titulaire d'une lecture complète et mode
 * individuel inchangés ; refus et aperçu des conséquences alignés sur la nouvelle liste (un refus ne nomme que les
 * projets de la liste, M2R1-K-1).
 *
 * Second tour (relecture du tour 1) : charge — aucun appel ne décide les éléments d'un projet un par un pour une
 * lecture sans règle (compteur des décisions, pas de seuil de durée) ; `access.myPermissions` masque, pour le compte
 * courant, le nom d'un projet absent de sa liste ; tri des résumés projetés ; lecture de portée projet sans
 * `projects.get` ; projet partiel clôturé (choix actuel figé, en attente d'une décision du propriétaire).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
/** Contenus confidentiels du projet : aucun ne doit parvenir à un lecteur partiel. */
const SECRETS = ['Description secrète', 'Objectif confidentiel', 'Zed', 'ALPHA-SECRET', 'Beta secret', 'Objectif Beta'];

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', {
    name: 'Alpha',
    code: 'ALPHA-SECRET',
    description: 'Description secrète',
    methodKey: 'builtin.simple',
    fields: { objectif: 'Objectif confidentiel', responsable: 'Zed' },
  });
  const beta = await app.call('projects.create', { name: 'Beta sans action', description: 'Beta secret', methodKey: 'builtin.simple', fields: { objectif: 'Objectif Beta' } });
  // Alpha : deux actions (une à faire, une terminée) et deux décisions (une à instruire, une prise).
  const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action 1', fields: { responsable: 'Carla' } });
  const a2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action 2' });
  await app.call('items.transition', { id: a2.id, rev: a2.rev, to: 'terminee' });
  await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'D1' });
  const d2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'D2', fields: { decideur: 'Carla', date_decision: '2026-10-01' } });
  await app.call('items.transition', { id: d2.id, rev: d2.rev, to: 'prise' });
  // Beta : une seule décision, aucune action.
  const db = await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'DB' });
  const individual = await app.call('projects.list');
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const ownerList = await app.call('projects.list');
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { app, alpha, beta, a1, db, owner, individual, ownerList, member };
}

/** Résumé projeté attendu : ce que le point sert (identifiant, nom, méthode), statut, comptes du périmètre ; le reste neutre. */
function projected(full: ProjectSummary, counts: ProjectSummary['counts']): ProjectSummary {
  return {
    id: full.id,
    code: null,
    name: full.name,
    description: '',
    methodKey: full.methodKey,
    methodVersion: full.methodVersion,
    methodName: full.methodName,
    status: full.status,
    fields: {},
    currentPhase: null,
    createdAt: '',
    createdBy: '',
    updatedAt: '',
    updatedBy: '',
    rev: 1,
    counts,
  };
}

const counts = (c: Partial<ProjectSummary['counts']>): ProjectSummary['counts'] => ({ total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0, ...c });

/**
 * Compteurs du second tour (charge), sur le service d'accès de la session — essai en boîte blanche, déterministe,
 * sans seuil de durée ; le service est celui que les appels emploient (`session.service('access')`, mis en cache) :
 * `count` — décisions « objet par objet » (`decideFor` de `items.get` sur un objet précis, aide privée) ;
 * `listings` — examens de la liste des projets du compte (`listsProject`, aide privée : nom masqué d'un projet).
 */
function itemDecisions(app: BackendApp) {
  const svc = accessService(app.requireSession()) as unknown as {
    decideFor: (method: string, target: { objectId?: string }) => unknown;
    listsProject: (account: unknown, projectId: string) => boolean;
  };
  const decide = vi.spyOn(svc, 'decideFor');
  const lists = vi.spyOn(svc, 'listsProject');
  return {
    count: () => decide.mock.calls.filter(([method, target]) => method === 'items.get' && target?.objectId !== undefined).length,
    listings: () => lists.mock.calls.length,
    reset: () => {
      decide.mockClear();
      lists.mockClear();
    },
  };
}

async function refusal(p: Promise<unknown>): Promise<PosError> {
  const e = await p.then(
    () => null,
    (x: PosError) => x,
  );
  expect(e?.code).toBe('FORBIDDEN');
  return e!;
}

function assertNoSecret(list: unknown): void {
  const text = JSON.stringify(list);
  for (const s of SECRETS) expect(text, `fuite de « ${s} »`).not.toContain(s);
  // Auteurs : le profil créateur (« Testeur ») n'est pas servi au lecteur partiel (le point ne le sert pas).
  expect(text).not.toContain('Testeur');
}

describe('acces-resume-projet : résumé de projet servi au lecteur partiel (poste détenteur)', () => {
  it('Oto (lecture d’un seul objet) : Alpha projeté, comptes de son seul objet ; Beta absent', async () => {
    const { app, alpha, a1, ownerList, member } = await setup();
    await member('Oto', [{ grant: READ, scope: { kind: 'object', objectId: a1.id } }]);
    const list = await app.call('projects.list');
    const fullAlpha = ownerList.find((p) => p.id === alpha.id)!;
    expect(fullAlpha.counts).toEqual(counts({ total: 4, todo: 2, done: 2 }));
    expect(list).toEqual([projected(fullAlpha, counts({ total: 1, todo: 1 }))]);
    assertNoSecret(list);
    // Pas de marque de copie : la donnée est réelle (contrat `Project.copy`, réservé à `sync_copy_documents`).
    expect(list[0]).not.toHaveProperty('copy');
  });

  it('Tia (type « action » attribué sur tout l’espace) : Alpha projeté (2 actions par état) ; projet sans action absent', async () => {
    const { app, alpha, ownerList, member } = await setup();
    await member('Tia', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }]);
    const list = await app.call('projects.list');
    const fullAlpha = ownerList.find((p) => p.id === alpha.id)!;
    expect(list).toEqual([projected(fullAlpha, counts({ total: 2, todo: 1, done: 1 }))]);
    assertNoSecret(list);
    // Filtre de statut du noyau conservé (appliqué au statut réel, avant le filtrage d'accès).
    expect((await app.call('projects.list', { status: ['active'] })).map((p) => p.name)).toEqual(['Alpha']);
    expect(await app.call('projects.list', { status: ['archived'] })).toEqual([]);
  });

  it('Tib (type « action » limité à Beta, qui n’en a aucune) : liste vide ; un refus ne nomme pas Beta', async () => {
    const { app, beta, db, member } = await setup();
    await member('Tib', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: beta.id } }]);
    expect(await app.call('projects.list')).toEqual([]);
    // Même règle que la liste (M2R1-K-1) : Beta n'est pas dans la liste de Tib, son nom ne figure pas dans le refus.
    const e = await app.call('items.get', { id: db.id }).then(
      () => null,
      (x: PosError) => x,
    );
    expect(e?.code).toBe('FORBIDDEN');
    expect(e!.message).not.toContain('Beta sans action');
    // COORD-FUITES-D268, fuite 4 : lecture refusée d'un élément non lu — texte neutre, sans projet (même masqué).
    expect(e!.message).toBe('Opération refusée : « Lire un objet » (items.get) — élément introuvable, ou que le compte « Tib » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.');
    expect(e!.details).toMatchObject({ projectId: null });
    expect(JSON.stringify(e!.details)).not.toContain(beta.id);
  });

  it('aperçu des conséquences aligné : un projet sans élément lisible n’est pas compté dans la liste', async () => {
    const { app, beta, owner, member } = await setup();
    const tib = await member('Tib', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: beta.id } }]);
    await app.call('access.selectAccount', { accountId: owner.id });
    const eff = await app.call('access.effective', { accountId: tib.id });
    expect(eff.consequences.some((c) => c.startsWith('Aucun projet dans la liste de ce compte'))).toBe(true);
    for (const c of eff.consequences) expect(c).not.toContain('Beta sans action');
    // Réception affichée : Beta reste « en partie » (calcul partagé avec le point, inchangé), mais masqué — jamais nommé.
    expect(eff.reach).toEqual([{ projectId: null, projectName: '(projet non visible)', reach: 'partial' }]);
  });

  it('objet lisible supprimé : le projet sort de la liste (éléments non supprimés seulement, comme le point)', async () => {
    const { app, a1, owner, member } = await setup();
    const id = a1.id;
    const oto = await member('Oto', [{ grant: READ, scope: { kind: 'object', objectId: id } }]);
    expect((await app.call('projects.list')).map((p) => p.name)).toEqual(['Alpha']);
    await app.call('access.selectAccount', { accountId: owner.id });
    const item = await app.call('items.get', { id });
    await app.call('items.delete', { id, rev: item.rev });
    await app.call('access.selectAccount', { accountId: oto.id });
    expect(await app.call('projects.list')).toEqual([]);
  });

  it('titulaire d’une lecture complète (Lou) : résumés entiers, identiques à ceux du propriétaire', async () => {
    const { app, ownerList, member } = await setup();
    await member('Lou', [{ grant: READ, scope: WS }]);
    const list = await app.call('projects.list');
    expect(list).toEqual(ownerList);
    const alpha = list.find((p) => p.name === 'Alpha')!;
    expect(alpha.description).toBe('Description secrète');
    expect(alpha.fields).toMatchObject({ objectif: 'Objectif confidentiel', responsable: 'Zed' });
    expect(alpha.createdBy).toBe('Testeur');
    expect(alpha.counts.total).toBe(4);
  });

  it('lecture complète d’Alpha et type « action » ailleurs : Alpha entier, Beta absent', async () => {
    const { app, alpha, owner, ownerList, member } = await setup();
    const max = await member('Max', [{ grant: READ, scope: WS }], { kind: 'project', projectId: alpha.id });
    await app.call('access.selectAccount', { accountId: owner.id });
    const role = await app.call('access.createRole', { name: 'Actions partout', permissions: [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }] });
    await app.call('access.assign', { accountId: max.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: max.id });
    expect(await app.call('projects.list')).toEqual([ownerList.find((p) => p.id === alpha.id)]);
  });

  it('lecture complète de Beta et type « action » partout : Beta entier d’abord, puis Alpha projeté (ordre sans date)', async () => {
    const { app, alpha, beta, owner, ownerList, member } = await setup();
    const mia = await member('Mia', [{ grant: READ, scope: WS }], { kind: 'project', projectId: beta.id });
    await app.call('access.selectAccount', { accountId: owner.id });
    const role = await app.call('access.createRole', { name: 'Actions partout (Mia)', permissions: [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }] });
    await app.call('access.assign', { accountId: mia.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: mia.id });
    const fullAlpha = ownerList.find((p) => p.id === alpha.id)!;
    expect(await app.call('projects.list')).toEqual([ownerList.find((p) => p.id === beta.id), projected(fullAlpha, counts({ total: 2, todo: 1, done: 1 }))]);
  });

  it('mode individuel : résumés entiers inchangés', async () => {
    const { individual, ownerList } = await setup();
    expect(individual).toEqual(ownerList);
    const alpha = individual.find((p) => p.name === 'Alpha')!;
    expect(alpha.description).toBe('Description secrète');
    expect(alpha.code).toBe('ALPHA-SECRET');
    expect(alpha.counts).toEqual(counts({ total: 4, todo: 2, done: 2 }));
  });
});

describe('acces-resume-projet, second tour : charge, nom masqué de myPermissions, tri, portée projet, clôture', () => {
  const WRITE: AccessPermission['grant'] = { kind: 'nature', nature: 'write' };

  it('charge : lecture et écriture du type « action » attribuées sur Beta — aucun appel ne décide les éléments un par un', async () => {
    const { app, beta, db, owner, member } = await setup();
    // Beta : 30 décisions de plus, aucune action (le compte n'en lit aucune : Beta n'est pas dans sa liste).
    for (let i = 0; i < 30; i++) await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: `Décision ${i}` });
    const tiw = await member(
      'Tiw',
      [
        { grant: READ, scope: { kind: 'type', typeKey: 'action' } },
        { grant: WRITE, scope: { kind: 'type', typeKey: 'action' } },
      ],
      { kind: 'project', projectId: beta.id },
    );
    const session = app.requireSession();
    const serviceWrite = (typeKey: string) =>
      session.checkServiceWrite({
        operation: { kind: 'import', operationId: 'essai-charge', accountId: tiw.id, accountName: 'Tiw' },
        action: 'create',
        method: 'items.create',
        target: { projectId: beta.id, typeKey },
      });
    const message = (d: ReturnType<typeof serviceWrite>) => (d.allowed ? '' : d.message);
    const decisions = itemDecisions(app);
    // Appels accordés : le nom masqué n'est pas résolu (la liste du compte n'est pas examinée), seul un refus le fait.
    await app.call('methods.list');
    expect(serviceWrite('action')).toEqual({ allowed: true });
    expect(decisions.listings()).toBe(0);
    // Appels de la relecture : un appel accordé, la liste, un refus, l'aperçu de ses droits ; écritures de service.
    expect(await app.call('projects.list')).toEqual([]);
    const masked = await refusal(app.call('items.get', { id: db.id }));
    // COORD-FUITES-D268, fuite 4 : lecture refusée d'un élément non lu — texte neutre, sans projet (même masqué).
    expect(masked.message).toBe('Opération refusée : « Lire un objet » (items.get) — élément introuvable, ou que le compte « Tiw » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.');
    expect(masked.message).not.toContain('Beta sans action');
    decisions.reset();
    await app.call('access.myPermissions');
    // Une seule fois par projet (Alpha, Beta) dans un aperçu : réception, conséquences et noms partagent une mémoire.
    expect(decisions.listings()).toBe(2);
    await app.call('access.myPermissions', { projectId: beta.id });
    expect(serviceWrite('action')).toEqual({ allowed: true });
    const writeRefused = serviceWrite('decision');
    expect(writeRefused.allowed).toBe(false);
    expect(message(writeRefused)).toContain('(projet non visible)');
    expect(message(writeRefused)).not.toContain('Beta sans action');
    expect(decisions.count()).toBe(0);

    // Une action créée après les décisions : Beta entre dans la liste (résumé projeté), les refus le nomment ;
    // toujours aucune décision objet par objet (appartenance et comptes directs en SQL pour une lecture sans règle).
    await app.call('access.selectAccount', { accountId: owner.id });
    const late = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action tardive' });
    const fullBeta = (await app.call('projects.list')).find((p) => p.id === beta.id)!;
    await app.call('access.selectAccount', { accountId: tiw.id });
    decisions.reset();
    await app.call('methods.list');
    expect((await app.call('items.get', { id: late.id })).title).toBe('Action tardive');
    expect(serviceWrite('action')).toEqual({ allowed: true });
    expect(decisions.listings()).toBe(0);
    expect(await app.call('projects.list')).toEqual([projected(fullBeta, counts({ total: 1, todo: 1 }))]);
    const named = await refusal(app.call('items.get', { id: db.id }));
    // COORD-FUITES-D268, fuite 4 : même dans un projet listé, la lecture refusée d'un élément non lu rend le texte neutre ; le nom
    // du projet listé reste montré par l'aperçu et par le refus d'une création (lignes suivantes).
    expect(named.message).toBe('Opération refusée : « Lire un objet » (items.get) — élément introuvable, ou que le compte « Tiw » ne lit pas. Demandez la lecture à une personne qui gère les droits de l’espace.');
    expect((await app.call('access.myPermissions', { projectId: beta.id })).target).toEqual({ kind: 'project', projectId: beta.id, projectName: 'Beta sans action' });
    expect(serviceWrite('action')).toEqual({ allowed: true });
    expect(message(serviceWrite('decision'))).toContain('« Beta sans action »');
    expect(decisions.count()).toBe(0);
  });

  it('charge : une lecture à règle garde la décision objet par objet, bornée aux objets que sa portée vise', async () => {
    const { app, alpha, ownerList, member } = await setup();
    // Carla : actions dont elle est responsable (règle « @moi ») ; Alpha a 2 actions (Action 1 : Carla) et 2 décisions.
    // « Lister les projets » sans règle : une permission à règle seule ne l'accorde pas (liste de l'espace, `anyScope`).
    await member('Carla', [
      { grant: READ, scope: { kind: 'type', typeKey: 'action' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
      { grant: { kind: 'capability', method: 'projects.list' }, scope: WS },
    ]);
    const decisions = itemDecisions(app);
    const fullAlpha = ownerList.find((p) => p.id === alpha.id)!;
    expect(await app.call('projects.list')).toEqual([projected(fullAlpha, counts({ total: 1, todo: 1 }))]);
    // Les deux actions d'Alpha seulement (ni ses décisions, ni la décision de Beta).
    expect(decisions.count()).toBe(2);
  });

  it('lecture sans règle et lecture à règle ensemble : chaque élément lisible compté une fois', async () => {
    const { app, alpha, ownerList, member } = await setup();
    // Type « action » sans règle, et tout l'espace sous la règle « @moi » (Action 1 a Carla pour responsable : couverte
    // deux fois). Les décisions ne remplissent pas la règle (pas de responsable) : seules les deux actions comptent.
    await member('Carla', [
      { grant: READ, scope: { kind: 'type', typeKey: 'action' } },
      { grant: READ, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } },
    ]);
    const fullAlpha = ownerList.find((p) => p.id === alpha.id)!;
    expect(await app.call('projects.list')).toEqual([projected(fullAlpha, counts({ total: 2, todo: 1, done: 1 }))]);
  });

  it('access.myPermissions du compte courant : un projet absent de sa liste n’est pas nommé (même nom masqué que check)', async () => {
    const { app, alpha, beta, owner, member } = await setup();
    const tib = await member('Tib', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: beta.id } }]);
    const mine = await app.call('access.myPermissions');
    expect(JSON.stringify(mine)).not.toContain('Beta sans action');
    const reasons = mine.capabilities.flatMap((c) => c.reasons.map((r) => r.scopeText));
    expect(reasons.length).toBeGreaterThan(0);
    expect(new Set(reasons)).toEqual(new Set(['les objets de type « action » du projet « (projet non visible) »']));
    const onBeta = await app.call('access.myPermissions', { projectId: beta.id });
    expect(onBeta.target).toEqual({ kind: 'project', projectId: beta.id, projectName: '(projet non visible)' });
    expect(JSON.stringify(onBeta)).not.toContain('Beta sans action');
    // Vue d'un gestionnaire (`access.effective` d'un autre compte) : noms réels, inchangée (seule la réception y est
    // masquée selon la liste du compte affiché).
    await app.call('access.selectAccount', { accountId: owner.id });
    const admin = await app.call('access.effective', { accountId: tib.id, projectId: beta.id });
    expect(admin.target).toEqual({ kind: 'project', projectId: beta.id, projectName: 'Beta sans action' });
    expect(JSON.stringify(admin.capabilities)).toContain('les objets de type « action » du projet « Beta sans action »');
    // Beta entre dans la liste de Tib (une action) : son aperçu le nomme.
    await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action de Beta' });
    await app.call('access.selectAccount', { accountId: tib.id });
    expect((await app.call('access.myPermissions', { projectId: beta.id })).target).toEqual({ kind: 'project', projectId: beta.id, projectName: 'Beta sans action' });
    // Aucun compte choisi sur le poste (mode équipe) : liste vide, aucun projet nommé.
    await app.call('access.leaveAccount');
    const none = await app.call('access.myPermissions', { projectId: alpha.id });
    expect(none.target).toEqual({ kind: 'project', projectId: alpha.id, projectName: '(projet non visible)' });
    expect(JSON.stringify(none)).not.toContain('Alpha');
  });

  it('deux résumés projetés et plus : triés par nom puis identifiant, jamais selon la date de modification', async () => {
    const { app, alpha, member } = await setup();
    const session = app.requireSession();
    const make = async (name: string) => {
      const p = await app.call('projects.create', { name, methodKey: 'builtin.simple' });
      await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action de ${name}` });
      return p;
    };
    const delta = await make('Delta');
    const gamma = await make('Gamma');
    const [zLow, zHigh] = [await make('Zeta'), await make('Zeta')].sort((a, b) => a.id.localeCompare(b.id));
    // Ordre « modifié en dernier » du noyau imposé, contraire à l'ordre attendu (nom, puis identifiant).
    const stamped = [zHigh!.id, gamma.id, zLow!.id, delta.id, alpha.id];
    stamped.forEach((id, i) => session.db.run('UPDATE projects SET updated_at = ? WHERE id = ?', `2026-10-0${9 - i}T10:00:00.000Z`, id));
    expect((await app.call('projects.list')).map((p) => p.id).filter((id) => stamped.includes(id))).toEqual(stamped);
    await member('Tia', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }]);
    const list = await app.call('projects.list');
    expect(list.map((p) => p.id)).toEqual([alpha.id, delta.id, gamma.id, zLow!.id, zHigh!.id]);
    for (const p of list) expect(p.updatedAt).toBe('');
  });

  it('lecture de portée projet sans « Lire un projet » : le projet n’est pas listé, un refus ne le nomme pas', async () => {
    const { app, alpha, a1, member } = await setup();
    // « Lire un objet » et « Lister les objets » sur tout Alpha, sans projects.get : ni type, ni objet (R1-K-8) ;
    // « Lister les projets » sur l'espace.
    await member('Pia', [
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'project', projectId: alpha.id } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'project', projectId: alpha.id } },
      { grant: { kind: 'capability', method: 'projects.list' }, scope: WS },
    ]);
    expect((await app.call('items.get', { id: a1.id })).title).toBe('Action 1');
    expect(await app.call('projects.list')).toEqual([]);
    const e = await refusal(app.call('projects.get', { id: alpha.id }));
    expect(e.message).toContain('(projet non visible)');
    expect(e.message).not.toContain('Alpha');
  });

  it('projet partiel clôturé : statut réel conservé (choix actuel, en attente d’une décision du propriétaire)', async () => {
    const { app, alpha, member } = await setup();
    const rev = (await app.call('projects.get', { id: alpha.id })).project.rev;
    await app.call('projects.close', { id: alpha.id, rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
    const fullAlpha = (await app.call('projects.list')).find((p) => p.id === alpha.id)!;
    expect(fullAlpha.status).toBe('closed');
    await member('Tia', [{ grant: READ, scope: { kind: 'type', typeKey: 'action' } }]);
    // Choix figé par cet essai (point ouvert du tour 1, décision du propriétaire attendue) : le filtre `status` du
    // noyau révèle déjà le statut par l'appartenance aux onglets ; le résumé projeté garde donc le statut réel.
    const closed = [projected(fullAlpha, counts({ total: 2, todo: 1, done: 1 }))];
    expect(closed[0]!.status).toBe('closed');
    expect(await app.call('projects.list')).toEqual(closed);
    expect(await app.call('projects.list', { status: ['closed'] })).toEqual(closed);
    expect(await app.call('projects.list', { status: ['active'] })).toEqual([]);
  });

  it('ligne illisible (fiche JSON corrompue) : jamais comptée lisible, appartenance directe en SQL comprise', async () => {
    const { app, beta, member } = await setup();
    const action = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Action corrompue' });
    app.requireSession().db.run('UPDATE items SET fields = ? WHERE id = ?', '{corrompu', action.id);
    await member('Tib', [{ grant: READ, scope: { kind: 'type', typeKey: 'action', projectId: beta.id } }]);
    expect(await app.call('projects.list')).toEqual([]);
  });
});
