/**
 * D-532 : trois postes qui travaillent au hasard sur le même projet, reliés par des envois en retard, en double et dans le désordre. À la fin, tous
 * montrent la même chose, et un quatrième qui reçoit tout d'un coup aussi. À la main : `EQUIPE_GESTES=10000 EQUIPE_GRAINE=7 npx vitest run …`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import type { TeamScope } from '../../src/core/contracts/team';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { hasard, type Hasard } from '../helpers/hasard';
import { echanger, etat, ouvrirPoste, suivre, type Envoi, type Poste } from '../helpers/postes';

const GESTES = Number(process.env.EQUIPE_GESTES ?? 240);
/** Un geste sur combien est suivi d'une relecture complète ; zéro n'en fait qu'à la fin. */
const RELECTURE = Number(process.env.EQUIPE_RELECTURE ?? Math.max(1, Math.round(GESTES / 240)));
const GRAINES = process.env.EQUIPE_GRAINE ? [Number(process.env.EQUIPE_GRAINE)] : [1, 2];

const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));

type Geste = (p: Poste, h: Hasard, projet: string) => Promise<unknown> | unknown;
const un = <T>(p: Poste, h: Hasard, sql: string, ...params: unknown[]): T | undefined => h.parmi(p.s.db.all<T>(sql, ...params));
const fiche = (p: Poste, h: Hasard, projet: string) => un<{ id: string; rev: number; type_key: string; state: string }>(p, h, 'SELECT id, rev, type_key, state FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY id', projet);
const appel = (p: Poste, methode: string, params: unknown): Promise<unknown> => (p.app.call as (m: string, x: unknown) => Promise<unknown>)(methode, params);

