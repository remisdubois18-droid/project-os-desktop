/** Changer d'ordinateur (D-546) : une vraie sauvegarde remise ailleurs, le signe que l'écran en donne, l'entrée avec un code, et l'ancien ordinateur à retirer. */
import { describe, expect, it } from 'vitest';
import { vaultLockedError } from '../../src/backend/app/secrets';
import { teamMembersOf } from '../../src/backend/modules/team/members/service';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, projetPartage, remise, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();

const ajoute = async (o: Ordinateur, projectId: string, title: string) => (await o.call('items.create', { projectId, typeKey: 'action', title })).id;
/** Une saisie de ce que l'équipe a en commun : relevée et jugée comme celles d'un projet partagé. */
const enCommun = async (o: Ordinateur, name: string) => {
  const { version } = o.s.db.get<{ version: string }>("SELECT version FROM method_versions WHERE method_key = 'builtin.simple' ORDER BY rowid DESC LIMIT 1")!;
  const brouillon = await o.call('methods.createDraft', { from: { key: 'builtin.simple', version }, key: `essai.${name}`, name });
  await o.call('methods.publish', { key: brouillon.key, version: brouillon.version });
};
const demande = async (par: Ordinateur, qui: Ordinateur, memberId: string) => {
  const { code } = await par.call('team.invite', { who: { kind: 'member', memberId } });
  await par.echange();
  await qui.call('team.join', { code, deviceLabel: `Poste ${qui.nom}`, folderPath: dossier });
};

describe('sauvegarde remise sur un autre ordinateur', () => {
  it('l’écran le dit ; un code d’un administrateur relie l’ordinateur, les projets y sont toujours, et l’ancien se retire', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const neuf = await remise(bo, 'Neuf');
    const vue = await neuf.equipe();
    // Aucun ordinateur de la liste n'est celui-ci, et aucun geste ne passerait.
    expect([(await bo.equipe()).relink, vue.relink, vue.members.flatMap((m) => m.devices).filter((d) => d.here)]).toEqual([null, 'missing', []]);
    // Le travail continue en attendant le code, puis part.
    await renomme(neuf, fiche, 'Relu sur le nouvel ordinateur');
    await enCommun(neuf, 'avant');
    await admet(ana, neuf, false, (await membre(bo)).id);
    await tour(neuf, ana, bo, neuf);
    const apres = await neuf.equipe();
    // Une méthode publiée avant l'inscription part aussi, et rien n'attend dans « À vérifier ».
    for (const o of [neuf, ana]) expect(o.s.db.get("SELECT status FROM method_versions WHERE method_key = 'essai.avant'")).toEqual({ status: 'published' });
    expect(neuf.s.db.all('SELECT n FROM team_unsent')).toEqual([]);
    expect([apres.relink, (await membre(neuf)).devices.map((d) => [d.label, d.here])]).toEqual([null, [['Poste Bo', false], ['Poste Neuf', true]]]);
    expect(await neuf.fiches(projet)).toEqual(['Relu sur le nouvel ordinateur']);
    expect([await ana.fiches(projet), await bo.fiches(projet)]).toEqual([['Relu sur le nouvel ordinateur'], ['Relu sur le nouvel ordinateur']]);
    const ancien = (await membre(neuf)).devices.find((d) => !d.here)!;
    await neuf.call('team.removeDevice', { deviceId: ancien.id });
    await tour(neuf, ana, bo);
    expect([(await bo.call('team.overview')).kind, (await ana.equipe()).members.find((m) => m.name === 'Bo')!.devices.map((d) => d.label)]).toEqual(['removed', ['Poste Neuf']]);
    await ajoute(neuf, projet, 'Suite');
    await tour(neuf, ana);
    expect(await ana.fiches(projet)).toEqual(['Relu sur le nouvel ordinateur', 'Suite']);
  });

  it('un autre ordinateur de la même personne donne aussi le code', async () => {
    const { bo, projet } = await projetPartage();
    const portable = await ordinateur('Portable');
    await admet(bo, portable, false, (await membre(bo)).id);
    await tour(ana, bo, portable);
    const neuf = await remise(bo, 'Neuf');
    await ajoute(neuf, projet, 'Écrit avant le code');
    await admet(portable, neuf, false, (await membre(portable)).id);
    await tour(neuf, portable, ana, neuf);
    expect([(await neuf.equipe()).relink, (await membre(neuf)).devices.map((d) => d.label).sort()]).toEqual([null, ['Poste Bo', 'Poste Neuf', 'Poste Portable']]);
    expect(await ana.fiches(projet)).toEqual(['Écrire le cahier des charges', 'Écrit avant le code'].sort());
  });

  it('pendant la demande, le travail continue ; y renoncer rend l’état d’avant', async () => {
    const { bo, projet } = await projetPartage();
    const neuf = await remise(bo, 'Neuf');
    const [avant, moi] = [await neuf.equipe(), await membre(bo)];
    await demande(ana, neuf, moi.id);
    await ajoute(neuf, projet, 'Pendant');
    await enCommun(neuf, 'pendant');
    await neuf.call('team.cancelJoin');
    expect([(await neuf.equipe()).relink, (await neuf.equipe()).members]).toEqual([avant.relink, avant.members]);
    expect(neuf.coffre.keys('team/device.')).toEqual([]);
    await ajoute(neuf, projet, 'Après');
    await admet(ana, neuf, false, moi.id);
    await tour(neuf, ana);
    expect(await ana.fiches(projet)).toEqual(['Après', 'Pendant', 'Écrire le cahier des charges'].sort());
  });

  it('clés abîmées : le même geste ; coffre seulement verrouillé : rien à relier', async () => {
    const { bo, projet } = await projetPartage();
    const cle = `team/device.${soi(bo).device_id}`;
    const cles = bo.coffre.get(cle)!;
    bo.coffre.set(cle, 'illisible');
    expect((await bo.equipe()).relink).toBe('damaged');
    const lire = bo.coffre.get.bind(bo.coffre);
    bo.coffre.set(cle, cles);
    bo.coffre.get = () => {
      throw vaultLockedError();
    };
    expect((await bo.equipe()).relink).toBeNull();
    bo.coffre.get = lire;
    expect((await bo.equipe()).relink).toBeNull();
    bo.coffre.delete(cle);
    await ajoute(bo, projet, 'Écrit sans clés');
    await admet(ana, bo, false, (await membre(bo)).id);
    await tour(bo, ana);
    expect([(await bo.equipe()).relink, await ana.fiches(projet)]).toEqual([null, ['Écrire le cahier des charges', 'Écrit sans clés'].sort()]);
  });
});

