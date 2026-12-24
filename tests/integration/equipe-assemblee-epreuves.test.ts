/** Le mode équipe assemblé (D-532) quand quelque chose cloche : accès retiré puis rendu, dossier falsifié ou qui coupe, clé d'un ordinateur volé. */
import { randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { readEnvelope, sealOp } from '../../src/backend/modules/team/keys/envelope';
import { drawIdentity } from '../../src/backend/modules/team/keys/identity';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { teamPort } from '../../src/backend/modules/team/members/ports';
import { teamMembersOf } from '../../src/backend/modules/team/members/service';
import { openTeamTransport } from '../../src/backend/modules/team/transport/exchange';
import { TeamFolderAway } from '../../src/backend/modules/team/transport/folder/causes';
import { packContainer } from '../../src/backend/modules/team/transport/folder/layout';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { canonicalJson } from '../../src/core/domain/canonical';
import { Ordinateur, admet, ana, dossier, env, equipeAssemblee, membre, ordinateur, passage, portee, profil, projetPartage, soi, tour } from '../helpers/equipe-assemblee';

const signal = new AbortController().signal;
const cree = (o: Ordinateur, projectId: string, title: string) => o.call('items.create', { projectId, typeKey: 'action', title });
const enModification = async () => ({ kind: 'profile' as const, profileId: (await profil('Modification')).id });
/** Sous-dossier d'un ordinateur dans le dossier partagé. */
const sousDossier = (deviceId: string, ...suite: string[]): string => join(dossier, '.project-os-equipe', deviceId, ...suite);

/** Bo donne à une fiche un texte mis à part, et l'envoie. */
async function texteAPart(bo: Ordinateur, fiche: string): Promise<void> {
  Object.assign(TEAM_LIMITS, { cellChars: 1000 });
  const { rev } = await bo.call('items.get', { id: fiche });
  await bo.call('items.update', { id: fiche, rev, fields: { description: 'Le métier attend. '.repeat(100) } });
  await bo.echange();
}

equipeAssemblee();
afterEach(() => {
  vi.restoreAllMocks();
});

describe('accès et partage qui changent', () => {
  it('un administrateur privé, puis rendu d’accès : ce qui s’est écrit entre-temps lui arrive aussi', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy, true);
    await tour(cy, ana, bo);
    const memberId = (await membre(cy)).id;
    for (const access of [await enModification(), { kind: 'none' as const }]) {
      await ana.call('team.setAccess', { projectId: projet, memberId, access });
      await tour(ana, cy, bo);
    }
    await cree(bo, projet, 'Pendant');
    await tour(bo, ana, cy, ana);
    await ana.call('team.setAccess', { projectId: projet, memberId, access: await enModification() });
    await tour(ana, bo);
    await cree(bo, projet, 'Après');
    await tour(bo, cy, ana, bo, cy);
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await cy.call('team.exchange')).toMatchObject({ waiting: 0 });
  }, 90_000);

  it('un administrateur qui ne lit pas le projet change un profil juste après l’ouverture : les saisies déjà faites restent', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy, true);
    await tour(cy, ana, bo);
    await cree(bo, projet, 'De Bo');
    await tour(bo, ana, cy, cy);
    await cy.call('workspace.close');
    await cy.demarre(false);
    const { id, name } = await profil('Modification');
    await cy.call('team.saveProfile', { profileId: id, name, cells: (await profil('Lecture')).cells });
    await tour(cy, ana, bo);
    expect(await ana.fiches(projet)).toContain('De Bo');
    expect(await bo.fiches(projet)).toContain('De Bo');
  }, 90_000);

  it('partage arrêté puis repris : ce que chacun a écrit entre-temps se réunit', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('team.unshareProject', { projectId: projet });
    await tour(ana, bo);
    await cree(bo, projet, 'Libre');
    await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: await enModification() }] });
    await cree(ana, projet, 'Suite');
    await tour(ana, bo, ana, bo);
    expect(await ana.fiches(projet)).toEqual(['Libre', 'Suite', 'Écrire le cahier des charges']);
    expect(await bo.fiches(projet)).toEqual(await ana.fiches(projet));
  }, 60_000);

  it('partage repris depuis un autre ordinateur de la même personne', async () => {
    const { bo, projet } = await projetPartage();
    const ana2 = await ordinateur('Ana2');
    await admet(ana, ana2, false, (await membre(ana)).id);
    await tour(ana, ana2, ana, ana2);
    await ana2.call('team.unshareProject', { projectId: projet });
    await tour(ana2, ana, bo);
    await ana2.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: await enModification() }] });
    await cree(ana2, projet, 'Suite');
    await tour(ana2, ana, bo);
    await cree(bo, projet, 'De Bo');
    await tour(bo, ana, ana2);
    for (const o of [ana, ana2, bo]) expect(await o.fiches(projet)).toEqual(['De Bo', 'Suite', 'Écrire le cahier des charges']);
  }, 60_000);

  it('portable volé retiré : aucune saisie commune ne part avec une clé qu’il tient encore', async () => {
    const { bo } = await projetPartage();
    const vole = await ordinateur('Volé');
    await admet(bo, vole, false, (await membre(bo)).id);
    await tour(ana, bo, vole, ana, bo, vole);
    // Bo n'administre pas : la clé neuve ne viendra que d'Ana, qui a déjà une saisie en attente.
    await bo.call('team.removeDevice', { deviceId: soi(vole).device_id });
    await bo.echange();
    ana.marque();
    ana.s.tx(() => ana.s.db.run("INSERT INTO workcal_team_days (id, kind, from_day, to_day, updated_at, updated_by) VALUES (?, 'closed', '2027-01-04', '2027-01-04', '2026-12-24T00:00:00.000Z', 'Ana')", randomUUID()));
    await ana.echange();
    const lot = ana.s.db.get<{ envelope: string }>("SELECT o.envelope FROM team_ops o JOIN team_rows r USING (scope, device_id, seq) WHERE r.tbl = 'workcal_team_days'")!;
    const { keyId } = readEnvelope(Buffer.from(lot.envelope))!.envelope.header;
    const cleDe = (o: Ordinateur) => new Membership(o.s, o.coffre).ring().get({ kind: 'team' }, keyId);
    expect(cleDe(ana)).not.toBeNull();
    expect(cleDe(vole)).toBeNull();
    await bo.echange();
    expect(bo.s.db.all("SELECT id FROM workcal_team_days WHERE from_day = '2027-01-04'")).toHaveLength(1);
  }, 60_000);
});

