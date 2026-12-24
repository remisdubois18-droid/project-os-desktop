/** D-535 entre trois vrais Espaces de travail : ce qu'un poste refuse chez son auteur, les autres le refusent aussi quand cet auteur triche. */
import { afterEach, describe, expect, it } from 'vitest';
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamDevice, type TeamProjectScope, type TeamRow, type TeamScope } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { formatHlc, parseHlc, tick } from '../../src/core/team/hlc';
import { runDueRepeat, undoDueRun, type DueCall } from '../../src/renderer/features/projects/views/automation-due';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import type { TeamProfileCells } from '../../src/core/team/profiles';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { FIXED_COLUMNS } from '../../src/core/team/rights/tables';
import { birthFacts, idMark } from '../../src/backend/modules/team/changes/register';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { provideTeam } from '../../src/backend/modules/team/rights/port';
import { sha256 } from '../../src/backend/util/hash';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { hasard } from '../helpers/hasard';
import { lotOf } from '../helpers/lot-ecran';
import { creer, echanger, effacer, fermerPostes, lire, memeEtat, modifier, postes, regles, supprimer, suivre, type Envoi, type Poste } from '../helpers/postes';
import { context, publishWithOwner, VIEW } from './t11-exec-montage';

afterEach(fermerPostes);

const stateOf = (ops: readonly TeamActOp[]): TeamState =>
  new TeamState(ops, { teamId: 't', root: ops.find((o) => o.acts[0]?.kind === 'open')!.sha256 }, { device: () => true, seals: () => true });
/** Aucune signature n'est contrôlée ici : seule la forme compte. */
const CLE = `${'A'.repeat(43)}=`;
const membre = (p: Poste): string => p.changes.register.writer()!.memberId;
const ordinateur = (p: Poste): TeamDevice => ({ id: p.deviceId, memberId: membre(p), label: p.nom, signKey: CLE, exchangeKey: CLE, proof: `${'A'.repeat(86)}==` });
const personneDe = (p: Poste): string => membre(p);
const fiche = (p: Poste, admin: boolean, avecFiche = false) => ({ id: membre(p), name: p.nom, personId: avecFiche ? personneDe(p) : null, admin });
/** Un identifiant que cet ordinateur aurait pu faire. */
const idDe = (p: Poste): string => `${newId().slice(0, 24)}${idMark(p.deviceId)}`;
const partout = (right: 'edit' | 'delete'): TeamProfileCells => Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right]));

/** Ana ouvre l'équipe et partage un projet ; Bao a ces droits, Cleo tous en Modification. */
async function equipe(cells: TeamProfileCells, methode: (p: Poste) => Promise<string> = () => Promise.resolve('builtin.simple'), avecFiches = false) {
  const liste = (await postes('Ana', 'Bao', 'Cleo')) as [Poste, Poste, Poste];
  const [a, b, c] = liste;
  for (const p of liste) {
    provideTeam(p.s, () => ({ state: stateOf(p.changes.teamOps()), memberId: membre(p), deviceId: p.deviceId, stateOf, nextRef: (scope: TeamScope) => ({ deviceId: p.deviceId, seq: (p.changes.received()[teamScopeKey(scope)]?.[p.deviceId] ?? 0) + 1, scope, teamSeen: p.changes.received().team! }) } as never));
    p.changes.useLaw(teamLawOf(p.s));
  }
  a.changes.act([{ kind: 'open', name: 'Équipe', member: fiche(a, true, avecFiches), device: ordinateur(a) }]);
  a.changes.act([b, c].flatMap((p): TeamAct[] => [{ kind: 'member-add', member: fiche(p, false, avecFiches) }, { kind: 'device-add', device: ordinateur(p) }]));
  const projet = (await a.app.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: await methode(a) })).id;
  const premiere = await creer(a, projet, 'Écrire le cahier des charges');
  const scope = a.changes.shareProject(projet) as TeamProjectScope;
  const donner = (p: Poste, droits: TeamProfileCells | 'none'): void => {
    const profileId = newId();
    const access: TeamAccess = droits === 'none' ? { kind: 'none' } : { kind: 'profile', profileId };
    const recus = a.changes.heads(teamScopeKey(scope))[p.deviceId];
    const cut = { [teamScopeKey(scope)]: recus ? { [p.deviceId]: recus } : {} };
    a.changes.act([...(droits === 'none' ? [] : [{ kind: 'profile-set' as const, profile: { id: profileId, name: `Profil ${profileId}`, cells: droits }, cut: {} }]), { kind: 'access-set', project: scope, memberId: membre(p), access, cut }]);
  };
  donner(b, cells);
  donner(c, partout('edit'));
  suivre([b, c], scope);
  echanger(liste);
  return { a, b, c, liste, scope, projet, fiche: premiere.id, donner };
}
const refus = (p: Poste): string[] => p.s.db.all<{ reason: string }>("SELECT reason FROM team_ops WHERE state = 'refused' ORDER BY device_id, seq").map((r) => r.reason);
const verdicts = (p: Poste): unknown[] => p.s.db.all("SELECT scope, device_id, seq, state FROM team_ops WHERE state <> 'waiting' ORDER BY scope, device_id, seq");
/** Un vrai lot de ce poste, dont les lignes sont remplacées. */
async function fabriquer(p: Poste, id: string, rows: TeamRow[]): Promise<Envoi> {
  await modifier(p, id, { title: `Prétexte ${newId()}` });
  const [lot] = p.envoyer() as [Envoi];
  return { ...lot, op: { ...lot.op, rows, files: [] }, sha256: sha256(newId()) };
}

