/** D-533 : création, invitation, ordinateurs, retraits et base restaurée, entre de vrais Espaces de travail. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sealEntry, openEntry, entryRef, drawNonce, commitmentOf, digestOf } from '../../src/backend/modules/team/members/entry-blobs';
import { deviceCard, isDeviceCard, readEnvelope } from '../../src/backend/modules/team/keys/envelope';
import { OFFER_WAIT } from '../../src/backend/modules/team/members/entrance';
import { signBytes } from '../../src/backend/modules/team/keys/curves';
import { drawIdentity } from '../../src/backend/modules/team/keys/identity';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { teamDeviceText, teamScopeKey, type TeamAct } from '../../src/core/contracts/team';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';
import { admit, passAll, SharedPlace, TestPost } from '../helpers/equipe';

let env: TestEnv;
let place: SharedPlace;
let ana: TestPost;
const at = '/equipe';
const post = (name: string) => new TestPost(env, place, name).start();
const newcomer = (name: string, admin = false) => ({ kind: 'new' as const, name, personId: null, admin });
const team = { kind: 'team' } as const;
const keyOf = (p: TestPost) => p.members.membership.ring().current(p.members.membership.state()!, team)?.keyId ?? null;
const blob = (code: string, step: Parameters<typeof entryRef>[1]) => `join/${entryRef(code, step).name}`;

beforeEach(async () => {
  env = testEnv();
  place = new SharedPlace();
  ana = await post('ana');
  await ana.call('team.create', { name: 'Équipe projets', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath: at });
  await ana.pass();
});
afterEach(() => env.cleanup());

describe('créer', () => {
  it('donne une équipe à une administratrice, avec les profils de départ', async () => {
    const view = await ana.view();
    expect([view.name, view.admin, view.members.map((m) => [m.name, m.me, m.devices.map((d) => [d.label, d.here])])]).toEqual(['Équipe projets', true, [['Ana', true, [['Portable', true]]]]]);
    expect(view.profiles.map((p) => p.name)).toEqual(['Lecture', 'Modification', 'Suppression']);
  });
  it('refuse un nom de membre qui mêle des alphabets sosies, à la création comme à l’invitation (EQ-12)', async () => {
    const bo = await post('bo');
    await expect(bo.call('team.create', { name: 'Autre', memberName: '\u0410na', personId: null, deviceLabel: 'Fixe', folderPath: at })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(ana.call('team.invite', { who: newcomer('\u0410na') })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Un nom dans un seul alphabet passe.
    expect((await ana.call('team.invite', { who: newcomer('Bo') })).code).toBeTruthy();
  });
  it('ne laisse ni équipe ni clé quand le dossier ne convient pas', async () => {
    const bo = await post('bo');
    await expect(bo.call('team.create', { name: 'Autre', memberName: 'Bo', personId: null, deviceLabel: 'Fixe', folderPath: at })).rejects.toThrow(/ne convient pas/);
    expect(await bo.call('team.overview')).toEqual({ kind: 'none' });
    expect(bo.store.keys()).toEqual([]);
  });
  it('une seule équipe par Espace de travail', async () => {
    await expect(ana.call('team.create', { name: 'Autre', memberName: 'Ana', personId: null, deviceLabel: 'P', folderPath: at })).rejects.toThrow(/déjà une équipe/);
  });
});

describe('entrer', () => {
  it('avec un code, après comparaison des mots ; tous voient la même équipe', async () => {
    const bo = await post('bo');
    await admit(ana, bo, newcomer('Bo'));
    expect((await bo.view()).members.map((m) => [m.name, m.admin, m.me])).toEqual([['Ana', true, false], ['Bo', false, true]]);
    expect((await ana.view()).members.map((m) => m.name)).toEqual(['Ana', 'Bo']);
    expect(keyOf(bo)).toBe(keyOf(ana));
    await passAll([ana, bo]);
    // Ne reste que le mot qui dit ce code fini, jusqu'à la date où il l'aurait été.
    expect(place.blobs.size).toBeLessThanOrEqual(2);
    expect(ana.session.db.all('SELECT status, placed, request, answer FROM team_invitations')).toEqual([{ status: 'closed', placed: 'end', request: null, answer: null }]);
    ana.session.db.run("UPDATE team_invitations SET expires_at = '2026-01-01T00:00:00.000Z'");
    await ana.pass();
    expect([ana.session.db.all('SELECT * FROM team_invitations'), place.blobs.size]).toEqual([[], 0]);
  });
  it('rien de lisible dans le dossier : ni nom, ni code', async () => {
    const bo = await post('bo');
    const { code } = await ana.call('team.invite', { who: newcomer('Bobine') });
    await ana.pass();
    await bo.call('team.join', { code, deviceLabel: 'Tournevis', folderPath: at });
    await passAll([bo, ana]);
    const all = Buffer.concat([...place.blobs.values(), ...[...place.lots.values()].flat()]).toString('latin1');
    for (const word of ['Bobine', 'Tournevis', 'Portable', code, code.replace(/-/g, '')]) expect(all).not.toContain(word);
  });
  it('un code faux, d’un autre dossier ou déjà fini ne laisse rien ici', async () => {
    const bo = await post('bo');
    await expect(bo.call('team.join', { code: 'ABCD', deviceLabel: 'F', folderPath: at })).rejects.toThrow(/faute de frappe/);
    const { code, invitation } = await ana.call('team.invite', { who: newcomer('Bo') });
    const { forMs } = OFFER_WAIT;
    OFFER_WAIT.forMs = 0;
    await expect(bo.call('team.join', { code, deviceLabel: 'F', folderPath: at })).rejects.toThrow(/Aucune invitation/).finally(() => (OFFER_WAIT.forMs = forMs));
    await ana.pass();
    await ana.call('team.cancelInvitation', { invitationId: invitation.id });
    await ana.pass();
    await expect(bo.call('team.join', { code, deviceLabel: 'F', folderPath: at })).rejects.toThrow(/l’invitation a été annulée/);
    expect([await bo.call('team.overview'), bo.store.keys()]).toEqual([{ kind: 'none' }, []]);
  });
  it('pendant l’attente, la demande dit quel ordinateur doit être ouvert, et de qui', async () => {
    const [bo, ana2] = [await post('bo'), await post('ana2')];
    const { label } = (await ana.view()).members[0]!.devices[0]!;
    for (const [who, asker, me] of [[newcomer('Bo'), bo, false], [{ kind: 'member' as const, memberId: ana.members.membership.self()!.member_id }, ana2, true]] as const) {
      const { code } = await ana.call('team.invite', { who });
      await ana.pass();
      expect(await asker.call('team.join', { code, deviceLabel: 'F', folderPath: at })).toMatchObject({ kind: 'joining', waitingFor: { name: 'Ana', deviceLabel: label, me } });
      const offer = openEntry(code, 'offer', place.blobs.get(blob(code, 'offer'))!)!;
      expect(openEntry(code, 'offer', sealEntry(code, 'offer', { ...offer, byName: 'A'.repeat(201) }))).toBeNull();
    }
  });
  it('une demande refusée se dit, puis s’oublie', async () => {
    const bo = await post('bo');
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    await ana.pass();
    await bo.call('team.join', { code, deviceLabel: 'F', folderPath: at });
    await passAll([bo, ana], 1);
    await ana.call('team.answerRequest', { requestId: (await ana.view()).requests[0]!.id, accept: false });
    await passAll([ana, bo], 1);
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'joining', refused: expect.stringMatching(/refusé/) });
    expect(await bo.call('team.cancelJoin')).toEqual({ kind: 'none' });
    expect(bo.store.keys()).toEqual([]);
    expect((await ana.view()).members).toHaveLength(1);
  });
  it('un membre ajoute son second ordinateur, sans pouvoir inviter quelqu’un d’autre', async () => {
    const [bo, bo2] = [await post('bo'), await post('bo2')];
    await admit(ana, bo, newcomer('Bo'));
    await expect(bo.call('team.invite', { who: newcomer('Eve') })).rejects.toThrow(/administrateur/);
    const me = (await bo.view()).members.find((m) => m.me)!.id;
    await admit(bo, bo2, { kind: 'member', memberId: me });
    await passAll([ana, bo, bo2]);
    expect((await ana.view()).members.find((m) => m.name === 'Bo')!.devices).toHaveLength(2);
    expect(keyOf(bo2)).toBe(keyOf(ana));
  });
});

describe('fraude à l’entrée', () => {
  const start = async () => {
    const bo = await post('bo');
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    await ana.pass();
    return { bo, code, offer: openEntry(code, 'offer', place.blobs.get(blob(code, 'offer'))!)! };
  };
  it('code intercepté : la première demande est gardée, l’invité apprend qu’un autre l’a précédé', async () => {
    const { bo, code, offer } = await start();
    const eve = drawIdentity(new MemorySecretStore(), offer.teamId);
    place.blobs.set(blob(code, 'request'), sealEntry(code, 'request', { v: 1, device: deviceCard(eve, offer.memberId, 'Eve'), nonce: drawNonce(), askedAt: '2026-12-24T08:00:00.000Z' }));
    await ana.pass();
    await bo.call('team.join', { code, deviceLabel: 'F', folderPath: at });
    await passAll([bo, ana]);
    expect((await ana.view()).requests.map((r) => r.deviceLabel)).toEqual(['Eve']);
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'joining', controlWord: null, refused: expect.stringMatching(/Un autre ordinateur/) });
  });
  it('la réponse arrive pendant que l’invité la cherche : elle est bien pour lui, à ce passage ou au suivant', async () => {
    const { bo, code } = await start();
    await bo.call('team.join', { code, deviceLabel: 'F', folderPath: at });
    await passAll([bo, ana], 1);
    const name = blob(code, 'reveal');
    const reveal = place.blobs.get(name)!;
    place.blobs.delete(name);
    const get = vi.spyOn(place.blobs, 'get').mockImplementation(function (this: Map<string, Uint8Array>, key) {
      const found = Map.prototype.get.call(this, key) as Uint8Array | undefined;
      // Déposée juste après la première lecture.
      if (key === name && !found) this.set(name, reveal);
      return found;
    });
    await bo.pass();
    expect(get).toHaveBeenCalledWith(name);
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'joining', refused: null });
    await bo.pass();
    expect(await bo.call('team.overview')).toMatchObject({ controlWord: (await ana.view()).requests[0]!.controlWord, refused: null });
  });
  it('quelqu’un au milieu qui change la demande : les mots diffèrent, et la fausse réponse ne vaut rien', async () => {
    const { bo, code, offer } = await start();
    const mallory = drawIdentity(new MemorySecretStore(), offer.teamId);
    const nonce = drawNonce();
    const fake = { ...offer, by: deviceCard(mallory, offer.by.memberId, 'Portable'), commitment: commitmentOf(nonce) };
    place.blobs.set(blob(code, 'offer'), sealEntry(code, 'offer', fake));
    await bo.call('team.join', { code, deviceLabel: 'F', folderPath: at });
    await bo.pass();
    const theirs = openEntry(code, 'request', place.blobs.get(blob(code, 'request'))!)!;
    place.blobs.set(blob(code, 'request'), sealEntry(code, 'request', { ...theirs, device: deviceCard(mallory, offer.memberId, 'F') }));
    await ana.pass();
    place.blobs.set(blob(code, 'reveal'), sealEntry(code, 'reveal', { v: 1, nonce, request: digestOf(theirs) }));
    await bo.pass();
    const shown = await bo.call('team.overview');
    const asked = (await ana.view()).requests[0]!;
    expect(shown).toMatchObject({ kind: 'joining', controlWord: expect.stringContaining(' · ') });
    expect((shown as { controlWord: string }).controlWord).not.toBe(asked.controlWord);
  });
  it('une réponse que l’ordinateur qui invite n’a pas signée est ignorée', async () => {
    const { bo, code } = await start();
    await bo.call('team.join', { code, deviceLabel: 'F', folderPath: at });
    await passAll([bo, ana, bo], 1);
    const request = openEntry(code, 'request', place.blobs.get(blob(code, 'request'))!)!;
    place.blobs.set(blob(code, 'answer'), sealEntry(code, 'answer', { v: 1, request: digestOf(request), accepted: true, keys: [], signature: Buffer.alloc(64).toString('base64') }));
    await bo.pass();
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'joining', refused: null });
  });
  it('de faux exemplaires sous les mêmes noms, même écrits avec le code, ne cachent pas les vrais', async () => {
    const bo = await post('bo');
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    await ana.pass();
    const fake = drawIdentity(new MemorySecretStore(), ana.members.membership.self()!.team_id);
    const offer = openEntry(code, 'offer', place.blobs.get(blob(code, 'offer'))!)!;
    const steps = ['offer', 'request', 'reveal', 'answer'] as const;
    for (const step of steps) place.decoys.set(blob(code, step), [Buffer.from('faux')]);
    place.decoys.get(blob(code, 'offer'))!.push(sealEntry(code, 'offer', { ...offer, by: { ...offer.by, label: 'Autre' } }));
    place.decoys.get(blob(code, 'request'))!.push(sealEntry(code, 'request', { v: 1, device: deviceCard(fake, newId(), 'Autre'), nonce: drawNonce(), askedAt: new Date().toISOString() }));
    await bo.call('team.join', { code, deviceLabel: 'P', folderPath: at });
    await passAll([bo, ana], 1);
    const reveal = openEntry(code, 'reveal', place.blobs.get(blob(code, 'reveal'))!)!;
    place.decoys.get(blob(code, 'reveal'))!.push(sealEntry(code, 'reveal', { ...reveal, request: 'a'.repeat(64) }));
    place.decoys.get(blob(code, 'answer'))!.push(sealEntry(code, 'answer', { v: 1, request: reveal.request, accepted: false, keys: [], signature: 'fausse' }));
    await bo.pass();
    const [request] = (await ana.view()).requests;
    expect(await bo.call('team.overview')).toMatchObject({ controlWord: request!.controlWord, refused: null });
    await ana.call('team.answerRequest', { requestId: request!.id, accept: true });
    await passAll([ana, bo, ana, bo], 1);
    expect((await bo.view()).members).toHaveLength(2);
  });
  it('un contenu tenu par un autre logiciel ne retarde que son invitation, et la panne se dit', async () => {
    const bo = await post('bo');
    const held = await ana.call('team.invite', { who: newcomer('Cy') });
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    await ana.pass();
    await bo.call('team.join', { code, deviceLabel: 'P', folderPath: at });
    await bo.pass();
    place.busy.add(blob(held.code, 'request'));
    await expect(ana.pass()).rejects.toMatchObject({ why: 'busy' });
    expect((await ana.view()).requests.map((r) => r.name)).toEqual(['Bo']);
  });
  it('un contenu écrit sans le code ne bloque pas l’invitation', async () => {
    const { bo, code } = await start();
    place.blobs.set(blob(code, 'request'), Buffer.from('n’importe quoi, mais assez long pour être lu'));
    await ana.pass();
    expect((await ana.view()).requests).toEqual([]);
    await bo.call('team.join', { code, deviceLabel: 'F', folderPath: at });
    await passAll([bo, ana], 1);
    expect((await ana.view()).requests).toHaveLength(1);
  });
});

describe('panne à chaque étape', () => {
  it('l’entrée aboutit, une seule fois, quel que soit le geste réseau qui échoue', async () => {
    const bo = await post('bo');
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    /** Joue un passage en coupant le réseau au premier geste, puis au deuxième, et ainsi de suite, jusqu'à ce qu'il passe en entier. */
    const stubborn = async (p: TestPost) => {
      for (let n = 1; ; n += 1) {
        place.calls = 0;
        place.failAt = n;
        const done = await p.pass().then(() => true, () => false);
        place.failAt = null;
        if (done) return;
      }
    };
    await stubborn(ana);
    await bo.call('team.join', { code, deviceLabel: 'F', folderPath: at });
    for (const p of [bo, ana, bo]) await stubborn(p);
    await ana.call('team.answerRequest', { requestId: (await ana.view()).requests[0]!.id, accept: true });
    for (const p of [ana, bo, ana, bo]) await stubborn(p);
    expect((await bo.view()).members.map((m) => [m.name, m.devices.length])).toEqual([['Ana', 1], ['Bo', 1]]);
    expect(await bo.view()).toMatchObject({ members: (await ana.view()).members.map((m) => ({ id: m.id })) });
  });
});

