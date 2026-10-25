/**
 * Lot L5-5 — accès et confidentialité des extrémités de remplacement (arbitrage REP-20261009-0940 §4-6) :
 * - `links.list` garde une dépendance vers un autre projet (tranche LST, fiche `uc08-visibilite` §3.5, point (8) de
 *   `REP-20261025-POINT-0344`, R-48 Q-12/13) : la charge D8 (`toEnd`) est déjà le minimum autorisé, servie par le lien —
 *   un compte sans « Lire les dépendances » et sans lecture du projet cible la voit quand même (LST ne retire qu'un lien
 *   dont une extrémité **du projet demandé** n'est pas lue) ;
 * - `maskDependencies` ne re-masque **jamais** une extrémité de remplacement (reconnue par la marque structurelle
 *   `link_ends` : ligne pour l'objet cible, absent d'`items` — le vrai objet primerait, §D4) ; depuis LST (P-6), une
 *   extrémité ordinaire illisible **d'un autre projet** que l'extrémité en clair est réduite (référence, titre, état),
 *   et une arête sans extrémité en clair reste masquée ;
 * - pose propre : `foreign_key_check` vide ; le journal des refus n'enregistre rien de plus (le masquage est une
 *   décision à blanc, sans trace).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';
import { isMaskedEnd } from '../../src/core/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };

/** Espace d'équipe : Alpha détenu ; lien Alpha.aval → « objet-de-b » (projet Beta, hors copie) avec sa charge D8. */
async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const aval = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await app.call('access.createAccount', { name: 'Lou' });
  const reader = await app.call('access.createRole', { name: 'Lecture Alpha', permissions: [READ] });
  await app.call('access.assign', { accountId: lou.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha.id } });
  const db = app.requireSession().db;
  db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-posed', ?, ?, 'objet-de-b', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, alpha.id, aval.id);
  db.run(
    `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
     VALUES ('l-posed', 'objet-de-b', ?, 'B-12', 'Fournir le réseau', 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
    beta.id,
  );
  // Témoin : une extrémité ordinaire d'un projet illisible (aucune ligne link_ends) — toujours masquable.
  const gamma = await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
  const secret = await app.call('items.create', { projectId: gamma.id, typeKey: 'action', title: 'Secret GAMMA' });
  await app.call('access.selectAccount', { accountId: lou.id });
  return { app, alpha, beta, aval, owner, lou, secret, s: app.requireSession() };
}

const end = (over: Partial<DependencyEnd>): DependencyEnd => ({
  itemId: 'x',
  ref: 'X-1',
  title: 'x',
  deleted: false,
  typeLabel: 'Action',
  stateLabel: 'À faire',
  category: 'todo',
  start: null,
  due: null,
  projectId: 'p',
  projectName: 'p',
  projectStatus: 'active',
  ...over,
});

const denials = (app: BackendApp) => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

describe('L5-5 : extrémités de remplacement et accès', () => {
  it('links.list garde la dépendance vers un autre projet : la charge D8 reste entière pour un compte sans droit de dépendance ni lecture du projet cible', async () => {
    const { app, alpha, beta, aval, s } = await world();
    // Lou : lecture d'Alpha seulement — ni « Lire les dépendances », ni lecture de Beta (projet cible).
    const links = await app.call('links.list', { projectId: alpha.id });
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ projectId: alpha.id, fromId: aval.id, toId: 'objet-de-b', kind: 'depends_on' });
    expect(links[0]!.toEnd).toEqual({
      itemId: 'objet-de-b',
      projectId: beta.id,
      ref: 'B-12',
      title: 'Fournir le réseau',
      stateLabel: 'En cours',
      category: 'active',
      deleted: false,
      computedAt: '2026-10-08T12:00:00Z',
    });
    expect(s.db.all('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('maskDependencies : l’extrémité de remplacement n’est jamais masquée ; l’extrémité ordinaire illisible d’un autre projet est réduite (LST), celle d’une arête sans extrémité en clair masquée', async () => {
    const { app, alpha, beta, aval, secret, s } = await world();
    const deniedBefore = denials(app);
    // Vue synthétique : l'extrémité de remplacement (forme de la charge D8, portée par le lien) et le témoin Gamma.
    const replacement = end({
      itemId: 'objet-de-b',
      ref: 'B-12',
      title: 'Fournir le réseau',
      typeLabel: '',
      stateLabel: 'En cours',
      category: 'active',
      projectId: beta.id,
      projectName: '(projet non visible)',
    });
    const overview: DependencyOverview = {
      today: '2026-10-09',
      projectId: alpha.id,
      edges: [
        { linkId: 'l-posed', linkProjectId: alpha.id, downstream: end({ itemId: aval.id, title: 'Action Alpha', projectId: alpha.id, projectName: 'Alpha' }), upstream: replacement, crossProject: true, conflicts: [], createdAt: '2026-10-08T00:00:00Z', createdBy: 'Point' },
        { linkId: 'l-temoin', linkProjectId: alpha.id, downstream: end({ itemId: aval.id, title: 'Action Alpha', projectId: alpha.id, projectName: 'Alpha' }), upstream: end({ itemId: secret.id, title: 'Secret GAMMA', ref: 'G-1', projectId: secret.projectId ?? 'gamma', projectName: 'Gamma', due: '2026-10-01' }), crossProject: true, conflicts: [{ kind: 'upstream_overdue', message: `G-1 « Secret GAMMA » est en retard` }], createdAt: '2026-10-08T00:00:00Z', createdBy: 'Point' },
        // Arête sans extrémité en clair (deux objets de Gamma) : masquée, gardée.
        { linkId: 'l-gamma', linkProjectId: secret.projectId, downstream: end({ itemId: 'g-2', ref: 'G-2', title: 'Autre GAMMA', projectId: secret.projectId, projectName: 'Gamma' }), upstream: end({ itemId: secret.id, title: 'Secret GAMMA', ref: 'G-1', projectId: secret.projectId, projectName: 'Gamma' }), crossProject: false, conflicts: [], createdAt: '2026-10-08T00:00:00Z', createdBy: 'Point' },
      ],
      conflictCount: 1,
      rules: [],
    };
    const filtered = accessService(s).filterResult('portfolio.dependencies', overview, app.profile()) as DependencyOverview;
    const posed = filtered.edges.find((e) => e.linkId === 'l-posed')!;
    // Extrémité de remplacement : contenu tel que livré — référence, titre, état lisibles, jamais le masque.
    expect(isMaskedEnd(posed.upstream)).toBe(false);
    expect(posed.upstream).toMatchObject({ itemId: 'objet-de-b', ref: 'B-12', title: 'Fournir le réseau', stateLabel: 'En cours', category: 'active' });
    const witness = filtered.edges.find((e) => e.linkId === 'l-temoin')!;
    // Extrémité ordinaire d'un autre projet, illisible, d'une arête vue (LST, R-48 Q-12/13) : réduite — référence, titre,
    // état, ni type, ni dates, ni projet ; le retard (une date) n'est plus un conflit.
    expect(isMaskedEnd(witness.upstream)).toBe(false);
    expect(witness.upstream).toMatchObject({ itemId: secret.id, ref: 'G-1', title: 'Secret GAMMA', stateLabel: 'À faire', category: 'todo', typeLabel: '', start: null, due: null, projectName: 'projet non accessible', nature: 'replacement' });
    expect(witness.conflicts).toEqual([]);
    expect(filtered.conflictCount).toBe(0);
    expect(JSON.stringify(witness)).not.toMatch(/Gamma"|2026-10-01/);
    // Arête sans extrémité en clair : masquée, rien de Gamma.
    const hidden = filtered.edges.find((e) => e.linkId === 'l-gamma')!;
    expect([isMaskedEnd(hidden.downstream), isMaskedEnd(hidden.upstream)]).toEqual([true, true]);
    expect(JSON.stringify(hidden)).not.toMatch(/GAMMA|G-1|G-2/);
    // Le masquage reste une décision à blanc : le journal des refus n'a rien enregistré de plus ; FK propres.
    expect(denials(app)).toBe(deniedBefore);
    expect(s.db.all('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('l’exception ne vaut que pour une extrémité servie : cible présente dans items → règle ordinaire', async () => {
    const { app, alpha, aval, lou, owner, s } = await world();
    // Une ligne link_ends périmée visant un objet PUIS créé ici (réalignement §D4 : le vrai objet prime) —
    // ni links.list ni maskDependencies ne la traitent comme une extrémité de remplacement. (Posée par le
    // propriétaire : Lou, en lecture seule, ne créerait pas l'objet.)
    await app.call('access.selectAccount', { accountId: owner.id });
    const real = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Vrai objet' });
    await app.call('access.selectAccount', { accountId: lou.id });
    s.db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-stale', ?, ?, ?, 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, alpha.id, aval.id, real.id);
    s.db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-stale', ?, ?, 'P-1', 'Périmée', 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
      real.id,
      alpha.id,
    );
    // links.list ne sert aucune extrémité pour l-stale (le vrai objet prime, §D4) ;
    const links = await app.call('links.list', { projectId: alpha.id });
    expect(links.find((l) => l.id === 'l-stale')?.toEnd).toBeUndefined();
    // et maskDependencies évalue l'objet réel (lisible par Lou : projet Alpha) — pas d'effet de la ligne périmée.
    const overview: DependencyOverview = {
      today: '2026-10-09',
      projectId: alpha.id,
      edges: [{ linkId: 'l-stale', linkProjectId: alpha.id, downstream: end({ itemId: aval.id, projectId: alpha.id }), upstream: end({ itemId: real.id, ref: 'V-1', title: 'Vrai objet', projectId: alpha.id, projectName: 'Alpha' }), crossProject: false, conflicts: [], createdAt: '2026-10-08T00:00:00Z', createdBy: 'Point' }],
      conflictCount: 0,
      rules: [],
    };
    const filtered = accessService(s).filterResult('portfolio.dependencies', overview, app.profile()) as DependencyOverview;
    expect(isMaskedEnd(filtered.edges[0]!.upstream)).toBe(false);
    expect(filtered.edges[0]!.upstream.title).toBe('Vrai objet');
  });
});
