/**
 * ETUDE-D278-HEURES (décision D-278 ; UC-18, UC-08, UC-42 ; passage CH-305) — **mesures de l'état actuel**, aucun changement du
 * produit. Chaque attente passe et décrit ce que le logiciel fait aujourd'hui ; un commentaire dit « voulu » (conforme à D-278 ou
 * sans rapport) ou « contraire à D-278 ». Prénoms de la décision : Marc (chef de projet, administrateur, poste A) retire à Paul
 * (poste P) l'accès au projet Alpha ; Sophie reprend ses fonctions ; Beta reste à Paul.
 *
 * Lecture de D-278 par la coordination (`docs/DECISIONS.md`) : (1) les heures **faites** restent comptées dans le projet, au nom
 * de Paul, lisibles par qui lit les temps du projet ; (2) les heures **prévues** passent à qui reprend ses fonctions, et tant que
 * personne n'est choisi le projet le signale ; (3) rien d'un projet retiré ne reste lisible par Paul.
 *
 * Montage : `etude-d278-monde.ts`. Statut maximal de la preuve : « intégré (Linux), postes simulés ».
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { nettoyer, rows, settle } from './doc-versions-montage';
import { appel, compte, LUNDI, MARDI, monde, NOTE_PAUL, personne, type Monde } from './etude-d278-monde';

afterEach(nettoyer);

const REFUS_PROJET = { servi: false, code: 'NOT_FOUND', message: 'Projet introuvable, ou que vous ne lisez pas.' };
/** Tables propres au poste qui portent des heures ou du prévu, avec leur colonne de projet. */
const TABLES = ['timesheets_entries', 'timesheets_remaining', 'timesheets_review_settings', 'timesheets_visas', 'resources_assignments'] as const;
const parProjet = (x: BackendApp, projectId: string): Record<string, number> => Object.fromEntries(TABLES.map((t) => [t, compte(x, t, 'project_id = ?', projectId)]));

interface Scene {
  m: Monde;
  /** Poste de Paul (jeton de Paul, compte de Paul). */
  P: BackendApp;
  recette: { id: string };
  cablage: { id: string };
  /** Personne « Paul » de la liste du poste A, de la liste du poste P : deux identifiants différents. */
  paulA: string;
  paulP: string;
  sophieA: string;
}

/**
 * Alpha porte « Recette » (10 j, responsable Paul), Beta porte « Câblage » (4 j, responsable Paul). Sur **son** poste, Paul saisit
 * 2 j sur Alpha (avec une note) et 1 j sur Beta, réestime le reste à faire de Recette (9 j), s'affecte à 100 % et règle le visa à
 * la semaine ; il saisit aussi 1 j pour « Léa » et le vise (une ligne de visa). Sur le sien, Marc saisit 1 j **pour** Paul, lui
 * affecte Recette à 100 % et lui donne un taux de 400 € par j.
 */
async function scene(): Promise<Scene> {
  const m = await monde();
  const { a } = m;
  const recette = await a.call('items.create', { projectId: m.alpha, typeKey: 'action', title: 'Recette', fields: { charge: 10, responsable: 'Paul', echeance: '2026-12-18' } });
  const cablage = await a.call('items.create', { projectId: m.beta, typeKey: 'action', title: 'Câblage', fields: { charge: 4, responsable: 'Paul' } });
  const paulA = await personne(a, 'Paul');
  const sophieA = await personne(a, 'Sophie');
  await a.call('sync.syncNow');
  const P = await m.joindre('Paul', m.paul.id);
  const paulP = await personne(P, 'Paul');
  const leaP = await personne(P, 'Léa');
  await P.call('timesheets.set', { projectId: m.alpha, entries: [{ itemId: recette.id, day: LUNDI, quantity: 2, note: NOTE_PAUL }] });
  await P.call('timesheets.set', { projectId: m.beta, entries: [{ itemId: cablage.id, day: LUNDI, quantity: 1 }] });
  await P.call('timesheets.setRemaining', { projectId: m.alpha, itemId: recette.id, remaining: 9 });
  await P.call('resources.assign', { projectId: m.alpha, itemId: recette.id, parts: [{ personId: paulP, percent: 100 }] });
  await P.call('timesheets.setFor', { projectId: m.alpha, personId: leaP, entries: [{ itemId: recette.id, day: MARDI, quantity: 1 }] });
  const reglage = await P.call('timesheets.setReviewSettings', { projectId: m.alpha, mode: 'visa', period: 'week' });
  const semaine = reglage.periods!.find((r) => r.personId === leaP)!;
  await P.call('timesheets.approve', { projectId: m.alpha, personId: leaP, start: semaine.start, end: semaine.end });
  await a.call('timesheets.setFor', { projectId: m.alpha, personId: paulA, entries: [{ itemId: recette.id, day: MARDI, quantity: 1 }] });
  await a.call('resources.assign', { projectId: m.alpha, itemId: recette.id, parts: [{ personId: paulA, percent: 100 }] });
  await a.call('resources.setRate', { personId: paulA, amount: 400, currency: '€', unit: 'j' });
  await settle(a, P);
  return { m, P, recette, cablage, paulA, paulP, sophieA };
}