describe('administrer', () => {
  it('le retrait change la clé, se dit chez la personne retirée, et cite ses derniers lots partout', async () => {
    const [bo, cy] = [await post('bo'), await post('cy')];
    await admit(ana, bo, newcomer('Bo'));
    await admit(ana, cy, newcomer('Cy'));
    await passAll([ana, bo, cy]);
    const before = keyOf(ana);
    const id = (await ana.view()).members.find((m) => m.name === 'Bo')!.id;
    expect((await ana.call('team.removeMember', { memberId: id })) as unknown).toMatchObject({ kind: 'active', members: [{ name: 'Ana' }, { name: 'Cy' }] });
    await passAll([ana, bo, cy]);
    expect(await bo.call('team.overview')).toMatchObject({ kind: 'removed', teamName: 'Équipe projets' });
    expect(keyOf(ana)).not.toBe(before);
    expect(keyOf(cy)).toBe(keyOf(ana));
    expect(bo.members.membership.ring().get(team, keyOf(ana)!)).toBeNull();
    expect(ana.members.membership.state()!.openCuts()).toEqual([]);
    const count = [...place.lots.values()].flat().length;
    await passAll([ana, bo, cy]);
    expect([...place.lots.values()].flat()).toHaveLength(count);
    await expect(bo.call('team.invite', { who: { kind: 'member', memberId: id } })).rejects.toThrow(/ne fait pas partie/);
  });
  it('le dernier administrateur ne peut ni partir, ni se démettre, ni retirer son seul ordinateur', async () => {
    const me = (await ana.view()).members[0]!;
    await expect(ana.call('team.removeMember', { memberId: me.id })).rejects.toThrow(/dernier administrateur/);
    await expect(ana.call('team.setAdmin', { memberId: me.id, admin: false })).rejects.toThrow(/dernier administrateur/);
    await expect(ana.call('team.removeDevice', { deviceId: me.devices[0]!.id })).rejects.toThrow(/dernier administrateur/);
  });
  it('un membre quitte l’équipe, puis peut en rejoindre une', async () => {
    const [bo, cy] = [await post('bo'), await post('cy')];
    await admit(ana, bo, newcomer('Bo', true));
    await admit(bo, cy, newcomer('Cy'));
    await passAll([ana, bo, cy]);
    const members = (await bo.view()).members;
    const cyId = members.find((m) => m.name === 'Cy')!.id;
    expect(await cy.call('team.removeMember', { memberId: cyId })).toMatchObject({ kind: 'removed' });
    const old = keyOf(ana);
    await passAll([cy, ana, bo]);
    expect(keyOf(ana)).not.toBe(old);
    expect(keyOf(bo)).toBe(keyOf(ana));
    // Partie, la personne reste dans la liste, sans ordinateur : elle revient avec un code, ou un administrateur la retire.
    expect((await ana.view()).members.map((m) => [m.name, m.devices.length])).toEqual([['Ana', 1], ['Bo', 1], ['Cy', 0]]);
    await admit(ana, cy, { kind: 'member', memberId: cyId });
    expect((await cy.view()).members.map((m) => [m.name, m.devices.length])).toEqual([['Ana', 1], ['Bo', 1], ['Cy', 1]]);
    expect(keyOf(cy)).toBe(keyOf(ana));
  });
  it('un administrateur parti ne compte plus : le dernier qui a un ordinateur reste ; l’ordinateur unique d’une autre personne se retire', async () => {
    const [bo, cy] = [await post('bo'), await post('cy')];
    await admit(ana, bo, newcomer('Bo', true));
    await admit(ana, cy, newcomer('Cy'));
    await passAll([ana, bo, cy]);
    const [boId, cyDevice] = [bo.members.membership.self()!.member_id, cy.members.membership.self()!.device_id];
    await bo.call('team.removeMember', { memberId: boId });
    await passAll([bo, ana]);
    await expect(ana.call('team.removeMember', { memberId: ana.members.membership.self()!.member_id })).rejects.toThrow(/dernier administrateur/);
    await ana.call('team.removeDevice', { deviceId: cyDevice });
    expect((await ana.view()).members.map((m) => [m.name, m.devices.length])).toEqual([['Ana', 1], ['Bo', 0], ['Cy', 0]]);
  });
  it('un administrateur nommé, démis, puis nommé de nouveau : tous le voient, et la clé réservée suit', async () => {
    const bo = await post('bo');
    await admit(ana, bo, newcomer('Bo'));
    const id = (await ana.view()).members.find((m) => m.name === 'Bo')!.id;
    await ana.call('team.setAdmin', { memberId: id, admin: true });
    await passAll([ana, bo]);
    expect((await bo.view()).admin).toBe(true);
    await ana.call('team.setAdmin', { memberId: id, admin: false });
    await passAll([ana, bo]);
    const reserved = (p: TestPost) => p.members.membership.ring().current(p.members.membership.state()!, { kind: 'admins' })?.keyId ?? null;
    expect([(await bo.view()).admin, reserved(bo), reserved(ana) === null]).toEqual([false, null, false]);
    await ana.call('team.setAdmin', { memberId: id, admin: true });
    await passAll([ana, bo]);
    expect((await bo.view()).admin).toBe(true);
    expect(reserved(bo)).toBe(reserved(ana));
  });
});

