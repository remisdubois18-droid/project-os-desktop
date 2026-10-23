/**
 * SEC-2c (REV-IA-3 « Le Journal suit la grille », SEC-5) — Journal de l'espace filtré selon ce que le compte lit.
 *
 * Règle (mode équipe, compte non administrateur) : un événement n'est rendu que si le compte lit son élément — objet :
 * décision `items.get` à blanc (supprimé compris) ; objet absent des tables : seulement au lecteur de tout le projet ;
 * projet : `projects.get` ; lien : les deux extrémités lues ; données qui citent un objet non lu : réduites (comme
 * `reduceObjectEvents` d'`access`) ; événements sans projet : administrateur seul (SEC-5). Le filtrage précède le total,
 * la position (`offset`), la pagination, les filtres de texte et de type, les facettes et l'export CSV ; le contrôle
 * d'intégrité (volume de tout le Journal) est réservé à l'administrateur. Mode individuel et administrateur : résultats
 * strictement égaux à ceux du Journal non filtré (décision des écritures de service retirée le temps de l'appel témoin).
 *
 * Configuration (modèle actuel des rôles, la grille n'étant pas encore construite ; sonde du 2026-10-23) : Rémi a
 * « Historique et journal : lire » sur l'espace et lit seulement les actions du projet Travaux ; Léa lit tout le projet
 * Travaux (lectures attribuées sur ce projet) ; Marc est administrateur.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { AuditEvent } from '../../src/core/contracts/api/backup';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PW = 'mot-de-passe-de-test';
const WS = { kind: 'workspace' } as const;

/** Textes et valeurs propres aux éléments que Rémi ne lit pas : aucun ne doit sortir du Journal. */
const SECRETS = ['Toiture secrète', '98765', '43210', 'Ligne effacée secrète', '55555', 'Projet caché', 'Action cachée', 'Objet disparu secret'];

/** Événement inscrit en SQL (ajout seul, permis par les protections du Journal) : action d'un module inconnu, objet absent… */
function insertEvent(s: WorkspaceSession, e: { id: string; projectId: string | null; kind: string; entityId: string; action: string; changes?: unknown; data?: unknown }) {
  s.db.run(
    `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data)
     VALUES (?, '2026-10-23T08:00:00Z', NULL, 'Marc', ?, ?, ?, ?, ?, ?)`,
    e.id,
    e.projectId,
    e.kind,
    e.entityId,
    e.action,
    JSON.stringify(e.changes ?? []),
    e.data === undefined ? null : JSON.stringify(e.data),
  );
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Structure' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.finance', name: 'Méthode avec budget' });
  const def: MethodDefinition = withRecommendedFinance(draft.definition);
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });

  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey: draft.key });
  const action = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Action visible' });
  const action2 = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Seconde action' });
  const ligne = await app.call('items.create', { projectId: travaux.id, typeKey: 'ligne_budgetaire', title: 'Toiture secrète', fields: { categorie: 'materiel', montant_prevu: 98765 } });
  await app.call('items.update', { id: ligne.id, rev: ligne.rev, fields: { montant_prevu: 43210 } });
  const effacee = await app.call('items.create', { projectId: travaux.id, typeKey: 'ligne_budgetaire', title: 'Ligne effacée secrète', fields: { categorie: 'materiel', montant_prevu: 55555 } });
  await app.call('items.delete', { id: effacee.id, rev: effacee.rev });
  // Lien vers un objet non lu (retiré pour Rémi) ; lien entre deux objets lus (rendu).
  await app.call('links.create', { projectId: travaux.id, fromId: action.id, toId: ligne.id, kind: 'relates' });
  await app.call('links.create', { projectId: travaux.id, fromId: action.id, toId: action2.id, kind: 'relates' });
  const cache = await app.call('projects.create', { name: 'Projet caché', methodKey: 'builtin.simple' });
  const cachee = await app.call('items.create', { projectId: cache.id, typeKey: 'action', title: 'Action cachée' });

  const s = app.requireSession();
  // Objet disparu des tables : rendu seulement au lecteur de tout le projet.
  insertEvent(s, {
    id: 'evt-disparu',
    projectId: travaux.id,
    kind: 'item',
    entityId: 'itm-disparu',
    action: 'updated',
    changes: [{ field: 'title', before: 'Objet disparu secret', after: 'Objet disparu secret (bis)' }],
    data: { ref: 'LB-99', title: 'Objet disparu secret', typeKey: 'ligne_budgetaire' },
  });
  // Action d'un module inconnu sur l'action lue : ses données citent la ligne non lue (réduite pour Rémi), ou la seconde
  // action lue (rendue telle quelle).
  insertEvent(s, { id: 'evt-cite-cachee', projectId: travaux.id, kind: 'item', entityId: action.id, action: 'module.noted', changes: [{ field: 'note', before: null, after: 'Toiture secrète' }], data: { about: ligne.id, note: 'voir Toiture secrète' } });
  insertEvent(s, { id: 'evt-cite-lue', projectId: travaux.id, kind: 'item', entityId: action.id, action: 'module.noted', data: { about: action2.id, note: 'voir la seconde action' } });

  const ids = { travaux: travaux.id, cache: cache.id, action: action.id, action2: action2.id, ligne: ligne.id, effacee: effacee.id, cachee: cachee.id };
  return { app, s, ids, hiddenIds: [ligne.id, effacee.id, cache.id, cachee.id, 'itm-disparu'] };
}