it('seul administrateur, avec un seul ordinateur : l’équipe ne tient qu’à lui, et lui seul le lit', async () => {
  const seul = async () => (await ana.equipe()).alone;
  // Personne d'autre : rien à perdre pour quelqu'un.
  expect(await seul()).toBe(false);
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  expect([await seul(), (await bo.equipe()).alone]).toEqual([true, false]);
  const memberId = (await membre(bo)).id;
  await ana.call('team.setAdmin', { memberId, admin: true });
  expect(await seul()).toBe(false);
  await ana.call('team.setAdmin', { memberId, admin: false });
  expect(await seul()).toBe(true);
  const portable = await ordinateur('Portable');
  await admet(ana, portable, false, (await membre(ana)).id);
  expect(await seul()).toBe(false);
  await ana.call('team.removeDevice', { deviceId: soi(portable).device_id });
  await tour(ana, bo);
  await bo.call('team.removeMember', { memberId });
  await tour(bo, ana);
  expect(await seul()).toBe(false);
});

it('sorti par un autre ordinateur de la même personne : un administrateur rend son travail, et ce qu’il avait envoyé revient', async () => {
  const { bo, projet, fiche } = await projetPartage();
  const portable = await ordinateur('Portable');
  await admet(bo, portable, false, (await membre(bo)).id);
  await tour(ana, bo, portable);
  const sortis = async (o: Ordinateur) => (await o.equipe()).restorable.map((d) => d.label);
  const { membership } = teamMembersOf(portable.s, null as never);
  const recu = membership.receivedFrom(soi(bo).device_id);
  await renomme(bo, fiche, 'Dernier travail');
  await tour(bo, ana);
  expect([await ana.fiches(projet), await sortis(ana)]).toEqual([['Dernier travail'], []]);
  // L'autre ordinateur ne dit que ce qu'il avait reçu : le dernier travail est écarté.
  portable.marque();
  portable.s.tx(() => membership.commit('essai', [{ kind: 'device-remove', deviceId: soi(bo).device_id, cut: recu }]));
  await tour(portable, ana, portable);
  expect([await ana.fiches(projet), await sortis(ana), await sortis(portable)]).toEqual([['Écrire le cahier des charges'], ['Poste Bo'], []]);
  await ana.call('team.removeDevice', { deviceId: soi(bo).device_id });
  expect([await ana.fiches(projet), await sortis(ana), (await ana.equipe()).members.find((m) => m.name === 'Bo')!.devices.map((d) => d.label)]).toEqual([['Dernier travail'], [], ['Poste Portable']]);
  await tour(ana, portable, ana);
  expect([await portable.fiches(projet), await sortis(ana)]).toEqual([['Dernier travail'], []]);
});

