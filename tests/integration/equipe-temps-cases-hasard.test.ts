/** Cases de temps au hasard (D-539) : trois projets, des cases prises sur les fiches des autres, livraisons dans le désordre. Même état partout. */
import { afterEach, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { teamScopeKey, type TeamScope } from '../../src/core/contracts/team';
import { cardIdOf } from '../../src/backend/modules/team/changes/people-cards';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { hasard } from '../helpers/hasard';
import { echanger, ouvrirPoste, type Envoi, type Poste } from '../helpers/postes';

const GESTES = Number(process.env.EQUIPE_GESTES ?? 200);
const GRAINES = (process.env.EQUIPE_GRAINE ?? '2,7,8').split(',').map(Number);
const TABLES = ['timesheets_entries', 'timesheets_remaining', 'resources_assignments'] as const;
const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));
type Portee = Extract<TeamScope, { kind: 'project' }>;

const vue = (p: Poste): Record<string, string[]> => Object.fromEntries([
  ...TABLES.map((t) => [t, p.s.db.all<object>(`SELECT * FROM ${t}`).map((r) => JSON.stringify({ ...r, note: undefined })).sort()]),
  ['aside', p.s.db.all<object>("SELECT scope, tbl, key, reason, hidden FROM team_aside WHERE tbl IN ('timesheets_entries','timesheets_remaining','resources_assignments','items')").map((r) => JSON.stringify(r)).sort()],
  ['items', p.s.db.all<{ id: string }>('SELECT id FROM items').map((r) => r.id).sort()],
]);
const relire = (p: Poste, tout: boolean): void => {
  const m = p.changes as unknown as { asReceiver(fn: () => void): void; arranger: { settle(x: unknown[]): void } };
  const places = tout ? p.s.db.all<{ scope: string; table: string; key: string }>('SELECT DISTINCT scope, tbl AS "table", key FROM team_rows') : [];
  m.asReceiver(() => m.arranger.settle(places));
};

