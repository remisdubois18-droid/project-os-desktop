/**
 * Montage du correctif SD-CONTENUS-EMPREINTE (zone synchronisation, passage CH-299 ; UC-42, UC-37, UC-08) : un poste dont le
 * magasin des contenus tient un contenu d'un projet que le compte choisi ne lit pas.
 *
 * Aides **copiées** de `tests/integration/sd-realign-refuse-monde.ts` (lui-même copié de `equipe-droits-s0d6-monde.ts`),
 * jamais importées. Le module témoin est renommé (`sdce`, table `sdce_roles`, migration `sdce.0002_reglage`) ; il ne sert
 * qu'à faire différer les migrations du poste et du point (réalignement refusé « version plus récente »).
 *
 * Ajouts propres au correctif : un troisième compte, Sacha (collaboration sur Alpha seulement), pour le « second compte
 * choisi sur le même poste » ; une carte et une réunion d'**Alpha** créées par O (cibles des appels en forme `fileRef`) ;
 * `couperLeRealignement` : le point coupe la connexion de `GET /v1/snapshot` (panne de réseau pendant le réalignement) —
 * la « fenêtre ordinaire » : le poste a reçu et appliqué le retrait de l'accès, sa copie n'est pas encore réalignée.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

export const TABLE = 'sdce_roles';
export const ID_SYSTEME = 'systeme-temoin';
/** Permissions de la ligne d'identifiant fixe telles que la première migration les pose (rôle système d'avant). */
export const PERMISSIONS_SYSTEME_AVANT = '["lire","ecrire","supprimer"]';
/** Réglage que la seconde migration pose sur la ligne d'identifiant fixe. */
export const REGLAGE_SYSTEME = '{"profil":"systeme"}';
/** Ligne d'identifiant fixe que la seconde migration crée (rôle système nouveau, exemple livré). */
export const ID_EXEMPLE = 'exemple-temoin';
export const REGLAGE_EXEMPLE = '{"profil":"exemple"}';
export const MIGRATION_2 = 'sdce.0002_reglage';

export type Logiciel = 'avant' | 'a-jour';

export function temoinSdrr(logiciel: Logiciel): BackendModule {
  const migrations: BackendModule['migrations'] = [
    {
      id: 'sdce.0001_roles',
      description: 'SD-REALIGNEMENT-REFUSE : table témoin répliquée de portée espace, avec une ligne d’identifiant fixe',
      up: (db) => {
        db.exec(`CREATE TABLE ${TABLE} (id TEXT PRIMARY KEY, name TEXT NOT NULL, permissions TEXT NOT NULL);`);
        db.run(`INSERT OR IGNORE INTO ${TABLE} (id, name, permissions) VALUES (?, 'Système témoin', ?)`, ID_SYSTEME, PERMISSIONS_SYSTEME_AVANT);
      },
    },
    {
      id: MIGRATION_2,
      description: 'SD-REALIGNEMENT-REFUSE : colonne « reglage », remplie pour la ligne d’identifiant fixe dont les permissions sont vidées',
      up: (db) => {
        db.exec(`ALTER TABLE ${TABLE} ADD COLUMN reglage TEXT;`);
        db.run(`UPDATE ${TABLE} SET reglage = ?, permissions = '[]' WHERE id = ?`, REGLAGE_SYSTEME, ID_SYSTEME);
        // Ligne d'identifiant fixe **créée** par la migration (comme le rôle système « Suppression » et les exemples livrés).
        db.run(`INSERT OR IGNORE INTO ${TABLE} (id, name, permissions, reglage) VALUES (?, 'Exemple témoin', '[]', ?)`, ID_EXEMPLE, REGLAGE_EXEMPLE);
      },
    },
  ];
  return {
    id: 'sdce',
    migrations: logiciel === 'a-jour' ? migrations : migrations.filter((m) => m.id !== MIGRATION_2),
    replication: { replicatedTables: [TABLE] },
    tableScopes: { [TABLE]: { kind: 'workspace' } },
  };
}

export const modulesDe = (logiciel: Logiciel): BackendModule[] => [...BACKEND_MODULES, temoinSdrr(logiciel)];

export interface LigneTemoin {
  id: string;
  name: string;
  permissions: string;
  /** Absent : la table n'a pas la colonne (logiciel d'avant). */
  reglage?: string | null;
}

export const lignes = (b: BackendApp): LigneTemoin[] => b.requireSession().db.all<LigneTemoin>(`SELECT * FROM ${TABLE} ORDER BY id`);
export const ligne = (b: BackendApp, id: string): LigneTemoin | undefined => b.requireSession().db.get<LigneTemoin>(`SELECT * FROM ${TABLE} WHERE id = ?`, id);
export const aLaMigration2 = (b: BackendApp): boolean => !!b.requireSession().db.get(`SELECT 1 AS x FROM _migrations WHERE id = ?`, MIGRATION_2);
export const etat = (b: BackendApp, key: string): string | null => b.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, key)?.value ?? null;