describe('geste qui n’aboutit pas', () => {
  const equipeDe = (o: Ordinateur, folderPath: string) => o.call('team.create', { name: 'Autre équipe', memberName: o.nom, personId: null, deviceLabel: 'Portable', folderPath });

  it('création coupée après avoir marqué le dossier : la même personne la refait au même endroit, pas dans le dossier d’une équipe qui vit', async () => {
    const bo = await ordinateur('Bo');
    const neuf = join(env.root, 'autre-partage');
    mkdirSync(neuf);
    vi.spyOn(Membership.prototype, 'open').mockImplementationOnce(() => {
      throw new Error('coupure');
    });
    await expect(equipeDe(bo, neuf)).rejects.toThrow();
    expect((await bo.call('team.overview')).kind).toBe('none');
    await bo.call('workspace.close');
    await bo.demarre(false);
    await expect(equipeDe(bo, dossier)).rejects.toThrow(/autre équipe/);
    await equipeDe(bo, neuf);
    await bo.echange();
    expect((await bo.equipe()).members).toHaveLength(1);
  }, 60_000);

  it('un ordinateur retiré dont la création échoue garde la place de son ancienne équipe, et peut reprendre la création', async () => {
    const bo = await ordinateur('Bo');
    await admet(ana, bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await tour(ana, bo);
    expect((await bo.call('team.overview')).kind).toBe('removed');
    const reglage = () => bo.app.settings.get().teamPlaces[bo.s.info.id];
    const avant = reglage();
    const neuf = join(env.root, 'autre-partage');
    mkdirSync(neuf);
    vi.spyOn(Membership.prototype, 'open').mockImplementationOnce(() => {
      throw new Error('coupure');
    });
    await expect(equipeDe(bo, neuf)).rejects.toThrow();
    expect(avant).toBeDefined();
    expect(reglage()).toEqual(avant);
    await bo.call('workspace.close');
    await bo.demarre(false);
    await equipeDe(bo, neuf);
    await bo.echange();
    expect((await bo.equipe()).members).toHaveLength(1);
    expect(bo.app.settings.get().teamStarting).toEqual({});
  }, 60_000);

  it('demande d’entrée abandonnée dans un geste annulé : la demande et son dossier restent', async () => {
    const bo = await ordinateur('Bo');
    const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } });
    await ana.echange();
    await bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier });
    bo.s.beginBatch();
    bo.s.tx(() => {
      teamMembersOf(bo.s, null as never).entrance.leaveBehind();
      teamPort(bo.s, 'places').forget();
    });
    await new Promise((fait) => setTimeout(fait, 250));
    bo.s.abortBatch();
    await new Promise((fait) => setTimeout(fait, 250));
    expect((await bo.call('team.overview')).kind).toBe('joining');
    expect((await bo.call('team.exchange')).place).not.toBeNull();
  }, 60_000);
});