describe('projets partagés', () => {
  const settled = async (posts: TestPost[]) => {
    await passAll(posts);
    const count = [...place.lots.values()].flat().length;
    await passAll(posts);
    expect([...place.lots.values()].flat()).toHaveLength(count);
    return posts.map((p) => p.members.membership.state()!.openCuts());
  };
  it('clés remises aux seules personnes admises ; retrait, arrêt du partage et fin de nomination se complètent, une seule fois', async () => {
    const [bo, cy] = [await post('bo'), await post('cy')];
    await admit(ana, bo, newcomer('Bo'));
    await admit(ana, cy, newcomer('Cy'));
    await passAll([ana, bo, cy]);
    const project = { kind: 'project' as const, id: newId(), by: bo.members.membership.self()!.device_id };
    const [profile] = (await bo.view()).profiles;
    const cyId = cy.members.membership.self()!.member_id;
    const write = (p: TestPost, acts: TeamAct[]) => p.session.tx(() => p.members.membership.commit('essai', acts));
    const projectKey = (p: TestPost) => p.members.membership.ring().current(p.members.membership.state()!, project)?.keyId ?? null;
    const open = { kind: 'access-set' as const, project, memberId: cyId, access: { kind: 'profile' as const, profileId: profile!.id }, cut: {} };
    write(bo, [{ kind: 'project-share', project }, open]);
    expect(await settled([bo, cy, ana])).toEqual([[], [], []]);
    expect([projectKey(bo) !== null, projectKey(cy) === projectKey(bo), projectKey(ana)]).toEqual([true, true, null]);
    expect((await cy.view()).projects).toMatchObject([{ id: project.id, here: false, ownerNames: ['Bo'], memberCount: 2 }]);

    const first = projectKey(bo);
    write(bo, [{ ...open, access: { kind: 'none' } }]);
    expect(await settled([bo, cy, ana])).toEqual([[], [], []]);
    expect([projectKey(bo) !== first, projectKey(cy)]).toEqual([true, null]);
    expect(() => write(cy, [open])).toThrow(/place dans l’équipe/);

    write(bo, [open]);
    write(bo, [{ kind: 'project-unshare', project, cut: {} }]);
    expect(await settled([bo, cy, ana])).toEqual([[], [], []]);
    write(bo, [{ kind: 'project-share', project }]);
    await settled([bo, cy, ana]);
    // L'accès donné avant l'arrêt du partage est revenu avec lui.
    expect(cy.members.membership.state()!.accessOf(project, cyId)).toEqual(open.access);

    await ana.call('team.setAdmin', { memberId: cyId, admin: true });
    await passAll([ana, cy]);
    await ana.call('team.setAdmin', { memberId: cyId, admin: false });
    expect(await settled([ana, bo, cy])).toEqual([[], [], []]);

    await ana.call('team.removeMember', { memberId: cyId });
    // La personne retirée ne lit pas la suite : seuls les autres voient les retraits complétés.
    expect((await settled([ana, bo, cy])).slice(0, 2)).toEqual([[], []]);
    expect(projectKey(bo)).not.toBeNull();
    expect(projectKey(cy)).toBeNull();
  });
});