/** Chaque geste passe par la même porte que l'écran ; un refus normal (fiche disparue, boucle) ne compte pas. */
const GESTES_POSSIBLES: readonly [number, string, Geste][] = [
  [14, 'créer', (p, h, projectId) => appel(p, 'items.create', { projectId, typeKey: h.parmi(['action', 'risk', 'decision']), title: `Fiche ${h.nombre(1000)} de ${p.nom}` })],
  [12, 'renommer', (p, h, projet) => { const f = fiche(p, h, projet)!; return appel(p, 'items.update', { id: f.id, rev: f.rev, title: `Titre ${h.nombre(1000)} de ${p.nom}` }); }],
  [12, 'remplir', (p, h, projet) => { const f = fiche(p, h, projet)!; return appel(p, 'items.update', { id: f.id, rev: f.rev, fields: { [h.parmi(['description', 'dueDate'])!]: h.parmi([null, `2027-0${1 + h.nombre(9)}-15`])! } }); }],
  [8, 'avancer', async (p, h, projet) => { const f = fiche(p, h, projet)!; const t = h.parmi((await appel(p, 'items.availableTransitions', { id: f.id })) as { to: string }[]); if (t) await appel(p, 'items.transition', { id: f.id, rev: f.rev, to: t.to }); }],
  [8, 'ranger', (p, h, projet) => appel(p, 'items.setParent', { id: fiche(p, h, projet)!.id, parentId: h.nombre(4) === 0 ? null : fiche(p, h, projet)!.id })],
  [8, 'relier', (p, h, projet) => appel(p, 'links.create', { projectId: projet, fromId: fiche(p, h, projet)!.id, toId: fiche(p, h, projet)!.id, kind: h.parmi(['depends_on', 'relates_to']) })],
  [4, 'délier', (p, h, projet) => appel(p, 'links.delete', { id: un<{ id: string }>(p, h, 'SELECT id FROM links WHERE project_id = ? ORDER BY id', projet)!.id })],
  [6, 'commenter', (p, h, projet) => appel(p, 'comment.add', { itemId: fiche(p, h, projet)!.id, text: `Mot ${h.nombre(1000)}` })],
  [3, 'retirer un mot', (p, h, projet) => appel(p, 'comment.remove', { id: un<{ id: string }>(p, h, 'SELECT id FROM card_comments WHERE project_id = ? ORDER BY id', projet)!.id })],
  [3, 'étiquette', (p, h, projet) => appel(p, 'label.create', { projectId: projet, name: `Lot ${h.nombre(6)}`, color: h.parmi(['bleu', 'vert', 'rouge']) })],
  [6, 'étiqueter', (p, h, projet) => appel(p, h.nombre(3) === 0 ? 'label.detach' : 'label.attach', { itemId: fiche(p, h, projet)!.id, labelId: un<{ id: string }>(p, h, 'SELECT id FROM labels WHERE project_id = ? ORDER BY id', projet)!.id })],
  [2, 'retirer une étiquette', (p, h, projet) => appel(p, 'label.remove', { projectId: projet, id: un<{ id: string }>(p, h, 'SELECT id FROM labels WHERE project_id = ? ORDER BY id', projet)!.id })],
  [5, 'liste', (p, h, projet) => appel(p, 'checklist.add', { itemId: fiche(p, h, projet)!.id, text: `À voir ${h.nombre(100)}` })],
  [5, 'cocher', (p, h, projet) => { const c = un<{ id: string; done: number }>(p, h, 'SELECT id, done FROM checklist_items WHERE project_id = ? ORDER BY id', projet)!; return appel(p, 'checklist.toggle', { id: c.id, done: c.done === 0 }); }],
  [2, 'décocher et retirer', (p, h, projet) => appel(p, 'checklist.remove', { id: un<{ id: string }>(p, h, 'SELECT id FROM checklist_items WHERE project_id = ? ORDER BY id', projet)!.id })],
  [5, 'supprimer', (p, h, projet) => { const f = fiche(p, h, projet)!; return appel(p, 'items.delete', { id: f.id, rev: f.rev }); }],
  [2, 'restaurer', (p, h, projet) => { const f = un<{ id: string; rev: number }>(p, h, 'SELECT id, rev FROM items WHERE project_id = ? AND deleted_at IS NOT NULL ORDER BY id', projet)!; return appel(p, 'items.restore', { id: f.id, rev: f.rev }); }],
  [2, 'effacer pour de bon', (p, h, projet) => appel(p, 'trash.purge', { projectId: projet, targets: [{ kind: 'item', id: un<{ id: string }>(p, h, 'SELECT id FROM items WHERE project_id = ? AND deleted_at IS NOT NULL ORDER BY id', projet)!.id }] })],
  [3, 'point d’avancement', (p, h, projet) => appel(p, 'report.create', { projectId: projet, reportDate: `2027-01-${10 + h.nombre(10)}`, weather: h.parmi(['good', 'bad']), weatherNote: '' })],
  [2, 'retirer un point', (p, h, projet) => appel(p, 'report.remove', { id: un<{ id: string }>(p, h, 'SELECT id FROM progress_reports WHERE project_id = ? AND deleted_at IS NULL ORDER BY id', projet)!.id })],
  [2, 'référence du planning', (p, h, projet) => appel(p, 'baselines.capture', { projectId: projet, label: `Référence ${h.nombre(100)}` })],
  [3, 'date d’étape', async (p, h, projet) => { const { phases } = (await appel(p, 'phases.overview', { projectId: projet })) as { phases: { key: string; plannedEnd: string | null }[] }; const e = h.parmi(phases)!; return appel(p, 'phases.plan', { projectId: projet, phaseKey: e.key, previousPlannedEnd: e.plannedEnd, plannedEnd: `2027-03-${10 + h.nombre(10)}` }); }],
  [3, 'réunion', (p, h, projet) => appel(p, 'meetings.schedule', { projectId: projet, title: `Réunion ${h.nombre(100)}`, date: '2027-02-10' })],
  [4, 'participant', (p, h, projet) => appel(p, 'meetings.addParticipant', { meetingId: un<{ id: string }>(p, h, 'SELECT meeting_id AS id FROM meeting_details WHERE project_id = ? ORDER BY meeting_id', projet)!.id, name: `Personne ${h.nombre(20)}` })],
  [3, 'compte rendu', (p, h, projet) => appel(p, 'meetings.publishMinutes', { meetingId: un<{ id: string }>(p, h, 'SELECT meeting_id AS id FROM meeting_details WHERE project_id = ? ORDER BY meeting_id', projet)!.id })],
  [2, 'colonne', (p, h, projet) => appel(p, 'board.createColumn', { projectId: projet, viewKey: 'kanban', label: `Colonne ${h.nombre(50)}`, rank: 'M' })],
  [4, 'placer', (p, h, projet) => appel(p, 'board.placeCard', { itemId: fiche(p, h, projet)!.id, viewKey: 'kanban', columnId: un<{ id: string }>(p, h, 'SELECT id FROM board_columns WHERE project_id = ? ORDER BY id', projet)!.id })],
  [2, 'renommer le projet', (p, h, projet) => appel(p, 'projects.update', { id: projet, rev: p.s.projects.get(projet).rev, name: `Projet ${h.nombre(100)}` })],
];