/** Octets connus du fichier joint au document de Beta (cherchés ensuite sur le disque et dans les réponses de l'API). */
export const OCTETS_JOINT = 'SDCE-OCTETS-CONNUS-DU-FICHIER-JOINT-DE-BETA-0123456789\n';
export const TITRE_ELEMENT = 'Élément Zircon de Beta';
export const TITRE_DOCUMENT = 'Document Zircon de Beta';
export const TITRE_REUNION = 'Réunion Zircon de Beta';
export const TITRE_GAMMA = 'Action Zircon de Gamma';
/** Lundi de la semaine des temps (dates écrites en dur, modèle `bao4-temps.test.ts`). */
export const LUNDI = '2026-11-16';
export const NOTE_TEMPS = 'Note Zircon des temps';

export interface RequeteAuPoint {
  method: string;
  url: string;
  status: number;
  octets: number;
}

export interface Monde {
  env: TestEnv;
  root: string;
  /** Poste d'origine (Camille, administratrice). */
  a: BackendApp;
  /** Application du point (remplacée par `redemarrerLePoint`). */
  point: () => BackendApp;
  /** Réponses rendues par le point depuis le début (méthode, adresse, code, octets du corps écrits). */
  requetes: () => readonly RequeteAuPoint[];
  url: string;
  alpha: string;
  beta: string;
  gamma: string;
  camille: { id: string };
  noor: { id: string };
  /** Collaboration sur Alpha seulement : ne lit ni Beta ni Gamma. */
  sacha: { id: string };
  assignBeta: { id: string };
  assignGamma: { id: string };
  jeton: (accountId: string) => Promise<string>;
  /** Poste neuf : jonction sur le point avec le logiciel donné. */
  joindre: (nom: string, logiciel: Logiciel, token: string) => Promise<{ b: BackendApp; dir: string }>;
  /**
   * Ouvre un espace existant avec le logiciel donné, sous le nom d'un poste (même nom : mêmes réglages et même coffre,
   * donc même jeton ; mise à jour d'un poste : les migrations manquantes passent à l'ouverture).
   */
  rouvrir: (nom: string, logiciel: Logiciel, dir: string) => Promise<BackendApp>;
  /** Arrête le point et le rouvre, sur le même port et le même dossier, avec le logiciel donné (mise à jour du point). */
  redemarrerLePoint: (logiciel: Logiciel) => Promise<void>;
  /** Panne de réseau pendant le réalignement : le point coupe la connexion de `GET /v1/snapshot` tant que `true`. */
  couperLeRealignement: (oui: boolean) => void;
  fermer: () => Promise<void>;
}

/**
 * Espace d'équipe à trois projets ; Noor collaboratrice sur Alpha, Beta et Gamma (les attributions de Beta et de Gamma sont
 * retirables : c'est le retrait d'accès qui déclenche le réalignement) ; Camille administre. Le poste d'origine et le point
 * tournent avec le logiciel **d'avant** ; l'archive du point est faite par le poste d'origine.
 */
export async function monde(): Promise<Monde> {
  const env = testEnv();
  const arrets: (() => Promise<void>)[] = [];
  try {
    return await construire(env, arrets);
  } catch (e) {
    for (const f of arrets) await f().catch(() => undefined);
    env.cleanup();
    throw e;
  }
}

