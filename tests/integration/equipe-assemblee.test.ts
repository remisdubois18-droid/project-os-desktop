/** Le mode équipe assemblé (D-532 à D-535) : de vrais Espaces de travail, de vraies clés, un vrai dossier partagé, et la boucle d'échange de l'application. */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { idMark } from '../../src/backend/modules/team/changes/register';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { EXCHANGE_TIMES } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { setIdMaker } from '../../src/core/domain/ids';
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
  /** Avant un geste qui ne passe pas par `call`. */
  marque(): void {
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
const TAILLES = { ...TEAM_LIMITS };
let env: TestEnv;
let dossier: string;
let ana: Ordinateur;

const tour = async (...qui: Ordinateur[]): Promise<void> => {
  for (const o of qui) await o.echange();
};
const ordinateur = (nom: string) => new Ordinateur(env, nom).demarre();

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
  Object.assign(TEAM_LIMITS, TAILLES);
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

  it('rien de lisible dans le dossier : ni nom de projet, ni titre, ni texte long, même mis à part', async () => {
    const { bo, projet, fiche } = await projetPartage();
    // Un texte à part se dépose à côté des lots : plus court ici, pour qu'une fiche suffise.
    Object.assign(TEAM_LIMITS, { cellChars: 1000 });
    const texte = 'Le métier attend une réponse. '.repeat(100);
    const rev = (await bo.call('items.get', { id: fiche })).rev;
    await bo.call('items.update', { id: fiche, rev, fields: { description: texte } });
    await tour(bo, ana);
    expect((await ana.call('items.get', { id: fiche })).fields.description).toBe(texte.trim());
    const fichiers = readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name), 'latin1'));
    expect(fichiers.length).toBeGreaterThan(5);
    const aPart = (o: Ordinateur) => o.s.db.all<{ sha256: string }>('SELECT sha256 FROM team_texts ORDER BY sha256').map((t) => t.sha256);
    expect(aPart(ana)).toContain(createHash('sha256').update(JSON.stringify(texte.trim())).digest('hex'));
    expect(aPart(ana)).toEqual(aPart(bo));
    for (const mot of ['Site public', 'cahier des charges', 'réponse', 'Portable']) expect(fichiers.filter((t) => t.includes(Buffer.from(mot).toString('latin1')))).toEqual([]);
  }, 60_000);

  it('saisies faites hors ligne et en même temps : la même chose partout, dans tous les ordres', async () => {
    const { bo, projet, fiche } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'owner' } });
    await tour(ana, cy, bo);
    expect(await cy.fiches(projet)).toEqual(await ana.fiches(projet));
    for (const [n, o] of [ana, bo, cy].entries()) {
      await renomme(o, fiche, `Titre ${o.nom}`);
      for (let i = 0; i <= n; i++) await o.call('items.create', { projectId: projet, typeKey: 'action', title: `${o.nom} ${i}` });
    }
    await tour(cy, bo, ana, bo, cy);
    const vues = await Promise.all([ana, bo, cy].map((o) => o.fiches(projet)));
    expect(vues[0]).toHaveLength(7);
    expect(vues[1]).toEqual(vues[0]);
    expect(vues[2]).toEqual(vues[0]);
  }, 60_000);

  it('l’application fermée puis rouverte reprend où elle en était', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite avant la fermeture' });
    await bo.call('workspace.close');
    await bo.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite après' });
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Écrire le cahier des charges', 'Écrite après', 'Écrite avant la fermeture']);
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Réponse' });
    await tour(ana, bo);
    expect(await bo.fiches(projet)).toHaveLength(4);
  }, 60_000);

  it('consultation seule : la saisie est refusée ici, et rien ne part', async () => {
    const { bo, projet } = await projetPartage();
    const lecture = (await ana.equipe()).profiles.find((p) => p.name === 'Lecture')!.id;
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'profile', profileId: lecture } });
    await tour(ana, bo);
    await expect(bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Refusée' })).rejects.toThrow();
    expect(await bo.call('team.exchange')).toMatchObject({ toSend: 0 });
  }, 60_000);

  it('personne retirée : elle ne reçoit plus rien, les autres continuent sous une clé neuve', async () => {
    const { bo, projet } = await projetPartage();
    const cy = await ordinateur('Cy');
    await admet(ana, cy);
    const modification = (await ana.equipe()).profiles.find((p) => p.name === 'Modification')!.id;
    await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(cy)).id, access: { kind: 'profile', profileId: modification } });
    await tour(ana, cy, bo);
    await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Après le départ' });
    await tour(ana, cy, ana, cy);
    await cy.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Cy' });
    await tour(cy, ana);
    await bo.echange();
    expect(await cy.fiches(projet)).toEqual(['Après le départ', 'De Cy', 'Écrire le cahier des charges']);
    expect(await ana.fiches(projet)).toEqual(await cy.fiches(projet));
    expect(await bo.fiches(projet)).toEqual(['Écrire le cahier des charges']);
    expect((await bo.call('team.overview')).kind).toBe('removed');
  }, 60_000);

  it('partage arrêté : chacun garde sa copie, et chacun peut de nouveau écrire dans la sienne', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('team.unshareProject', { projectId: projet });
    await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Chez Ana' });
    await tour(ana, bo, ana);
    expect(await ana.fiches(projet)).toEqual(['Chez Ana', 'Écrire le cahier des charges']);
    expect(await bo.fiches(projet)).toEqual(['Écrire le cahier des charges']);
    expect(await ana.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0 });
  }, 60_000);

  it('second ordinateur de la même personne : il reçoit ses projets', async () => {
    const { bo, projet } = await projetPartage();
    const bo2 = await ordinateur('Bo2');
    await admet(bo, bo2, false, (await membre(bo)).id);
    await tour(ana, bo, bo2);
    expect(await bo2.fiches(projet)).toEqual(await ana.fiches(projet));
    await bo2.call('items.create', { projectId: projet, typeKey: 'action', title: 'Du portable' });
    await tour(bo2, ana, bo);
    expect(await ana.fiches(projet)).toContain('Du portable');
    expect(await bo.fiches(projet)).toContain('Du portable');
  }, 60_000);

  it.each(['avant', 'après'])('base restaurée : ce qui était parti revient, ce qui ne l’était pas part (saisie %s le retour en ligne)', async (quand) => {
    const { bo, projet, fiche } = await projetPartage();
    await bo.call('workspace.close');
    const copie = join(env.root, 'copie');
    cpSync(bo.espace, copie, { recursive: true });
    await bo.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Partie avant la panne' });
    await renomme(bo, fiche, 'Nouveau titre');
    await tour(bo, ana);
    await bo.call('workspace.close');
    rmSync(bo.espace, { recursive: true });
    cpSync(copie, bo.espace, { recursive: true });
    await bo.demarre(false);
    if (quand === 'avant') await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite après la restauration' });
    for (let i = 0; i < 4; i++) await tour(bo, ana);
    if (quand === 'après') await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Écrite après la restauration' });
    await tour(bo, ana, bo);
    const attendu = ['Nouveau titre', 'Partie avant la panne', 'Écrite après la restauration'];
    expect(await ana.fiches(projet)).toEqual(attendu);
    expect(await bo.fiches(projet)).toEqual(attendu);
    expect((await ana.equipe()).members.find((m) => m.name === 'Bo')!.devices.filter((d) => !('removed' in d && d.removed)).length).toBeGreaterThan(0);
  }, 90_000);

  it('copie du même Espace de travail ouverte ailleurs avec le même coffre : l’équipe écarte l’ordinateur doublé, et personne ne mélange les deux', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    const jumeau = new Ordinateur(env, 'Jumeau');
    cpSync(bo.espace, jumeau.espace, { recursive: true });
    cpSync(join(env.root, bo.nom), join(env.root, jumeau.nom), { recursive: true });
    for (const cle of bo.coffre.keys()) jumeau.coffre.set(cle, bo.coffre.get(cle)!);
    await bo.demarre(false);
    await jumeau.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' });
    await jumeau.call('items.create', { projectId: projet, typeKey: 'action', title: 'Du jumeau' });
    await tour(bo, ana);
    for (let i = 0; i < 4; i++) await tour(jumeau, ana, bo);
    await tour(jumeau, ana, bo);
    const vues = await Promise.all([ana, bo, jumeau].map((o) => o.fiches(projet)));
    expect(vues[0]).toEqual(['De Bo', 'Du jumeau', 'Écrire le cahier des charges']);
    expect(vues[2]).toEqual(vues[0]);
    expect(vues[1]).toEqual(vues[0]);
  }, 90_000);

  it('coffre verrouillé : la saisie continue, les échanges attendent, puis reprennent', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('workspace.close');
    const lire = bo.coffre.get.bind(bo.coffre);
    bo.coffre.get = () => {
      throw vaultLockedError();
    };
    await bo.demarre(false);
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Coffre fermé' });
    expect((await bo.call('team.exchangeNow')).problem).not.toBeNull();
    bo.coffre.get = lire;
    await bo.call('workspace.close');
    await bo.demarre(false);
    await tour(bo, ana);
    expect(await ana.fiches(projet)).toContain('Coffre fermé');
  }, 60_000);

  it('un seul geste de plusieurs écritures arrive en entier', async () => {
    const { bo, projet } = await projetPartage();
    const lot = await lotOf<BackendApp['call']>(ana.app);
    ana.marque();
    await lot(async (call) => {
      for (let i = 0; i < 5; i++) await call('items.create', { projectId: projet, typeKey: 'action', title: `Du lot ${i}` });
    });
    await tour(ana, bo);
    expect(await bo.fiches(projet)).toEqual(await ana.fiches(projet));
    expect(await bo.fiches(projet)).toHaveLength(6);
  }, 60_000);

  it('un projet que l’on ne partage pas reste chez soi', async () => {
    const { bo, projet } = await projetPartage();
    await ana.call('projects.create', { name: 'Personnel', code: 'PERSO', methodKey: 'builtin.simple' });
    await tour(ana, bo);
    expect((await bo.call('projects.list')).map((p) => p.id)).toEqual([projet]);
  }, 60_000);
});
