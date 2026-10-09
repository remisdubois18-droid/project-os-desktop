/**
 * Lot L5-4 — historique, portefeuille et extrémités de remplacement (arbitrage REP-20261009-1030) :
 * - `portfolio.dependencies` ne saute plus un lien dont l'amont est hors de la copie détenue : l'extrémité de
 *   remplacement est construite sur la charge D8 lue en base (`link_ends` — ligne présente et objet absent
 *   d'`items`, même condition que `isReplacementEnd`, MC108), marquée `nature: 'replacement'`, sans nom ni
 *   statut de projet cible, ni type ni dates ;
 * - conflits calculés sur la charge seule (rien au-delà : ni projet, ni dates) ;
 * - `portfolio.targets` ne propose jamais l'extrémité comme cible ; `links.create` vers elle refuse ;
 * - historique : résolution à la lecture (`data.toEnd` joint, `events` en ajout seul), dernière activité du
 *   portefeuille bornée à la charge ;
 * - export `.vsdx` : forme borne avec la charge et la marque « hors de la copie détenue », rien du projet cible.
 * Les lignes `links`/`link_ends` sont insérées directement, comme le fait la pose d'un document `link-end` (D3).
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readerFor } from '../../src/backend/modules/documents/readers';
import type { DependencyEdge, DependencyEnd } from '../../src/core/contracts/api/portfolio';
import type { LinkEnd } from '../../src/core/contracts/entities';
import { isMaskedEnd } from '../../src/core/access/masking';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let outDir: string;
let alpha: { id: string };
let beta: { id: string };
let aval: { id: string; ref: string };

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  outDir = join(env.root, 'exports');
  mkdirSync(outDir, { recursive: true });
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
  aval = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
});
afterEach(() => env.cleanup());

/**
 * Pose un lien `depends_on` d'`aval` vers une cible hors copie, avec sa ligne `link_ends` (charge D8) et,
 * si `event`, l'événement `created` que l'écriture du lien aurait inscrit (`s.record`, même `data` que
 * `links.create` : la résolution de l'extrémité est à la lecture).
 */
function poseEnd(end?: { ref?: string; title?: string; stateLabel?: string | null; category?: string | null; deleted?: number; event?: boolean; linkId?: string; toId?: string }) {
  const linkId = end?.linkId ?? 'l-posed';
  const toId = end?.toId ?? 'objet-de-b';
  const s = app.requireSession();
  s.db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, linkId, alpha.id, aval.id, toId);
  s.db.run(
    `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-10-08T12:00:00Z')`,
    linkId,
    toId,
    beta.id,
    end?.ref ?? 'B-12',
    end?.title ?? 'Fournir le réseau',
    end?.stateLabel === undefined ? 'En cours' : end.stateLabel,
    end?.category === undefined ? 'active' : end.category,
    end?.deleted ?? 0,
  );
  if (end?.event) {
    s.tx(() =>
      s.record({
        projectId: alpha.id,
        entityKind: 'link',
        entityId: linkId,
        action: 'created',
        data: { fromId: aval.id, toId, kind: 'depends_on', toProjectId: beta.id },
      }),
    );
  }
  return linkId;
}

const upstreamOf = (e: DependencyEdge): DependencyEnd => e.upstream;