async function construire(env: TestEnv, arrets: (() => Promise<void>)[]): Promise<Monde> {
  const root = env.root;
  // Un coffre et un dossier de réglages **par poste** (par nom) : rouvrir un poste sous le même nom garde son jeton et son
  // inscription au point, comme un vrai redémarrage ou une mise à jour du logiciel (écart voulu avec la copie d'origine,
  // qui donnait un coffre neuf à chaque application).
  const coffres = new Map<string, MemorySecretStore>();
  const coffre = (name: string): MemorySecretStore => coffres.get(name) ?? coffres.set(name, new MemorySecretStore()).get(name)!;
  const app = (name: string, logiciel: Logiciel): BackendApp =>
    env.makeApp({ settingsDir: join(root, `reglages-${name}`), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: name, secrets: coffre(name), modules: modulesDe(logiciel) });

  const a = app('Camille', 'avant');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
  const gamma = (await a.call('projects.create', { name: 'Gamma', methodKey: 'exemple.simple_pilotage' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const noor = await a.call('access.createAccount', { name: 'Noor' });
  const collab = await a.call('access.createRole', {
    name: 'Collaboration',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const sacha = await a.call('access.createAccount', { name: 'Sacha' });
  await a.call('access.assign', { accountId: sacha.id, roleId: collab.id, scope: { kind: 'project', projectId: alpha } });
  const assignBeta = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: beta } });
  const assignGamma = await a.call('access.assign', { accountId: noor.id, roleId: collab.id, scope: { kind: 'project', projectId: gamma } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });

  const pointDir = join(root, 'point');
  let p = app('Point', 'avant');
  let authority: PointAuthority | null = null;
  let server: Server | null = null;
  let port = 0;
  const requetes: RequeteAuPoint[] = [];
  let coupe = false;
  const demarrer = async (archiveInitiale: string | undefined): Promise<void> => {
    await openPointWorkspace(p, pointDir, archiveInitiale);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    // Relevé des réponses du point (mesure de la copie réduite retéléchargée à chaque tentative) : écoute seule.
    // Panne de réseau pendant le réalignement : la connexion de la copie réduite est coupée avant toute réponse.
    server.prependListener('request', (req) => {
      if (coupe && (req.url ?? '').startsWith('/v1/snapshot')) req.socket.destroy();
    });
    server.on('request', (req, res) => {
      let octets = 0;
      const compter = (bloc: unknown): void => {
        if (typeof bloc === 'string') octets += Buffer.byteLength(bloc);
        else if (bloc instanceof Uint8Array) octets += bloc.byteLength;
      };
      const write = res.write.bind(res) as (...args: unknown[]) => boolean;
      const end = res.end.bind(res) as (...args: unknown[]) => typeof res;
      res.write = ((...args: unknown[]) => (compter(args[0]), write(...args))) as typeof res.write;
      res.end = ((...args: unknown[]) => (compter(args[0]), end(...args))) as typeof res.end;
      res.on('finish', () => requetes.push({ method: req.method ?? '', url: req.url ?? '', status: res.statusCode, octets }));
    });
    await new Promise<void>((r) => server!.listen(port, '127.0.0.1', () => r()));
    port = (server!.address() as AddressInfo).port;
  };
  const arreter = async (): Promise<void> => {
    if (server) {
      server.closeAllConnections?.();
      await new Promise<void>((r) => server!.close(() => r()));
    }
    server = null;
    authority?.close();
    authority = null;
  };
  arrets.push(arreter);
  await demarrer(archive);
  const url = `http://127.0.0.1:${port}`;
  const jeton = async (accountId: string): Promise<string> =>
    ((await (await fetch(`${url}/v1/tokens`, { method: 'POST', headers: { authorization: `Bearer ${BOOT}`, 'content-type': 'application/json' }, body: JSON.stringify({ accountId }) })).json()) as { token: string }).token;
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: await jeton(camille.id) });
  await a.call('sync.register');

  let n = 0;
  return {
    env,
    root,
    a,
    point: () => p,
    requetes: () => requetes,
    url,
    alpha,
    beta,
    gamma,
    camille,
    noor,
    sacha,
    assignBeta,
    assignGamma,
    jeton,
    joindre: async (nom, logiciel, token) => {
      const b = app(nom, logiciel);
      const dir = join(root, 'espaces', nom);
      await b.call('sync.join', { url, profile: 'poste', token, directory: dir });
      return { b, dir };
    },
    rouvrir: async (nom, logiciel, dir) => {
      const b = app(nom, logiciel);
      await b.call('workspace.open', { directory: dir });
      return b;
    },
    redemarrerLePoint: async (logiciel) => {
      await arreter();
      await p.call('workspace.close');
      n += 1;
      p = app(`Point-${n}`, logiciel);
      await demarrer(undefined);
    },
    couperLeRealignement: (oui) => {
      coupe = oui;
    },
    fermer: async () => {
      await arreter();
      env.cleanup();
    },
  };
}

export interface PosteO {
  o: BackendApp;
  dir: string;
  /** Élément de Beta créé par O. */
  element: { id: string; rev: number };
  /** Document de Beta créé par O, avec son fichier joint : copie de travail et version rangée (chemins absolus). */
  document: { id: string; copieDeTravail: string; version: string; sha256: string; size: number };
  reunion: { id: string };
  /** Carte et réunion d'**Alpha** créées par O : cibles des appels en forme `fileRef`. */
  carteAlpha: { id: string };
  reunionAlpha: { id: string };
  /** Élément de Gamma qui porte une charge, et la personne de la liste rattachée au compte de Noor (tables propres au poste). */
  action: { id: string; rev: number };
  personne: string;
}