/** D-539 : temps, visas et affectations, mêlés aux gestes d'au-dessus (éléments effacés pour de bon, projets renommés) dans une autre portée. */
const LUNDIS = ['2026-11-09', '2026-11-16', '2026-11-23'] as const;
const plus = (jour: string, n: number): string => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const personne = (p: Poste, h: Hasard): string => un<{ id: string }>(p, h, 'SELECT id FROM people ORDER BY id')!.id;
const periode = (p: Poste, h: Hasard, projectId: string) => {
  const start = h.parmi(LUNDIS)!;
  return { projectId, personId: personne(p, h), start, end: plus(start, 6) };
};
const GESTES_DE_TEMPS: readonly [number, string, Geste][] = [
  [30, 'saisir un temps', (p, h, projet) => appel(p, 'timesheets.setFor', { projectId: projet, personId: personne(p, h), entries: [{ itemId: fiche(p, h, projet)!.id, day: plus(h.parmi(LUNDIS)!, h.nombre(5)), quantity: h.parmi([null, 0.5, 1, 1.5])! }] })],
  [14, 'viser', (p, h, projet) => appel(p, 'timesheets.approve', periode(p, h, projet))],
  [5, 'ôter un visa', (p, h, projet) => { const v = un<{ person_id: string; period_start: string; period_end: string }>(p, h, 'SELECT person_id, period_start, period_end FROM timesheets_visas WHERE project_id = ? ORDER BY person_id, period_start', projet)!; return appel(p, 'timesheets.unapprove', { projectId: projet, personId: v.person_id, start: v.period_start, end: v.period_end }); }],
  [5, 'refuser une période', (p, h, projet) => appel(p, 'timesheets.refuse', { ...periode(p, h, projet), reason: `Motif ${h.nombre(50)}` })],
  [2, 'régler les visas', (p, h, projet) => appel(p, 'timesheets.setReviewSettings', { projectId: projet, mode: h.nombre(4) === 0 ? 'none' : 'visa', period: 'week' })],
  [6, 'affecter', (p, h, projet) => appel(p, 'resources.assign', { projectId: projet, itemId: fiche(p, h, projet)!.id, parts: h.nombre(4) === 0 ? [] : [{ personId: personne(p, h), percent: 10 * (1 + h.nombre(10)) }] })],
  [4, 'reste à faire', (p, h, projet) => appel(p, 'timesheets.setRemaining', { projectId: projet, itemId: fiche(p, h, projet)!.id, remaining: h.parmi([null, 2, 5])! })],
];

const faits = new Map<string, number>();
const refus = new Map<string, string>();
async function geste(p: Poste, h: Hasard, projet: string, possibles: readonly [number, string, Geste][]): Promise<void> {
  let n = h.nombre(possibles.reduce((t, [poids]) => t + poids, 0));
  const [, nom, faire] = possibles.find(([poids]) => (n -= poids) < 0)!;
  try {
    await faire(p, h, projet);
    faits.set(nom, (faits.get(nom) ?? 0) + 1);
  } catch (e) {
    // `TypeError` : rien à prendre dans une liste vide.
    if (!(e instanceof PosError && e.code !== 'INTERNAL') && !(e instanceof TypeError)) throw e;
    refus.set(nom, (e as Error).message);
  }
}

function verifier(p: Poste, scope: TeamScope): void {
  expect(p.s.db.all('PRAGMA foreign_key_check'), p.nom).toEqual([]);
  expect(p.changes.register.scopes().flatMap((x) => p.changes.register.waitingDevices(x.key)), p.nom).toEqual([]);
  expect(p.s.db.all("SELECT reason, count(*) AS n FROM team_ops WHERE state = 'refused' GROUP BY reason"), p.nom).toEqual([]);
  void scope;
}

/** Une réception ne relit que ce qu'elle peut changer : tout relire ne doit rien y changer. */
function toutRelire(p: Poste, ...portees: readonly TeamScope[]): void {
  const cote = (): unknown[] => p.s.db.all('SELECT * FROM team_aside ORDER BY scope, tbl, key');
  const avant = { etat: portees.map((x) => etat(p, x)), cote: cote() };
  const moteur = p.changes as unknown as { asReceiver(fn: () => void): void; arranger: { settle(places: []): void } };
  moteur.asReceiver(() => moteur.arranger.settle([]));
  expect({ etat: portees.map((x) => etat(p, x)), cote: cote() }, p.nom).toEqual(avant);
}