describe('L5-4 : dépendances avec extrémité de remplacement', () => {
  it('l’arête n’est plus ignorée : extrémité servie avec sa charge (réf/titre/état), marquée, sans projet cible', async () => {
    poseEnd();
    const forProject = await app.call('portfolio.dependencies', { today: '2026-10-09', projectId: alpha.id });
    expect(forProject.edges).toHaveLength(1);
    const e = forProject.edges[0]!;
    expect(e.linkId).toBe('l-posed');
    expect(e.crossProject).toBe(true);
    // Charge D8 seule : référence, titre, état, catégorie, « supprimé » — marquée ; jamais nom/statut de projet ni type ni dates.
    expect(upstreamOf(e)).toEqual({
      itemId: 'objet-de-b',
      ref: 'B-12',
      title: 'Fournir le réseau',
      deleted: false,
      typeLabel: '',
      stateLabel: 'En cours',
      category: 'active',
      start: null,
      due: null,
      projectId: beta.id,
      projectName: 'projet non accessible',
      projectStatus: 'active',
      nature: 'replacement',
    });
    expect(e.downstream).toMatchObject({ itemId: aval.id, ref: aval.ref, projectName: 'Alpha', nature: 'real' });
    expect(isMaskedEnd(e.upstream)).toBe(false);
    // Rien d'autre du projet cible : ni son nom, ni son statut, ni des dates.
    expect(JSON.stringify(e.upstream)).not.toContain('Beta');
    // Vue d'ensemble du portefeuille : même arête servie.
    const all = await app.call('portfolio.dependencies', { today: '2026-10-09' });
    expect(all.edges.map((x) => x.linkId)).toContain('l-posed');
    expect(all.edges.find((x) => x.linkId === 'l-posed')!.upstream.nature).toBe('replacement');
  });

  it('le vrai objet prime : une ligne link_ends périmée (cible présente) n’est pas une extrémité de remplacement', async () => {
    poseEnd();
    // La cible arrive dans `items` (réalignement D4) : la ligne périmée n'est plus servie.
    const real = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Vrai B' });
    const s = app.requireSession();
    s.db.run(`UPDATE links SET to_id = ? WHERE id = 'l-posed'`, real.id);
    const e = (await app.call('portfolio.dependencies', { today: '2026-10-09', projectId: alpha.id })).edges[0]!;
    expect(e.upstream).toMatchObject({ itemId: real.id, title: 'Vrai B', projectName: 'Beta', nature: 'real' });
  });

  it('conflits bornés à la charge : amont annulé ou supprimé servi par la charge, jamais de projet ni de dates', async () => {
    poseEnd({ category: 'cancelled', stateLabel: 'Annulé' });
    poseEnd({ ref: 'B-13', title: 'Poser les baies', deleted: 1, linkId: 'l-posed-2', toId: 'objet-de-b-2' });
    const d = await app.call('portfolio.dependencies', { today: '2026-10-09', projectId: alpha.id });
    expect(d.edges).toHaveLength(2);
    const cancelled = d.edges.find((e) => e.linkId === 'l-posed')!;
    expect(cancelled.conflicts.map((c) => c.kind)).toEqual(['upstream_cancelled']);
    expect(cancelled.conflicts[0]!.message).toContain('B-12 « Fournir le réseau » (hors de la copie détenue)');
    const deleted = d.edges.find((e) => e.linkId === 'l-posed-2')!;
    expect(deleted.conflicts.map((c) => c.kind)).toEqual(['upstream_deleted']);
    // Aucune fuite au-delà de la charge : ni nom de projet cible, ni date (la charge n'en porte pas).
    for (const c of [...cancelled.conflicts, ...deleted.conflicts]) {
      expect(c.message).not.toContain('Beta');
      expect(c.message).not.toMatch(/\d{2}\/\d{2}\/\d{4}/);
    }
    // Synthèse du portefeuille : le conflit est compté sur le projet aval — conséquence en nombre seulement.
    const row = (await app.call('portfolio.overview', { today: '2026-10-09' })).rows.find((r: { projectId: string }) => r.projectId === alpha.id)!;
    expect(row.dependencyConflicts).toBe(2);
  });

  it('portfolio.targets ne propose jamais l’extrémité ; links.create vers elle refuse', async () => {
    poseEnd();
    const aval2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Deuxième action' });
    const all = await app.call('portfolio.targets', { projectId: alpha.id, fromId: aval2.id });
    expect(all.map((t: { itemId: string }) => t.itemId)).not.toContain('objet-de-b');
    // Même interrogée par son titre ou sa référence, la charge n'est jamais proposée comme cible.
    expect(await app.call('portfolio.targets', { projectId: alpha.id, fromId: aval2.id, query: 'réseau' })).toEqual([]);
    expect(await app.call('portfolio.targets', { projectId: alpha.id, fromId: aval2.id, query: 'B-12' })).toEqual([]);
    // Et une création de lien vers l'extrémité refuse : l'objet cible n'existe pas dans la copie détenue.
    await expect(app.call('links.create', { projectId: alpha.id, fromId: aval2.id, toId: 'objet-de-b', kind: 'depends_on' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('export .vsdx : forme borne avec sa charge, marquée « hors de la copie détenue », rien du projet cible', async () => {
    poseEnd();
    const out = join(outDir, 'dependances.vsdx');
    const r = await app.call('portfolio.exportDependenciesVsdx', { today: '2026-10-09', targetPath: out });
    expect(r).toMatchObject({ path: out, nodes: 2, edges: 1 });
    const paragraphs = readerFor(out)!.paragraphs(out);
    expect(paragraphs).toContain('B-12 — Fournir le réseau (hors de la copie détenue)');
    expect(paragraphs).toContain(`${aval.ref} — Action Alpha (Alpha)`);
    expect(paragraphs.join('\n')).not.toContain('Beta');
    expect(existsSync(out)).toBe(true);
  });
});

describe('L5-4 : historique avec extrémité de remplacement', () => {
  it('history.list joint la charge à la lecture (data.toEnd), sans réécrire l’événement', async () => {
    poseEnd({ event: true });
    const list = await app.call('history.list', { projectId: alpha.id });
    const ev = list.find((e) => e.entityKind === 'link' && e.entityId === 'l-posed')!;
    expect(ev.data).toMatchObject({ fromId: aval.id, toId: 'objet-de-b', kind: 'depends_on', toProjectId: beta.id });
    const end = (ev.data as { toEnd?: LinkEnd }).toEnd!;
    expect(end).toEqual({
      itemId: 'objet-de-b',
      projectId: beta.id,
      ref: 'B-12',
      title: 'Fournir le réseau',
      stateLabel: 'En cours',
      category: 'active',
      deleted: false,
      computedAt: '2026-10-08T12:00:00Z',
    });
    // Ajout seul : l'événement stocké ne porte pas la charge (résolution à la lecture seulement).
    const raw = app.requireSession().db.get<{ data: string }>(`SELECT data FROM events WHERE entity_id = 'l-posed'`)!;
    expect(raw.data).not.toContain('toEnd');
    // Une autre lecture (autres params) résout de même ; la charge reste bornée — jamais le nom du projet.
    const all = await app.call('history.list', {});
    const same = all.find((e) => e.entityId === 'l-posed')!;
    expect((same.data as { toEnd?: LinkEnd }).toEnd?.ref).toBe('B-12');
    expect(JSON.stringify(same.data)).not.toContain('Beta');
  });

  it('historique entrant : le lien entrant d’un projet hors copie se lit avec la charge, sans fuite', async () => {
    poseEnd({ event: true });
    // Événement d'un autre projet visant celui-ci (EC-14) : `toProjectId` le rattache — comme si l'événement
    // d'un lien dont la cible est hors copie remontait dans l'historique du projet visé.
    const s = app.requireSession();
    s.tx(() =>
      s.record({
        projectId: beta.id,
        entityKind: 'link',
        entityId: 'l-entrant',
        action: 'created',
        data: { fromId: 'objet-aval-de-b', toId: aval.id, kind: 'depends_on', toProjectId: alpha.id },
      }),
    );
    const incoming = await app.call('history.list', { projectId: alpha.id, includeIncomingLinks: true });
    const ev = incoming.find((e) => e.entityId === 'l-entrant')!;
    // La cible (objet du projet) est dans `items` : pas d'extrémité jointe — rien à résoudre.
    expect((ev.data as { toEnd?: unknown }).toEnd).toBeUndefined();
    // L'événement du lien posé (projet propriétaire) porte lui sa charge résolue.
    const own = incoming.find((e) => e.entityId === 'l-posed')!;
    expect((own.data as { toEnd?: LinkEnd }).toEnd).toMatchObject({ ref: 'B-12', title: 'Fournir le réseau' });
  });

  it('dernière activité du portefeuille : le lien est décrit par la charge, jamais par le projet cible', async () => {
    poseEnd({ event: true });
    const row = (await app.call('portfolio.overview', { today: '2026-10-09' })).rows.find((r: { projectId: string }) => r.projectId === alpha.id)!;
    expect(row.lastActivity?.summary).toBe(`Création d’un lien : ${aval.ref} « Action Alpha » dépend de B-12 « Fournir le réseau » (hors de la copie détenue)`);
    expect(row.lastActivity?.summary).not.toContain('Beta');
  });
});