it.each(GRAINES)('graine %i', async (graine) => {
  const h = hasard(graine);
  const postes = await Promise.all(['Ana', 'Bao', 'Cleo', 'Dan', 'Eve'].map((n) => ouvrirPoste(n)));
  ouverts.push(...postes);
  const [a, , c, d, eve] = postes as [Poste, Poste, Poste, Poste, Poste];
  const methode = { definition: pilotageSimpleMethod() };
  for (const p of postes) await p.app.call('methods.importDefinition', methode as never);
  const projets: { id: string; scope: Portee; par: Poste }[] = [];
  const personnes = [cardIdOf('', 'Personne 0'), cardIdOf('', 'Personne 1')];
  for (const [i, p] of [a, c, d].entries()) {
    const { id } = await p.app.call('projects.create', { name: `Projet ${i}`, code: `P${i}`, methodKey: 'exemple.simple_pilotage' } as never) as { id: string };
    projets.push({ id, par: p, scope: p.changes.shareProject(id) as Portee });
  }
  for (const p of postes) p.s.tx(() => personnes.forEach((id, i) => p.s.db.run("INSERT OR IGNORE INTO people (id, name, created_at) VALUES (?, ?, '2026-01-01T00:00:00.000Z')", id, `Personne ${i}`)));
  const tout: Envoi[] = [];
  for (const x of projets) eve.changes.follow(x.scope);
  const attente = new Map<Poste, Envoi[]>(postes.map((p) => [p, []]));
  const suivis = new Map<Poste, Set<string>>(postes.map((p) => [p, new Set(projets.filter((x) => x.par === p || p === eve).map((x) => x.id))]));
  const suit = (p: Poste, x: (typeof projets)[number]): void => {
    if (suivis.get(p)!.has(x.id)) return;
    suivis.get(p)!.add(x.id);
    p.changes.follow(x.scope);
    // Ce qui était arrivé avant n'a pas été rangé : on le redonne.
    attente.get(p)!.push(...tout.filter((e) => 'id' in e.header.scope && e.header.scope.id === x.id));
  };
  const envoyer = (p: Poste): void => {
    const envois = p.envoyer();
    tout.push(...envois);
    for (const q of postes) if (q !== p) attente.get(q)!.push(...envois);
  };
  const fiches: { id: string; projet: string }[] = [];
  const jours = ['2026-11-16', '2026-11-17'];
  const essai = async (fn: () => unknown): Promise<void> => {
    try {
      await fn();
    } catch (e) {
      if (!PosError.is(e) || e.code === 'INTERNAL') throw e;
    }
  };
  const la = (p: Poste, f: { id: string }) => p.s.db.get<{ rev: number; deleted_at: string | null; project_id: string }>('SELECT rev, deleted_at, project_id FROM items WHERE id = ?', f.id);
  const triche = (p: Poste, x: (typeof projets)[number]): void => {
    const f = h.parmi(fiches);
    if (!f) return;
    const personne = h.parmi(personnes)!;
    const jour = h.parmi(jours)!;
    const cle = teamScopeKey(timeScopeOf(x.scope));
    const par = { updated_at: '2026-11-16T08:00:00.000Z', updated_by: p.nom };
    const [table, key, cells, change] = h.parmi([
      ['timesheets_entries', [f.id, personne, jour], { project_id: x.id, item_id: f.id, person_id: personne, day: jour, quantity: 70 + h.nombre(9), unit: 'j', ...par }, { quantity: 80 + h.nombre(9), unit: 'j', ...par }],
      ['timesheets_remaining', [f.id], { item_id: f.id, project_id: x.id, remaining: 70 + h.nombre(9), unit: 'j', ...par }, { remaining: 80 + h.nombre(9), unit: 'j', ...par }],
      ['resources_assignments', [f.id, personne], { project_id: x.id, item_id: f.id, person_id: personne, percent: 70 + h.nombre(9), ...par }, { percent: 80 + h.nombre(9), ...par }],
    ] as const)!;
    const kind = h.parmi(['insert', 'insert', 'insert', 'update', 'delete'] as const)!;
    const e = kind === 'insert' ? cells : kind === 'update' ? change : {};
    p.s.tx(() => (p.changes as unknown as { writeAll(x: unknown): void }).writeAll([{ scope: cle, rows: [{ table, key: [...key], kind, cells: Object.entries(e).map(([column, value]) => ({ column, value })) }], files: [] }]));
  };
  for (let i = 0; i < GESTES; i++) {
    const p = h.parmi(postes.slice(0, 4))!;
    const x = h.parmi(projets.filter((y) => suivis.get(p)!.has(y.id)));
    if (h.nombre(12) === 0) suit(p, h.parmi(projets)!);
    if (x) {
      const siennes: typeof fiches = fiches.filter((f) => f.projet === x.id);
      const f = h.parmi(siennes);
      const n = h.nombre(20);
      if (n < 3 && siennes.length < 6) await essai(async () => fiches.push({ id: (await p.app.call('items.create', { projectId: x.id, typeKey: 'action', title: `F${i}`, fields: { charge: 5 } } as never) as { id: string }).id, projet: x.id }));
      else if (n < 9 && f) await essai(() => p.app.call('timesheets.setFor', { projectId: x.id, personId: h.parmi(personnes)!, entries: [{ itemId: f.id, day: h.parmi(jours)!, quantity: h.parmi([null, 1, 2, 3])! }] } as never));
      else if (n < 11 && f) await essai(() => p.app.call('timesheets.setRemaining', { projectId: x.id, itemId: f.id, remaining: h.parmi([null, 2, 5])! } as never));
      else if (n < 13 && f) await essai(() => p.app.call('resources.assign', { projectId: x.id, itemId: f.id, parts: h.nombre(3) === 0 ? [] : [{ personId: h.parmi(personnes)!, percent: 10 }] } as never));
      else if (n < 14 && f && la(p, f)) await essai(async () => {
        const l = la(p, f)!;
        if (l.deleted_at === null) await p.app.call('items.delete', { id: f.id, rev: l.rev } as never);
        else await p.app.call('items.restore', { id: f.id, rev: l.rev } as never);
      });
    }
    if (h.nombre(3) === 0) await essai(() => triche(eve, h.parmi(projets)!));
    if (h.nombre(6) === 0) envoyer(eve);
    if (h.nombre(4) === 0) envoyer(p);
    if (h.nombre(3) === 0) {
      const file = h.melanger(attente.get(p)!);
      const pris = file.splice(0, h.nombre(file.length + 1));
      // Une portée pas encore suivie rejette ses lots : `suit` les redonne.
      attente.set(p, file);
      p.recevoir(pris);
      if (i % 3 === 0) {
        const avant = vue(p);
        relire(p, false);
        expect(vue(p), `${p.nom}, geste ${i}, relecture`).toEqual(avant);
      }
    }
  }
  for (const p of postes) for (const x of projets) suit(p, x);
  for (let t = 0; t < 3; t++) {
    postes.forEach(envoyer);
    for (const p of postes) p.recevoir(h.melanger(attente.get(p)!.splice(0)));
  }
  echanger(postes, (l) => { tout.push(...l.filter((e) => !tout.includes(e))); return l; });
  const tard = await ouvrirPoste('Tard');
  ouverts.push(tard);
  await tard.app.call('methods.importDefinition', methode as never);
  for (const x of projets) tard.changes.follow(x.scope);
  tard.recevoir(h.melanger(tout));
  for (const p of [...postes.slice(0, 4), tard]) {
    expect(p.changes.register.scopes().flatMap((s) => p.changes.register.waitingDevices(s.key)), p.nom).toEqual([]);
    expect(p.s.db.all("SELECT reason, count(*) AS n FROM team_ops WHERE state = 'refused' GROUP BY reason"), p.nom).toEqual([]);
    const avant = vue(p);
    relire(p, false);
    expect(vue(p), `${p.nom}, relecture de ce qui est de côté`).toEqual(avant);
    relire(p, true);
    expect(vue(p), `${p.nom}, relecture de tout`).toEqual(avant);
  }
  const mal = a.s.db.all(`SELECT e.* FROM timesheets_entries e JOIN items i ON i.id = e.item_id WHERE i.project_id <> e.project_id`);
  expect(mal).toEqual([]);
  for (const p of [...postes.slice(1, 4), tard]) expect(vue(p), `${p.nom} comme ${a.nom}`).toEqual(vue(a));
}, 300_000);