describe('dossier falsifié ou qui coupe', () => {
  it('un faux texte déposé sous le même nom n’empêche pas de lire le vrai', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await texteAPart(bo, fiche);
    // Un ordinateur dont le sous-dossier se lit avant tous les autres.
    const faux = openTeamTransport(ana.s, { folder: dossier, real: realpathSync(dossier) }, { teamId: soi(ana).team_id, deviceId: '00000000-0000-4000-8000-000000000000' });
    const scope = portee(bo);
    const noms = await faux.listBlobs(scope, 'file', signal);
    expect(noms.length).toBeGreaterThan(0);
    for (const { name } of noms) await faux.putBlob({ scope, kind: 'file', name }, Buffer.from('un contenu sans rapport avec le vrai'), signal);
    await cree(bo, projet, 'Suite');
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toContain('Suite');
  }, 60_000);

  it('un seul texte illisible n’arrête pas les envois', async () => {
    const { bo, projet, fiche } = await projetPartage();
    await texteAPart(bo, fiche);
    await cree(ana, projet, 'D’Ana');
    const lire = FolderTransport.prototype.getBlob;
    vi.spyOn(FolderTransport.prototype, 'getBlob').mockImplementation(function (this: FolderTransport, ref, ...suite) {
      return ref.kind === 'file' ? Promise.reject(new TeamFolderAway('noAccess')) : lire.call(this, ref, ...suite);
    });
    await passage(ana);
    expect(await passage(ana)).toMatchObject({ toSend: 0 });
  }, 60_000);

  it('des lots d’un autre posés dans un projet de Bo : ils ne comptent pas, et tout part', async () => {
    const { bo, projet } = await projetPartage();
    await cree(bo, projet, 'Un');
    await bo.echange();
    const { device_id: deviceId, team_id: teamId } = soi(bo);
    const scope = portee(bo);
    const [, id, by] = scope.split('.') as [string, string, string];
    const autre = drawIdentity(new MemorySecretStore(), teamId);
    const cle = randomUUID();
    const { stamp } = ana.s.db.get<{ stamp: string }>('SELECT stamp FROM team_writer')!;
    const lot = sealOp(
      autre,
      { format: 'project-os/team-op', version: 1, teamId, scope: { kind: 'project', id, by }, deviceId: autre.deviceId, seq: 1, previous: null, stamp: stamp.replace(/[^:]+$/, autre.deviceId), seen: {}, teamSeen: {}, keyId: cle } as Parameters<typeof sealOp>[1],
      { id: cle, gestureId: cle, memberId: cle, method: 'x', at: new Date().toISOString(), schema: '0'.repeat(64), part: { n: 1, of: 1 }, rows: [], files: [], acts: [] },
      Buffer.alloc(32),
    );
    const name = 'lots-0000000002-0000000002.lots';
    expect(readdirSync(sousDossier(deviceId, scope))).toContain('lots-0000000001-0000000001.lots');
    writeFileSync(sousDossier(deviceId, scope, name), Buffer.concat(packContainer({ teamId, deviceId, scope, name }, [lot.bytes])));
    await bo.call('workspace.close');
    await bo.demarre(false);
    const second = (await bo.call('projects.create', { name: 'Autre', code: 'AUTRE', methodKey: 'builtin.simple' })).id;
    await bo.call('team.shareProject', { projectId: second, access: [{ memberId: (await membre(ana)).id, access: { kind: 'owner' } }] });
    await cree(bo, projet, 'Deux');
    expect(await passage(bo)).toMatchObject({ toSend: 0, problem: null });
    await passage(ana);
    expect(await ana.fiches(projet)).toContain('Deux');
    expect((await ana.call('projects.list')).map((p) => p.name).sort()).toEqual(['Autre', 'Site public']);
  }, 60_000);

  it('un lot faux derrière des lots justes n’emporte pas ceux-ci', async () => {
    const { bo, projet } = await projetPartage();
    for (const titre of ['a', 'b', 'c']) await cree(bo, projet, titre);
    await bo.echange();
    const scope = portee(bo);
    const { device_id: deviceId, team_id: teamId } = soi(bo);
    const lots = bo.s.db.all<{ envelope: string }>('SELECT envelope FROM team_ops WHERE scope = ? AND device_id = ? ORDER BY seq', scope, deviceId).map((l) => l.envelope);
    expect(lots).toHaveLength(3);
    const faux = canonicalJson({ ...(JSON.parse(lots[2]!) as object), signature: `${'A'.repeat(86)}==` });
    const name = readdirSync(sousDossier(deviceId, scope)).find((f) => f.endsWith('.lots'))!;
    writeFileSync(sousDossier(deviceId, scope, name), Buffer.concat(packContainer({ teamId, deviceId, scope, name }, [lots[0]!, lots[1]!, faux].map((l) => Buffer.from(l)))));
    expect((await passage(ana)).problem).not.toBeNull();
    expect(await ana.fiches(projet)).toEqual(['a', 'b', 'Écrire le cahier des charges']);
  }, 60_000);

  it('un double cherché pendant une coupure se cherche de nouveau', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    const jumeau = new Ordinateur(env, 'Jumeau');
    cpSync(bo.espace, jumeau.espace, { recursive: true });
    cpSync(join(env.root, bo.nom), join(env.root, jumeau.nom), { recursive: true });
    for (const cle of bo.coffre.keys()) jumeau.coffre.set(cle, bo.coffre.get(cle)!);
    await bo.demarre(false);
    await cree(bo, projet, 'De Bo');
    await tour(bo, ana);
    // Le dossier revient à son état d'avant, puis le jumeau y dépose un autre lot de même numéro.
    rmSync(sousDossier(soi(bo).device_id, portee(bo)), { recursive: true });
    rmSync(sousDossier(soi(bo).device_id, 'ou-j-en-suis.json'));
    await jumeau.demarre(false);
    await cree(jumeau, projet, 'Du jumeau');
    await passage(jumeau);
    const lecture = vi.spyOn(FolderTransport.prototype, 'read').mockRejectedValueOnce(new TeamFolderAway('noAnswer'));
    await passage(ana);
    expect(lecture).toHaveBeenCalled();
    for (let i = 0; i < 2; i++) await passage(ana);
    expect(ana.s.db.all("SELECT seq FROM team_ops WHERE scope = 'team' AND acts LIKE '%device-forked%'")).toHaveLength(1);
  }, 60_000);
});