describe('heures notées après un retrait (D-539)', () => {
  it('qui a cité le retrait ne peut plus dire qu’il l’ignorait ; un responsable enlève les heures de qui le tait', async () => {
    const { a, b, c, scope, projet, fiche: id, donner } = await equipe(partout('edit'), async (p) => {
      await p.app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
      return 'exemple.simple_pilotage';
    }, true);
    const moi = personneDe(b);
    const time: TeamScope = { ...scope, kind: 'time' };
    b.changes.useLaw(regles());
    const noter = (jour: string, n: number): Envoi[] => {
      b.s.tx(() => b.s.db.run("INSERT INTO timesheets_entries (project_id, item_id, person_id, day, quantity, unit, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 'j', '2026-12-01T00:00:00.000Z', 'Bao')", projet, id, moi, jour, n));
      return b.envoyer();
    };
    const heures = (p: Poste) => p.s.db.all<{ day: string }>('SELECT day FROM timesheets_entries ORDER BY day').map((r) => r.day);
    donner(b, 'none');
    const retrait = a.envoyer();
    c.recevoir(retrait);
    // Il tait le retrait : ses propres heures passent, tant qu'il ne le cite pas.
    for (const jour of ['2026-11-16', '2026-11-17']) {
      const envoi = noter(jour, 1);
      for (const p of [a, c]) p.recevoir(envoi);
    }
    expect(heures(a)).toEqual(['2026-11-16', '2026-11-17']);
    memeEtat([a, c], time);
    a.s.tx(() => a.s.db.run('DELETE FROM timesheets_entries'));
    const efface = a.envoyer();
    for (const p of [b, c]) p.recevoir(efface);
    expect(heures(c)).toEqual([]);
    // Il l'a maintenant reçu et cité : ni un lot ordinaire, ni un lot qui prétend revenir en arrière.
    b.recevoir(retrait);
    const [suivant] = noter('2026-11-18', 1) as [Envoi];
    const cite = suivant.header.teamSeen[a.deviceId]!;
    expect(cite.seq).toBeGreaterThan(1);
    for (const p of [a, c]) p.recevoir([suivant]);
    const [menteur] = noter('2026-11-19', 1) as [Envoi];
    for (const p of [a, c]) p.recevoir([{ ...menteur, header: { ...menteur.header, teamSeen: { [a.deviceId]: { ...cite, seq: 1 } } } }]);
    for (const p of [a, c]) {
      expect(heures(p), p.nom).toEqual([]);
      expect(refus(p), p.nom).toHaveLength(2);
    }
    memeEtat([a, c], time);
  }, 60_000);
});

