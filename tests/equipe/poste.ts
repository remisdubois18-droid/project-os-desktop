/**
 * Un ordinateur d'équipe dans son propre processus (D-542) : l'application entière, sans écran, avec son Espace de travail, ses réglages et son
 * coffre sur le disque. L'essai lui donne des ordres et peut l'arrêter net. Assemblé par `postes.ts`, jamais livré.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BackendApp } from '../../src/backend/app/backend-app';
import { assertSecretKey, type SecretStore } from '../../src/backend/app/secrets';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { EXCHANGE_TIMES } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import { sharedFolders } from '../../src/backend/shared/folders';
import { programLauncher } from '../../src/backend/shared/runner';
import type { PosError } from '../../src/core/contracts/errors';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import '../helpers/backend';
import { etat, horsEquipe } from '../helpers/etat-equipe';
import { faireGeste, geste, GESTES_DE_FICHIERS, GESTES_DE_TEMPS, GESTES_DU_PROJET } from '../helpers/gestes-equipe';
import { hasard, type Hasard } from '../helpers/hasard';
import { armer, conduire, etapes, surveillerBase, surveillerDisque } from './mort';

/** Fonctions d'origine : le coffre du système n'est pas ce qu'on éprouve ici. */
const [ecrire, renommer] = [writeFileSync, renameSync];
/** Coffre d'essai, gardé en clair dans un fichier : il survit à l'arrêt, comme celui du système. */
class CoffreFichier implements SecretStore {
  private readonly valeurs: Map<string, string>;
  constructor(private readonly fichier: string) {
    this.valeurs = new Map(existsSync(fichier) ? (JSON.parse(readFileSync(fichier, 'utf8')) as [string, string][]) : []);
  }
  private garder(): void {
    ecrire(`${this.fichier}.neuf`, JSON.stringify([...this.valeurs]));
    renommer(`${this.fichier}.neuf`, this.fichier);
  }
  available = (): boolean => true;
  set(cle: string, valeur: string): void {
    assertSecretKey(cle);
    this.valeurs.set(cle, valeur);
    this.garder();
  }
  get = (cle: string): string | null => this.valeurs.get(cle) ?? null;
  delete(cle: string): boolean {
    const la = this.valeurs.delete(cle);
    if (la) this.garder();
    return la;
  }
  keys = (debut = ''): string[] => [...this.valeurs.keys()].filter((c) => c.startsWith(debut)).sort();
}

const LOIN = 24 * 3600_000;
let app: BackendApp;
let nom: string;
let tirage: Hasard;
const appeler = (methode: string, params: unknown): Promise<unknown> => (app.call as (m: string, p: unknown) => Promise<unknown>)(methode, params);
const poste = () => ({ nom, app, s: app.requireSession(), changes: teamChangesOf(app.requireSession()) });