/**
 * Poste O : logiciel d'avant, joint au point d'avant avec le jeton de Noor, compte de Noor choisi. O crée sur Beta un
 * élément, un document avec un fichier joint et une réunion, sur Gamma un élément à charge, puis **synchronise** : le
 * point les tient avant sa mise à jour. La saisie de temps (Gamma) reste sur le poste (jamais envoyée).
 */
export async function posteO(m: Monde): Promise<PosteO> {
  const { b: o, dir } = await m.joindre('O', 'avant', await m.jeton(m.noor.id));
  await o.call('access.selectAccount', { accountId: m.noor.id });
  const element = await o.call('items.create', { projectId: m.beta, typeKey: 'action', title: TITRE_ELEMENT });
  mkdirSync(join(m.root, 'sources'), { recursive: true });
  const source = join(m.root, 'sources', 'joint.txt');
  writeFileSync(source, OCTETS_JOINT);
  const doc = await o.call('documents.importFile', { projectId: m.beta, typeKey: 'document', sourcePath: source, title: TITRE_DOCUMENT });
  const v1 = doc.versions[0]!;
  const reunion = await o.call('meetings.schedule', { projectId: m.beta, title: TITRE_REUNION, date: '2026-11-18' });
  const carteAlpha = await o.call('items.create', { projectId: m.alpha, typeKey: 'action', title: 'Carte d’Alpha' });
  const reunionAlpha = await o.call('meetings.schedule', { projectId: m.alpha, title: 'Réunion d’Alpha', date: '2026-11-19' });
  const action = await o.call('items.create', { projectId: m.gamma, typeKey: 'action', title: TITRE_GAMMA, fields: { charge: 5 } });
  const personne = (await o.call('people.add', { name: 'Noor' })).people.find((x) => x.name === 'Noor')!.id;
  await o.call('timesheets.set', { projectId: m.gamma, entries: [{ itemId: action.id, day: LUNDI, quantity: 2, note: NOTE_TEMPS }] });
  const envoi = await o.call('sync.syncNow');
  if (!envoi.ok || envoi.sent !== 6 || envoi.refused !== 0) throw new Error(`Montage : envoi de O inattendu (${envoi.message})`);
  const recu = await m.a.call('sync.syncNow');
  if (!recu.ok) throw new Error(`Montage : tirage de A inattendu (${recu.message})`);
  return {
    o,
    dir,
    element: { id: element.id, rev: element.rev },
    document: { id: doc.item.id, copieDeTravail: doc.workingPath!, version: v1.absolutePath, sha256: v1.sha256, size: v1.size },
    reunion: { id: reunion.meeting.id },
    carteAlpha: { id: carteAlpha.id },
    reunionAlpha: { id: reunionAlpha.meeting.id },
    action: { id: action.id, rev: action.rev },
    personne,
  };
}

/**
 * Le constat de départ : le point est **mis à jour** (redémarré avec la migration témoin), puis Camille retire à Noor
 * ses attributions sur Beta et Gamma. Le cycle suivant de O (rendu ici) tire le retrait et tente le réalignement.
 */
export async function retirerBetaEtGamma(m: Monde): Promise<void> {
  await m.redemarrerLePoint('a-jour');
  await m.a.call('access.unassign', { id: m.assignBeta.id });
  await m.a.call('access.unassign', { id: m.assignGamma.id });
  const envoi = await m.a.call('sync.syncNow');
  if (!envoi.ok || envoi.refused !== 0) throw new Error(`Montage : retrait non envoyé (${envoi.message})`);
}

/** Fenêtre ordinaire : le même retrait, **sans** mise à jour du point (aucun refus de version). */
export async function retirerBetaEtGammaSansMiseAJour(m: Monde): Promise<void> {
  await m.a.call('access.unassign', { id: m.assignBeta.id });
  await m.a.call('access.unassign', { id: m.assignGamma.id });
  const envoi = await m.a.call('sync.syncNow');
  if (!envoi.ok || envoi.refused !== 0) throw new Error(`Montage : retrait non envoyé (${envoi.message})`);
}

export const MESSAGE_REFUS =
  'réalignement refusé : Cette sauvegarde provient d’une version plus récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la restaurer. L’espace précédent a été rouvert.';

/** Appel de l'API qui rend le résultat ou le refus, sans lever (chaque mesure dit « servi » ou « refusé » et le message). */
export async function appel(b: BackendApp, method: string, params?: unknown): Promise<{ servi: true; resultat: unknown; json: string } | { servi: false; code: string; message: string }> {
  try {
    const resultat = await (b.call as (m: string, p?: unknown) => Promise<unknown>)(method, params);
    return { servi: true, resultat, json: JSON.stringify(resultat) ?? '' };
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { servi: false, code: err.code ?? '', message: err.message ?? String(e) };
  }
}

