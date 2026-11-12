/**
 * D3 (UC-16, UC-37, UC-42) : `board.setDone` et `board.getDone` sur l'API réelle et une base temporaire. La marque est un
 * repère du tableau (D-66) rangé dans la table `board_done` du module `boards` : `Item` et `items.*` ne changent pas. Méthodes
 * d'essai publiées par l'API : un type sans étapes dans une vue Kanban, un type sans étapes sans vue Kanban ; la Méthode
 * simple (type à étapes) ; le « Tableau libre » fourni. Les opérations forgées au rejeu sont dans `d3-terminee-deux-postes`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const PW = 'mot-de-passe-de-test';
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function publishFree(app: BackendApp, key: string, withKanban: boolean): Promise<void> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: key });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  if (!withKanban) def.views = def.views.filter((v) => v.kind !== 'kanban');
  await app.call('methods.updateDraft', { key, version: draft.version, definition: def });
  await app.call('methods.publish', { key, version: draft.version });
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  await publishFree(app, 'essai.libre', true);
  await publishFree(app, 'essai.sansvue', false);
  const libre = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const autre = await app.call('projects.create', { name: 'Autre libre', methodKey: 'essai.libre' });
  const fixe = await app.call('projects.create', { name: 'Tableau à étapes', methodKey: 'builtin.simple' });
  const sansvue = await app.call('projects.create', { name: 'Sans tableau', methodKey: 'essai.sansvue' });
  const fourni = await app.call('projects.create', { name: 'Tableau fourni', methodKey: 'builtin.board' });
  const card = async (projectId: string, title: string, typeKey = 'action') => (await app.call('items.create', { projectId, typeKey, title }))!;
  return {
    app, libre, autre, fixe, sansvue, fourni, card,
    l1: await card(libre.id, 'Carte 1'), l2: await card(libre.id, 'Carte 2'), a1: await card(autre.id, 'Carte d’un autre projet'),
    f1: await card(fixe.id, 'Étape 1'), s1: await card(sansvue.id, 'Sans tableau'), t1: await card(fourni.id, 'Carte fournie', 'carte'),
  };
}
type World = Awaited<ReturnType<typeof setup>>;

const setDone = (app: BackendApp, itemId: string, done: boolean) => app.call('board.setDone', { itemId, done });
const getDone = (app: BackendApp, projectId: string) => app.call('board.getDone', { projectId });
const doneEvents = async (app: BackendApp, projectId: string) => (await app.call('history.list', { projectId, limit: 300 })).filter((e) => e.action === 'board.doneChecked' || e.action === 'board.doneUnchecked');
const summaryOf = (e: { data: unknown }) => (e.data as { summary: string }).summary;
const rowsOf = (app: BackendApp) => app.requireSession().db.all<{ item_id: string; project_id: string; created_at: string; created_by: string }>('SELECT * FROM board_done ORDER BY item_id');

describe('cocher et décocher (a)', () => {
  it('cocher : la carte figure dans getDone, la fiche de la carte est identique (rev, updatedAt, updatedBy) ; décocher : elle disparaît', async () => {
    const { app, libre, l1 } = await setup();
    expect(await getDone(app, libre.id)).toEqual({ projectId: libre.id, done: [] });
    const before = await app.call('items.get', { id: l1.id });
    const res = await setDone(app, l1.id, true);
    expect(res).toMatchObject({ projectId: libre.id, done: [{ itemId: l1.id }] });
    expect((await getDone(app, libre.id)).done.map((d) => d.itemId)).toEqual([l1.id]);
    expect(await app.call('items.get', { id: l1.id })).toEqual(before);
    expect((await app.call('items.get', { id: l1.id })).rev).toBe(before.rev);
    await setDone(app, l1.id, false);
    expect((await getDone(app, libre.id)).done).toEqual([]);
    expect(await app.call('items.get', { id: l1.id })).toEqual(before);
    expect(rowsOf(app)).toEqual([]);
  });
  it('même valeur : aucune écriture, aucun événement ; double envoi : un seul événement', async () => {
    const { app, libre, l1 } = await setup();
    await setDone(app, l1.id, false);
    expect(await doneEvents(app, libre.id)).toHaveLength(0);
    await setDone(app, l1.id, true);
    const at = rowsOf(app)[0]!.created_at;
    await setDone(app, l1.id, true);
    expect(await doneEvents(app, libre.id)).toHaveLength(1);
    expect(rowsOf(app)[0]!.created_at).toBe(at);
    await setDone(app, l1.id, false);
    await setDone(app, l1.id, false);
    expect(await doneEvents(app, libre.id)).toHaveLength(2);
  });
  it('getDone : trié par carte, avec l’instant de la marque ; seules les cartes du projet', async () => {
    const { app, libre, autre, l1, l2, a1 } = await setup();
    await setDone(app, l2.id, true);
    await setDone(app, l1.id, true);
    await setDone(app, a1.id, true);
    const done = (await getDone(app, libre.id)).done;
    expect(done.map((d) => d.itemId)).toEqual([l1.id, l2.id].sort());
    for (const d of done) expect(d.doneAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect((await getDone(app, autre.id)).done.map((d) => d.itemId)).toEqual([a1.id]);
  });
  it('le « Tableau libre » fourni : la case est offerte à ses cartes', async () => {
    const { app, fourni, t1 } = await setup();
    await setDone(app, t1.id, true);
    expect((await getDone(app, fourni.id)).done.map((d) => d.itemId)).toEqual([t1.id]);
  });
});

describe('refus en français, rien d’écrit (b)', () => {
  it('type à étapes : refusé avec la phrase de la méthode', async () => {
    const { app, f1 } = await setup();
    const e = await rejected(setDone(app, f1.id, true), 'VALIDATION');
    expect(e.message).toBe('Cette carte suit les statuts de la méthode : elle se termine en changeant de statut.');
    expect(rowsOf(app)).toEqual([]);
  });
  it('type sans vue Kanban dans la méthode : refusé (une marque n’existe que sur un tableau)', async () => {
    const { app, s1 } = await setup();
    const e = await rejected(setDone(app, s1.id, true), 'VALIDATION');
    expect(e.message).toBe('Cette carte n’est sur aucun tableau de ce projet.');
    expect(rowsOf(app)).toEqual([]);
  });
  it('carte supprimée : refusée ; restaurée, elle garde sa marque', async () => {
    const { app, libre, l1 } = await setup();
    await setDone(app, l1.id, true);
    const g = await app.call('items.get', { id: l1.id });
    const del = await app.call('items.delete', { id: l1.id, rev: g.rev });
    await rejected(setDone(app, l1.id, false), 'IMMUTABLE');
    expect(rowsOf(app)).toHaveLength(1);
    await app.call('items.restore', { id: l1.id, rev: del.rev });
    expect((await getDone(app, libre.id)).done.map((d) => d.itemId)).toEqual([l1.id]);
  });
  it('carte supprimée : getDone rend encore sa ligne (l’écran garde l’intersection avec les cartes affichées)', async () => {
    const { app, libre, l1 } = await setup();
    await setDone(app, l1.id, true);
    const g = await app.call('items.get', { id: l1.id });
    await app.call('items.delete', { id: l1.id, rev: g.rev });
    expect((await getDone(app, libre.id)).done.map((d) => d.itemId)).toEqual([l1.id]);
  });
  it('projet clôturé ou archivé : refusé sans rien écrire', async () => {
    const { app, libre, l1, l2 } = await setup();
    await setDone(app, l1.id, true);
    const p = (await app.call('projects.get', { id: libre.id })).project;
    const closed = await app.call('projects.close', { id: libre.id, rev: p.rev, kind: 'approved', comment: 'Projet terminé, bilan fait.' });
    await rejected(setDone(app, l2.id, true), 'FORBIDDEN');
    await rejected(setDone(app, l1.id, false), 'FORBIDDEN');
    await app.call('projects.archive', { id: libre.id, rev: closed.rev });
    await rejected(setDone(app, l2.id, true), 'FORBIDDEN');
    expect(rowsOf(app).map((r) => r.item_id)).toEqual([l1.id]);
  });
  it('carte inconnue et formes hostiles : NOT_FOUND sans écriture ; vide et plus de 64 signes : refus du schéma', async () => {
    const { app } = await setup();
    for (const id of ['inconnue', '../x', '..\\x', 'x'.repeat(64), 'a\u0000b']) await rejected(setDone(app, id, true), 'NOT_FOUND');
    await rejected(app.call('board.setDone', { itemId: '', done: true }), 'VALIDATION');
    await rejected(app.call('board.setDone', { itemId: 'x'.repeat(65), done: true }), 'VALIDATION');
    expect(rowsOf(app)).toEqual([]);
  });
  it('done non booléen et champ en trop : refus du schéma, rien d’écrit, la file n’est pas arrêtée', async () => {
    const { app, libre, l1 } = await setup();
    for (const bad of ['false', 0, 1, null, undefined, 'true']) await rejected(app.call('board.setDone', { itemId: l1.id, done: bad as never }), 'VALIDATION');
    await rejected(app.call('board.setDone', { itemId: l1.id, done: true, projectId: libre.id } as never), 'VALIDATION');
    expect(rowsOf(app)).toEqual([]);
    await setDone(app, l1.id, true);
    expect(rowsOf(app)).toHaveLength(1);
  });
  it('carte d’un autre projet : la ligne porte le projet de la carte, jamais un paramètre ; getDone d’un projet hostile ou inconnu : refus', async () => {
    const { app, libre, autre, a1 } = await setup();
    await setDone(app, a1.id, true);
    expect(rowsOf(app)).toMatchObject([{ item_id: a1.id, project_id: autre.id }]);
    expect((await getDone(app, libre.id)).done).toEqual([]);
    await rejected(getDone(app, 'inconnu'), 'NOT_FOUND');
    await rejected(getDone(app, '../x'), 'NOT_FOUND');
    await rejected(app.call('board.getDone', { projectId: '' }), 'VALIDATION');
    await rejected(app.call('board.getDone', { projectId: libre.id, extra: 1 } as never), 'VALIDATION');
  });
});

describe('les autres écritures de la carte ne touchent pas la marque (c)', () => {
  it('items.update, items.reorder, board.placeCard, items.delete puis items.restore : la marque reste ; elle ne gêne aucune', async () => {
    const { app, libre, l1 } = await setup();
    const col = (await app.call('board.createColumn', { projectId: libre.id, viewKey: 'kanban', label: 'À faire', rank: 'K' })).columns[0]!;
    await setDone(app, l1.id, true);
    const g = await app.call('items.get', { id: l1.id });
    const upd = await app.call('items.update', { id: l1.id, rev: g.rev, title: 'Carte 1 modifiée' });
    await app.call('items.reorder', { id: l1.id, rank: 'M' });
    await app.call('board.placeCard', { itemId: l1.id, viewKey: 'kanban', columnId: col.id });
    expect((await getDone(app, libre.id)).done.map((d) => d.itemId)).toEqual([l1.id]);
    const cur = await app.call('items.get', { id: l1.id });
    const del = await app.call('items.delete', { id: l1.id, rev: cur.rev });
    await app.call('items.restore', { id: l1.id, rev: del.rev });
    expect((await getDone(app, libre.id)).done.map((d) => d.itemId)).toEqual([l1.id]);
    expect(upd.rev).toBeGreaterThan(g.rev);
    await setDone(app, l1.id, false);
    expect((await getDone(app, libre.id)).done).toEqual([]);
  });
});

describe('droits (d)', () => {
  async function team() {
    const x = await setup();
    const { app, libre, fixe } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const accounts: Record<string, string> = {};
    for (const p of await app.call('access.presets')) {
      const acc = await app.call('access.createAccount', { name: `Compte ${p.name}` });
      const role = await app.call('access.createRole', { name: `Rôle ${p.name}`, fromPreset: p.key });
      const scopes = p.key === 'administrateur' ? [WS] : [libre, fixe].map((project) => ({ kind: 'project' as const, projectId: project.id }));
      for (const scope of scopes) await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      accounts[p.key] = acc.id;
    }
    const as = (key: string) => app.call('access.selectAccount', { accountId: accounts[key]! });
    const scoped = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    return { ...x, as, scoped, owner: status.currentAccount! };
  }
  it('administrateur, Responsable de projet et Contributeur cochent et décochent ; Valideur et Observateur sont refusés, rien d’écrit', async () => {
    const { app, libre, l1, as } = await team();
    for (const role of ['administrateur', 'responsable-projet', 'contributeur']) {
      await as(role);
      await setDone(app, l1.id, true);
      expect((await getDone(app, libre.id)).done).toHaveLength(1);
      await setDone(app, l1.id, false);
    }
    await as('administrateur');
    await setDone(app, l1.id, true);
    for (const role of ['valideur', 'observateur']) {
      await as(role);
      await rejected(setDone(app, l1.id, false), 'FORBIDDEN');
    }
    await as('administrateur');
    expect(rowsOf(app).map((r) => r.item_id)).toEqual([l1.id]);
  });
  it('aperçu des droits (ce que lit l’écran) : la case est offerte à l’administrateur, au Responsable de projet et au Contributeur, pas aux autres ; les marques se lisent pour qui lit le projet', async () => {
    const { app, libre, as } = await team();
    const decision = async (method: string) => (await app.call('access.myPermissions', { projectId: libre.id })).capabilities.find((c) => c.method === method)?.decision;
    for (const role of ['administrateur', 'responsable-projet', 'contributeur']) {
      await as(role);
      expect(['granted', 'always'], `${role} : board.setDone`).toContain(await decision('board.setDone'));
      expect(['granted', 'always'], `${role} : board.getDone`).toContain(await decision('board.getDone'));
    }
    for (const role of ['valideur', 'observateur']) {
      await as(role);
      expect(['granted', 'always'], `${role} : board.setDone`).not.toContain(await decision('board.setDone'));
    }
    await as('observateur');
    expect(['granted', 'always']).toContain(await decision('board.getDone'));
  });
  it('lecture : l’Observateur lit les marques ; un compte à lecture limitée (type, objet, règle « @moi ») ne les voit pas et ne peut pas cocher', async () => {
    const { app, libre, l1, f1, scoped, as, owner } = await team();
    const byType = await scoped('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const byObject = await scoped('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: f1.id } }]);
    const byRule = await scoped('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }]);
    await as('administrateur');
    await setDone(app, l1.id, true);
    await as('observateur');
    expect((await getDone(app, libre.id)).done).toHaveLength(1);
    for (const id of [byType, byObject, byRule]) {
      await app.call('access.selectAccount', { accountId: id });
      await rejected(getDone(app, libre.id), 'FORBIDDEN');
      await rejected(setDone(app, l1.id, false), 'FORBIDDEN');
    }
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(rowsOf(app)).toHaveLength(1);
  });
  it('compte à lecture partielle avec une action désignée : refusé (liste fermée des écritures permises)', async () => {
    const { app, libre, l1, l2, scoped, owner } = await team();
    const scope = { kind: 'project' as const, projectId: libre.id };
    const partial = await scoped('Partiel', [
      { grant: { kind: 'capability', method: 'board.setDone' }, scope },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: l2.id } },
      { grant: { kind: 'capability', method: 'items.list' }, scope },
    ]);
    await app.call('access.selectAccount', { accountId: partial });
    await rejected(setDone(app, l1.id, true), 'FORBIDDEN');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(rowsOf(app)).toEqual([]);
  });
  it('carte d’un projet où l’on n’a pas le droit d’écrire : refus de droit, aucune écriture', async () => {
    const { app, a1, as } = await team();
    await as('contributeur');
    await rejected(setDone(app, a1.id, true), 'FORBIDDEN');
    await as('administrateur');
    expect(rowsOf(app)).toEqual([]);
  });
  it('mode individuel : aucun droit évalué', async () => {
    const { app, libre, l1 } = await setup();
    await setDone(app, l1.id, true);
    expect((await getDone(app, libre.id)).done).toHaveLength(1);
  });
});

describe('Journal (e)', () => {
  it('libellés français, phrase avec l’ancien et le nouvel état, la référence seule (jamais le titre), aucun changes', async () => {
    const { app, libre, l1 } = await setup();
    await setDone(app, l1.id, true);
    await setDone(app, l1.id, false);
    const ev = (await doneEvents(app, libre.id)).reverse();
    expect(ev.map(summaryOf)).toEqual([`${l1.ref} : case « Terminé » cochée (non → oui)`, `${l1.ref} : case « Terminé » décochée (oui → non)`]);
    for (const e of ev) {
      expect(e.changes).toEqual([]);
      expect(e.entityKind).toBe('board');
      expect(e.entityId).toBe(l1.id);
      expect(JSON.stringify(e.data)).not.toContain('Carte 1');
      expect(JSON.stringify(e.data)).not.toMatch(UUID.source.replace(/\\/g, '\\'));
      expect(Object.keys(e.data as object).sort()).toEqual(['ref', 'summary']);
    }
    const { journalActionText } = await import('../../src/core/journal/action-labels');
    expect(journalActionText('board.doneChecked', 'board')).toBe('Case « Terminé » cochée');
    expect(journalActionText('board.doneUnchecked', 'board')).toBe('Case « Terminé » décochée');
  });
  it('Journal de l’espace et export CSV : le sujet est la phrase française, jamais un identifiant', async () => {
    const { app, libre, l1 } = await setup();
    await setDone(app, l1.id, true);
    const page = await app.call('backup.auditQuery', { projectId: libre.id, limit: 200 });
    const e = page.events.find((x) => x.action === 'board.doneChecked')!;
    expect(e.subject).toBe(`${l1.ref} : case « Terminé » cochée (non → oui)`);
    expect(e.subject).not.toMatch(UUID);
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const dest = join(env.root, 'journal.csv');
    await app.call('backup.auditExportCsv', { projectId: libre.id, destination: dest, password: PW });
    const text = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
    const row = text.trim().split('\r\n').find((l) => l.includes('board.doneChecked'))!;
    const cells = row.split(';');
    expect(cells[6]).toBe(`${l1.ref} : case « Terminé » cochée (non → oui)`);
    expect(cells[7]).toBe('Case « Terminé » cochée');
    expect(cells[6]).not.toMatch(UUID);
  });
  it('portefeuille : l’activité cite la phrase pour un lecteur de la carte', async () => {
    const { app, l1 } = await setup();
    await setDone(app, l1.id, true);
    const overview = await app.call('portfolio.overview', { today: '2026-10-29' });
    const rows = JSON.stringify(overview);
    expect(rows).toContain('case « Terminé » cochée');
  });
});

describe('lecture partielle et résumé d’événement (g) — leçon 1', () => {
  async function limited() {
    const x = await setup();
    const { app, libre, l1, l2 } = x;
    const status = await app.call('access.enableTeam', { confirm: true });
    const owner = status.currentAccount!;
    const mk = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    // Lit seulement la carte 2 (portée « objet ») : ne lit pas la carte 1 cochée.
    const byObject = await mk('Par objet', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: l2.id } }, { grant: { kind: 'capability', method: 'portfolio.overview' }, scope: WS }]);
    const byType = await mk('Par type', [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'inexistant' } }, { grant: { kind: 'capability', method: 'portfolio.overview' }, scope: WS }]);
    const byRule = await mk('Par règle', [{ grant: { kind: 'nature', nature: 'read' }, scope: WS, rule: { op: 'eq', field: 'responsable', value: '@moi' } }, { grant: { kind: 'capability', method: 'portfolio.overview' }, scope: WS }]);
    await setDone(app, l1.id, true);
    return { ...x, owner, byObject, byType, byRule };
  }
  it('un compte qui ne lit pas la carte ne voit ni sa référence ni son titre dans l’activité, l’historique, le Journal ni le CSV ; un lecteur du projet entier le voit', async () => {
    const { app, libre, l1, owner, byObject, byType, byRule } = await limited();
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const probe = async (id: string, expectVisible: boolean) => {
      await app.call('access.selectAccount', { accountId: id });
      const bag: string[] = [];
      const grab = async (fn: () => Promise<unknown>) => {
        try {
          bag.push(JSON.stringify(await fn()));
        } catch (e) {
          expect(e).toBeInstanceOf(PosError);
        }
      };
      await grab(() => app.call('portfolio.overview', { today: '2026-10-29' }));
      await grab(() => app.call('history.list', { projectId: libre.id, limit: 300 }));
      await grab(() => app.call('backup.auditQuery', { projectId: libre.id, limit: 300 }));
      await grab(async () => {
        const dest = join(env.root, `journal-${id}.csv`);
        await app.call('backup.auditExportCsv', { projectId: libre.id, destination: dest, password: PW });
        return (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
      });
      const text = bag.join('\n');
      if (expectVisible) expect(text).toContain(l1.ref);
      else {
        expect(text, 'référence de la carte').not.toContain('case « Terminé »');
        expect(text, 'titre').not.toContain('Carte 1');
      }
    };
    await probe(owner.id, true);
    for (const id of [byObject, byType, byRule]) await probe(id, false);
    await app.call('access.selectAccount', { accountId: owner.id });
  });
  it('les deux actions ne figurent dans aucune des deux listes OBJECT_CONTENT_EVENTS (événements exemptés)', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['src/backend/modules/access/service.ts', 'src/backend/modules/backup/audit.ts']) {
      const text = readFileSync(join(process.cwd(), f), 'utf8');
      expect(text, f).not.toContain('board:board.doneChecked');
      expect(text, f).not.toContain('board:board.doneUnchecked');
    }
  });
});

describe('export, sauvegarde (f)', () => {
  const tableOf = (doc: { tables: { name: string; rows: Record<string, unknown>[] }[] }, name: string) => doc.tables.find((t) => t.name === name)!;
  it('la table figure dans l’export des données ; l’export anonymisé pseudonymise l’auteur', async () => {
    const { app, l1 } = await setup();
    const status = await app.call('access.enableTeam', { confirm: true });
    const bernard = await app.call('access.createAccount', { name: 'Bernard' });
    const admin = (await app.call('access.roles')).find((r) => r.fromPreset === 'administrateur')!;
    await app.call('access.assign', { accountId: bernard.id, roleId: admin.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bernard.id });
    await setDone(app, l1.id, true);
    await app.call('access.selectAccount', { accountId: status.currentAccount!.id });
    const { decryptPayload } = await import('../../src/backend/modules/backup/crypto');
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const full = join(out, 'complet.json');
    await app.call('backup.exportData', { destination: full, password: PW });
    const doc = JSON.parse((await decryptPayload(full, { password: PW })).plain.toString('utf8'));
    const rows = tableOf(doc, 'board_done').rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ item_id: l1.id, created_by: 'Bernard' });
    const anon = join(out, 'anonyme.json');
    await app.call('backup.exportData', { destination: anon, password: PW, privacy: { anonymizeOthers: true } });
    const raw = (await decryptPayload(anon, { password: PW })).plain.toString('utf8');
    expect(raw).not.toContain('Bernard');
    for (const r of tableOf(JSON.parse(raw), 'board_done').rows) {
      expect(r.created_by).toMatch(/^Personne \d+$/);
      expect(Object.keys(r).sort()).toEqual(['created_at', 'created_by', 'item_id', 'project_id']);
    }
  });
  it('sauvegarde restaurée et espace rouvert : mêmes marques', async () => {
    const { app, libre, l1, l2 } = await setup();
    await setDone(app, l1.id, true);
    await setDone(app, l2.id, true);
    await setDone(app, l2.id, false);
    const before = await getDone(app, libre.id);
    const archive = join(env.root, 'copie.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });
    const restored = join(env.root, 'restauré');
    await app.call('backup.restore', { path: archive, directory: restored, password: PW });
    app.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: restored });
    expect(await getDone(again, libre.id)).toEqual(before);
  });
});

describe('aucune opération de service ne coche (h)', () => {
  it('un import dont une colonne dit « terminé » crée des cartes non terminées', async () => {
    const { app, libre } = await setup();
    const path = join(env.root, 'cartes.csv');
    writeFileSync(path, 'Intitulé;Terminé\nPremière;oui\nSeconde;oui\n');
    const p = await app.call('imports.preview', { target: { projectId: libre.id }, sourcePath: path, typeKey: 'action' });
    expect(p.counts.create).toBe(2);
    await app.call('imports.execute', { target: { projectId: libre.id }, sourcePath: path, typeKey: 'action', fingerprint: p.fingerprint });
    expect((await app.call('items.list', { projectId: libre.id })).length).toBeGreaterThanOrEqual(4);
    expect((await getDone(app, libre.id)).done).toEqual([]);
    expect(rowsOf(app)).toEqual([]);
  });
});

describe('ligne forgée en base (i)', () => {
  it('getDone, jointe à items, ne rend que les lignes dont la carte porte le projet demandé ; carte inexistante, auteur ou instant hostiles : rien ne plante', async () => {
    const { app, libre, autre, l1, a1 } = await setup();
    const db = app.requireSession().db;
    const ins = (itemId: string, projectId: string, at: string, by: string) => db.run('INSERT INTO board_done (item_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?)', itemId, projectId, at, by);
    ins(a1.id, libre.id, '2026-10-12T10:00:00.000Z', 'Forgeur'); // carte d'un autre projet, ligne sous libre
    ins('carte-inexistante', libre.id, 'x'.repeat(40), '<b>x</b>');
    ins(l1.id, libre.id, 'Jan 1 2000', 'x'.repeat(500));
    const done = (await getDone(app, libre.id)).done;
    expect(done.map((d) => d.itemId)).toEqual([l1.id]);
    expect((await getDone(app, autre.id)).done).toEqual([]);
  });
});