/** Passe l'espace en équipe : Marc (administrateur), Rémi (Journal sur l'espace, actions de Travaux), Léa (tout Travaux). */
async function team(app: BackendApp, ids: { travaux: string }) {
  const marc = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  await app.call('access.selectAccount', { accountId: marc.id });
  const remi = await app.call('access.createAccount', { name: 'Rémi' });
  const lea = await app.call('access.createAccount', { name: 'Léa' });
  const permissions: AccessPermission[] = [
    { grant: { kind: 'group', group: 'history', nature: 'read' }, scope: WS },
    { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: ids.travaux } },
  ];
  const roleRemi = await app.call('access.createRole', { name: 'Rôle de Rémi', permissions });
  await app.call('access.assign', { accountId: remi.id, roleId: roleRemi.id, scope: WS });
  const lecteur = await app.call('access.createRole', { name: 'Lecteur', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: WS }] });
  await app.call('access.assign', { accountId: lea.id, roleId: lecteur.id, scope: { kind: 'project', projectId: ids.travaux } });
  return { marc, remi, lea };
}

async function as(app: BackendApp, accountId: string) {
  await app.call('access.selectAccount', { accountId });
  await app.call('access.status');
}

/** Résultat du Journal non filtré : décision des écritures de service retirée le temps de l'appel (témoin). */
async function unfiltered<T>(s: WorkspaceSession, f: () => Promise<T>): Promise<T> {
  const saved = s.writeAuthorizer;
  s.writeAuthorizer = null;
  try {
    return await f();
  } finally {
    s.writeAuthorizer = saved;
  }
}

const leaks = (text: string, hiddenIds: string[]) => [...SECRETS, ...hiddenIds].filter((x) => text.includes(x));

async function csvOf(app: BackendApp, name: string, params: Record<string, unknown> = {}) {
  const dest = join(env.root, name);
  const r = await app.call('backup.auditExportCsv', { ...params, destination: dest, password: PW });
  const text = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
  return { rows: r.rows, text };
}

/** Appels du Journal comparés au Journal non filtré (mode individuel, administrateur). */
async function journalCalls(app: BackendApp, ids: { travaux: string; action: string }, tag: string) {
  return {
    all: await app.call('backup.auditQuery', { limit: 200 }),
    page: await app.call('backup.auditQuery', { limit: 3, offset: 2 }),
    travaux: await app.call('backup.auditQuery', { projectId: ids.travaux, limit: 200 }),
    espace: await app.call('backup.auditQuery', { projectId: null, limit: 200 }),
    texte: await app.call('backup.auditQuery', { text: 'secrète', limit: 200 }),
    type: await app.call('backup.auditQuery', { elementTypes: ['item:ligne_budgetaire', 'link'], limit: 200 }),
    facettes: await app.call('backup.auditFacets'),
    integrite: await app.call('backup.auditIntegrity'),
    csv: await csvOf(app, `journal-${tag}.csv`),
  };
}

