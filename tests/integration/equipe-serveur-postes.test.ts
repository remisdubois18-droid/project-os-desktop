/** Petit serveur d'équipe (D-541) avec de vrais Espaces de travail : création, invitation, retrait, passage d'un dossier au serveur et retour. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { attachTeamPorts } from '../../src/backend/modules/team/members/ports';
import { EXCHANGE_TIMES, startTeamExchange, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import type { TeamLedger } from '../../src/backend/modules/team/transport/ledger';
import { storeTeamPlace, teamPlaceOf, type TeamPlaceSetting } from '../../src/backend/modules/team/transport/place';
import { openTeamPlace, transportTo } from '../../src/backend/modules/team/transport/places';
import { teamDoor } from '../../src/backend/modules/team/transport/server/door';
import type { TeamTransport } from '../../src/core/contracts/team';
import { TeamStore } from '../../src/team-server/store';
import { testEnv, type TestEnv } from '../helpers/backend';
import { SharedPlace, TestPost } from '../helpers/equipe';
import { jamais, ServeurEssai } from '../helpers/equipe-serveur';

const TEMPS = { ...EXCHANGE_TIMES };
let env: TestEnv;
let serveur: ServeurEssai;
/** Place donnée par la personne dans les écrans. */
let place: string;

/** Un ordinateur qui échange par la place réglée sur son poste, comme l'application. */
class Poste extends TestPost {
  constructor(nom: string) {
    super(env, new SharedPlace(), nom);
  }
  override attach(): this {
    super.attach();
    const vues = new Map<string, (teamId: string) => TeamPlaceSetting>();
    const { settings } = this.app;
    attachTeamPorts(this.session, {
      places: {
        open: async (texte, expect_, at) => {
          const { transport, setting } = await openTeamPlace(this.ctx, this.session, texte, expect_, at);
          vues.set(texte, setting);
          return transport;
        },
        adopt: (texte) => storeTeamPlace(settings, this.session.info.id, vues.get(texte)!(this.moi.team_id)),
        unfinished: () => null,
        firstLots: async () => new Map<string, Uint8Array | null>(),
        forget: () => storeTeamPlace(settings, this.session.info.id, null),
        soon: () => undefined,
        aside: async (work) => void (await work(this.transport(), AbortSignal.timeout(5_000)).catch(() => undefined)),
        lastSeenAt: () => null,
      },
    });
    // L'échange passe par la place réglée, pas par le dossier en mémoire.
    Object.assign(this.place, { transport: () => this.transport() });
    return this;
  }
  get moi() {
    return this.members.membership.self()!;
  }
  get reglage(): TeamPlaceSetting | null {
    return teamPlaceOf(this.app.settings, this.session.info.id, this.moi.team_id);
  }
  transport(): TeamTransport {
    const who = { teamId: this.moi.team_id, deviceId: this.moi.device_id };
    return transportTo(this.session, this.reglage!, who, teamDoor(this.session, this.ctx, who));
  }
  /** Change de place par la boucle d'échange de l'application, avec un journal qui n'a rien à dire. */
  async demenage(vers: { folderPath: string } | { serverAddress: string }) {
    const rien = { outgoing: () => [], own: () => ({}), next: () => null, received: () => ({}), compare: () => 'same', counts: () => ({ toSend: 0, waiting: 0 }) } as unknown as TeamLedger;
    startTeamExchange(this.ctx, this.session, { teamId: this.moi.team_id, deviceId: this.moi.device_id, ledger: rien });
    try {
      return await this.app.call('team.movePlace', vers);
    } finally {
      teamExchangeOf(this.session, this.app.settings).stop();
    }
  }
}
const cree = (p: Poste, ou: { folderPath: string } | { serverAddress: string }) => p.call('team.create', { name: 'Équipe Mélèze', memberName: 'Anastasia', personId: null, deviceLabel: 'Portable bleu', ...ou });
async function tour(...qui: Poste[]): Promise<void> {
  for (const p of qui) await p.pass();
}
async function admet(par: Poste, qui: Poste, who: Parameters<TestPost['members']['entrance']['invite']>[0], ou: { folderPath: string } | { serverAddress: string } = { serverAddress: place }): Promise<void> {
  const { code } = await par.call('team.invite', { who });
  await tour(par);
  await qui.call('team.join', { code, deviceLabel: `Poste ${qui.name}`, ...ou });
  await tour(qui, par, qui);
  const vue = await qui.call('team.overview');
  const [demande] = (await par.view()).requests;
  expect(vue).toMatchObject({ kind: 'joining', controlWord: demande!.controlWord });
  await par.call('team.answerRequest', { requestId: demande!.id, accept: true });
  await tour(par, qui, par, qui);
}
const nouveau = (name: string, admin = false) => ({ kind: 'new' as const, name, personId: null, admin });

