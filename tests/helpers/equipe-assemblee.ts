/** Le mode équipe assemblé : de vrais Espaces de travail, de vraies clés, un vrai dossier partagé, et la boucle d'échange de l'application. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { idMark } from '../../src/backend/modules/team/changes/register';
import { markOf } from '../../src/backend/modules/team/changes/same-view';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { teamLawOf } from '../../src/backend/modules/team/rights/law';
import { teamHere } from '../../src/backend/modules/team/rights/port';
import { EXCHANGE_TIMES } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import { REREAD_TIMES } from '../../src/backend/modules/team/transport/reread';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { setIdMaker } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from './backend';
import { empreinte } from './etat-equipe';

/** Un ordinateur : son application, son coffre. Un seul processus les porte tous : chaque demande reprend la marque du sien. */
export class Ordinateur {
  readonly coffre = new MemorySecretStore();
  app!: BackendApp;
  /** Version de Project OS ouverte au prochain démarrage. */
  version = '0.0.0-test';
  /**
   * Un programme modifié a écrit ici sans se juger : cet ordinateur montre autre chose jusqu'à sa prochaine relecture. `sans retour` : son envoi n'a pas la
   * forme d'un envoi, ce qui se vérifie seulement à l'arrivée ; il ne se compare plus.
   */
  triche: boolean | 'sans retour' = false;
  constructor(readonly env: TestEnv, readonly nom: string) {
    ouverts.push(this);
  }
  get espace(): string {
    return join(this.env.root, `${this.nom}-espace`);
  }
  async demarre(neuf = true): Promise<this> {
    this.app = this.env.makeApp({ secrets: this.coffre, settingsDir: join(this.env.root, this.nom), defaultUserName: this.nom, appVersion: this.version });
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
  /** Avant un geste qui ne passe pas par `call`. */
  marque(): void {
    const s = this.app.currentSession;
    // Un geste qui attend un fichier fait son identifiant après : le travail de fond d'un autre ordinateur a pu poser sa marque entre-temps.
    if (s && this.marquee !== s) {
      this.marquee = s;
      const neuf = s.newEntityId.bind(s);
      s.newEntityId = () => (this.pose(), neuf());
    }
    this.pose();
  }
  private marquee: WorkspaceSession | null = null;
  private pose(): void {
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

const ouverts: Ordinateur[] = [];
/** Juge et montre de nouveau tout ce qu'un ordinateur a reçu, comme « Relire les envois », avec les vraies règles. */
const relit = (o: Ordinateur): void => {
  const lignes = o.s.db.all<{ scope: string; tbl: string; key: string }>('SELECT DISTINCT scope, tbl, key FROM team_rows');
  o.marque();
  teamChangesOf(o.s).useLaw(teamLawOf(o.s));
  teamChangesOf(o.s).judgeAgain(null, lignes.map(({ scope, tbl, key }) => ({ scope, table: tbl, key })));
};
/**
 * Après chaque essai : deux ordinateurs qui ont reçu la même chose et n'auraient pas la même empreinte (D-1360) sont un vrai écart, ou une fausse
 * alerte de la comparaison. Ni l'un ni l'autre ne doit arriver. Un ordinateur copié ne se compare pas à son double : ils ont le même identifiant.
 */
function ecartsAMemeMarque(): string[] {
  const vus = ouverts.splice(0).flatMap((o) => {
    const s = o.app?.currentSession;
    const ici = s && teamHere(s);
    if (!s || !ici || o.triche === 'sans retour') return [];
    const changes = teamChangesOf(s);
    if (o.triche) relit(o);
    return changes.register.scopes().map(({ key, scope }) => ({ nom: o.nom, poste: soi(o).device_id, equipe: soi(o).team_id, key, marque: markOf(s, changes, ici.state, key), tables: empreinte({ s, changes }, scope) }));
  });
  return vus.flatMap((a, i) =>
    vus.slice(i + 1).filter((b) => b.poste !== a.poste && b.equipe === a.equipe && b.key === a.key && b.marque === a.marque && JSON.stringify(b.tables) !== JSON.stringify(a.tables))
      .map((b) => `${a.nom} et ${b.nom}, ${a.key} : ${[...new Set([...Object.keys(a.tables), ...Object.keys(b.tables)])].filter((t) => a.tables[t] !== b.tables[t]).join(', ')}`));
}

const TEMPS = { ...EXCHANGE_TIMES };
const ECOUTE = { ...TEAM_WATCH };
const RELECTURE = { ...REREAD_TIMES };
const TAILLES = { ...TEAM_LIMITS };
export let env: TestEnv;
/** Le dossier partagé. */
export let dossier: string;
export let ana: Ordinateur;

export const tour = async (...qui: Ordinateur[]): Promise<void> => {
  for (const o of qui) await o.echange();
};
export const ordinateur = (nom: string) => new Ordinateur(env, nom).demarre();

export async function admet(par: Ordinateur, qui: Ordinateur, admin = false, deja: string | null = null, folderPath = dossier): Promise<void> {
  const { code } = await par.call('team.invite', { who: deja ? { kind: 'member', memberId: deja } : { kind: 'new', name: qui.nom, personId: null, admin } });
  await par.echange();
  await qui.call('team.join', { code, deviceLabel: `Poste ${qui.nom}`, folderPath });
  await tour(qui, par, qui);
  const vue = await qui.call('team.overview');
  const [demande] = (await par.equipe()).requests;
  expect(vue).toMatchObject({ kind: 'joining', controlWord: demande?.controlWord });
  await par.call('team.answerRequest', { requestId: demande!.id, accept: true });
  await tour(par, qui, qui);
}
const MOT_DE_PASSE = 'Un-mot-de-passe-solide-2026!';
/** Un ordinateur neuf, coffre vide, où une vraie sauvegarde de l'autre est remise. */
export async function remise(de: Ordinateur, nom: string): Promise<Ordinateur> {
  const path = join(env.root, `${nom}.posbackup`);
  await de.call('backup.create', { destination: path, password: MOT_DE_PASSE });
  const neuf = new Ordinateur(env, nom);
  neuf.app = env.makeApp({ secrets: neuf.coffre, settingsDir: join(env.root, nom), defaultUserName: de.nom });
  await neuf.app.call('backup.restore', { path, directory: neuf.espace, password: MOT_DE_PASSE });
  if (!neuf.app.currentSession) await neuf.app.call('workspace.open', { directory: neuf.espace });
  return neuf;
}
export const membre = async (o: Ordinateur) => (await o.equipe()).members.find((m) => m.me)!;

/** Ana ouvre l'équipe et partage un projet avec Bo. */
export async function projetPartage(methodKey = 'builtin.simple'): Promise<{ bo: Ordinateur; projet: string; fiche: string }> {
  const bo = await ordinateur('Bo');
  await admet(ana, bo);
  const projet = (await ana.call('projects.create', { name: 'Site public', code: 'SITE', methodKey })).id;
  const fiche = (await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrire le cahier des charges' })).id;
  const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
  await ana.call('team.shareProject', { projectId: projet, access: [{ memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: modification } }] });
  await tour(ana, bo);
  return { bo, projet, fiche };
}
/** Ana donne à cette personne le droit de tenir l'annuaire des fournisseurs (D-1207). */
export async function tientLesFournisseurs(qui: Ordinateur, given = true): Promise<void> {
  await ana.call('team.setSuppliersRight', { memberId: (await membre(qui)).id, given });
  await tour(ana, qui);
}
export async function renomme(o: Ordinateur, id: string, title: string): Promise<void> {
  const item = await o.call('items.get', { id });
  await o.call('items.update', { id, rev: item.rev, title });
}

/** Un passage, et ce que l'écran en dit : un problème ne lève pas. */
export async function passage(o: Ordinateur) {
  o.marque();
  const vue = await o.app.call('team.exchangeNow');
  await new Promise((fait) => setImmediate(fait));
  return vue;
}
/** Le projet passe d'un ordinateur à l'autre par un fichier, hors de l'équipe : mêmes identifiants des deux côtés. */
export async function parFichier(de: Ordinateur, vers: Ordinateur, projectId: string): Promise<void> {
  const filePath = join(env.root, `${de.nom}-${vers.nom}.posprojet`);
  await de.call('projectfile.createSigner', {}).catch(() => undefined); // déjà faite
  await de.call('projectfile.build', { projectId, filePath, plain: true });
  await vers.call('projectfile.recognize', { filePath, name: de.nom });
  const vu = await vers.call('projectfile.inspect', { filePath });
  const expected = { bodySha256: vu.bodySha256, offerId: vu.relay.offer?.relayId ?? null, motiveRequired: vu.relay.motiveRequired, signerFingerprint: vu.signature.fingerprint! };
  await vers.call('projectfile.take', { filePath, expected, ...(vu.relay.motiveRequired && { motive: 'Copie de travail' }) });
}
export const soi = (o: Ordinateur) => o.s.db.get<{ device_id: string; team_id: string }>('SELECT device_id, team_id FROM team_self')!;
export const profil = async (nom: string) => (await ana.equipe()).profiles.find((p) => p.name === nom)!;
export const portee = (o: Ordinateur): string => o.s.db.get<{ scope: string }>("SELECT scope FROM team_scopes WHERE scope LIKE 'project%'")!.scope;

/** À appeler en tête du fichier d'essais : Ana ouvre l'équipe avant chacun. Rien ne part de lui-même, chaque passage est demandé par l'essai. `avant` : à faire juste avant. */
export function equipeAssemblee(avant: () => void = () => undefined): void {
  beforeEach(async () => {
    avant();
    Object.assign(EXCHANGE_TIMES, { soonMs: 3_600_000, againMs: 3_600_000, openMs: 3_600_000, retryMs: 3_600_000, retryAtMostMs: 3_600_000, answerMs: 60_000, closeMs: 60_000 });
    TEAM_WATCH.everyMs = 3_600_000;
    // Un passage demandé attend la relecture qu'il lance : elle ne court pas encore pendant la suite de l'essai.
    REREAD_TIMES.waitMs = 60_000;
    env = testEnv();
    dossier = join(env.root, 'partage');
    mkdirSync(dossier);
    ana = await ordinateur('Ana');
    await ana.call('team.create', { name: 'Équipe projets', memberName: 'Ana', personId: null, deviceLabel: 'Portable', folderPath: dossier });
    await ana.echange();
  });
  afterEach(() => {
    const ecarts = ecartsAMemeMarque();
    Object.assign(EXCHANGE_TIMES, TEMPS);
    Object.assign(TEAM_WATCH, ECOUTE);
    Object.assign(REREAD_TIMES, RELECTURE);
    Object.assign(TEAM_LIMITS, TAILLES);
    setIdMaker(null);
    env.cleanup();
    expect(ecarts, 'deux ordinateurs qui ont reçu les mêmes envois montrent la même chose').toEqual([]);
  });
}