const ORDRES: Record<string, (a: never) => unknown> = {
  /** `seul` : les échanges se font d'eux-mêmes, à ce rythme (ms) ; sinon l'essai demande chaque passage. */
  async lancer(a: { racine: string; nom: string; seul: number | null; programme: string | null; etapes: boolean; graine: number; port: number | null }) {
    nom = a.nom;
    tirage = hasard(a.graine);
    if (a.port !== null) conduire(a.port);
    if (a.etapes) surveillerDisque();
    if (a.programme) sharedFolders.useProgram(programLauncher(a.programme));
    // Un texte ordinaire voyage alors à côté de son lot, comme un long.
    Object.assign(TEAM_LIMITS, { cellChars: 1_000 });
    Object.assign(EXCHANGE_TIMES, a.seul === null ? { soonMs: LOIN, againMs: LOIN, openMs: LOIN, retryMs: LOIN, retryAtMostMs: LOIN, answerMs: 60_000, closeMs: 1 } : { soonMs: a.seul, againMs: a.seul, openMs: a.seul, retryMs: a.seul, retryAtMostMs: 10 * a.seul });
    TEAM_WATCH.everyMs = a.seul ?? LOIN;
    const reglages = join(a.racine, a.nom);
    app = new BackendApp({
      settingsDir: reglages, appName: 'Project OS', appVersion: '0.0.0-essai', platform: process.platform, desktop: false, defaultWorkspacesDir: a.racine, defaultUserName: a.nom,
      rememberWithoutProtection: true, secrets: new CoffreFichier(join(a.racine, `${a.nom}-coffre.json`)),
    });
    const directory = join(a.racine, `${a.nom}-espace`);
    if (existsSync(directory)) {
      // Windows redonne vite le numéro d'un programme arrêté net : l'application propose alors de reprendre l'Espace de travail, et la personne accepte.
      await app.call('workspace.open', { directory }).catch((e: PosError) => {
        const { canTakeOver, host, since } = (e.details ?? {}) as { canTakeOver?: boolean; host: string; since: string };
        return canTakeOver ? app.call('workspace.open', { directory, takeOverLock: { host, since } }) : Promise.reject(e);
      });
    } else await app.call('workspace.create', { directory, name: a.nom });
    if (a.etapes) surveillerBase((app.requireSession().db as unknown as { db: { exec(sql: string): unknown } }).db);
  },
  appeler: (a: { methode: string; params: unknown }) => appeler(a.methode, a.params),
  /** Un passage entier, et ce que l'écran en dit. */
  async echange() {
    const vue = await appeler('team.exchangeNow', undefined);
    // Une identité neuve ou une entrée fait repartir la boucle juste après.
    await new Promise((fait) => setImmediate(fait));
    return vue;
  },
  async gestes(a: { projet: string; combien: number }) {
    for (let i = 0; i < a.combien; i++) await geste(poste(), tirage, a.projet, [...GESTES_DU_PROJET, ...GESTES_DE_TEMPS, ...GESTES_DE_FICHIERS]);
  },
  /** Ce que le hasard seul ne garantit pas : chaque ordinateur a joint des fichiers et saisi des temps. */
  async gestesCertains(a: { projet: string }) {
    for (const [nom, fois] of [['joindre un fichier', 3], ['saisir un temps', 5]] as const) {
      const choisi = [...GESTES_DE_FICHIERS, ...GESTES_DE_TEMPS].find((g) => g[1] === nom)!;
      let faits = 0;
      for (let essai = 0; faits < fois && essai < 60; essai++) if (await faireGeste(poste(), tirage, a.projet, choisi)) faits += 1;
      if (faits < fois) throw new Error(`« ${nom} » : ${faits} sur ${fois}`);
    }
  },
  /** Contenu de chaque version de document et de chaque fichier joint, lu comme l'écran le lit ; ou la raison pour laquelle il ne se lit pas. */
  async fichiers(a: { projet: string }) {
    const { db } = app.requireSession();
    const lire = async (chemin: () => Promise<string | null>): Promise<string> => {
      try {
        const ou = await chemin();
        return ou === null ? 'pas de chemin' : readFileSync(ou, 'utf8');
      } catch (e) {
        return `illisible : ${(e as Error).message}`;
      }
    };
    const out: Record<string, string> = {};
    const versions = db.all<{ id: string; document_id: string }>('SELECT v.id, v.document_id FROM document_versions v JOIN items i ON i.id = v.document_id WHERE i.project_id = ? AND i.deleted_at IS NULL ORDER BY v.id', a.projet);
    for (const v of versions) out[`version ${v.id}`] = await lire(async () => ((await appeler('documents.pathToOpen', { documentId: v.document_id, versionId: v.id })) as { path: string }).path);
    const fiches = db.all<{ id: string }>('SELECT DISTINCT i.id FROM card_files f JOIN items i ON i.id = f.item_id WHERE i.project_id = ? AND i.deleted_at IS NULL ORDER BY i.id', a.projet);
    for (const { id: itemId } of fiches) for (const f of ((await appeler('cardfile.list', { itemId })) as { files: { id: string; absolutePath: string | null }[] }).files) out[`fichier ${f.id}`] = await lire(async () => f.absolutePath);
    return out;
  },
  armer: (a: { etape: number | null }) => armer(a.etape),
  etapes: () => etapes(),
  /** Ce que ce poste montre de l'équipe et de ses projets, et ce qui cloche. */
  etat() {
    const p = poste();
    const portees = p.changes.register.scopes();
    const montre = (admins: boolean) => Object.fromEntries(portees.filter((x) => (x.scope.kind === 'admins') === admins).map((x) => [x.key, etat(p, x.scope)]));
    return {
      horsEquipe: horsEquipe(p),
      partage: montre(false),
      entreAdministrateurs: montre(true),
      refuses: p.s.db.all("SELECT scope, device_id, seq, reason FROM team_ops WHERE state = 'refused'"),
      attentes: p.s.db.all("SELECT scope, device_id, seq, reason FROM team_ops WHERE state = 'waiting'"),
      liens: p.s.db.all('PRAGMA foreign_key_check'),
      sain: p.s.db.all('PRAGMA integrity_check'),
      ordinateur: p.changes.register.writer()?.deviceId ?? null,
    };
  },
  /** Écrit dans la base sans passer par l'application, sur un ordinateur qui ne se refuse plus rien, comme un programme modifié : aux autres de juger. */
  triche(a: { sql: string[] }) {
    const { changes, s } = poste();
    changes.useLaw({ judge: () => null, guards: () => false, isOut: () => false, between: () => [], mayBear: () => true, reopened: () => [] });
    for (const sql of a.sql) s.tx(() => s.db.run(sql));
  },
  lire: (a: { sql: string }) => app.requireSession().db.all(a.sql),
  fermer: async () => {
    await app.call('workspace.close');
    app.dispose();
    sharedFolders.stopAll();
  },
};

// L'essai a disparu : ne pas rester derrière lui.
process.on('disconnect', () => process.exit());
process.on('message', async (m: { id: number; ordre: string; args: never }) => {
  try {
    const valeur = await ORDRES[m.ordre]!(m.args);
    process.send!({ id: m.id, ok: true, valeur: valeur ?? null });
  } catch (e) {
    process.send!({ id: m.id, ok: false, message: `${(e as Error).stack ?? String(e)}\n${JSON.stringify((e as { details?: unknown }).details ?? null)}`, code: (e as { code?: string }).code ?? null });
  }
});
process.send!({ id: 0, ok: true });