beforeEach(async () => {
  Object.assign(EXCHANGE_TIMES, { openMs: 3_600_000, soonMs: 3_600_000, againMs: 3_600_000, retryMs: 3_600_000, retryAtMostMs: 3_600_000 });
  env = testEnv();
  serveur = await new ServeurEssai().demarre();
  place = serveur.adresse();
});
afterEach(async () => {
  Object.assign(EXCHANGE_TIMES, TEMPS);
  env.cleanup();
  await serveur.retire();
});

describe('par le petit serveur', () => {
  it('création, invitation, second ordinateur, retrait ; rien de lisible chez le serveur', async () => {
    const ana = await new Poste('Ana').start();
    const neuve = await serveur.adresseNeuve();
    const code = (await serveur.access.code())!;
    expect(await ana.call('team.checkPlace', { serverAddress: neuve })).toEqual({ state: 'empty', message: null });
    expect(await ana.call('team.checkPlace', { serverAddress: place })).toMatchObject({ state: 'unusable', message: expect.stringContaining('code d’installation') });
    await expect(cree(ana, { serverAddress: place })).rejects.toMatchObject({ details: { cause: 'codeNeeded' } });
    await cree(ana, { serverAddress: neuve });
    expect(JSON.stringify(ana.reglage)).not.toContain(code);
    await tour(ana);
    expect(await serveur.access.code()).toBeNull();
    expect(await ana.call('team.checkPlace', { serverAddress: place })).toEqual({ state: 'team', message: null });

    const [bo, bo2] = [await new Poste('Bo').start(), await new Poste('Bo2').start()];
    await expect(cree(bo, { serverAddress: neuve })).rejects.toMatchObject({ details: { cause: 'otherTeam' } });
    await admet(ana, bo, nouveau('Bonaventure'));
    expect((await bo.view()).members.map((m) => m.name)).toEqual(['Anastasia', 'Bonaventure']);
    // Bo ajoute son second ordinateur sans qu'un administrateur passe.
    await admet(bo, bo2, { kind: 'member', memberId: bo.moi.member_id });
    expect((await bo2.view()).members.find((m) => m.me)!.devices).toHaveLength(2);
    // Ana, qui ne le sait pas encore, ne le fait pas sortir.
    await tour(ana, bo2, ana, bo2);

    await ana.call('team.removeDevice', { deviceId: bo2.moi.device_id });
    await tour(ana, bo2);
    expect(await bo2.call('team.overview')).toMatchObject({ kind: 'removed' });
    await expect(bo2.transport().append('team', 9, [new Uint8Array(1)], jamais)).rejects.toMatchObject({ reason: 'away' });
    await tour(bo, ana);
    expect((await ana.view()).members.find((m) => m.name === 'Bonaventure')!.devices).toHaveLength(1);

    const ecrits = serveur.ecrits();
    for (const mot of ['Anastasia', 'Bonaventure', 'Mélèze', 'Portable bleu', 'Poste Bo', code]) expect(ecrits, mot).not.toContain(Buffer.from(mot).toString('latin1'));
  });

  it('redémarrage au milieu d’une entrée, puis second administrateur seul', async () => {
    const ana = await new Poste('Ana').start();
    await cree(ana, { serverAddress: await serveur.adresseNeuve() });
    await serveur.redemarre();
    await tour(ana);
    const bo = await new Poste('Bo').start();
    const { code } = await ana.call('team.invite', { who: nouveau('Bo', true) });
    await tour(ana);
    await bo.call('team.join', { code, deviceLabel: 'Poste', serverAddress: place });
    await serveur.redemarre();
    await tour(bo, ana, bo);
    const [demande] = (await ana.view()).requests;
    await ana.call('team.answerRequest', { requestId: demande!.id, accept: true });
    await serveur.redemarre();
    await tour(ana, bo, ana, bo);
    const chloe = await new Poste('Chloé').start();
    await admet(bo, chloe, nouveau('Chloé'));
    await bo.call('team.removeMember', { memberId: chloe.moi.member_id });
    await tour(bo, chloe);
    expect(await chloe.call('team.overview')).toMatchObject({ kind: 'removed' });
  });

  it('adresse fausse ou serveur éteint : rien ne change ici', async () => {
    const ana = await new Poste('Ana').start();
    await expect(cree(ana, { serverAddress: 'http://exemple.fr' })).rejects.toMatchObject({ details: { cause: 'address' } });
    const adresse = await serveur.adresseNeuve();
    await expect(cree(ana, { serverAddress: adresse.replace(/code=.*/, 'code=AAAA') })).rejects.toMatchObject({ details: { cause: 'code' } });
    await serveur.arrete();
    await expect(cree(ana, { serverAddress: adresse })).rejects.toMatchObject({ details: { cause: 'unreachable' } });
    expect(await ana.call('team.overview')).toEqual({ kind: 'none' });
    await expect(ana.call('team.checkPlace', {})).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(ana.call('team.checkPlace', { folderPath: '/x', serverAddress: adresse })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('changement de place', () => {
  let ana: Poste;
  let bo: Poste;
  let dossier: { folderPath: string };
  const piece = { scope: 'team', kind: 'file', name: 'piece' } as const;

  beforeEach(async () => {
    dossier = { folderPath: join(env.root, 'partage') };
    mkdirSync(dossier.folderPath);
    [ana, bo] = [await new Poste('Ana').start(), await new Poste('Bo').start()];
    await cree(ana, dossier);
    await tour(ana);
    await admet(ana, bo, nouveau('Bo'), dossier);
    await bo.transport().putBlob(piece, Buffer.from('plan'), jamais);
  });

  it('du dossier au serveur : tout suit, un administrateur d’abord', async () => {
    const neuve = await serveur.adresseNeuve();
    await expect(bo.demenage({ serverAddress: neuve })).rejects.toMatchObject({ details: { cause: 'onlyAdmin' } });
    await expect(ana.demenage({ serverAddress: place })).rejects.toMatchObject({ details: { cause: 'codeNeeded' } });
    const avant = (await ana.transport().heads(jamais)).map(({ deviceId, seq, sha256 }) => ({ deviceId, seq, sha256 }));
    expect(await ana.demenage({ serverAddress: neuve })).toMatchObject({ place: { kind: 'server', address: place }, problem: null, carried: 'whole' });
    expect((await ana.transport().heads(jamais)).map(({ deviceId, seq, sha256 }) => ({ deviceId, seq, sha256 }))).toEqual(avant);
    // Bo dépose encore dans le dossier, puis change à son tour.
    await bo.transport().putBlob({ ...piece, name: 'tardif' }, Buffer.from('tard'), jamais);
    await bo.demenage({ serverAddress: place });
    for (const name of ['piece', 'tardif']) expect(await ana.transport().getBlob({ ...piece, name }, jamais)).not.toBeNull();
    const chloe = await new Poste('Chloé').start();
    await admet(ana, chloe, nouveau('Chloé'));
    await tour(bo);
    expect((await bo.view()).members).toHaveLength(3);
  });

  it('faux lot glissé dans son propre dossier : il ne compte pas, et rien ne manque', async () => {
    const [vrai] = await ana.transport().heads(jamais);
    const { deviceId, seq } = vrai!;
    const [dernier] = await ana.transport().read({ scope: 'team', deviceId, from: seq, to: seq }, jamais);
    // Bien signé, mais rejoué à un autre numéro.
    await ana.transport().append('team', seq + 1, [dernier!], jamais);
    expect(await ana.demenage({ serverAddress: await serveur.adresseNeuve() })).toMatchObject({ place: { kind: 'server' }, carried: 'whole' });
    expect(await ana.transport().heads(jamais)).toEqual([vrai]);
    expect(await ana.transport().getBlob(piece, jamais)).not.toBeNull();
  });

  it('coupé au milieu : le poste reste sur le dossier, et le même geste finit le travail', async () => {
    const neuve = await serveur.adresseNeuve();
    const { putBlob } = serveur.store;
    serveur.store.putBlob = () => Promise.reject(new Error('coupure (essai)'));
    const { error } = console;
    console.error = () => undefined;
    await expect(ana.demenage({ serverAddress: neuve })).rejects.toMatchObject({ details: { cause: 'broken' } });
    console.error = error;
    expect(ana.reglage).toMatchObject({ folder: dossier.folderPath });
    serveur.store.putBlob = putBlob;
    // Le code a servi, mais le serveur reconnaît l'ordinateur.
    await ana.demenage({ serverAddress: neuve });
    expect(await ana.transport().getBlob(piece, jamais)).not.toBeNull();
  });

  it('dossier perdu : l’administrateur repart de ce qu’il a, et le serveur se remplit au fil des arrivées', async () => {
    await ana.demenage({ serverAddress: await serveur.adresseNeuve() });
    await serveur.arrete();
    const autre = await new ServeurEssai().demarre();
    try {
      expect(await ana.demenage({ serverAddress: await autre.adresseNeuve() })).toMatchObject({ place: { kind: 'server', address: autre.adresse() }, carried: 'nothing' });
      expect(await bo.call('team.checkPlace', { serverAddress: autre.adresse(await autre.access.code()) })).toMatchObject({ state: 'empty' });
    } finally {
      await autre.retire();
    }
  });

  it('le même serveur change d’adresse : rien ne manque, donc aucune alerte', async () => {
    await ana.demenage({ serverAddress: await serveur.adresseNeuve() });
    await serveur.arrete();
    serveur.port = 0;
    await serveur.demarre();
    expect(serveur.adresse()).not.toBe(place);
    expect(await ana.demenage({ serverAddress: serveur.adresse() })).toMatchObject({ place: { kind: 'server', address: serveur.adresse() }, problem: null, carried: 'whole' });
    expect(await ana.transport().getBlob(piece, jamais)).not.toBeNull();
  });

  it('du serveur à un dossier exporté', async () => {
    await ana.demenage({ serverAddress: await serveur.adresseNeuve() });
    await bo.demenage({ serverAddress: place });
    const exporte = join(env.root, 'exporte');
    mkdirSync(exporte);
    await expect(ana.demenage({ folderPath: exporte })).rejects.toMatchObject({ details: { cause: 'noTeam' } });
    await (await TeamStore.open(serveur.dossier, { readOnly: true })).copyTo(exporte);
    await bo.transport().putBlob({ ...piece, name: 'apres' }, Buffer.from('après'), jamais);
    await ana.demenage({ folderPath: exporte });
    await bo.demenage({ folderPath: exporte });
    expect(ana.reglage).toMatchObject({ folder: exporte });
    expect(await ana.transport().getBlob({ ...piece, name: 'apres' }, jamais)).not.toBeNull();
    const chloe = await new Poste('Chloé').start();
    await admet(ana, chloe, nouveau('Chloé'), { folderPath: exporte });
  });
});