describe('SEC-2c — le Journal de l’espace suit ce que le compte lit (REV-IA-3, SEC-5)', () => {
  it('compte qui lit seulement les actions de Travaux : consultation, compteurs, pagination, filtres, export, facettes, intégrité', async () => {
    const { app, s, ids, hiddenIds } = await setup();
    const { remi } = await team(app, ids);
    await as(app, remi.id);

    // Oracle indépendant du module : événements des deux actions (objets lus), et lien entre elles.
    const linkLu = s.db.get<{ entity_id: string }>(`SELECT entity_id FROM events WHERE entity_kind = 'link' AND data LIKE ?`, `%${ids.action2}%`)!.entity_id;
    const expected = s.db
      .all<{ seq: number }>(`SELECT seq FROM events WHERE (entity_kind = 'item' AND entity_id IN (?, ?)) OR (entity_kind = 'link' AND entity_id = ?) ORDER BY seq DESC`, ids.action, ids.action2, linkLu)
      .map((r) => Number(r.seq));
    expect(expected.length).toBeGreaterThanOrEqual(5);

    // 1. Consultation : seulement les événements des éléments lus ; aucun événement sans projet (SEC-5) ; total cohérent.
    const page = await app.call('backup.auditQuery', { limit: 200 });
    expect(page.events.map((e) => e.seq)).toEqual(expected);
    expect(page.total).toBe(expected.length);
    expect(leaks(JSON.stringify(page.events), hiddenIds)).toEqual([]);
    expect(page.events.filter((e) => e.projectId === null)).toEqual([]);

    // 2. Données réduites : l'action inconnue qui cite la ligne non lue est rendue sans changements ni données citées ;
    // celle qui cite la seconde action (lue) reste telle quelle.
    const reduced = page.events.find((e) => e.id === 'evt-cite-cachee')!;
    expect(reduced.changes).toEqual([]);
    expect(reduced.data).toEqual({ summary: 'Événement « module.noted » : détail non présenté (il désigne un élément que ce compte ne lit pas)' });
    expect(page.events.find((e) => e.id === 'evt-cite-lue')!.data).toEqual({ about: ids.action2, note: 'voir la seconde action' });

    // 3. Pagination : chaque page d'un événement rend le suivant des visibles, total constant ; au-delà, rien.
    const pages: number[] = [];
    for (let offset = 0; offset < expected.length; offset++) {
      const p = await app.call('backup.auditQuery', { limit: 1, offset });
      expect(p.total).toBe(expected.length);
      pages.push(...p.events.map((e) => e.seq));
    }
    expect(pages).toEqual(expected);
    const beyond = await app.call('backup.auditQuery', { limit: 50, offset: expected.length });
    expect({ total: beyond.total, events: beyond.events.length }).toEqual({ total: expected.length, events: 0 });

    // 4. Filtres : projet non lu, texte d'un élément non lu (même cité par un événement rendu réduit), type non lu, et
    // événements sans projet — aucun total qui trahisse leur existence ; filtres sur ce qui est lu, cohérents.
    for (const params of [{ projectId: ids.cache }, { text: 'Toiture' }, { text: ids.ligne }, { elementTypes: ['item:ligne_budgetaire'] }, { projectId: null }, { text: 'Rémi' }]) {
      const r = await app.call('backup.auditQuery', { ...params, limit: 200 });
      expect({ params, total: r.total, events: r.events.length }).toEqual({ params, total: 0, events: 0 });
    }
    const parTexte = await app.call('backup.auditQuery', { text: 'seconde action', limit: 200 });
    expect(parTexte.events.map((e) => e.id).sort()).toEqual(page.events.filter((e) => JSON.stringify(e).includes('seconde action') || e.subject.includes('Seconde action')).map((e) => e.id).sort());
    expect(parTexte.total).toBe(parTexte.events.length);
    expect(parTexte.total).toBeGreaterThan(0);
    const parType = await app.call('backup.auditQuery', { elementTypes: ['link'], limit: 200 });
    expect(parType.events.map((e) => e.entityId)).toEqual([linkLu]);
    expect(parType.total).toBe(1);

    // 5. Export CSV : les mêmes événements que la consultation, rien d'un élément non lu.
    const csv = await csvOf(app, 'journal-remi.csv');
    expect(csv.rows).toBe(expected.length);
    expect(leaks(csv.text, hiddenIds)).toEqual([]);
    const csvTexte = await csvOf(app, 'journal-remi-texte.csv', { text: 'Toiture' });
    expect(csvTexte.rows).toBe(0);

    // 6. Facettes : tirées des seuls événements rendus.
    const facets = await app.call('backup.auditFacets');
    expect(leaks(JSON.stringify(facets), hiddenIds)).toEqual([]);
    expect(facets.projects.map((p) => p.id)).toEqual([ids.travaux]);
    expect(facets.elementTypes.map((t) => t.value)).toEqual(['item:action', 'link']);
    expect(facets.hasWorkspaceEvents).toBe(false);
    const authors = new Set(page.events.map((e) => e.actorId).filter((x): x is string => !!x));
    expect(facets.actors.map((a) => a.id).sort()).toEqual([...authors].sort());

    // 7. Contrôle d'intégrité (volume et numéros de tout le Journal) : réservé à l'administrateur.
    await expect(app.call('backup.auditIntegrity')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  }, 120_000);

  it('lecteur de tout le projet Travaux : événements du projet rendus tels quels, rien d’autre', async () => {
    const { app, s, ids } = await setup();
    const { lea } = await team(app, ids);
    const admin = await app.call('backup.auditQuery', { projectId: ids.travaux, limit: 200 });
    await as(app, lea.id);
    const page = await app.call('backup.auditQuery', { projectId: ids.travaux, limit: 200 });
    // Mêmes événements, mêmes données (budget, objet disparu, action citant la ligne) que pour l'administrateur.
    expect(page).toEqual(admin);
    expect(page.events.some((e) => e.entityId === 'itm-disparu')).toBe(true);
    expect(page.events.find((e) => e.id === 'evt-cite-cachee')!.data).toEqual({ about: ids.ligne, note: 'voir Toiture secrète' });
    // Le projet caché et les événements sans projet ne sont pas rendus (Léa ne lit que Travaux).
    expect(['Projet caché', 'Action cachée', ids.cache, ids.cachee].filter((x) => JSON.stringify(page.events).includes(x))).toEqual([]);
    expect(s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', ids.travaux)!.n).toBe(page.total);
  }, 120_000);

  it('mode individuel puis administrateur : résultats strictement égaux au Journal non filtré', async () => {
    const { app, s, ids } = await setup();
    // Mode individuel.
    const individual = await journalCalls(app, ids, 'individuel');
    const individualRef = await unfiltered(s, () => journalCalls(app, ids, 'individuel-ref'));
    expect(individual).toEqual(individualRef);
    expect(individual.all.total).toBe(Number(s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n));

    // Administrateur en mode équipe.
    const { marc } = await team(app, ids);
    await as(app, marc.id);
    const admin = await journalCalls(app, ids, 'admin');
    const adminRef = await unfiltered(s, () => journalCalls(app, ids, 'admin-ref'));
    expect(admin).toEqual(adminRef);
    expect(admin.espace.total).toBeGreaterThan(0);
    expect(admin.all.events.some((e: AuditEvent) => e.projectId === ids.cache)).toBe(true);
  }, 120_000);

  it('coût : Journal de quelques milliers d’événements, filtrage par lots', async () => {
    const { app, s, ids } = await setup();
    // 4 000 événements : un sur quatre sur l'action lue, les autres sur la ligne non lue, le projet caché et sans projet.
    s.db.transaction(() => {
      for (let i = 0; i < 4000; i++) {
        const cases: [string | null, string][] = [
          [ids.travaux, ids.action],
          [ids.travaux, ids.ligne],
          [ids.cache, ids.cachee],
          [null, 'compte-x'],
        ];
        const [projectId, entityId] = cases[i % 4]!;
        insertEvent(s, { id: `evt-charge-${i}`, projectId, kind: projectId ? 'item' : 'access_account', entityId, action: 'updated', changes: [{ field: 'n', before: i, after: i + 1 }] });
      }
    });
    const { remi, marc } = await team(app, ids);
    await as(app, marc.id);
    let t = performance.now();
    const adminPage = await app.call('backup.auditQuery', { limit: 50 });
    const adminMs = performance.now() - t;
    t = performance.now();
    await csvOf(app, 'journal-charge-admin.csv');
    const adminCsvMs = performance.now() - t;
    await as(app, remi.id);
    t = performance.now();
    const page = await app.call('backup.auditQuery', { limit: 50 });
    const queryMs = performance.now() - t;
    t = performance.now();
    const last = await app.call('backup.auditQuery', { limit: 50, offset: page.total - 10 });
    const lastMs = performance.now() - t;
    t = performance.now();
    await app.call('backup.auditFacets');
    const facetsMs = performance.now() - t;
    t = performance.now();
    const csv = await csvOf(app, 'journal-charge.csv');
    const csvMs = performance.now() - t;
    const visible = Number(s.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'item' AND entity_id IN (?, ?)`, ids.action, ids.action2)!.n) + 1;
    expect(page.total).toBe(visible);
    expect(last.events.length).toBe(10);
    expect(csv.rows).toBe(visible);
    console.log('SEC-2c coût', JSON.stringify({ evenements: adminPage.total, visibles: page.total, adminMs, adminCsvMs, queryMs, lastMs, facetsMs, csvMs }));
    expect(queryMs).toBeLessThan(5_000);
  }, 120_000);
});
