/**
 * Chantier SEC, correctif E — `portfolio.overview` : le résumé de la dernière activité d'un projet
 * (`rows[].lastActivity.summary`) ne cite jamais un objet que le compte ne lit pas.
 *
 * Constat (sondes du chantier SEC, `docs/chantiers/SEC-fuites-modules.md`, 2026-10-20) : le résumé d'un événement de
 * lien résolvait les extrémités sur tout l'espace, sans décision d'accès ; un compte qui lit tout le projet Alpha et
 * son historique recevait la référence et le titre d'un objet d'un autre projet qu'il ne lit pas. Variante intra-projet
 * (hypothèse de la sonde, vérifiée ici) : un lecteur de l'historique du projet qui ne lit pas chaque objet recevait
 * « Modification : REF « titre » » d'un objet caché. La synthèse étant gardée d'un appel à l'autre (EC-19), le compte
 * fait désormais partie de la clé.
 *
 * Non-régressions : mode individuel, propriétaire et lecteur de tout en équipe reçoivent la même synthèse (`toEqual`,
 * résumé compris).
 *
 * La décision porte sur l'objet, pas sur son projet (LECTEUR DE LA FICHE). Charge D8 d'une extrémité de remplacement
 * (objet absent du poste) : règle stricte de la conception — citée seulement à qui lit l'objet lui-même (lecteur de
 * tout l'espace, copie détenue de l'objet), jamais à un autre compte, lecteur du projet du lien ou de son historique
 * compris (repli neutre) ; et seulement la charge du lien de l'événement, jamais celle d'un autre lien vers le même
 * objet (LIEN RETIRÉ, DEUX LIENS VIVANTS). `portfolio.dependencies` n'est pas concerné. Défauts injectés rendus rouges :
 * décision au niveau du projet de l'objet, charge citée sans décision, charge citée au lecteur du projet du lien,
 * charge prise sur un autre lien, mémoire de la charge indexée par l'objet seul (J1 de la relecture finale : TROIS
 * LIENS, UNE SYNTHÈSE).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const readProject = (projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'project', projectId } });
const readType = (typeKey: string, projectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'type', typeKey, projectId } });
const readHistory = (projectId: string): AccessPermission => ({ grant: { kind: 'group', group: 'history', nature: 'read' }, scope: { kind: 'project', projectId } });
const readAll: AccessPermission = { grant: READ, scope: WS };
const readCard = (projectId: string): AccessPermission => ({ grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId } });
const today = '2026-10-20';

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}

/** Compte créé par le propriétaire, rôle à ces permissions assigné sur tout l'espace, puis choisi sur le poste. */
async function member(app: BackendApp, ownerId: string, name: string, permissions: AccessPermission[]) {
  await app.call('access.selectAccount', { accountId: ownerId });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app.call('access.selectAccount', { accountId: acc.id });
  return acc;
}
const summaryOf = async (app: BackendApp, projectId: string) => (await app.call('portfolio.overview', { today })).rows.find((r) => r.projectId === projectId)!.lastActivity?.summary;

/** Alpha (lu) dépend d'un livrable de Beta : dernier événement d'Alpha = création du lien (données : identifiants seuls). */
async function crossProject() {
  const app = await workspace();
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
  const up = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable SECRET-UPSTREAM' });
  await app.call('links.create', { projectId: alpha.id, fromId: down.id, toId: up.id, kind: 'depends_on' });
  const individual = await app.call('portfolio.overview', { today });
  const full = individual.rows.find((r) => r.projectId === alpha.id)!.lastActivity!.summary;
  expect(full).toContain('SECRET-UPSTREAM'); // le mode individuel cite les deux extrémités (inchangé)
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, alpha, beta, down, up, individual, full, owner };
}

