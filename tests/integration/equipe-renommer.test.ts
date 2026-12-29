/** Renommer une personne, un ordinateur ou l'équipe (D-549), sur de vrais ordinateurs et un vrai dossier partagé. */
import { cpSync, rmSync } from 'node:fs';
import { expect, it } from 'vitest';
import { sha256 } from '../../src/backend/util/hash';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, Ordinateur, projetPartage, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

const nommer = (o: Ordinateur, id: string, name: string) => o.call('team.rename', { target: { kind: 'member', id }, name });
const noms = async (o: Ordinateur) => (await o.equipe()).members.map((m) => m.name).sort();
const refus = (o: Ordinateur) => o.s.db.all("SELECT device_id, seq, reason FROM team_ops WHERE state = 'refused'");
const fiches = async (o: Ordinateur) => (await o.call('people.list')).people.map((p) => p.name).sort();
const postes = async (o: Ordinateur) => (await o.equipe()).members.flatMap((m) => m.devices.map((d) => d.label)).sort();

it('le nom d’une personne change partout : équipe, fiche, et visa demandé sous l’ancien nom', async () => {
  const { bo, projet } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  const profil = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: profil } });
  const doc = await ana.call('items.create', { projectId: projet, typeKey: 'document', title: 'Note' });
  ana.marque();
  const versionId = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'x' })).id.replace(/^./, 'f');
  ana.s.tx(() => ana.s.db.run("INSERT INTO document_versions (id, document_id, version, source, file_name, relative_path, size, sha256, created_at, created_by, project_id) VALUES (?, ?, 1, 'imported', 'n.docx', 'files/documents/' || ? || '/versions/n.docx', 1, ?, '2026-01-01T00:00:00.000Z', 'Ana', ?)", versionId, doc.id, doc.id, sha256('x'), projet));
  const circuit = await ana.call('docReview.open', { documentId: doc.id, versionId, version: 1, reviewers: [{ accountId: null, name: 'Bo' }] });
  const reviewerId = circuit.circuits[0]!.reviewers[0]!.id;
  await tour(ana, bo, cy);

  const lui = (await membre(bo)).id;
  await nommer(ana, lui, '  Max Petit ');
  expect(await fiches(ana)).toContain('Max Petit');
  await tour(ana, bo, cy, ana);
  for (const o of [ana, bo, cy]) {
    expect(await noms(o), o.nom).toEqual(['Ana', 'Cy', 'Max Petit']);
    expect(await fiches(o), o.nom).toContain('Max Petit');
    expect(await fiches(o), o.nom).not.toContain('Bo');
  }
  // Cy ne parle pas sous l'ancien nom de Bo, et Bo répond toujours à ce qui lui a été demandé.
  const vu = async (o: Ordinateur) => (await o.call('docReview.list', { documentId: doc.id })).circuits[0]!.reviewers[0]!;
  expect((await vu(cy)).canGive).toBeUndefined();
  await expect(cy.call('docReview.giveVisa', { reviewerId, verdict: 'favorable' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect((await vu(bo)).canGive).toBe(true);
  // Un rôle du projet peut encore porter l'ancien nom : il reste dans les autres noms.
  expect(await vu(bo)).toMatchObject({ name: 'Max Petit', otherNames: ['Bo'] });
  await bo.call('docReview.giveVisa', { reviewerId, verdict: 'favorable' });
  await tour(bo, ana, cy);
  for (const o of [ana, bo, cy]) {
    expect((await vu(o)).verdict, o.nom).toBe('favorable');
    expect((await vu(o)).otherNames, o.nom).toEqual(['Max Petit']);
    expect(refus(o), o.nom).toEqual([]);
  }
});

it('refus clairs : nom pris, ancien nom d’un autre, geste réservé ; le même nom ne fait rien', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const [moi, lui] = [(await membre(ana)).id, (await membre(bo)).id];
  const lots = () => ana.s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_acts')!.n;
  const avant = lots();
  await nommer(ana, lui, 'Bo');
  await expect(nommer(ana, lui, 'ana')).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('porte déjà ce nom') as string });
  await expect(nommer(ana, lui, '\u200b')).rejects.toMatchObject({ code: 'VALIDATION' });
  // EQ-12 : un nom qui mêle des alphabets sosies (« Аna », А cyrillique) est refusé ; écrit dans un seul alphabet il passe.
  await expect(nommer(ana, lui, '\u0410na')).rejects.toMatchObject({ code: 'VALIDATION' });
  expect(lots()).toBe(avant);
  await nommer(ana, lui, 'Max');
  await expect(nommer(ana, moi, 'Bo')).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('a porté ce nom') as string });
  await expect(ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } })).rejects.toMatchObject({ code: 'CONFLICT' });
  await tour(ana, bo);
  await expect(nommer(bo, lui, 'Chef')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(bo.call('team.rename', { target: { kind: 'team' }, name: 'Prise' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  const deAna = (await ana.equipe()).members.find((m) => m.me)!.devices[0]!.id;
  await expect(bo.call('team.rename', { target: { kind: 'device', id: deAna }, name: 'Pris' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await nommer(ana, lui, 'Bo');
  await tour(ana, bo);
  expect(await noms(bo)).toEqual(['Ana', 'Bo']);
});

it('équipe et ordinateur renommés, vus de tous ; après une restauration, l’ordinateur garde son nom', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  await ana.call('team.rename', { target: { kind: 'team' }, name: 'Voirie' });
  const { id } = (await membre(bo)).devices[0]!;
  await bo.call('team.rename', { target: { kind: 'device', id }, name: 'Portable' });
  await tour(ana, bo, ana);
  for (const o of [ana, bo]) {
    expect((await o.equipe()).name, o.nom).toBe('Voirie');
    expect(await postes(o), o.nom).toContain('Portable');
  }
  // Copie, puis un lot de plus, puis retour à la copie : une identité neuve, sous le nom d'aujourd'hui.
  await bo.app.call('workspace.close');
  const copie = `${bo.espace}-copie`;
  cpSync(bo.espace, copie, { recursive: true });
  await bo.demarre(false);
  await bo.call('team.rename', { target: { kind: 'device', id }, name: 'Portable de Bo' });
  await tour(bo, ana);
  await bo.app.call('workspace.close');
  rmSync(bo.espace, { recursive: true });
  cpSync(copie, bo.espace, { recursive: true });
  await bo.demarre(false);
  await tour(bo, bo, ana, bo, ana);
  const ici = (await membre(bo)).devices.find((d) => d.here)!;
  expect(ici.id).not.toBe(id);
  // L'ancienne identité est encore là, sous le même nom : la neuve porte un numéro.
  expect(ici.label).toBe('Portable de Bo (2)');
  expect(await postes(ana)).toEqual(await postes(bo));
  // Une invitation signée ensuite par cet ordinateur sert encore.
  const second = await ordinateur('Bo-bis');
  await admet(bo, second, false, (await membre(bo)).id);
  await tour(bo, second, ana);
  expect((await second.equipe()).name).toBe('Voirie');
});

it('une invitation partie avant le changement de nom ne donne pas l’ancien nom à un autre', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const autre = await ordinateur('Bo-bis');
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } });
  await ana.echange();
  await autre.call('team.join', { code, deviceLabel: 'Poste 2', folderPath: dossier });
  await tour(autre, ana, autre);
  await nommer(ana, (await membre(bo)).id, 'Max');
  const [demande] = (await ana.equipe()).requests;
  await expect(ana.call('team.answerRequest', { requestId: demande!.id, accept: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('Max a porté ce nom') as string });
  await ana.call('team.answerRequest', { requestId: demande!.id, accept: false });
  expect(await noms(ana)).toEqual(['Ana', 'Max']);
});

it('un nom déjà pris par une autre fiche de la liste : dit clairement, et possible une fois les deux réunies', async () => {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const lui = (await membre(bo)).id;
  await ana.call('people.add', { name: 'Max' });
  await expect(nommer(ana, lui, 'Max')).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('réunissez d’abord les deux fiches') as string });
  expect(await noms(ana)).toEqual(['Ana', 'Bo']);
  await ana.call('people.merge', { keep: 'Bo', absorb: 'Max', confirmed: true });
  await nommer(ana, lui, 'Max');
  expect(await noms(ana)).toEqual(['Ana', 'Max']);
  expect(await fiches(ana)).toEqual(['Ana', 'Max']);
});