describe('coffre et base', () => {
  it('coffre verrouillé : l’équipe se lit, les gestes demandent le coffre, rien n’est écrit', async () => {
    const lots = ana.log.lastSeq(ana.members.membership.self()!.device_id);
    const get = ana.store.get;
    ana.store.get = () => {
      throw vaultLockedError();
    };
    expect((await ana.view()).members).toHaveLength(1);
    await expect(ana.call('team.invite', { who: newcomer('Bo') })).rejects.toMatchObject({ details: { vaultLocked: true } });
    ana.store.get = get;
    expect(ana.log.lastSeq(ana.members.membership.self()!.device_id)).toBe(lots);
    expect((await ana.view()).invitations).toEqual([]);
  });
  it('aucune clé privée, ni clé de portée, ni code dans ce qui s’exporte', async () => {
    const { isSecretRow } = await import('../../src/backend/workspace/recovery-file');
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    const secrets = ana.store.keys().flatMap((k) => Object.values(JSON.parse(ana.store.get(k)!) as Record<string, string>)).filter((v) => typeof v === 'string' && v.length > 40);
    expect(secrets).toHaveLength(2);
    const { db } = ana.session;
    const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((t) => t.name);
    const everything = tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}"`)] as const);
    const text = JSON.stringify(everything);
    for (const secret of [...secrets, ana.members.membership.ring().get(team, keyOf(ana)!)!.toString('base64')]) expect(text).not.toContain(secret);
    expect(text).toContain(code);
    expect(JSON.stringify(everything.map(([t, rows]) => rows.filter((r) => !isSecretRow(t, r))))).not.toContain(code);
  });
  it('base ramenée en arrière : l’ordinateur reprend ses lots, puis une identité neuve ; personne ne voit de double', async () => {
    const bo = await post('bo');
    await admit(ana, bo, newcomer('Bo'));
    await passAll([ana, bo]);
    const old = ana.members.membership.self()!.device_id;
    const tables = ['team_self', 'team_acts', 'essai_lots', 'essai_moi'];
    const kept = tables.map((t) => [t, ana.session.db.all<Record<string, unknown>>(`SELECT * FROM ${t}`)] as const);
    const id = (await ana.view()).members.find((m) => m.name === 'Bo')!.id;
    await ana.call('team.setAdmin', { memberId: id, admin: true });
    await passAll([ana, bo]);
    for (const [t, rows] of kept) {
      ana.session.db.run(`DELETE FROM ${t}`);
      for (const r of rows) ana.session.db.run(`INSERT INTO ${t} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map(() => '?').join(', ')})`, ...Object.values(r));
    }
    // Un geste fait depuis la base ancienne, jamais parti : il porte un numéro déjà pris.
    await ana.call('team.setAdmin', { memberId: id, admin: true });
    await passAll([ana, bo]);
    const now = ana.members.membership.self()!;
    expect([now.device_id === old, now.next_device_id]).toEqual([false, null]);
    expect((await bo.view()).admin).toBe(true);
    expect((await bo.view()).members.find((m) => m.name === 'Ana')!.devices).toHaveLength(2);
    await ana.call('team.setAdmin', { memberId: id, admin: false });
    await passAll([ana, bo]);
    expect((await bo.view()).admin).toBe(false);
    expect(keyOf(bo)).toBe(keyOf(ana));
  });
  it('un transport qui annonce des lots que l’ordinateur n’a pas signés ne lui fait pas changer d’identité', async () => {
    const id = ana.members.membership.self()!.device_id;
    const bo = await post('bo');
    await admit(ana, bo, newcomer('Bo'));
    await passAll([ana, bo]);
    const foreign = place.lots.get(`team ${bo.members.membership.self()!.device_id}`)?.[0] ?? place.lots.get(`team ${id}`)![0]!;
    expect(readEnvelope(foreign)).not.toBeNull();
    place.lots.get(`team ${id}`)!.push(foreign);
    await expect(ana.pass()).rejects.toThrow(/n’a pas faits/);
    expect(ana.members.membership.self()!.device_id).toBe(id);
  });
  it('base copiée sur un autre ordinateur : les gestes y sont refusés, un code l’y ajoute', async () => {
    ana.store.delete(`team/device.${ana.members.membership.self()!.device_id}`);
    await expect(ana.call('team.invite', { who: newcomer('Bo') })).rejects.toThrow(/vient d’un autre ordinateur/);
  });
});