it('ne se dit pas : son propre ordinateur, celui qu’on a quitté soi-même, ni deux ordinateurs à départager', async () => {
  const { bo, projet, fiche } = await projetPartage();
  const sortis = async () => (await ana.equipe()).restorable;
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: modification } });
  await tour(ana, cy);
  await renomme(cy, fiche, 'Avant de partir');
  await tour(cy, ana);
  await cy.call('team.removeMember', { memberId: (await membre(cy)).id });
  await tour(cy, ana);
  expect([await ana.fiches(projet), (await ana.equipe()).members.find((m) => m.name === 'Cy')!.devices, await sortis()]).toEqual([['Avant de partir'], [], []]);
  const second = await ordinateur('Second');
  await admet(ana, second, false, (await membre(ana)).id);
  await tour(ana, bo, second);
  await ana.call('team.removeDevice', { deviceId: soi(second).device_id });
  await tour(ana, bo, ana);
  expect(await sortis()).toEqual([]);
  const portable = await ordinateur('Portable');
  await admet(bo, portable, false, (await membre(bo)).id);
  await tour(ana, bo, portable);
  for (const [a, b] of [[bo, portable], [portable, bo]] as const) await a.call('team.removeDevice', { deviceId: soi(b).device_id });
  await tour(bo, portable, bo, ana);
  expect([(await ana.equipe()).conflicts.length, await sortis()]).toEqual([1, []]);
  // Départagés : l'administrateur a déjà répondu pour l'ordinateur perdu.
  await ana.call('team.removeDevice', { deviceId: soi(portable).device_id });
  expect(await sortis()).toEqual([]);
});

it('retiré, puis une demande abandonnée : l’ordinateur reste celui qui a été retiré, et ses autres projets s’écrivent', async () => {
  const { bo, projet } = await projetPartage();
  await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
  await tour(ana, bo);
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } });
  await ana.echange();
  await bo.call('team.join', { code, deviceLabel: 'P', folderPath: dossier });
  await enCommun(bo, 'pendant');
  await bo.call('team.cancelJoin');
  expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed', teamName: 'Équipe projets' });
  await enCommun(bo, 'ensuite');
  await expect(ajoute(bo, projet, 'Refusé')).rejects.toThrow(/ne faites plus partie de l’équipe/);
  await admet(ana, bo);
  await tour(ana, bo);
  expect((await bo.equipe()).members.map((m) => m.name)).toEqual(['Ana', 'Bo']);
});

it('entrée acceptée mais jamais confirmée, puis abandonnée : l’Espace de travail s’écrit de nouveau', async () => {
  const cy = await ordinateur('Cy');
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Cy', personId: null, admin: false } });
  await ana.echange();
  await cy.call('team.join', { code, deviceLabel: 'P', folderPath: dossier });
  // Ce que fait l'entrée elle-même ; la suite n'arrive jamais.
  cy.s.tx(() => {
    cy.s.db.run("UPDATE team_self SET status = 'active', entry = NULL");
    teamMembersOf(cy.s, null as never).entrance.begin({ teamId: soi(cy).team_id, deviceId: soi(cy).device_id });
  });
  await expect(enCommun(cy, 'attente')).rejects.toThrow();
  expect(await cy.call('team.cancelJoin')).toEqual({ kind: 'none' });
  await enCommun(cy, 'ensuite');
  expect(cy.s.db.all('SELECT * FROM team_writer')).toEqual([]);
});

it('même texte de l’équipe changé avant l’inscription et par un collègue : celui du collègue reste, l’autre attend dans « À vérifier »', async () => {
  const { bo } = await projetPartage();
  const m = await ana.call('communications.createTemplate', { title: 'Relance', subject: '', body: 'départ' });
  await ana.call('communications.shareTemplate', { id: m.id });
  await tour(ana, bo);
  const neuf = await remise(bo, 'Neuf');
  const ecrit = async (o: Ordinateur, body: string) => {
    const [t] = await o.call('communications.listTemplates', {});
    await o.call('communications.updateTemplate', { id: m.id, title: 'Relance', subject: '', body, rev: t!.rev });
  };
  await ecrit(neuf, 'de Bo');
  await ecrit(ana, 'd’Ana');
  await admet(ana, neuf, false, (await membre(bo)).id);
  await tour(neuf, ana, neuf);
  const texte = (o: Ordinateur) => o.s.db.get<{ body: string }>('SELECT body FROM message_templates WHERE id = ?', m.id)!.body;
  expect([texte(ana), texte(neuf)]).toEqual(['d’Ana', 'd’Ana']);
  const [garde, ...reste] = neuf.s.db.all<{ op: string; reason: string | null }>('SELECT op, reason FROM team_unsent');
  expect(reste).toEqual([]);
  expect(garde!.op).toContain('de Bo');
  expect(garde!.reason).toContain('Un collègue a changé la même ligne');
}, 90_000);