describe('SEC E — portfolio.overview : la dernière activité ne cite pas un objet illisible', () => {
  it('lien vers l’objet d’un autre projet illisible : résumé neutre « Création d’un lien »', async () => {
    const w = await crossProject();
    await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    await expect(w.app.call('items.get', { id: w.up.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Lou lit tout Alpha et son historique. COORD-FUITES-D268, relance 3, B1 : l'historique ne lui rend pas l'événement du lien (une
    // extrémité non lue) ; la dernière activité est le dernier événement qu'il lui garde — la création de l'action d'Alpha.
    const summary = await summaryOf(w.app, w.alpha.id);
    expect(summary).toBe(`Création : ${w.down.ref} « Action Alpha »`);
    expect(summary).not.toContain('SECRET-UPSTREAM');
  }, 60_000);

  it('variante intra-projet — lecteur de l’historique qui ne lit que les actions : la modification d’une décision est résumée « Modification »', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const act = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action lue' });
    const dec = await app.call('items.create', { projectId: alpha.id, typeKey: 'decision', title: 'Décision SECRET-INTRA' });
    await app.call('items.update', { id: dec.id, rev: dec.rev, title: 'Décision SECRET-INTRA modifiée' });
    expect(await summaryOf(app, alpha.id)).toBe(`Modification : ${dec.ref} « Décision SECRET-INTRA modifiée »`);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Fiche d'Alpha lue (« Lire un projet » seul) : depuis SEC-2a, un projet vu sans sa fiche n'a pas de dernière activité.
    await member(app, owner.id, 'Tia', [group('portfolio'), readHistory(alpha.id), readType('action', alpha.id), readCard(alpha.id)]);
    // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à Tia les événements de la décision ; dernière activité : l'action lue.
    expect(await summaryOf(app, alpha.id)).toBe(`Création : ${act.ref} « Action lue »`);
    // Contrôle après la lecture sondée : le refus est inscrit à l'historique d'Alpha et en deviendrait la dernière activité.
    await expect(app.call('items.get', { id: dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('cache par compte — propriétaire, puis Lou, puis propriétaire, sans écriture entre les appels : chacun son résumé', async () => {
    const w = await crossProject();
    const lou = await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    // Le choix d'un compte écrit dans la base (et invaliderait la synthèse gardée) ; un changement de profil du poste,
    // non : deux profils (paramètres de l'application, hors de la base) ont chacun leur compte choisi, puis on alterne.
    const p1 = w.app.profile();
    const p2 = { id: `${p1.id}-2`, name: 'Second profil' };
    const useProfile = (p: { id: string; name: string }) => w.app.settings.update((st) => void (st.profile = p));
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    useProfile(p2);
    await w.app.call('access.selectAccount', { accountId: lou.id });
    const stamp = () => w.app.requireSession().db.get<{ n: number }>('SELECT total_changes() AS n')!.n;
    const before = stamp();
    const as = async (p: { id: string; name: string }) => {
      useProfile(p);
      return summaryOf(w.app, w.alpha.id);
    };
    expect(await as(p1)).toBe(w.full); // propriétaire : aucun résumé masqué servi
    // Lou : aucun résumé complet servi (COORD-FUITES-D268, relance 3, B1 : dernier événement que l'historique lui garde).
    expect(await as(p2)).toBe(`Création : ${w.down.ref} « Action Alpha »`);
    expect(await as(p1)).toBe(w.full);
    expect(await as(p2)).toBe(`Création : ${w.down.ref} « Action Alpha »`);
    expect(stamp()).toBe(before); // aucune écriture entre les appels : seule la clé de la synthèse gardée les distingue
    useProfile(p1);
  }, 60_000);
});

describe('SEC E — décision sur l’objet et charge D8', () => {
  it('LECTEUR DE LA FICHE — lit la fiche de Beta (« Lire un projet ») sans lire l’objet amont : résumé neutre', async () => {
    const w = await crossProject();
    await member(w.app, w.owner.id, 'Lou', [group('projects'), group('portfolio'), readProject(w.alpha.id), readType('decision', w.beta.id)]);
    await w.app.call('projects.get', { id: w.beta.id });
    await expect(w.app.call('items.get', { id: w.up.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à ce compte l'événement du lien (une extrémité non lue) ; la dernière activité est le dernier événement qu'il lui garde.
    expect(await summaryOf(w.app, w.alpha.id)).toBe(`Création : ${w.down.ref} « Action Alpha »`);
  }, 60_000);

  /** Alpha dépend d'un objet de Beta absent du poste : lien et extrémité de remplacement (charge D8) posés comme par le point. */
  async function withCharge() {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const s = app.requireSession();
    s.db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-posed', ?, ?, 'objet-de-b', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, alpha.id, down.id);
    s.db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-posed', 'objet-de-b', ?, 'B-12', 'Charge SECRET-D8', 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
      beta.id,
    );
    s.tx(() => s.record({ projectId: alpha.id, entityKind: 'link', entityId: 'l-posed', action: 'created', data: { fromId: down.id, toId: 'objet-de-b', kind: 'depends_on', toProjectId: beta.id } }));
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    expect(await summaryOf(app, alpha.id)).toBe(`Création d’un lien : ${down.ref} « Action Alpha » dépend de B-12 « Charge SECRET-D8 » (hors de la copie détenue)`); // propriétaire : lit tout, cité et marqué
    return { app, alpha, beta, down, owner };
  }

  it('CHARGE D8 — jamais citée à qui ne lit pas l’objet lui-même : lecteur de la fiche d’Alpha (projet du lien), de Beta, de l’historique d’Alpha → repli neutre', async () => {
    const w = await withCharge();
    const profiles: [string, AccessPermission[]][] = [
      ['fiche d’Alpha', [group('portfolio'), readProject(w.alpha.id)]],
      ['fiches d’Alpha et de Beta', [group('projects'), group('portfolio'), readProject(w.alpha.id), readProject(w.beta.id)]],
      ['historique et actions d’Alpha, sans la fiche', [group('portfolio'), readHistory(w.alpha.id), readType('action', w.alpha.id)]],
      ['fiche et historique d’Alpha, objets d’action de Beta', [group('projects'), group('portfolio'), group('history'), readProject(w.alpha.id), readType('action', w.beta.id)]],
    ];
    const seen: [string, string | undefined][] = [];
    for (const [name, permissions] of profiles) {
      await member(w.app, w.owner.id, `Compte ${seen.length}`, permissions);
      seen.push([name, await summaryOf(w.app, w.alpha.id)]);
    }
    // Sans la fiche d'Alpha : ni résumé ni dernière activité (SEC-2a, résumé projeté de la liste des projets).
    // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à ce compte l'événement du lien (une extrémité non lue) ; la dernière activité est le dernier événement qu'il lui garde.
    expect(seen).toEqual(profiles.map(([name]) => [name, name.endsWith('sans la fiche') ? undefined : `Création : ${w.down.ref} « Action Alpha »`]));
    expect(JSON.stringify(seen)).not.toMatch(/B-12|SECRET-D8|hors de la copie/);
    // `portfolio.dependencies` n'est pas concerné : il sert la charge au lecteur du projet dépendant (inchangé).
    await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    expect(JSON.stringify(await w.app.call('portfolio.dependencies', { today, projectId: w.alpha.id }))).toContain('Charge SECRET-D8');
    // Contrôles après les lectures sondées (un refus inscrit à l'historique d'Alpha en deviendrait la dernière activité).
    await expect(w.app.call('projects.get', { id: w.beta.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('CHARGE D8 — lecteur de tout l’espace : charge citée (résumé égal à celui du propriétaire)', async () => {
    const w = await withCharge();
    const ownerSummary = await summaryOf(w.app, w.alpha.id);
    await member(w.app, w.owner.id, 'Wil', [group('portfolio'), group('history'), readAll]);
    expect(await summaryOf(w.app, w.alpha.id)).toBe(ownerSummary);
  }, 60_000);
});

/**
 * Alpha et Gamma dépendent tous deux de l'objet de Beta absent du poste : deux liens, deux extrémités de remplacement
 * posées comme par le point. `gammaFirst` : la ligne `link_ends` de Gamma est posée avant celle d'Alpha.
 */
async function twoLinks(opts: { gamma: boolean; gammaTitle?: string; gammaFirst?: boolean }) {
  const app = await workspace();
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  const gamma = await app.call('projects.create', { name: 'Gamma', methodKey: 'builtin.simple' });
  const downA = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
  const downG = await app.call('items.create', { projectId: gamma.id, typeKey: 'action', title: 'Action Gamma' });
  const s = app.requireSession();
  const link = (id: string, projectId: string, fromId: string, title: string) => {
    s.db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, 'objet-de-b', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, id, projectId, fromId);
    s.db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES (?, 'objet-de-b', ?, 'B-12', ?, 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
      id,
      beta.id,
      title,
    );
  };
  if (opts.gamma && opts.gammaFirst) link('l-gamma', gamma.id, downG.id, opts.gammaTitle ?? 'Charge SECRET-D8');
  link('l-alpha', alpha.id, downA.id, 'Charge SECRET-D8');
  if (opts.gamma && !opts.gammaFirst) link('l-gamma', gamma.id, downG.id, opts.gammaTitle ?? 'Charge SECRET-D8');
  s.tx(() => s.record({ projectId: alpha.id, entityKind: 'link', entityId: 'l-alpha', action: 'created', data: { fromId: downA.id, toId: 'objet-de-b', kind: 'depends_on', toProjectId: beta.id } }));
  if (opts.gamma) s.tx(() => s.record({ projectId: gamma.id, entityKind: 'link', entityId: 'l-gamma', action: 'created', data: { fromId: downG.id, toId: 'objet-de-b', kind: 'depends_on', toProjectId: beta.id } }));
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { app, alpha, beta, gamma, downA, owner };
}

describe('SEC E — charge D8 : jamais celle d’un autre lien vers le même objet', () => {
  it('LIEN RETIRÉ — lien d’Alpha supprimé, lien de Gamma (illisible) vers le même objet : repli neutre pour le lecteur d’Alpha et pour le propriétaire', async () => {
    const w = await twoLinks({ gamma: true });
    await w.app.call('links.delete', { id: 'l-alpha' }); // propriétaire : extrémité d'Alpha partie en CASCADE
    expect(await summaryOf(w.app, w.alpha.id)).toBe('Suppression d’un lien'); // propriétaire : rien de la charge du lien de Gamma
    await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    const summary = await summaryOf(w.app, w.alpha.id);
    const hist = await w.app.call('history.list', { projectId: w.alpha.id });
    const deps = await w.app.call('portfolio.dependencies', { today, projectId: w.alpha.id });
    expect(JSON.stringify(hist)).not.toContain('SECRET-D8'); // l'historique ne joint plus rien (lien retiré)
    expect(JSON.stringify(deps)).not.toContain('SECRET-D8');
    // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à ce compte l'événement du lien (une extrémité non lue) ; la dernière activité est le dernier événement qu'il lui garde.
    expect(summary).toBe(`Création : ${w.downA.ref} « Action Alpha »`);
    await expect(w.app.call('projects.get', { id: w.gamma.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 60_000);

  it('LIEN RETIRÉ, témoin — même scénario sans lien de Gamma : repli neutre', async () => {
    const w = await twoLinks({ gamma: false });
    await w.app.call('links.delete', { id: 'l-alpha' });
    await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à ce compte l'événement du lien (une extrémité non lue) ; la dernière activité est le dernier événement qu'il lui garde.
    expect(await summaryOf(w.app, w.alpha.id)).toBe(`Création : ${w.downA.ref} « Action Alpha »`);
  }, 60_000);

  it('DEUX LIENS VIVANTS — charge de Gamma posée d’abord et différente : le propriétaire reçoit celle du lien d’Alpha, le lecteur d’Alpha aucune', async () => {
    const w = await twoLinks({ gamma: true, gammaTitle: 'Charge SECRET-GAMMA', gammaFirst: true });
    expect(await summaryOf(w.app, w.alpha.id)).toBe(`Création d’un lien : ${w.downA.ref} « Action Alpha » dépend de B-12 « Charge SECRET-D8 » (hors de la copie détenue)`);
    await member(w.app, w.owner.id, 'Lou', [group('portfolio'), readProject(w.alpha.id)]);
    const summary = await summaryOf(w.app, w.alpha.id);
    const hist = await w.app.call('history.list', { projectId: w.alpha.id });
    expect(JSON.stringify(hist)).not.toContain('SECRET-GAMMA');
    expect(summary).not.toContain('SECRET-GAMMA');
    // COORD-FUITES-D268, relance 3, B1 : l'historique ne rend pas à ce compte l'événement du lien (une extrémité non lue) ; la dernière activité est le dernier événement qu'il lui garde.
    expect(summary).toBe(`Création : ${w.downA.ref} « Action Alpha »`);
  }, 60_000);
});

describe('SEC E — charge D8 : mémoire par lien ET objet dans une même synthèse', () => {
  /**
   * Relecture finale (AC-1) : les essais ci-dessus n'appellent `ReadCache.linkEnd` qu'une fois par objet et par synthèse ;
   * une mémoire indexée par l'objet seul (injection J1) y survivait. Ici, trois projets d'une **même** synthèse ont pour
   * dernier événement un lien vers le même objet absent du poste : Alpha et Gamma (liens vivants, charges différentes),
   * Zeta (lien retiré). Quel que soit l'ordre de calcul des lignes, une mémoire par objet seul sert à au moins deux lignes
   * la charge (ou l'absence de charge) d'un autre lien.
   */
  it('TROIS LIENS, UNE SYNTHÈSE — chaque ligne cite la charge de son propre lien ; le lien retiré, aucune (mode individuel et propriétaire)', async () => {
    const app = await workspace();
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const s = app.requireSession();
    const projects: Record<string, { id: string; downRef: string }> = {};
    for (const name of ['Alpha', 'Gamma', 'Zeta']) {
      const p = await app.call('projects.create', { name, methodKey: 'builtin.simple' });
      const down = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: `Action ${name}` });
      const linkId = `l-${name.toLowerCase()}`;
      s.db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, 'objet-de-b', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, linkId, p.id, down.id);
      s.db.run(
        `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
         VALUES (?, 'objet-de-b', ?, 'B-12', ?, 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
        linkId,
        beta.id,
        `Charge du lien ${name}`,
      );
      s.tx(() => s.record({ projectId: p.id, entityKind: 'link', entityId: linkId, action: 'created', data: { fromId: down.id, toId: 'objet-de-b', kind: 'depends_on', toProjectId: beta.id } }));
      projects[name] = { id: p.id, downRef: down.ref };
    }
    await app.call('links.delete', { id: 'l-zeta' }); // extrémité de Zeta partie en CASCADE ; Alpha et Gamma visent encore l'objet
    const live = (name: string) => `Création d’un lien : ${projects[name]!.downRef} « Action ${name} » dépend de B-12 « Charge du lien ${name} » (hors de la copie détenue)`;
    const expected = { Alpha: live('Alpha'), Gamma: live('Gamma'), Zeta: 'Suppression d’un lien' };
    const summaries = async (includeClosed: boolean) => {
      const rows = (await app.call('portfolio.overview', { today, includeClosed })).rows;
      return Object.fromEntries(Object.entries(projects).map(([name, p]) => [name, rows.find((r) => r.projectId === p.id)!.lastActivity?.summary]));
    };
    expect(await summaries(false)).toEqual(expected); // mode individuel
    expect(await summaries(true)).toEqual(expected);
    await app.call('access.enableTeam', { confirm: true });
    expect(await summaries(false)).toEqual(expected); // propriétaire en équipe
    expect(await summaries(true)).toEqual(expected);
  }, 60_000);
});

describe('SEC E — non-régressions : synthèse inchangée pour qui lit tout', () => {
  it('propriétaire en équipe et lecteur de tout l’espace : synthèse égale au mode individuel (résumé compris)', async () => {
    const w = await crossProject();
    expect(await w.app.call('portfolio.overview', { today })).toEqual(w.individual);
    await member(w.app, w.owner.id, 'Tout', [group('projects'), group('portfolio'), group('history'), readAll]);
    expect(await w.app.call('portfolio.overview', { today })).toEqual(w.individual);
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(await w.app.call('portfolio.overview', { today })).toEqual(w.individual);
  }, 60_000);

  it('mode individuel : résumés d’un objet et d’un lien du même projet inchangés', async () => {
    const app = await workspace();
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action A' });
    expect(await summaryOf(app, alpha.id)).toBe(`Création : ${a.ref} « Action A »`);
    const b = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action B' });
    await app.call('links.create', { projectId: alpha.id, fromId: a.id, toId: b.id, kind: 'depends_on' });
    expect(await summaryOf(app, alpha.id)).toBe(`Création d’un lien : ${a.ref} « Action A » dépend de ${b.ref} « Action B »`);
  }, 60_000);
});

describe('CORR-AUDIT-47 point 1 — le résumé d’un événement n’est cité qu’à qui lit son objet', () => {
  const readObject = (objectId: string): AccessPermission => ({ grant: READ, scope: { kind: 'object', objectId } });

  /** Tableau libre (Méthode vierge sans flux) : une carte lue par Tia (L1), une carte qu'elle ne lit pas (L2). */
  async function libre() {
    const app = await workspace();
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
    const def = structuredClone(draft.definition) as MethodDefinition;
    delete (def.objectTypes[0] as { workflow?: string }).workflow;
    def.workflows = [];
    await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
    await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'essai.libre' });
    const lue = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte lue' });
    const cachee = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte cachée' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const tia = await member(app, owner.id, 'Tia', [group('portfolio'), readHistory(alpha.id), readCard(alpha.id), readObject(lue.id)]);
    return { app, alpha, lue, cachee, owner, tia };
  }
  const source = (name: string) => {
    const dir = join(env.root, 'sources');
    mkdirSync(dir, { recursive: true });
    const p = join(dir, name);
    writeFileSync(p, 'contenu');
    return p;
  };

  /** Le propriétaire écrit, puis Tia lit la synthèse (les deux comptes alternent sur le même poste). */
  async function asTia(w: Awaited<ReturnType<typeof libre>>, write: () => Promise<unknown>) {
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    await write();
    const full = await summaryOf(w.app, w.alpha.id);
    await w.app.call('access.selectAccount', { accountId: w.tia.id });
    return { full, seen: await summaryOf(w.app, w.alpha.id) };
  }

  it('carte non lue : pièce jointe, étiquette, commentaire et placement ne livrent ni nom, ni référence', async () => {
    const w = await libre();
    await expect(w.app.call('items.get', { id: w.cachee.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const col = (await w.app.call('access.selectAccount', { accountId: w.owner.id }), (await w.app.call('board.createColumn', { projectId: w.alpha.id, viewKey: 'kanban', label: 'Colonne secrète', rank: 'K' })).columns[0]!);
    const label = (await w.app.call('label.create', { projectId: w.alpha.id, name: 'Licenciement', color: 'orange' })).labels[0]!;
    const cases: [string, () => Promise<unknown>, string][] = [
      ['pièce jointe', () => w.app.call('cardfile.add', { itemId: w.cachee.id, sourcePath: source('salaires-direction.pdf') }), 'salaires-direction'],
      ['étiquette', () => w.app.call('label.attach', { itemId: w.cachee.id, labelId: label.id }), 'Licenciement'],
      ['commentaire', () => w.app.call('comment.add', { itemId: w.cachee.id, text: 'Texte du commentaire' }), w.cachee.ref],
      ['placement', () => w.app.call('board.placeCard', { itemId: w.cachee.id, viewKey: 'kanban', columnId: col.id }), w.cachee.ref],
    ];
    for (const [genre, write, secret] of cases) {
      const { full, seen } = await asTia(w, write);
      expect(full, `${genre} : le propriétaire voit le résumé`).toContain(secret);
      expect(seen, `${genre} : Tia ne lit pas la carte`).not.toContain(secret);
      expect(seen, `${genre} : Tia ne lit pas la carte`).not.toContain('Carte cachée');
    }
  }, 120_000);

  it('carte lue : le résumé reste montré à Tia', async () => {
    const w = await libre();
    const { seen } = await asTia(w, () => w.app.call('comment.add', { itemId: w.lue.id, text: 'Texte' }));
    expect(seen).toBe(`Commentaire ajouté sur ${w.lue.ref}`);
    const again = await asTia(w, () => w.app.call('cardfile.add', { itemId: w.lue.id, sourcePath: source('plan.pdf') }));
    expect(again.seen).toContain('plan.pdf');
  }, 120_000);

  it('événement de projet (étiquette créée) : montré au seul lecteur du projet entier', async () => {
    const w = await libre();
    const { full, seen } = await asTia(w, () => w.app.call('label.create', { projectId: w.alpha.id, name: 'Confidentiel-RH', color: 'orange' }));
    expect(full).toContain('Confidentiel-RH');
    expect(seen).not.toContain('Confidentiel-RH');
  }, 120_000);
});