/** Marc retire l'attribution de Paul sur Alpha et l'envoie ; rend le bilan du cycle suivant du poste donné. */
async function retirer(m: Monde, poste: BackendApp) {
  await m.a.call('access.unassign', { id: m.assignAlpha.id });
  expect(await m.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
  return poste.call('sync.syncNow');
}

describe('ETUDE-D278 — où vivent les heures aujourd’hui, et ce qu’elles deviennent au retrait d’un accès', () => {
  it('avant le retrait : chaque poste ne connaît que les heures saisies chez lui ; le point n’en a aucune ; le chef de projet ne lit pas les heures que Paul a saisies', async () => {
    const { m, P, recette, paulA, paulP } = await scene();
    const { a, p } = m;
    // La liste des personnes est propre au poste : « Paul » a un identifiant sur A et un autre sur P ; le point n'a personne.
    expect(paulA).not.toBe(paulP);
    for (const t of [...TABLES, 'people', 'resources_rates']) expect(compte(p, t), `point ${t}`).toBe(0);
    expect(rows(p, "SELECT method FROM sync_ops WHERE method LIKE 'timesheets.%' OR method LIKE 'resources.%' OR method LIKE 'people.%'")).toEqual([]);
    // Poste de Paul : ses 2 j (et 1 j de Léa), son reste à faire réestimé, son réglage, son affectation.
    expect(parProjet(P, m.alpha)).toEqual({ timesheets_entries: 2, timesheets_remaining: 1, timesheets_review_settings: 1, timesheets_visas: 1, resources_assignments: 1 });
    const surP = await P.call('timesheets.summary', { projectId: m.alpha });
    expect(surP.rows[0]).toMatchObject({ itemId: recette.id, planned: 10, actual: 3, mine: 2, remaining: 9, remainingSource: 'reestimated' });
    // Poste de Marc — contraire à D-278 (1) : le chef de projet lit 1 j (celui qu'il a saisi lui-même pour Paul), jamais les 2 j
    // que Paul a faits et saisis ; le reste à faire réestimé par Paul (9 j) ne lui arrive pas non plus (le sien est calculé).
    expect(parProjet(a, m.alpha)).toEqual({ timesheets_entries: 1, timesheets_remaining: 0, timesheets_review_settings: 0, timesheets_visas: 0, resources_assignments: 1 });
    const surA = await a.call('timesheets.summary', { projectId: m.alpha });
    expect(surA.rows[0]).toMatchObject({ planned: 10, actual: 1, remaining: 9, remainingSource: 'computed', estimate: null });
    expect(surA.rows[0]!.byPerson).toEqual([{ personId: paulA, name: 'Paul', actual: 1, planned: 10 }]);
    expect((await a.call('timesheets.reviewSettings', { projectId: m.alpha })).mode).toBe('none');
    // Coût valorisé (valeur acquise, BAO-24) sur le poste de Marc : 1 j × 400 € ; les 2 j de Paul (800 €) n'y sont pas.
    expect(await a.call('finance.earnedValue', { projectId: m.alpha, asOf: '2026-11-30' })).toMatchObject({ status: 'shown', peopleReason: 'counted', actualCost: 400 });
    // Voulu : sur son poste, Paul ne reçoit aucun coût des personnes (il n'a pas le droit des taux ; le taux est d'ailleurs propre au poste de Marc).
    expect(await P.call('finance.earnedValue', { projectId: m.alpha, asOf: '2026-11-30' })).toMatchObject({ peopleReason: 'no_right', actualCost: null });
    // Seul le champ « Responsable » de l'élément (répliqué) est commun aux deux postes : la charge prévue y est à « Paul ».
    for (const x of [a, P]) expect((await x.call('finance.workload', { projectId: m.alpha })).resources.map((r) => r.resource)).toEqual(['Paul']);
  }, 180_000);

  it('retrait de l’accès de Paul à Alpha : le réalignement de son poste supprime ses heures d’Alpha sans avis, sans copie ; elles n’existent plus nulle part', async () => {
    const { m, P, recette, cablage, paulA } = await scene();
    const { a, p } = m;
    const bilan = await retirer(m, P);
    // Le bilan : un projet retiré, des lignes d'historique reportées — pas un mot des temps, rien au dossier de récupération.
    expect(bilan).toMatchObject({ ok: true, realigned: true, recovered: 0, sent: 0, refused: 0, received: 1 });
    expect(bilan.message).toContain('réalignement effectué');
    expect(bilan.message).toContain('1 projet retiré, 0 ajouté');
    expect(bilan.message).not.toMatch(/temps|heure|saisie|reste à faire|affectation/i);
    expect(await P.call('sync.recoveryList')).toEqual({ items: [], totalBytes: 0 });
    // Seule trace de la perte : des **nombres de lignes** par table dans l'événement technique du réalignement (historique propre au
    // poste, jamais affiché au bilan) — combien, jamais quoi.
    const trace = JSON.parse(rows<{ data: string }>(P, "SELECT data FROM events WHERE action = 'sync.realigned' ORDER BY seq DESC LIMIT 1")[0]!.data) as { stationTables: Record<string, { copied: number; dropped: number }> };
    expect(Object.fromEntries(TABLES.map((t) => [t, trace.stationTables[t]]))).toEqual({
      timesheets_entries: { copied: 1, dropped: 2 },
      timesheets_remaining: { copied: 0, dropped: 1 },
      timesheets_review_settings: { copied: 0, dropped: 1 },
      timesheets_visas: { copied: 0, dropped: 1 },
      resources_assignments: { copied: 0, dropped: 1 },
    });
    // Contraire à D-278 (1) : saisies (2 j de Paul avec sa note, 1 j de Léa), reste à faire réestimé, réglage, visa et affectation
    // d'Alpha sont supprimés du poste de Paul. Voulu : les heures de Beta, projet gardé, restent.
    expect(parProjet(P, m.alpha)).toEqual({ timesheets_entries: 0, timesheets_remaining: 0, timesheets_review_settings: 0, timesheets_visas: 0, resources_assignments: 0 });
    expect(rows(P, 'SELECT project_id, item_id, day, quantity FROM timesheets_entries')).toEqual([{ project_id: m.beta, item_id: cablage.id, day: LUNDI, quantity: 1 }]);
    // Le journal de synchronisation du poste garde la trace des gestes (méthode, compte), sans jour, ni quantité, ni note.
    const journal = rows<{ method: string; params: string | null }>(P, "SELECT method, params FROM sync_ops WHERE method LIKE 'timesheets.%' OR method = 'resources.assign' ORDER BY local_seq");
    expect(journal.map((o) => o.method)).toEqual(['timesheets.set', 'timesheets.set', 'timesheets.setRemaining', 'resources.assign', 'timesheets.setFor', 'timesheets.setReviewSettings', 'timesheets.approve']);
    expect(JSON.stringify(journal)).not.toContain('Zircon');
    // Voulu, D-278 (3) : Paul ne lit plus rien d'Alpha par l'API (même refus que pour un projet inconnu), il lit toujours Beta.
    for (const method of ['timesheets.week', 'timesheets.summary', 'timesheets.reviewSettings', 'resources.project', 'finance.workload', 'history.list']) {
      const r = await appel(P, method, method === 'timesheets.week' ? { projectId: m.alpha, weekOf: LUNDI } : { projectId: m.alpha });
      expect(r.servi, method).toBe(false);
    }
    expect(await appel(P, 'timesheets.week', { projectId: m.alpha, weekOf: LUNDI })).toEqual(REFUS_PROJET);
    expect((await P.call('timesheets.week', { projectId: m.beta, weekOf: LUNDI })).rows.map((r) => r.cells)).toEqual([[{ day: LUNDI, quantity: 1 }]]);
    // Reste dans la base du poste de Paul (non rendu par l'API, écart à D-278 (3) pour qui ouvre le fichier) : l'historique propre au
    // poste d'Alpha, reporté par le réalignement, avec la référence et le titre de l'élément et le reste à faire réestimé.
    const restes = rows<{ data: string }>(P, "SELECT data FROM events WHERE project_id = ? AND entity_kind IN ('timesheet', 'timesheet_remaining', 'resource_assignment') ORDER BY seq", m.alpha).map((e) => (JSON.parse(e.data) as { summary: string }).summary);
    expect(restes).toContain('Reste à faire réestimé : 9 j');
    expect(restes).toContain('Affectations de A-1 : Paul 100 %');
    expect(rows<{ data: string }>(P, "SELECT data FROM events WHERE project_id = ? AND entity_kind = 'resource_assignment'", m.alpha)[0]!.data).toContain('Recette');
    // Les 2 j faits par Paul n'existent plus nulle part : ni au point, ni chez Marc, qui garde seulement ce qu'il a saisi (1 j).
    expect(compte(p, 'timesheets_entries')).toBe(0);
    expect(rows(a, 'SELECT person_id, day, quantity FROM timesheets_entries')).toEqual([{ person_id: paulA, day: MARDI, quantity: 1 }]);
    // Chez Marc, rien ne change et rien ne signale le retrait — D-278 (2) : le prévu reste à Paul (voulu tant que personne n'est
    // choisi), mais le projet ne le signale pas (contraire) ; aucune réattribution n'est proposée.
    const surA = await a.call('timesheets.summary', { projectId: m.alpha });
    expect(surA.rows[0]!.byPerson).toEqual([{ personId: paulA, name: 'Paul', actual: 1, planned: 10 }]);
    expect(surA.removedPeople).toEqual([]);
    expect((await a.call('finance.workload', { projectId: m.alpha })).resources.map((r) => [r.resource, r.total])).toEqual([['Paul', 9]]);
    expect((await a.call('resources.project', { projectId: m.alpha })).items.map((i) => [i.itemId, i.person, i.parts.map((x) => [x.name, x.percent])])).toEqual([[recette.id, 'Paul', [['Paul', 100]]]]);
    expect(await a.call('finance.earnedValue', { projectId: m.alpha, asOf: '2026-11-30' })).toMatchObject({ actualCost: 400 });
  }, 180_000);

  it('Paul retrouve l’accès plus tard : Alpha revient sur son poste, ses heures ne reviennent pas', async () => {
    const { m, P } = await scene();
    await retirer(m, P);
    await m.a.call('access.assign', { accountId: m.paul.id, roleId: m.role.id, scope: { kind: 'project', projectId: m.alpha } });
    await m.a.call('sync.syncNow');
    const retour = await P.call('sync.syncNow');
    expect(retour).toMatchObject({ ok: true, realigned: true, recovered: 0 });
    expect(retour.message).toContain('0 projet retiré, 1 ajouté');
    // Contraire à D-278 (1) : le tableau des temps de Paul repart de zéro (réalisé 0, reste calculé 10 j, réglage « Pas de validation »).
    expect(parProjet(P, m.alpha)).toEqual({ timesheets_entries: 0, timesheets_remaining: 0, timesheets_review_settings: 0, timesheets_visas: 0, resources_assignments: 0 });
    const s = await P.call('timesheets.summary', { projectId: m.alpha });
    expect(s.rows[0]).toMatchObject({ planned: 10, actual: 0, mine: 0, remaining: 10, remainingSource: 'computed', estimate: null });
    expect((await P.call('timesheets.reviewSettings', { projectId: m.alpha })).mode).toBe('none');
  }, 180_000);
});

describe('ETUDE-D278 — poste partagé par deux comptes', () => {
  it('poste joint avec le jeton de Sophie, utilisé par Paul : au retrait, aucun réalignement ; ses heures restent sur ce poste, lues par Sophie, plus par Paul', async () => {
    const m = await monde();
    const { a } = m;
    const recette = await a.call('items.create', { projectId: m.alpha, typeKey: 'action', title: 'Recette', fields: { charge: 10, responsable: 'Paul' } });
    await a.call('sync.syncNow');
    const S = await m.joindre('Partage', m.sophie.id, m.paul.id);
    const paulS = await personne(S, 'Paul');
    await S.call('timesheets.set', { projectId: m.alpha, entries: [{ itemId: recette.id, day: LUNDI, quantity: 2, note: NOTE_PAUL }] });
    const bilan = await retirer(m, S);
    // La portée de la copie est celle du compte du jeton (Sophie, qui lit toujours Alpha) : pas de réalignement.
    expect(bilan).toMatchObject({ ok: true, received: 1 });
    expect(bilan.realigned).toBeUndefined();
    expect(rows(S, 'SELECT project_id, person_id, day, quantity, note FROM timesheets_entries')).toEqual([{ project_id: m.alpha, person_id: paulS, day: LUNDI, quantity: 2, note: NOTE_PAUL }]);
    // Voulu, D-278 (3) : Paul ne lit plus Alpha sur ce poste.
    expect(await appel(S, 'timesheets.week', { projectId: m.alpha, weekOf: LUNDI })).toEqual(REFUS_PROJET);
    // Conforme à D-278 (1) **sur ce poste seulement** : Sophie, qui lit les temps du projet, lit les 2 j de Paul, à son nom, note comprise.
    await S.call('access.selectAccount', { accountId: m.sophie.id });
    expect((await S.call('timesheets.summary', { projectId: m.alpha })).rows[0]!.byPerson).toEqual([{ personId: paulS, name: 'Paul', actual: 2, planned: 10 }]);
    expect((await S.call('timesheets.week', { projectId: m.alpha, weekOf: LUNDI, personId: paulS })).rows[0]!.cells).toEqual([{ day: LUNDI, quantity: 2, note: NOTE_PAUL }]);
    // … mais ni le point ni le poste de Marc ne les ont.
    expect(compte(m.p, 'timesheets_entries')).toBe(0);
    expect(compte(a, 'timesheets_entries')).toBe(0);
  }, 180_000);

  it('poste joint avec le jeton de Paul, utilisé aussi par Sophie : au retrait, Alpha quitte le poste pour les deux, avec les heures que Sophie y avait saisies', async () => {
    const m = await monde();
    const { a } = m;
    const recette = await a.call('items.create', { projectId: m.alpha, typeKey: 'action', title: 'Recette', fields: { charge: 10, responsable: 'Sophie' } });
    await a.call('sync.syncNow');
    const S = await m.joindre('Partage', m.paul.id, m.sophie.id);
    await personne(S, 'Sophie');
    await S.call('timesheets.set', { projectId: m.alpha, entries: [{ itemId: recette.id, day: LUNDI, quantity: 3 }] });
    const bilan = await retirer(m, S);
    expect(bilan).toMatchObject({ ok: true, realigned: true, recovered: 0 });
    // Contraire à D-278 (1), et au-delà de la décision : Sophie garde son accès à Alpha mais perd ses heures saisies sur ce poste.
    expect(compte(S, 'timesheets_entries')).toBe(0);
    expect((await S.call('projects.list')).map((x) => x.name)).toEqual([]);
    // Témoin : sur un poste joint avec **son** jeton, Sophie lit toujours Alpha (son accès n'a pas changé) — sans ses 3 j.
    const T = await m.joindre('Sophie', m.sophie.id);
    expect((await T.call('projects.list')).map((x) => x.name)).toEqual(['Alpha']);
    expect((await T.call('timesheets.summary', { projectId: m.alpha })).totals).toMatchObject({ actual: 0 });
  }, 180_000);
});

describe('ETUDE-D278 — ce que le logiciel offre aujourd’hui pour « la personne qui reprend les fonctions »', () => {
  it('la fusion de personnes ne sert pas à réattribuer : refusée pour une personne liée à un compte', async () => {
    const { m, paulA } = await scene();
    // Voulu (BAO-4 D4) : la fusion réunit deux écritures d'une même personne ; elle déplacerait aussi les heures **faites** de Paul
    // vers Sophie, ce que D-278 (1) ne veut pas. Ici elle est refusée avant toute écriture.
    expect(await appel(m.a, 'people.merge', { keep: 'Sophie', absorb: 'Paul', confirmed: true })).toEqual({
      servi: false,
      code: 'VALIDATION',
      message: '« Paul » est liée à un compte de l’équipe : le nom du compte fait foi, gardez ce nom et fusionnez l’autre écriture avec lui.',
    });
    expect(rows(m.a, 'SELECT person_id FROM timesheets_entries')).toEqual([{ person_id: paulA }]);
  }, 180_000);

  it('Paul retiré de la liste des personnes de Marc : ses heures faites restent comptées mais sans nom ni coût ; son prévu devient « sans ressource », à personne', async () => {
    const { m, paulA } = await scene();
    const { a } = m;
    await a.call('people.remove', { id: paulA });
    const s = await a.call('timesheets.summary', { projectId: m.alpha });
    // Contraire à D-278 (1) « à son nom » : 1 j compté, nom perdu (`name: null`), proposé à l'effacement en bloc (`removedPeople`).
    expect(s.rows[0]).toMatchObject({ planned: 10, actual: 1 });
    expect(s.rows[0]!.byPerson).toEqual([{ personId: paulA, name: null, actual: 1 }]);
    expect(s.removedPeople).toEqual([{ personId: paulA, entries: 1 }]);
    // Coût valorisé : une personne retirée n'a plus de taux, son réalisé ne vaut plus rien (400 € → 0).
    expect(await a.call('finance.earnedValue', { projectId: m.alpha, asOf: '2026-11-30' })).toMatchObject({ peopleReason: 'no_rate', actualCost: 0 });
    // Contraire à D-278 (2) : la part de Paul (BAO-5, question 6 de la fiche, non tranchée) reste comptée « sans ressource », sans
    // coût, et la charge prévue passe à « Sans ressource » — à personne, jamais à qui reprend.
    const r = await a.call('resources.project', { projectId: m.alpha });
    expect(r.items[0]).toMatchObject({ person: 'Paul', parts: [{ personId: null, name: null, percent: 100 }] });
    expect(r.loads).toEqual([{ personId: null, name: null, load: 10 }]);
    expect((await a.call('finance.workload', { projectId: m.alpha })).resources.map((x) => [x.resource, x.label, x.total])).toEqual([[null, 'Sans ressource', 9]]);
  }, 180_000);

  it('reprise à la main par Marc, élément par élément (deux gestes) : le champ « Responsable » part à l’équipe, les parts restent sur son poste ; les heures faites restent à Paul', async () => {
    const { m, P, recette, paulA, sophieA } = await scene();
    const { a } = m;
    await retirer(m, P);
    const item = await a.call('items.get', { id: recette.id });
    await a.call('items.update', { id: recette.id, rev: item.rev, fields: { responsable: 'Sophie' } });
    await a.call('resources.assign', { projectId: m.alpha, itemId: recette.id, parts: [{ personId: sophieA, percent: 100 }] });
    // Conforme à D-278 (1) et (2) **sur le poste de Marc** : le réalisé (1 j) reste à Paul, le prévu (10 j) et le reste (9 j) sont à Sophie.
    const s = await a.call('timesheets.summary', { projectId: m.alpha });
    expect(s.rows[0]).toMatchObject({ planned: 10, actual: 1, remaining: 9 });
    expect(s.rows[0]!.byPerson).toEqual([
      { personId: paulA, name: 'Paul', actual: 1 },
      { personId: sophieA, name: 'Sophie', actual: 0, planned: 10 },
    ]);
    expect((await a.call('finance.workload', { projectId: m.alpha })).resources.map((x) => [x.resource, x.total])).toEqual([['Sophie', 9]]);
    // Deux écritures de nature différente : le champ de l'élément est envoyé à l'équipe, les parts ne quittent pas le poste de Marc.
    expect(rows(a, "SELECT method, state FROM sync_ops WHERE method IN ('items.update', 'resources.assign') ORDER BY local_seq DESC LIMIT 2")).toEqual([
      { method: 'resources.assign', state: 'local' },
      { method: 'items.update', state: 'pending' },
    ]);
    await a.call('sync.syncNow');
    expect(compte(m.p, 'resources_assignments')).toBe(0);
    expect(rows<{ fields: string }>(m.p, 'SELECT fields FROM items WHERE id = ?', recette.id)[0]!.fields).toContain('"responsable":"Sophie"');
  }, 180_000);
});
