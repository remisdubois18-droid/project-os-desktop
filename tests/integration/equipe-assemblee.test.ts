/** Le mode équipe assemblé (D-532 à D-535) : de vrais Espaces de travail, de vraies clés, un vrai dossier partagé, et la boucle d'échange de l'application. */
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { idMark } from '../../src/backend/modules/team/changes/register';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { EXCHANGE_TIMES, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { newId, setIdMaker } from '../../src/core/domain/ids';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

/** Un ordinateur : son application, son coffre. Un seul processus les porte tous : chaque demande reprend la marque du sien. */
class Ordinateur {
  readonly coffre = new MemorySecretStore();
  app!: BackendApp;
  constructor(readonly env: TestEnv, readonly nom: string) {}
  get espace(): string {
    return join(this.env.root, `${this.nom}-espace`);
  }
  async demarre(neuf = true): Promise<this> {
    this.app = this.env.makeApp({ secrets: this.coffre, settingsDir: join(this.env.root, this.nom), defaultUserName: this.nom });
    await (neuf ? this.app.call('workspace.create', { directory: this.espace, name: this.nom }) : this.app.call('workspace.open', { directory: this.espace }));
    return this;
  }
  get s(): WorkspaceSession {
    return this.app.requireSession();
  }
  call: BackendApp['call'] = (...args) => {
    this.marque();
    return this.app.call(...args);
  };
  private marque(): void {
    const ecrivain = this.app.currentSession && teamChangesOf(this.app.currentSession).register.writer();
    setIdMaker(ecrivain ? idMark(ecrivain.deviceId) : null);
  }
  /** Un passage entier de la boucle. */
  async echange(): Promise<void> {
    this.marque();
    const vue = await this.app.call('team.exchangeNow');
    if (vue.problem) throw new Error(`${this.nom} : ${vue.problem.message}`);
    // Une identité neuve ou une entrée fait repartir la boucle juste après le passage.
    await new Promise((fait) => setImmediate(fait));
  }
  async equipe() {
    const vue = await this.call('team.overview');
    if (vue.kind !== 'active') throw new Error(`${this.nom} : ${vue.kind}`);
    return vue;
  }
  async fiches(projectId: string) {
    return (await this.call('items.list', { projectId })).map((i) => i.title).sort();
  }
}

const TEMPS = { ...EXCHANGE_TIMES };
const ECOUTE = { ...TEAM_WATCH };
let env: TestEnv;
let dossier: string;
let ana: Ordinateur;

const tour = async (...qui: Ordinateur[]): Promise<void> => {
  for (const o of qui) await o.echange();
};
const ordinateur = (nom: string) => new Ordinateur(env, nom).demarre();
const partout = (right: 'edit' | 'delete') => Object.fromEntries(TEAM_RUBRICS.map((r) => [r, right]));

async function admet(par: Ordinateur, qui: Ordinateur, admin = false, deja: string | null = null): Promise<void> {
  const { code } = await par.call('team.invite', { who: deja ? { kind: 'member', memberId: deja } : { kind: 'new', name: qui.nom, personId: null, admin } });
  await par.echange();
  await qui.call('team.join', { code, deviceLabel: `Poste ${qui.nom}`, folderPath: dossier });
  await tour(qui, par, qui);
  const vue = await qui.call('team.overview');
  const [demande] = (await par.equipe()).requests;
  expect(vue).toMatchObject({ kind: 'joining', controlWord: demande?.controlWord });
  await par.call('team.answerRequest', { requestId: demande!.id, accept: true });
  await tour(par, qui, qui);
}
const membre = async (o: Ordinateur) => (await o.equipe()).members.find((m) => m.me)!;

/** Ana ouvre l'équipe et partage un projet avec Bo. */
async function projetPartage(): Promise<{ bo: Ordinateur; projet: string; fiche: string }> {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' })).id;
  const fiche = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrire le cahier des charges' })).id;
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);
  return { bo, projet, fiche };
}
async function renomme(o: Ordinateur, id: string, title: string): Promise<void> {
  const item = await o.call('items.get', { id });
  await o.call('items.update', { id, rev: item.rev, title });
}

beforeEach(async () => {
  // Rien de lui-même : chaque passage est demandé par l'essai.
  Object.assign(EXCHANGE_TIMES, { soonMs: 3_600_000, openMs: 3_600_000, retryMs: 3_600_000, retryAtMostMs: 3_600_000, answerMs: 60_000, closeMs: 60_000 });
  TEAM_WATCH.everyMs = 3_600_000;
  env = testEnv();
  dossier = join(env.root, 'partage');
  mkdirSync(dossier);
  ana = await ordinateur('Ana');
  await ana.call('team.create', { name: 'Équipe projets', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath: dossier });
  await ana.echange();
});
afterEach(() => {
  Object.assign(EXCHANGE_TIMES, TEMPS);
  Object.assign(TEAM_WATCH, ECOUTE);
  setIdMaker(null);
  env.cleanup();
});

describe('une équipe par un dossier partagé', () => {
  it('un collègue entre, reçoit le projet partagé, et chacun voit les changements de l’autre', async () => {
    const { bo, projet, fiche } = await projetPartage();
    expect(await bo.fiches(projet)).toEqual(['Écrire le cahier des charges']);
    await renomme(bo, fiche, 'Écrire le cahier des charges avec le métier');
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Appeler le fournisseur' });
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Appeler le fournisseur', 'Écrire le cahier des charges avec le métier']);
    expect(await ana.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0, problem: null });
    expect(await bo.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0, problem: null });
  }, 60_000);
});
void [statSync, readdirSync, readFileSync, rmSync, teamExchangeOf, newId, partout, lotOf];