describe('droits entre plusieurs ordinateurs', () => {
  it('un geste permis passe partout ; un geste refusé ne s’enregistre même pas chez son auteur', async () => {
    const { a, b, c, liste, scope, projet, fiche: id } = await equipe({ taches: 'edit' });
    const neuve = await creer(b, projet, 'De Bao');
    await modifier(b, id, { title: 'Changé par Bao' });
    await expect(supprimer(b, neuve.id)).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Ce geste demande la Suppression sur « Tâches ». Demandez à la personne responsable du projet.' });
    echanger(liste);
    memeEtat(liste, scope);
    expect(lire(a, id).title).toBe('Changé par Bao');
    expect(lire(c, neuve.id).deletedAt ?? null).toBeNull();
    expect([a, b, c].flatMap(refus)).toEqual([]);
  }, 60_000);

  it('un poste qui triche est refusé par les autres, avec la même raison partout', async () => {
    const { a, b, c, projet, scope, fiche: id } = await equipe({ taches: 'edit' });
    b.changes.useLaw(regles());
    await supprimer(b, id);
    await b.app.call('items.create', { projectId: projet, typeKey: 'risque', title: 'Risque glissé' });
    const envois = b.envoyer();
    for (const p of [a, c]) p.recevoir(envois);
    expect(refus(a)).toEqual([expect.stringContaining('la Suppression sur « Tâches »'), expect.stringContaining('la Modification sur « Risques »')]);
    expect(refus(c)).toEqual(refus(a));
    expect(lire(a, id).deletedAt ?? null).toBeNull();
    memeEtat([a, c], scope);
  }, 60_000);

  it('une ligne rattachée à un autre projet, ou signée d’un autre nom, est refusée', async () => {
    const { a, b, projet, fiche: id } = await equipe({ taches: 'delete' });
    const prive = (await a.app.call('projects.create', { name: 'Privé', code: 'PRIVE', methodKey: 'builtin.simple' })).id;
    const secrete = await creer(a, prive, 'Fiche privée');
    const ligne = (table: string, key: string, cells: Record<string, string | null>): TeamRow => ({ table, key: [key], kind: 'insert', cells: Object.entries(cells).map(([column, value]) => ({ column, value })) });
    a.recevoir([await fabriquer(b, id, [ligne('board_archived_cards', secrete.id, { item_id: secrete.id, project_id: projet, archived_at: '2026-01-01T00:00:00.000Z', archived_by: 'Bao' })])]);
    expect(refus(a)).toHaveLength(1);
    const com = idDe(b);
    const quand = '2026-01-01T00:00:00.000Z';
    a.recevoir([await fabriquer(b, id, [ligne('card_comments', com, { id: com, item_id: id, project_id: projet, author_id: newId(), text: 'Faux', edited_at: null, deleted_at: null, deleted_by: null, created_at: quand, created_by: 'Ana', updated_at: quand, updated_by: 'Ana' })])]);
    expect(refus(a).at(-1)).toContain('celui d’un autre membre');
    expect(a.s.db.all('SELECT * FROM card_comments')).toEqual([]);
  }, 60_000);

  it('recréer la ligne d’un autre, en taisant qu’on l’a vue, est refusé et ne bloque personne', async () => {
    const { a, b, c, projet, scope, fiche: id } = await equipe({ risques: 'edit' });
    const naissance = a.changes.register.rowsOf(teamScopeKey(scope), { deviceId: a.deviceId, seq: a.s.db.get<{ seq: number }>("SELECT seq FROM team_rows WHERE tbl = 'items' AND key = ?", JSON.stringify([id]))!.seq }).find((r) => r.table === 'items' && r.key[0] === id)!;
    const risque = (await b.app.call('items.create', { projectId: projet, typeKey: 'risque', title: 'Vrai risque' })).id;
    const debut = b.envoyer();
    for (const p of [a, c]) p.recevoir(debut);
    const imite = (type: string, project: string): TeamRow => ({ ...naissance, cells: naissance.cells.map((x) => (x.column === 'type_key' ? { column: x.column, value: type } : x.column === 'project_id' ? { column: x.column, value: project } : x.column === 'title' ? { column: x.column, value: 'Détourné' } : x)) });
    for (const ligne of [imite('risque', projet), imite('action', newId())]) {
      const faux = await fabriquer(b, risque, [ligne]);
      const envois = [{ ...faux, header: { ...faux.header, seen: {}, teamSeen: {} } }];
      for (const p of [a, c]) p.recevoir(envois);
    }
    expect(a.s.db.all("SELECT reason FROM team_ops WHERE state = 'waiting'")).toEqual([]);
    expect(refus(a)).toHaveLength(2);
    expect(lire(a, id).title).toBe('Écrire le cahier des charges');
    await modifier(a, id, { title: 'Changé par Ana' });
    await modifier(c, id, { title: 'Changé par Cleo' });
    c.recevoir(a.envoyer());
    a.recevoir(c.envoyer());
    memeEtat([a, c], scope);
  }, 60_000);

  it('le retrait d’un responsable rejuge aussi ce qui s’appuyait sur sa nouvelle méthode, partout pareil', async () => {
    const { a, b, c, liste, scope, fiche: id, donner } = await equipe({});
    const cle = teamScopeKey(scope);
    donner(c, { documents: 'edit' });
    a.changes.act([{ kind: 'access-set', project: scope, memberId: membre(b), access: { kind: 'owner' }, cut: {} }]);
    echanger(liste);
    const { version } = b.s.db.get<{ version: string }>("SELECT version FROM method_versions WHERE method_key = 'builtin.phases' ORDER BY rowid DESC")!;
    b.s.tx(() => b.s.db.run("UPDATE projects SET method_key = 'builtin.phases', method_version = ? WHERE id = ?", version, scope.id));
    const deBao = b.envoyer();
    c.recevoir(deBao);
    await c.app.call('items.create', { projectId: scope.id, typeKey: 'livrable', title: 'Selon la nouvelle méthode' });
    const deCleo = c.envoyer();
    // Ana retire Bao sans avoir reçu son changement de méthode.
    a.changes.act([{ kind: 'access-set', project: scope, memberId: membre(b), access: { kind: 'none' }, cut: { [cle]: {} } }]);
    const deAna = a.envoyer();
    a.recevoir([...deCleo, ...deBao]);
    expect(refus(c)).toEqual([]);
    c.recevoir(deAna);
    b.recevoir([...deAna, ...deCleo]);
    // La méthode publiée par Bao, son changement de méthode, et l'élément que Cleo a créé avec un type que l'ancienne n'a pas.
    expect(refus(a)).toHaveLength(3);
    expect(verdicts(c)).toEqual(verdicts(a));
    expect(verdicts(b)).toEqual(verdicts(a));
    memeEtat(liste, scope);
    expect(a.s.projects.get(scope.id).methodKey).toBe('builtin.simple');
    expect(lire(a, id).title).toBe('Écrire le cahier des charges');
    expect(a.changes.received()[cle]).toEqual(c.changes.received()[cle]);
  }, 60_000);

  it('ne citer que le début d’un geste en deux morceaux n’évite pas d’être jugé de nouveau', async () => {
    const { a, b, c, liste, scope, fiche: id, donner } = await equipe({});
    donner(c, { documents: 'edit' });
    a.changes.act([{ kind: 'access-set', project: scope, memberId: membre(b), access: { kind: 'owner' }, cut: {} }]);
    echanger(liste);
    const { version } = b.s.db.get<{ version: string }>("SELECT version FROM method_versions WHERE method_key = 'builtin.phases' ORDER BY rowid DESC")!;
    b.s.tx(() => {
      b.s.db.run("UPDATE projects SET method_key = 'builtin.phases', method_version = ? WHERE id = ?", version, scope.id);
      b.s.db.run("UPDATE items SET title = 'Du même geste' WHERE id = ?", id);
    });
    const deBao = b.envoyer().flatMap((e): Envoi[] => {
      if (e.header.scope.kind === 'team') return [e];
      const debut = { ...e, op: { ...e.op, part: { n: 1, of: 2 }, rows: e.op.rows.filter((r) => r.table === 'projects') } };
      const suite = { header: { ...e.header, seq: e.header.seq + 1, previous: e.sha256, stamp: formatHlc(tick(parseHlc(e.header.stamp), 0)), seen: {}, teamSeen: {} }, op: { ...e.op, id: newId(), part: { n: 2, of: 2 }, rows: e.op.rows.filter((r) => r.table !== 'projects') }, sha256: sha256(newId()) };
      return [debut, suite];
    });
    c.recevoir(deBao);
    await c.app.call('items.create', { projectId: scope.id, typeKey: 'livrable', title: 'Selon la nouvelle méthode' });
    const debut = deBao.find((e) => e.op.part.of === 2)!;
    const [vrai] = c.envoyer() as [Envoi];
    const { [b.deviceId]: _tu, ...equipeCitee } = vrai.header.teamSeen;
    const triche = { ...vrai, header: { ...vrai.header, seen: { ...vrai.header.seen, [b.deviceId]: { seq: debut.header.seq, sha256: debut.sha256 } }, teamSeen: equipeCitee } };
    a.recevoir([...deBao, triche]);
    expect(refus(a)).toEqual([]);
    a.changes.act([{ kind: 'access-set', project: scope, memberId: membre(b), access: { kind: 'none' }, cut: { [teamScopeKey(scope)]: {} } }]);
    expect(a.changes.register.op(teamScopeKey(scope), triche.header)!.state).toBe('refused');
  }, 60_000);

  it('après un lot antidaté, le suivant doit encore dépasser ce que son auteur avait cité', async () => {
    const { a, b, c, fiche: id } = await equipe({ taches: 'edit' });
    await modifier(b, id, { title: 'Premier' });
    await modifier(b, id, { title: 'Second' });
    const [un, deux] = b.envoyer() as [Envoi, Envoi];
    await modifier(c, id, { title: 'De Cleo' });
    const [deCleo] = c.envoyer() as [Envoi];
    a.recevoir([deCleo, { ...un, header: { ...un.header, seen: { ...un.header.seen, [c.deviceId]: { seq: deCleo.header.seq, sha256: deCleo.sha256 } } } }, deux]);
    expect(refus(a)).toEqual(['dated', 'dated']);
  }, 60_000);

  it('qui a partagé le projet puis n’en est plus responsable ne recrée pas la fiche d’un autre', async () => {
    const { a, b, c, liste, projet, scope } = await equipe({ taches: 'edit', risques: 'edit' });
    // Avant la fiche de Bao : rien de ce qu'Ana enverra n'avoue l'avoir vue.
    const risque = (await a.app.call('items.create', { projectId: projet, typeKey: 'risque', title: 'D’Ana' })).id;
    a.changes.act([{ kind: 'access-set', project: scope, memberId: membre(b), access: { kind: 'owner' }, cut: {} }]);
    echanger(liste);
    const deBao = await creer(b, projet, 'De Bao');
    const { seq } = b.s.db.get<{ seq: number }>("SELECT seq FROM team_rows WHERE tbl = 'items' AND key = ?", JSON.stringify([deBao.id]))!;
    const naissance = b.changes.register.rowsOf(teamScopeKey(scope), { deviceId: b.deviceId, seq }).find((r) => r.table === 'items')!;
    const profileId = newId();
    a.changes.act([{ kind: 'profile-set', profile: { id: profileId, name: 'Risques seulement', cells: { risques: 'edit' } }, cut: {} }]);
    echanger(liste);
    a.changes.act([{ kind: 'access-set', project: scope, memberId: membre(a), access: { kind: 'profile', profileId }, cut: {} }]);
    echanger(liste);
    const faux = await fabriquer(a, risque, [{ ...naissance, cells: naissance.cells.map((x) => (x.column === 'type_key' ? { column: x.column, value: 'risque' } : x)) }]);
    c.recevoir([{ ...faux, header: { ...faux.header, seen: {} } }]);
    expect(refus(c)).toHaveLength(1);
    expect(lire(c, deBao.id)).toMatchObject({ typeKey: 'action', title: 'De Bao' });
  }, 60_000);

  it('confirmer qu’une ligne reste passe partout', async () => {
    const { a, b, liste, scope, fiche: id } = await equipe({ taches: 'delete' });
    await b.app.call('comment.add', { itemId: id, text: 'Mot de Bao' });
    b.changes.affirm('items', JSON.stringify([id]), ['']);
    b.changes.affirm('card_comments', JSON.stringify([b.s.db.get<{ id: string }>('SELECT id FROM card_comments')!.id]), ['']);
    echanger(liste);
    a.changes.affirm('items', JSON.stringify([id]), ['']);
    echanger(liste);
    memeEtat(liste, scope);
    expect(liste.flatMap(refus)).toEqual([]);
  }, 60_000);

  it('une tâche répétée avance, puis s’annule, chez qui n’a pas partagé le projet', async () => {
    const { b, liste, projet, scope, fiche: id } = await equipe({ taches: 'edit', pilotage: 'edit' }, async (p) => {
      await publishWithOwner(p.app, 'essai.libre');
      return 'essai.libre';
    });
    const [colonne] = (await b.app.call('board.createColumns', { projectId: projet, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] })).columns;
    await modifier(b, id, { fields: { echeance: '2026-03-10' } });
    await b.app.call('board.placeCard', { itemId: id, viewKey: VIEW, columnId: colonne!.id });
    await b.app.call('automation.setDueRepeat', { projectId: projet, itemId: id, rule: { unit: 'month', every: 1, anchorDay: 10 } });
    await b.app.call('board.setDone', { itemId: id, done: true });
    const serie = (await b.app.call('automation.list', { projectId: projet })).dueRepeats[0]!;
    const lot = await lotOf<DueCall>(b.app);
    const ctx = await context(b.app, projet);
    const fait = await lot((x) => runDueRepeat(x, { ctx, item: lire(b, id), series: serie.series, rule: { unit: serie.unit, every: serie.every, anchorDay: serie.anchorDay }, today: '2026-03-10', station: 'poste-essai' }));
    expect(fait).toMatchObject({ status: 'done', archived: true, failures: [] });
    echanger(liste);
    memeEtat(liste, scope);
    const state = await b.app.call('automation.list', { projectId: projet });
    const apres = await context(b.app, projet);
    expect((await lot((x) => undoDueRun(x, { ctx: apres, run: state.runs.find((r) => r.id === fait.run!.id)!, state }))).failure ?? null).toBeNull();
    echanger(liste);
    memeEtat(liste, scope);
    expect(liste.flatMap(refus)).toEqual([]);
  }, 60_000);

  it('une proposition se refuse avec la Modification de sa rubrique', async () => {
    const { a, b, liste, projet, scope } = await equipe(partout('delete'));
    const p = await a.app.call('proposals.create', { projectId: projet, sourceKind: 'manual', targetTypeKey: 'action', payload: { title: 'À voir' } } as never) as { id: string };
    echanger(liste);
    await b.app.call('proposals.reject', { id: p.id, note: 'Non' });
    echanger(liste);
    memeEtat(liste, scope);
    expect(refus(a)).toEqual([]);
  }, 60_000);

  it('supprimer définitivement une fiche n’efface pas l’histoire d’une autre', async () => {
    const { a, b, projet, fiche: id } = await equipe(partout('delete'));
    const autre = a.s.db.get<{ id: string; data: string }>("SELECT id, data FROM events WHERE entity_id = ? AND action = 'created'", id)!;
    const sienne = await creer(b, projet, 'À retirer');
    await supprimer(b, sienne.id);
    a.recevoir(b.envoyer());
    await effacer(b, projet, sienne.id);
    const [lot] = b.envoyer() as [Envoi];
    a.recevoir([{ ...lot, op: { ...lot.op, rows: [...lot.op.rows, { table: 'events', key: [autre.id], kind: 'purge', cells: [] }] } }]);
    expect(a.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', sienne.id)).toBeUndefined();
    expect(a.s.db.get<{ data: string }>('SELECT data FROM events WHERE id = ?', autre.id)!.data).toBe(autre.data);
  }, 60_000);

  it('le relevé garde toute colonne qu’une règle relit', () => {
    for (const [table, columns] of Object.entries(FIXED_COLUMNS)) {
      const row = birthFacts(columns.map((column) => ({ column, value: newId() })));
      expect(Object.keys(row).sort(), table).toEqual([...columns].sort());
    }
  });

  it('chacun change ses commentaires, pas ceux des autres ; le responsable peut les retirer', async () => {
    const { a, b, c, liste, scope, fiche: id } = await equipe({ taches: 'edit' });
    await b.app.call('comment.add', { itemId: id, text: 'Mot de Bao' });
    echanger(liste);
    const com = b.s.db.get<{ id: string }>('SELECT id FROM card_comments')!.id;
    c.changes.useLaw(regles());
    c.s.tx(() => c.s.db.run("UPDATE card_comments SET text = 'Détourné' WHERE id = ?", com));
    const envois = c.envoyer();
    for (const p of [a, b]) p.recevoir(envois);
    expect(refus(a)).toEqual([expect.stringContaining('Seule la personne qui a écrit ce texte')]);
    memeEtat([a, b], scope);
    expect(b.s.db.get('SELECT text FROM card_comments')).toEqual({ text: 'Mot de Bao' });
  }, 60_000);

  it('un accès réduit pendant que l’autre travaille hors ligne : même verdict quel que soit l’ordre d’arrivée', async () => {
    const { a, b, c, projet, scope, fiche: id, donner } = await equipe({ taches: 'delete' });
    await creer(b, projet, 'Avant');
    const avant = b.envoyer();
    a.recevoir(avant);
    donner(b, {});
    // Bao n'a pas encore appris ce changement.
    await creer(b, projet, 'Après');
    await supprimer(b, id);
    const apres = b.envoyer();
    const deAna = a.envoyer();
    a.recevoir(apres);
    c.recevoir([...avant, ...apres]);
    expect(lire(c, id).deletedAt ?? null).not.toBeNull(); // Cleo ne connaît pas encore le nouvel accès
    c.recevoir(deAna);
    expect(refus(a).length).toBe(2);
    expect(verdicts(c)).toEqual(verdicts(a));
    memeEtat([a, c], scope);
    expect(lire(c, id).deletedAt ?? null).toBeNull();
    // Bao l'apprend : sa saisie refusée quitte son écran, comme chez les autres, et la suite est refusée chez lui.
    b.recevoir(deAna);
    memeEtat([a, b], scope);
    await expect(creer(b, projet, 'Encore')).rejects.toThrow(/lecture/i);
  }, 60_000);

  it('des gestes mêlés, arrivés dans le désordre, laissent le même état partout', async () => {
    const { a, b, c, liste, projet, scope, donner } = await equipe(partout('delete'));
    const des = hasard(535);
    for (let tour = 0; tour < 12; tour++) {
      for (const p of des.melanger([b, c])) {
        const cartes = p.s.db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL ORDER BY id', projet);
        const cible = cartes[des.nombre(cartes.length)];
        const geste = des.nombre(4);
        const fait = geste === 0 || !cible ? creer(p, projet, `Carte ${tour}`) : geste === 1 ? modifier(p, cible.id, { title: `Titre ${tour}` }) : geste === 2 ? p.app.call('comment.add', { itemId: cible.id, text: `Mot ${tour}` }) : supprimer(p, cible.id);
        await (fait as Promise<unknown>).catch((e: { code?: string }) => { if (e.code !== 'FORBIDDEN') throw e; });
      }
      if (tour % 4 === 1) donner(des.nombre(2) ? b : c, des.nombre(2) ? { taches: 'edit' } : partout('delete'));
      if (tour % 3 === 2) echanger(liste, (l) => des.melanger(l));
    }
    echanger(liste, (l) => des.melanger(l));
    memeEtat(liste, scope);
    expect(verdicts(b)).toEqual(verdicts(a));
    expect(verdicts(c)).toEqual(verdicts(a));
  }, 120_000);

  it('une suppression définitive passe partout, et reste jugée de même quand un accès change ensuite', async () => {
    const { a, b, liste, projet, scope, fiche: id, donner } = await equipe(partout('delete'));
    await b.app.call('comment.add', { itemId: id, text: 'À effacer' });
    await supprimer(b, id);
    await effacer(b, projet, id);
    echanger(liste);
    memeEtat(liste, scope);
    expect(a.s.db.get('SELECT 1 AS x FROM items WHERE id = ?', id)).toBeUndefined();
    const cle = teamScopeKey(scope);
    const vus = a.changes.received()[cle]!;
    const equipeVue = a.changes.received().team!;
    expect(a.changes.tidy(cle, { deposited: 1e6, others: liste.slice(1).map((p) => ({ deviceId: p.deviceId, received: p.changes.received()[cle]!, made: vus[p.deviceId] ?? 0, teamMade: equipeVue[p.deviceId] ?? 0 })) })).toBe(true);
    donner(b, {});
    echanger(liste);
    expect([refus(a), refus(b)]).toEqual([[], []]);
    memeEtat(liste, scope);
  }, 60_000);

  it('effacer un projet privé ne touche pas au projet partagé qui le citait', async () => {
    const { b, liste, projet, fiche: id } = await equipe({ taches: 'edit' });
    const prive = await b.app.call('projects.create', { name: 'Privé', code: 'PRIVE', methodKey: 'builtin.simple' });
    const mienne = await creer(b, prive.id, 'À moi');
    await b.app.call('links.create', { projectId: projet, fromId: id, toId: mienne.id, kind: 'depends_on' } as never);
    echanger(liste);
    await b.app.call('projects.delete', { id: prive.id, rev: b.s.projects.get(prive.id).rev });
    await b.app.call('trash.purgeProject', { projectId: prive.id, confirmName: 'Privé' });
    echanger(liste);
    expect(liste.flatMap(refus)).toEqual([]);
    // Le lien part partout. Le Journal des autres garde, lui, les identifiants du lien (limite dite dans D-535).
    for (const p of liste) {
      expect(p.s.db.all('SELECT id FROM links'), p.nom).toEqual([]);
      expect(lire(p, id).title, p.nom).toBe('Écrire le cahier des charges');
    }
  }, 60_000);
});