describe('relecture de sécurité', () => {
  const join = async (by: TestPost, p: TestPost, code: string) => {
    await by.pass();
    await p.call('team.join', { code, deviceLabel: 'P', folderPath: at });
    await passAll([p, by, p], 1);
  };
  /** Ramène ces tables d'un poste à un état gardé, comme une sauvegarde restaurée. */
  const snapshot = (p: TestPost) => {
    const kept = ['team_self', 'team_acts', 'team_invitations', 'essai_lots', 'essai_moi'].map((t) => [t, p.session.db.all<Record<string, unknown>>(`SELECT * FROM ${t}`)] as const);
    return () => {
      for (const [t, rows] of kept) {
        p.session.db.run(`DELETE FROM ${t}`);
        for (const r of rows) p.session.db.run(`INSERT INTO ${t} (${Object.keys(r).join(', ')}) VALUES (${Object.keys(r).map(() => '?').join(', ')})`, ...Object.values(r));
      }
    };
  };
  const memberId = (p: TestPost) => p.members.membership.self()!.member_id;
  const deviceId = (p: TestPost) => p.members.membership.self()!.device_id;

  it('un retrait cite les lots reçus et contrôlés ici, jamais une annonce du dossier ; une portée non suivie ne se dit pas vide', async () => {
    const bo = await post('bo');
    await admit(ana, bo, newcomer('Bo'));
    const [project, other] = [newId(), newId()].map((id) => ({ kind: 'project' as const, id, by: deviceId(bo) }));
    bo.session.tx(() => bo.members.membership.commit('essai', [{ kind: 'project-share', project: project! }, { kind: 'project-share', project: other! }]));
    await passAll([bo, ana]);
    const head = { seq: 3, sha256: 'a'.repeat(64) };
    ana.log.elsewhere.set(teamScopeKey(project!), { [deviceId(bo)]: head });
    ana.log.follows = (scope) => !scope.includes(other!.id);
    const known = { [deviceId(ana)]: ana.log.lastSeq(deviceId(ana)), [deviceId(bo)]: ana.log.lastSeq(deviceId(bo)) };
    await ana.call('team.removeMember', { memberId: memberId(bo) });
    await passAll([ana, bo]);
    const state = ana.members.membership.state()!;
    const judge = (scope: typeof project, seq: number) => state.judge({ scope: scope!, deviceId: deviceId(bo), seq, teamSeen: known }).ok;
    expect([judge(project, 3), judge(project, 4), judge(project, 500)]).toEqual([true, false, false]);
    // Personne ici ne sait où en est l'autre projet : le trou reste dit, il n'efface pas le travail honnête.
    expect(state.openCuts().map((c) => teamScopeKey(c.scope))).toEqual(expect.arrayContaining([teamScopeKey(other!)]));
    expect(state.openCuts().some((c) => teamScopeKey(c.scope) === teamScopeKey(project!))).toBe(false);
  });

  it('admis, mais jamais inscrit : la personne peut renoncer, puis entrer avec un autre code', async () => {
    const [bo, cy] = [await post('bo'), await post('cy')];
    await admit(ana, bo, newcomer('Bo', true));
    await passAll([ana, bo]);
    await join(bo, cy, (await bo.call('team.invite', { who: newcomer('Cy') })).code);
    const [request] = (await bo.view()).requests;
    await ana.call('team.removeMember', { memberId: memberId(bo) });
    await ana.pass();
    await bo.call('team.answerRequest', { requestId: request!.id, accept: true });
    // La réponse part ; l'inscription, elle, est refusée par tous.
    await bo.members.entrance.pass(place.transport(deviceId(bo)), AbortSignal.timeout(5_000));
    await passAll([cy, ana, cy]);
    expect((await cy.call('team.overview')).kind).toBe('joining');
    await expect(cy.call('team.join', { code: 'x', deviceLabel: 'P', folderPath: at })).rejects.toThrow();
    expect(await cy.call('team.cancelJoin')).toEqual({ kind: 'none' });
    await admit(ana, cy, newcomer('Cy'));
    expect((await cy.view()).members.map((m) => m.name)).toEqual(['Ana', 'Cy']);
  });

  it('renoncer dans une opération annulée ensuite : la demande revient, avec son identité', async () => {
    const bo = await post('bo');
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    await ana.pass();
    await bo.call('team.join', { code, deviceLabel: 'P', folderPath: at });
    const kept = bo.store.keys();
    bo.session.beginBatch();
    bo.members.entrance.cancelJoin();
    bo.session.abortBatch();
    expect([bo.members.membership.standing(), bo.members.membership.identityState().state, bo.store.keys()]).toEqual(['joining', 'ready', kept]);
    bo.session.beginBatch();
    bo.members.entrance.cancelJoin();
    bo.session.commitBatch();
    expect([bo.members.membership.standing(), bo.store.keys()]).toEqual(['none', []]);
  });
  it('partir, demander à revenir, renoncer, puis revenir : l’équipe est là', async () => {
    const cy = await post('cy');
    await admit(ana, cy, newcomer('Cy'));
    const id = memberId(cy);
    const before = cy.store.keys();
    await cy.call('team.removeMember', { memberId: id });
    await passAll([cy, ana]);
    await join(ana, cy, (await ana.call('team.invite', { who: { kind: 'member', memberId: id } })).code);
    // L'identité de l'ordinateur retiré ne reste pas au coffre.
    expect(cy.store.keys().filter((k) => before.includes(k) && k.includes('device'))).toEqual([]);
    await cy.call('team.cancelJoin');
    const [old] = (await ana.view()).requests;
    await ana.call('team.answerRequest', { requestId: old!.id, accept: false });
    await passAll([ana, cy]);
    await admit(ana, cy, { kind: 'member', memberId: id });
    expect((await cy.view()).members.map((m) => [m.name, m.devices.length])).toEqual([['Ana', 1], ['Cy', 1]]);
  });

  it('base restaurée : le tirage dévoilé pour une demande ne l’est pas pour une autre', async () => {
    const [bo, eve] = [await post('bo'), await post('eve')];
    const { code } = await ana.call('team.invite', { who: newcomer('Bo') });
    await ana.pass();
    const restore = snapshot(ana);
    await join(ana, bo, code);
    expect((await ana.view()).requests).toHaveLength(1);
    restore();
    place.blobs.delete(blob(code, 'request'));
    place.blobs.delete(blob(code, 'reveal'));
    await join(ana, eve, code);
    expect([(await ana.view()).requests, place.blobs.has(blob(code, 'reveal'))]).toEqual([[], false]);
    // La même demande, elle, se reprend.
    restore();
    const again = bo.members.membership.self()!;
    const entry = JSON.parse(again.entry!) as { offer: never; request: never };
    place.blobs.set(blob(code, 'request'), sealEntry(code, 'request', entry.request));
    await ana.pass();
    expect((await ana.view()).requests).toHaveLength(1);
  });

  it.each(['recover', 'send'] as const)('identité neuve : un arrêt pendant « %s » se reprend, et un geste fait pendant l’envoi arrive', async (step) => {
    const bo = await post('bo');
    await admit(ana, bo, newcomer('Bo'));
    await passAll([ana, bo]);
    const restore = snapshot(ana);
    const old = deviceId(ana);
    await ana.call('team.invite', { who: newcomer('Cy') });
    await ana.call('team.setAdmin', { memberId: memberId(bo), admin: true });
    await passAll([ana, bo]);
    restore();
    const real = ana.log[step].bind(ana.log) as (...args: unknown[]) => Promise<void>;
    ana.log[step] = async (...args: unknown[]) => {
      await real(...args);
      throw new Error('arrêt');
    };
    await expect(ana.pass()).rejects.toThrow('arrêt');
    let pending = true;
    ana.log[step] = real;
    const send = ana.log.send.bind(ana.log);
    ana.log.send = async (...args) => {
      await send(...args);
      if (pending) {
        pending = false;
        await ana.call('team.setAdmin', { memberId: memberId(bo), admin: false });
      }
    };
    await passAll([ana, bo]);
    expect(deviceId(ana)).not.toBe(old);
    expect([(await ana.view()), (await bo.view())].map((v) => v.members.find((m) => m.name === 'Bo')!.admin)).toEqual([false, false]);
    expect(ana.store.keys().filter((k) => k.includes('device'))).toHaveLength(2);
    await ana.call('team.setAdmin', { memberId: memberId(bo), admin: true });
    await passAll([ana, bo]);
    expect((await bo.view()).admin).toBe(true);
  });

  it('600 projets partagés : un second ordinateur entre, et reçoit toutes les clés en quelques passages', async () => {
    const ana2 = await post('ana2');
    const projects = Array.from({ length: 600 }, () => ({ kind: 'project' as const, id: newId(), by: deviceId(ana) }));
    ana.session.tx(() => ana.members.membership.commit('essai', projects.map((project) => ({ kind: 'project-share', project }))));
    await passAll([ana], 4);
    await admit(ana, ana2, { kind: 'member', memberId: memberId(ana) });
    await passAll([ana, ana2], 4);
    const { membership } = ana2.members;
    expect(projects.filter((p) => membership.ring().current(membership.state()!, p) === null)).toEqual([]);
  }, 120_000);

  it('une clé d’échange nulle ne s’inscrit pas', () => {
    const identity = drawIdentity(new MemorySecretStore(), newId());
    const card = { ...deviceCard(identity, newId(), 'P'), exchangeKey: Buffer.alloc(32).toString('base64') };
    const signed = { ...card, proof: signBytes(identity.signing, Buffer.from(teamDeviceText(identity.teamId, card), 'utf8')) };
    expect([isDeviceCard(identity.teamId, signed), isDeviceCard(identity.teamId, deviceCard(identity, newId(), 'P'))]).toEqual([false, true]);
  });

  it('coffre abîmé : un code fait revenir l’ordinateur', async () => {
    const bo = await post('bo');
    await admit(ana, bo, newcomer('Bo'));
    bo.store.set(`team/device.${deviceId(bo)}`, 'abîmé');
    await expect(bo.call('team.invite', { who: { kind: 'member', memberId: memberId(bo) } })).rejects.toThrow(/ne peut plus ouvrir les échanges de l’équipe/);
    await admit(ana, bo, { kind: 'member', memberId: memberId(bo) });
    expect(keyOf(bo)).toBe(keyOf(ana));
  });

  it('acceptée juste avant la fin du code, la personne entre après ; sa demande ne reste pas dans le dossier', async () => {
    const bo = await post('bo');
    await join(ana, bo, (await ana.call('team.invite', { who: newcomer('Bo') })).code);
    await ana.call('team.answerRequest', { requestId: (await ana.view()).requests[0]!.id, accept: true });
    const later = new Date(Date.now() + 8 * 24 * 60 * 60_000).toISOString();
    for (const p of [ana, bo]) p.session.clockNow = () => later;
    await passAll([bo, ana, bo, ana]);
    expect((await bo.view()).members).toHaveLength(2);
    expect([...place.blobs.keys()]).toEqual([]);
  });

  it('un retrait fait par un ordinateur volé ne devient pas définitif tout seul : l’autre peut encore répondre, et revenir', async () => {
    const [bo, bo2] = [await post('bo'), await post('bo2')];
    await admit(ana, bo, newcomer('Bo'));
    await admit(bo, bo2, { kind: 'member', memberId: memberId(bo) });
    await passAll([ana, bo, bo2]);
    await bo2.call('team.removeDevice', { deviceId: deviceId(bo) });
    await passAll([bo2, ana], 3);
    expect((await ana.view()).members.find((m) => m.name === 'Bo')!.devices.map((d) => d.id)).toEqual([deviceId(bo2)]);
    await bo.call('team.removeDevice', { deviceId: deviceId(bo2) });
    await bo.log.send(place.transport(deviceId(bo)), AbortSignal.timeout(5_000));
    await passAll([ana], 2);
    expect((await ana.view()).conflicts).toHaveLength(1);
    await ana.call('team.removeDevice', { deviceId: deviceId(bo2) });
    await passAll([ana], 2);
    expect((await ana.view()).members.find((m) => m.name === 'Bo')!.devices.map((d) => d.id)).toEqual([deviceId(bo)]);
  });
  it('deux ordinateurs qui se retirent l’un l’autre : un administrateur le voit, et rend celui qui n’est pas perdu', async () => {
    const [bo, bo2] = [await post('bo'), await post('bo2')];
    await admit(ana, bo, newcomer('Bo'));
    await admit(bo, bo2, { kind: 'member', memberId: memberId(bo) });
    await passAll([ana, bo, bo2]);
    const [one, two] = [deviceId(bo), deviceId(bo2)];
    await bo.call('team.removeDevice', { deviceId: two });
    await bo2.call('team.removeDevice', { deviceId: one });
    await bo.log.send(place.transport(one), AbortSignal.timeout(5_000));
    await bo2.log.send(place.transport(two), AbortSignal.timeout(5_000));
    await passAll([ana]);
    expect((await ana.view()).conflicts.map((c) => [c.memberName, c.devices.map((d) => d.id).sort()])).toEqual([['Bo', [one, two].sort()]]);
    await passAll([bo, bo2]);
    for (const p of [bo, bo2]) expect(await p.call('team.overview', {})).toMatchObject({ kind: 'removed', toSettle: true });
    const after = await ana.call('team.removeDevice', { deviceId: two });
    expect(after).toMatchObject({ conflicts: [] });
    expect((await ana.view()).members.find((m) => m.name === 'Bo')!.devices.map((d) => d.id)).toEqual([one]);
    await passAll([ana, bo, bo2]);
    expect((await bo.view()).kind).toBe('active');
    const lost = await bo2.call('team.overview', {});
    expect([lost.kind, 'toSettle' in lost]).toEqual(['removed', false]);
  });
});