describe('trois postes au hasard', () => {
  it.each(GRAINES.flatMap((g) => [[g, ''], [g, ', avec des temps et des visas']] as const))('graine %i%s : le même état partout, et chez qui arrive après', async (graine, avec) => {
    const possibles = avec ? [...GESTES_POSSIBLES, ...GESTES_DE_TEMPS] : GESTES_POSSIBLES;
    const h = hasard(graine);
    const postes = await Promise.all(['Ana', 'Bao', 'Cleo'].map((n) => ouvrirPoste(n)));
    ouverts.push(...postes);
    const [a] = postes as [Poste, Poste, Poste];
    if (avec) await a.app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: avec ? 'exemple.simple_pilotage' : graine % 2 === 0 ? 'builtin.simple' : 'builtin.phases' })).id;
    for (let i = 0; i < 6; i++) await a.app.call('items.create', { projectId: projet, typeKey: 'action', title: `Départ ${i}` });
    if (avec) {
      for (const name of ['Marie', 'Noé']) await a.app.call('people.add', { name });
      const { id: itemId } = a.s.db.get<{ id: string }>('SELECT id FROM items WHERE project_id = ?', projet)!;
      for (const { id: personId } of a.s.db.all<{ id: string }>('SELECT id FROM people')) await a.app.call('timesheets.setFor', { projectId: projet, personId, entries: LUNDIS.map((day) => ({ itemId, day, quantity: 1 })) });
      await a.app.call('timesheets.setReviewSettings', { projectId: projet, mode: 'visa', period: 'week' });
    }
    const scope = a.changes.shareProject(projet);
    const portees = avec ? [scope, timeScopeOf(scope as Parameters<typeof timeScopeOf>[0])] : [scope];
    suivre(postes.slice(1), scope);
    const tout: Envoi[] = [];
    const attente = new Map<Poste, Envoi[]>(postes.map((p) => [p, []]));
    const envoyer = (p: Poste): void => {
      const envois = p.envoyer();
      tout.push(...envois);
      for (const autre of postes) if (autre !== p) attente.get(autre)!.push(...envois);
    };
    envoyer(a);
    for (const p of postes.slice(1)) p.recevoir(attente.get(p)!.splice(0));

    for (let i = 0; i < GESTES; i++) {
      const p = h.parmi(postes)!;
      await geste(p, h, projet, possibles);
      if (h.nombre(4) === 0) envoyer(p);
      if (h.nombre(4) === 0) {
        // Une partie seulement, dans le désordre, avec des lots déjà reçus.
        const file = h.melanger(attente.get(p)!);
        const pris = file.splice(0, h.nombre(file.length + 1));
        attente.set(p, file);
        p.recevoir([...pris, ...pris.slice(0, 2)]);
        if (RELECTURE > 0 && i % RELECTURE === 0) toutRelire(p, ...portees);
      }
    }
    for (let tour = 0; tour < 3; tour++) {
      postes.forEach(envoyer);
      for (const p of postes) p.recevoir(h.melanger(attente.get(p)!.splice(0)));
    }
    echanger(postes, (l) => {
      tout.push(...l.filter((e) => !tout.includes(e)));
      return l;
    });

    const tard = await ouvrirPoste('Dao');
    ouverts.push(tard);
    tard.changes.follow(scope);
    tard.recevoir(h.melanger(tout));

    const tel = (p: Poste): Record<string, unknown[]> => Object.assign({}, ...portees.map((x) => etat(p, x)));
    const reference = tel(a);
    for (const p of [...postes, tard]) {
      verifier(p, scope);
      toutRelire(p, ...portees);
    }
    for (const p of [...postes.slice(1), tard]) expect(tel(p), `${p.nom}, graine ${graine}`).toEqual(reference);
    // À la fin, il peut ne rester aucun visa : seul compte que ces gestes aient eu lieu.
    if (avec) for (const nom of ['saisir un temps', 'viser', 'affecter']) expect(faits.get(nom) ?? 0, nom).toBeGreaterThan(0);
    const deCote = a.s.db.all<{ reason: string; n: number }>('SELECT reason, count(*) AS n FROM team_aside GROUP BY reason');
    const desaccords = a.s.db.all<{ tbl: string; cell: string; n: number }>('SELECT tbl, cell, count(*) AS n FROM team_conflicts GROUP BY tbl, cell');
    if (process.env.EQUIPE_GESTES) process.stderr.write(`${JSON.stringify({ deCote, desaccords })}\n${JSON.stringify([...faits])}\n${JSON.stringify([...refus].filter(([nom]) => !faits.has(nom)))}\n${JSON.stringify(Object.fromEntries(Object.entries(reference).map(([t, l]) => [t, l.length])))}\n`);
  }, 60_000 + GESTES * 200);
});

