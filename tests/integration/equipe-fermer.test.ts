/** Fermer une équipe où l'on est seul, ou garder hors de l'équipe la copie d'un ordinateur à relier (D-546) : un geste d'ici, qui n'écrit rien pour les autres. */
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { vaultLockedError } from '../../src/backend/app/secrets';
import { teamPort } from '../../src/backend/modules/team/members/ports';
import { teamMembersOf } from '../../src/backend/modules/team/members/service';
import { Ordinateur, admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, portee, projetPartage, remise, renomme, soi, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

/** Tout ce que contient un dossier d'équipe, sans les dates. */
const contenu = (racine: string): string[] => readdirSync(racine, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${join(f.parentPath, f.name)} ${readFileSync(join(f.parentPath, f.name)).toString('base64')}`).sort();
const EQUIPE = ['team_self', 'team_acts', 'team_invitations', 'team_writer', 'team_scopes', 'team_ops', 'team_rows', 'team_heads', 'team_links', 'team_sent', 'team_unsent', 'team_book', 'team_texts', 'team_conflicts', 'team_aside'];
const restes = (o: Ordinateur): string[] => EQUIPE.filter((t) => o.s.db.get(`SELECT 1 AS x FROM ${t} LIMIT 1`) !== undefined);
const place = (o: Ordinateur) => o.app.settings.get().teamPlaces[o.s.info.id];
const projet = async (o: Ordinateur) => {
  const { id } = await o.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' });
  const fiche = (await o.call('items.create', { projectId: id, typeKey: 'action', title: 'Écrire' })).id;
  await o.call('team.shareProject', { projectId: id, access: [] });
  await o.echange();
  return { id, fiche };
};
const suite = () => new Promise((fait) => setTimeout(fait, 20));

describe('fermer cette équipe', () => {
  it('seul dans l’équipe : les projets restent et s’écrivent, plus rien ne part, et il ne reste aucune trace de l’équipe', async () => {
    const { id, fiche } = await projet(ana);
    const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } });
    await ana.echange();
    expect((await ana.equipe()).closable).toBe(true);
    expect(await ana.call('team.close')).toEqual({ kind: 'none' });
    await suite();
    expect([restes(ana), ana.coffre.keys('team/'), place(ana)]).toEqual([[], [], undefined]);
    const avant = contenu(dossier);
    await renomme(ana, fiche, 'Seul');
    expect([await ana.fiches(id), (await ana.call('team.project', { projectId: id })).mine, (await passage(ana)).place]).toEqual([['Seul'], null, null]);
    expect([restes(ana), contenu(dossier)]).toEqual([[], avant]);
    // L'invitation donnée avant ne mène plus nulle part.
    const bo = await ordinateur('Bo');
    await bo.call('team.join', { code, deviceLabel: 'P', folderPath: dossier });
    await tour(bo, bo);
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'joining', controlWord: null });
  });

  it('une équipe neuve partage les mêmes projets avec quelqu’un, sans rien mélanger à l’ancienne', async () => {
    const { id, fiche } = await projet(ana);
    await ana.call('team.close');
    await suite();
    await renomme(ana, fiche, 'Entre deux équipes');
    // Le dossier de l'ancienne équipe reste le sien.
    const creer = (folderPath: string) => ana.call('team.create', { name: 'Équipe neuve', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath });
    await expect(creer(dossier)).rejects.toThrow(/autre équipe/);
    const avant = contenu(dossier);
    const neuf = join(env.root, 'neuf');
    mkdirSync(neuf);
    await creer(neuf);
    await ana.echange();
    const bo = await ordinateur('Bo');
    await admet(ana, bo, false, null, neuf);
    const acces = { kind: 'profile' as const, profileId: (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id };
    await ana.call('team.shareProject', { projectId: id, access: [{ memberId: (await membre(bo)).id, access: acces }] });
    await tour(ana, bo);
    expect(await bo.fiches(id)).toEqual(['Entre deux équipes']);
    await renomme(bo, fiche, 'Revu par Bo');
    await tour(bo, ana);
    expect([await ana.fiches(id), contenu(dossier)]).toEqual([['Revu par Bo'], avant]);
    expect(ana.s.db.all('SELECT DISTINCT team_id FROM team_acts')).toEqual([{ team_id: soi(ana).team_id }]);
  });

  it('refusé tant qu’un autre ordinateur est dans l’équipe, le sien ou celui de quelqu’un ; une personne partie n’empêche rien', async () => {
    const { bo } = await projetPartage();
    expect([(await ana.equipe()).closable, (await bo.equipe()).closable]).toEqual([false, false]);
    await expect(ana.call('team.close')).rejects.toThrow(/D’autres ordinateurs sont/);
    await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(bo, ana);
    // Bo est encore dans la liste, sans ordinateur.
    expect([(await ana.equipe()).members.map((m) => m.name), (await ana.equipe()).closable]).toEqual([['Ana', 'Bo'], true]);
    const portable = await ordinateur('Portable');
    await admet(ana, portable, false, (await membre(ana)).id);
    await expect(ana.call('team.close')).rejects.toThrow(/D’autres ordinateurs sont/);
    await ana.call('team.removeDevice', { deviceId: soi(portable).device_id });
    await ana.call('team.close');
    expect((await ana.call('team.overview')).kind).toBe('none');
    // Hors de l'équipe : plus rien à fermer.
    await expect(ana.call('team.close')).rejects.toThrow(/ne fait pas partie/);
  });

  it('refusé tant que deux ordinateurs sont à départager, ou que le coffre est seulement verrouillé', async () => {
    const { bo } = await projetPartage();
    const portable = await ordinateur('Portable');
    await admet(bo, portable, false, (await membre(bo)).id);
    await tour(ana, bo, portable);
    await Promise.all([bo.call('team.removeDevice', { deviceId: soi(portable).device_id }), portable.call('team.removeDevice', { deviceId: soi(bo).device_id })]);
    await tour(bo, portable, bo, ana);
    expect([(await ana.equipe()).conflicts.length, (await ana.equipe()).closable]).toEqual([1, false]);
    await expect(ana.call('team.close')).rejects.toThrow(/D’autres ordinateurs sont/);
    for (const o of [bo, portable]) await ana.call('team.removeDevice', { deviceId: soi(o).device_id }).catch(() => undefined);
    const lire = ana.coffre.get.bind(ana.coffre);
    ana.coffre.get = () => {
      throw vaultLockedError();
    };
    await expect(ana.call('team.close')).rejects.toThrow(/verrouillé/);
    ana.coffre.get = lire;
    expect((await ana.equipe()).kind).toBe('active');
  });

  it('une saisie mise de côté pendant un changement d’identité revient avant la fermeture', async () => {
    const { id, fiche } = await projet(ana);
    await renomme(ana, fiche, 'Pas encore parti');
    const livre = teamPort(ana.s, 'log') as unknown as { keepAside(scope: string, kept: number): void };
    ana.s.tx(() => livre.keepAside(portee(ana), ana.s.db.get<{ seq: number }>('SELECT seq FROM team_sent WHERE scope = ?', portee(ana))!.seq));
    expect(await ana.fiches(id)).toEqual(['Écrire']);
    await ana.call('team.close');
    expect(await ana.fiches(id)).toEqual(['Pas encore parti']);
  });

  it('une opération annulée laisse l’équipe entière : les saisies partent toujours, avec les mêmes clés', async () => {
    const { bo, projet: id, fiche } = await projetPartage();
    await bo.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(bo, ana);
    const cles = ana.coffre.keys('team/');
    ana.marque();
    ana.s.beginBatch();
    teamMembersOf(ana.s, null as never).entrance.close();
    ana.s.abortBatch();
    await suite();
    expect([(await ana.equipe()).closable, ana.coffre.keys('team/'), place(ana) !== undefined]).toEqual([true, cles, true]);
    await renomme(ana, fiche, 'Après l’annulation');
    expect((await ana.call('team.exchange')).toSend).toBeGreaterThan(0);
    await ana.echange();
    await admet(ana, bo, false, (await ana.equipe()).members.find((m) => m.name === 'Bo')!.id);
    await tour(ana, bo);
    expect(await bo.fiches(id)).toEqual(['Après l’annulation']);
  });
});

describe('garder cette copie hors de l’équipe', () => {
  it('permis sans clés, même si l’équipe continue : la copie est à soi, et l’équipe n’en sait rien', async () => {
    const { bo, projet: id, fiche } = await projetPartage();
    const neuf = await remise(bo, 'Neuf');
    const avant = contenu(dossier);
    expect(await neuf.call('team.close')).toEqual({ kind: 'none' });
    await suite();
    await renomme(neuf, fiche, 'Ma copie');
    expect([restes(neuf), neuf.coffre.keys('team/'), contenu(dossier)]).toEqual([[], [], avant]);
    await tour(ana, bo);
    expect([await neuf.fiches(id), await ana.fiches(id), (await membre(bo)).devices.length]).toEqual([['Ma copie'], ['Écrire le cahier des charges'], 1]);
    // Revenir ensuite ne mélange rien : la copie reste à part.
    await admet(ana, neuf, false, (await membre(bo)).id);
    await tour(neuf, ana);
    expect([await neuf.fiches(id), await ana.fiches(id)]).toEqual([['Ma copie'], ['Écrire le cahier des charges']]);
  });
});