it('deux administrateurs renomment la même personne au même moment : le choix fait dans « À vérifier » vaut pour le membre et sa fiche', async () => {
  const [bo, cy] = [await ordinateur('Bo'), await ordinateur('Cy')];
  await admet(ana, bo, true);
  await admet(ana, cy);
  await tour(ana, bo, cy);
  const elle = (await membre(cy)).id;
  await nommer(ana, elle, 'Cyrille');
  await nommer(bo, elle, 'Cyrielle');
  await tour(ana, bo, ana, cy);
  const avis = async (o: Ordinateur) => (await o.call('team.review', {})).entries.filter((e) => e.kind === 'value');
  expect(await avis(cy)).toEqual([]);
  const [desaccord] = await avis(ana);
  expect(desaccord!.shown!.text).toBe('Cyrielle');
  await ana.call('team.settleReview', { id: desaccord!.id, mark: desaccord!.mark, choice: { kind: 'other', key: desaccord!.others[0]!.key } });
  await tour(ana, bo, cy, ana);
  for (const o of [ana, bo, cy]) {
    expect(await noms(o), o.nom).toEqual(['Ana', 'Bo', 'Cyrille']);
    expect(await fiches(o), o.nom).toEqual(['Ana', 'Bo', 'Cyrille']);
    expect(await avis(o), o.nom).toEqual([]);
    expect(refus(o), o.nom).toEqual([]);
  }
  // Fiche changée depuis la liste des personnes : redonner son nom au membre la remet d'accord.
  const carte = (await ana.call('people.list')).people.find((p) => p.name === 'Cyrille')!.id;
  await ana.call('people.rename', { id: carte, name: 'Cy Autre' });
  await nommer(ana, elle, 'Cyrille');
  expect(await fiches(ana)).toEqual(['Ana', 'Bo', 'Cyrille']);
});

it('un nouveau venu qui porte l’ancien nom d’une personne partie ne reçoit ni sa fiche ni ce qui lui était demandé', async () => {
  const { bo, projet } = await projetPartage();
  await nommer(ana, (await membre(bo)).id, 'Max');
  await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
  const autre = await ordinateur('Bo-bis');
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } });
  await ana.echange();
  await autre.call('team.join', { code, deviceLabel: 'Poste 2', folderPath: dossier });
  await tour(autre, ana, autre);
  await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
  await tour(ana, autre, autre);
  const lui = await membre(autre);
  expect(lui).toMatchObject({ name: 'Bo', personId: null });
  const profil = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.setAccess', { projectId: projet, memberId: lui.id, access: { kind: 'profile', profileId: profil } });
  await tour(ana, autre, autre);
  const noms = autre.s.teamNamesOf!(autre.s, projet)!;
  expect([...noms.own]).toEqual(['bo']);
  expect([...noms.others].sort()).toEqual(['ana', 'max']);
});