describe('codes de projets et parents au hasard', () => {
  it.each(GRAINES)('graine %i : une réception montre ce que montrerait une relecture complète', async (graine) => {
    const h = hasard(graine);
    const postes = (await Promise.all(['Ana', 'Bao', 'Cleo'].map((n) => ouvrirPoste(n)))) as [Poste, Poste, Poste];
    ouverts.push(...postes);
    const [a] = postes;
    const nouveau = async (p: Poste, code: string): Promise<string> => (await p.app.call('projects.create', { name: `Projet ${code}`, code, methodKey: 'builtin.simple' } as never)).id;
    const commun = await nouveau(a, 'COMMUN');
    const fiches: string[] = [];
    for (let i = 0; i < 5; i++) fiches.push((await a.app.call('items.create', { projectId: commun, typeKey: 'action', title: `F${i}` })).id);
    suivre(postes.slice(1), a.changes.shareProject(commun));
    echanger(postes);
    const attente = new Map<Poste, Envoi[]>(postes.map((p) => [p, []]));
    const portees: TeamScope[] = [];
    const codes = ['UN', 'DEUX', 'TROIS'];
    const tour = async (p: Poste): Promise<void> => {
      const siens = p.s.db.all<{ id: string }>('SELECT id FROM projects WHERE id <> ? AND deleted_at IS NULL ORDER BY created_at, id', commun).map((r) => r.id);
      const geste = h.nombre(10);
      if (geste < 5) return void (await p.app.call('items.setParent', { id: h.parmi(fiches), parentId: h.parmi([...fiches, null]) } as never));
      if (geste < 7 && siens.length < 5) {
        const id = await nouveau(p, h.parmi(codes)!);
        if (geste === 5) return;
        const scope = p.changes.shareProject(id);
        portees.push(scope);
        return suivre(postes.filter((q) => q !== p), scope);
      }
      if (siens.length === 0) return;
      const { id, rev, name } = p.s.projects.get(h.parmi(siens)!);
      if (geste < 9) return void (await p.app.call('projects.update', { id, rev, code: h.parmi(codes) } as never));
      await p.app.call('projects.delete', { id, rev } as never);
      await p.app.call('trash.purgeProject', { projectId: id, confirmName: name } as never);
    };
    const envoyer = (p: Poste): void => {
      const partis = p.envoyer();
      for (const q of postes) if (q !== p) attente.get(q)!.push(...partis);
    };
    const vu = (p: Poste): unknown => [p.s.db.all('SELECT id, code FROM projects ORDER BY id'), p.s.db.all('SELECT id, parent_id FROM items ORDER BY id')];
    const relu = (p: Poste): void => {
      const avant = vu(p);
      toutRelire(p, { kind: 'team' });
      expect(vu(p), p.nom).toEqual(avant);
    };
    for (let i = 0; i < GESTES / 2; i++) {
      const p = h.parmi(postes)!;
      await tour(p).catch((e: unknown) => {
        if (!PosError.is(e)) throw e;
      });
      if (h.nombre(2) === 0) continue;
      const lit = h.parmi(postes)!;
      for (const q of postes) if (q !== lit) {
        // Une réception qui n'apporte rien ne relit rien : celle-ci apporte toujours un titre.
        const { rev } = q.s.items.get(fiches[0]!);
        await q.app.call('items.update', { id: fiches[0]!, rev, title: `Titre ${i} de ${q.nom}` });
        envoyer(q);
      }
      lit.recevoir(h.melanger(attente.get(lit)!.splice(0)));
      relu(lit);
    }
    for (const p of postes) envoyer(p);
    for (const p of postes) p.recevoir(attente.get(p)!.splice(0));
    for (const scope of portees) for (const p of postes) toutRelire(p, scope);
    expect(postes.map((p) => p.s.db.all('SELECT id, parent_id FROM items WHERE project_id = ? ORDER BY id', commun))).toEqual(postes.map(() => a.s.db.all('SELECT id, parent_id FROM items WHERE project_id = ? ORDER BY id', commun)));
  }, 60_000 + GESTES * 200);
});
