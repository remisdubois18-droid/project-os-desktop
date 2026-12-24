/** « À vérifier » (D-537) hors du cas simple : colonnes qui vont ensemble, valeurs du projet, détails d'une fiche, saisies mises de côté. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TeamReviewEntry } from '../../src/core/contracts/api/team-review';
import { ReviewTexts } from '../../src/backend/modules/team/review/texts';
import { columnWord, ROW_WORDS } from '../../src/backend/modules/team/review/words';
import { creer, echanger, fermerPostes, lire, modifier, partage, postes, regles, supprimer, type Poste } from '../helpers/postes';

afterEach(fermerPostes);

const revoir = (p: Poste) => p.app.call('team.review', {});
async function seule(p: Poste): Promise<TeamReviewEntry> {
  const { entries } = await revoir(p);
  expect(entries.map((e) => `${e.kind} ${e.subject} ${e.field}`), p.nom).toHaveLength(1);
  return entries[0]!;
}
const reprendre = (p: Poste, e: TeamReviewEntry) => p.app.call('team.settleReview', { id: e.id, mark: e.mark, choice: { kind: 'other', key: e.others[0]!.key } });

describe('choisir une valeur hors d’une fiche ordinaire', () => {
  it('horaire d’une réunion : début et fin forment un seul désaccord, et se reprennent ensemble', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    await a!.app.call('meetings.schedule', { projectId: projet, title: 'Point du lundi', date: '2027-01-04' });
    const { meeting_id: id } = a!.s.db.get<{ meeting_id: string }>('SELECT meeting_id FROM meeting_details')!;
    echanger([a!, b!]);
    a!.s.tx(() => a!.s.db.run("UPDATE meeting_details SET start_time = '14:00', end_time = '15:00', time_zone = 'Europe/Paris' WHERE meeting_id = ?", id));
    b!.s.tx(() => b!.s.db.run("UPDATE meeting_details SET start_time = '16:00', end_time = '17:30', time_zone = 'Europe/Paris' WHERE meeting_id = ?", id));
    echanger([a!, b!]);
    const e = await seule(a!);
    expect(e).toMatchObject({ kind: 'value', field: 'Horaire', itemId: id, subject: expect.stringMatching(/^Réunion, dans /) });
    const horaires = () => [a!, b!].map((p) => p.s.db.get('SELECT start_time, end_time FROM meeting_details WHERE meeting_id = ?', id));
    const avant = horaires()[0];
    await reprendre(a!, e);
    echanger([a!, b!]);
    const [x, y] = horaires();
    expect(x).toEqual(y);
    expect(x).not.toEqual(avant);
    expect([{ start_time: '14:00', end_time: '15:00' }, { start_time: '16:00', end_time: '17:30' }]).toContainEqual(x);
    expect((await revoir(b!)).total).toBe(0);
  });

  it('nom du projet : le choix s’inscrit au Journal du projet', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    for (const [p, name] of [[a!, 'Portail d’Ana'], [b!, 'Portail de Bao']] as const) await p.app.call('projects.update', { id: projet, rev: p.s.projects.get(projet).rev, name });
    echanger([a!, b!]);
    const e = await seule(b!);
    expect(e).toMatchObject({ field: 'Nom', itemId: null, projectId: projet });
    await reprendre(b!, e);
    echanger([a!, b!]);
    expect(a!.s.projects.get(projet).name).toBe(e.others[0]!.text);
    expect(a!.s.projects.get(projet).name).toBe(b!.s.projects.get(projet).name);
    expect((await a!.app.call('history.list', { projectId: projet })).filter((x) => x.action === 'team.settled')).toHaveLength(1);
  });

  it('valeur calculée du projet : « Recalculer » clôt le désaccord', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    for (const [p, name] of [[a!, 'Un'], [b!, 'Deux']] as const) await p.app.call('projects.update', { id: projet, rev: p.s.projects.get(projet).rev, name });
    echanger([a!, b!]);
    // Aucune méthode fournie ne calcule un champ de projet : le nom en tient lieu.
    const calcule = vi.spyOn(ReviewTexts.prototype, 'isComputed').mockReturnValue(true);
    try {
      const e = await seule(a!);
      expect(e.actions).toEqual(['recompute']);
      await a!.app.call('team.settleReview', { id: e.id, mark: e.mark, choice: { kind: 'shown' } });
      expect((await revoir(a!)).total).toBe(0);
    } finally {
      calcule.mockRestore();
    }
  });

  it('case d’une liste et commentaire : dits avec la fiche dont ils font partie', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    await a!.app.call('checklist.add', { itemId: fiche, text: 'Relire' });
    echanger([a!, b!]);
    const { id } = a!.s.db.get<{ id: string }>('SELECT id FROM checklist_items')!;
    for (const [p, text] of [[a!, 'Relire deux fois'], [b!, 'Relire à voix haute']] as const) p.s.tx(() => p.s.db.run('UPDATE checklist_items SET text = ? WHERE id = ?', text, id));
    echanger([a!, b!]);
    const e = await seule(a!);
    expect(e).toMatchObject({ field: 'Texte', itemId: fiche, subject: expect.stringMatching(/^Case à cocher « .+ », dans .+ « Écrire le cahier des charges »$/) });
    expect((await a!.app.call('team.review', { itemId: fiche })).entries).toEqual([e]);
    await reprendre(a!, e);
    echanger([a!, b!]);
    expect(b!.s.db.get('SELECT text FROM checklist_items')).toEqual({ text: e.others[0]!.text });
  });

  it('avancement et rattachement d’une fiche : repris sans perdre le reste', async () => {
    const { postes: [a, b], projet, fiche } = await partage('Ana', 'Bao');
    const [un, deux] = [await creer(a!, projet, 'Lot un'), await creer(a!, projet, 'Lot deux')];
    echanger([a!, b!]);
    a!.s.tx(() => a!.s.db.run('UPDATE items SET parent_id = ?, percent_complete = 30, rev = rev + 1 WHERE id = ?', un.id, fiche));
    b!.s.tx(() => b!.s.db.run('UPDATE items SET parent_id = ?, percent_complete = 60, rev = rev + 1 WHERE id = ?', deux.id, fiche));
    echanger([a!, b!]);
    const { entries } = await revoir(a!);
    expect(entries.map((e) => e.field).sort()).toEqual(['Avancement (%)', 'Rattachement']);
    for (const e of entries) expect([e.shown!.text, e.others[0]!.text].sort()).toEqual(e.field === 'Rattachement' ? [`${un.ref} « Lot un »`, `${deux.ref} « Lot deux »`].sort() : ['30', '60']);
    const lien = entries.find((e) => e.field === 'Rattachement')!;
    await reprendre(a!, lien);
    echanger([a!, b!]);
    expect((await seule(b!)).field).toBe('Avancement (%)');
    expect(`${lire(b!, fiche).title}`).toBe('Écrire le cahier des charges');
  });

  it('un rattachement devenu impossible est refusé avec sa raison, et rien ne s’écrit', async () => {
    const { postes: [a, b], projet, fiche } = await partage('Ana', 'Bao');
    const [un, deux] = [await creer(a!, projet, 'Lot un'), await creer(a!, projet, 'Lot deux')];
    echanger([a!, b!]);
    await a!.app.call('items.setParent', { id: fiche, parentId: un.id });
    await b!.app.call('items.setParent', { id: fiche, parentId: deux.id });
    echanger([a!, b!]);
    const e = await seule(a!);
    const montre = lire(a!, fiche).parentId;
    const autre = montre === un.id ? deux.id : un.id;
    await a!.app.call('items.setParent', { id: autre, parentId: fiche });
    await expect(reprendre(a!, e)).rejects.toThrow();
    expect(lire(a!, fiche).parentId).toBe(montre);
    expect(await seule(a!)).toEqual(e);
  });

  it('contenu détaillé d’une analyse : chaque côté montre ce qui lui est propre', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    const { id } = await a!.app.call('analysis.create', { projectId: projet, kind: 'opportunity', title: 'Dossier' });
    echanger([a!, b!]);
    for (const [p, propre] of [[a!, 'Coût relu par Ana'], [b!, 'Gain chiffré par Bao']] as const) p.s.tx(() => p.s.db.run('UPDATE analyses SET data = ? WHERE id = ?', JSON.stringify({ commun: 'Le même', propre }), id));
    echanger([a!, b!]);
    const e = await seule(a!);
    expect([e.shown!.text, e.others[0]!.text].sort()).toEqual(['Coût relu par Ana', 'Gain chiffré par Bao']);
  });

  it('deux rattachements qui tournent en rond : l’auteur du plus récent l’apprend', async () => {
    const { postes: [a, b], projet } = await partage('Ana', 'Bao');
    const [x, y] = [await creer(a!, projet, 'X'), await creer(a!, projet, 'Y')];
    echanger([a!, b!]);
    a!.s.tx(() => a!.s.db.run('UPDATE items SET parent_id = ? WHERE id = ?', y.id, x.id));
    b!.s.tx(() => b!.s.db.run('UPDATE items SET parent_id = ? WHERE id = ?', x.id, y.id));
    echanger([a!, b!]);
    const vues = [...(await revoir(a!)).entries, ...(await revoir(b!)).entries];
    expect(vues.length).toBeGreaterThan(0);
    for (const e of vues) expect(e).toMatchObject({ kind: 'moved', actions: ['seen'], message: expect.stringContaining('tournaient en rond') });
  });
});

describe('ce qui ne se montre pas', () => {
  it('sans équipe, rien ; une fiche mise à la corbeille n’a plus rien à vérifier', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'Ana' });
    await modifier(b!, fiche, { title: 'Bao' });
    echanger([a!, b!]);
    await supprimer(a!, fiche);
    expect((await revoir(a!)).total).toBe(0);
    a!.changes.leave();
    expect((await revoir(a!)).total).toBe(0);
    expect(a!.s.db.all('SELECT * FROM team_review_kept')).toEqual([]);
  });

  it('une saisie refusée ne se dit qu’à son auteur, et une trace seule du Journal ne se dit pas', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    for (const p of [a!, b!]) p.changes.useLaw(regles((lot) => (lot.deviceId === b!.deviceId && lot.rows.some((r) => r.table === 'items') && p === a ? 'Votre droit a changé' : null)));
    await modifier(b!, fiche, { title: 'Bao' });
    echanger([a!, b!]);
    expect((await revoir(a!)).total).toBe(0);
  });

  it('un choix refusé par les droits n’écrit rien', async () => {
    const { postes: [a, b], fiche } = await partage('Ana', 'Bao');
    await modifier(a!, fiche, { title: 'Ana' });
    await modifier(b!, fiche, { title: 'Bao' });
    echanger([a!, b!]);
    const e = await seule(a!);
    const avant = lire(a!, fiche);
    a!.changes.useLaw(regles(() => 'Ce geste vous est refusé.'));
    await expect(reprendre(a!, e)).rejects.toThrow('Ce geste vous est refusé.');
    expect(lire(a!, fiche)).toEqual(avant);
    expect(await seule(a!)).toEqual(e);
  });
});

/** Colonnes dites « Contenu » : listes, réglages et renvois internes, sans mot d'usage. */
const SANS_MOT = /^(data|payload|expected|origin|origin_ref|origin_marks|fields|snapshot|config|spec|sealed|wrap|settings|counts|links|effects|results|project_id|.*_key|.*_ref|.*_id|source.*|decision_.*|generated_sections|encoding|delimiter|file_.*|relative_path|size|sha256|series.*|key|given_as|inscribed|change_cause|urn_station|started_.*|nonce|account|decision_confirmation|scope|format|method_element|state|anchor_day|undone|from_version|to_version|at|by|event_seq|carried_from|template_id|target_card|occurrence_on|rule|card|next_card)$/;

it('chaque table et chaque colonne échangée a un mot pour la personne, ou est rangée ici', async () => {
  const [a] = await postes('Ana');
  const tables = a!.changes.catalog.tables;
  expect(tables.map((t) => t.name).filter((n) => n !== 'items' && n !== 'events' && !(n in ROW_WORDS))).toEqual([]);
  const muettes = tables.flatMap((t) => t.columns.filter((c) => !t.frozen.has(c) && !t.quiet.has(c) && !t.key.includes(c) && c !== t.trash && columnWord(t.name, c) === null && !SANS_MOT.test(c)).map((c) => `${t.name}.${c}`));
  expect(muettes).toEqual([]);
});
