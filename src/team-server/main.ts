/** Programme du petit serveur d'équipe (D-541). Mode d'emploi : `docs/guide/SERVEUR-EQUIPE.md`. */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { connect, createServer, type Server } from 'node:net';
import { hostname, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { parseServerAddress, serverAddressText, TEAM_SERVER_PORT } from '../core/contracts/team-server';
import { Access, CODE_FILE, SERVER_DIR } from './access';
import { knownCertificate, serverCertificate } from './certificate';
import { placeBytes, TEMPORARY } from './disk';
import { Refusal } from './refusal';
import { TeamServer } from './server';
import { TeamStore } from './store';
import { targetRefusal } from './target';

const HELP = `Petit serveur d'équipe de Project OS

  demarrer              démarre le serveur et reste ouvert
  lien                  redonne l'adresse à saisir dans Project OS
  nouveau-code          fait un code pour reprendre la main, et redonne l'adresse
  sauvegarder DOSSIER   copie tout, clé du serveur comprise
  exporter DOSSIER      copie l'équipe seule, prête à servir de dossier partagé
  verifier              dit si le serveur répond, sur cette machine

Réglages (ou variable d'environnement) :
  --donnees DOSSIER     dossier des données (EQUIPE_DONNEES)
  --adresse NOM[:PORT]  nom par lequel les ordinateurs joignent ce serveur (EQUIPE_ADRESSE)
  --port ${TEAM_SERVER_PORT}           port d'écoute (EQUIPE_PORT)
  --ecoute ADRESSE      adresse réseau d'écoute, toutes par défaut (EQUIPE_ECOUTE)
  --sans-tls            un relais ou un hébergeur chiffre devant ce serveur (EQUIPE_SANS_TLS=1)
`;

/** Erreur à lire telle quelle, sans trace. */
class Plain extends Error {}

/** Réponse du verrou quand le serveur écoute : la commande « verifier » la demande, sans passer par le réseau. */
const READY = 'pret';
async function lockPath(data: string): Promise<string> {
  const name = `project-os-equipe-${createHash('sha256').update(await realpath(data)).digest('hex').slice(0, 24)}`;
  return process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : join(tmpdir(), `${name}.sock`);
}
/** Ce que dit le programme qui tient le verrou ; lève si personne ne le tient. */
const asked = (path: string): Promise<string> => new Promise((done, fail) => {
  let text = '';
  const socket = connect(path).setEncoding('utf8').setTimeout(5_000, () => socket.destroy(new Error('silence')));
  socket.on('data', (part: string) => (text += part)).once('error', fail).once('end', () => (socket.destroy(), done(text)));
});

/** Dans le doute (réponse lente, accès refusé), il tourne : seule l'absence de réponse dit qu'il est arrêté. Un autre conteneur ne se voit pas d'ici. */
const isRunning = async (data: string): Promise<boolean> => asked(await lockPath(data)).then(() => true, (e: NodeJS.ErrnoException) => e.code !== 'ENOENT' && e.code !== 'ECONNREFUSED');

/**
 * Deux serveurs sur les mêmes données se contrediraient. Le système tient ce verrou et le rend de lui-même, même après une coupure : aucun fichier à
 * effacer à la main.
 */
async function lock(data: string, isReady: () => boolean): Promise<Server> {
  const path = await lockPath(data);
  const listen = (): Promise<Server> => new Promise((done, fail) => {
    const server = createServer((socket) => void socket.on('error', () => undefined).end(isReady() ? READY : '')).once('error', fail);
    server.listen(path, () => done(server));
  });
  const isHeld = (): Promise<boolean> => asked(path).then(() => true, () => false);
  try {
    return await listen();
  } catch (e) {
    if (!['EADDRINUSE', 'EACCES'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    if (process.platform === 'win32' || (await isHeld())) throw new Plain('Un serveur tourne déjà sur ces données.');
    await rm(path, { force: true });
    return listen();
  }
}

/** Réglages du dernier démarrage : les autres commandes n'ont pas à les redonner. */
const SETUP_FILE = 'reglages.json';
const keptSchema = z.object({ port: z.int(), plain: z.boolean(), address: z.string().nullable(), host: z.string().nullable() }).partial();
async function keptSetup(data: string): Promise<z.infer<typeof keptSchema>> {
  try {
    return keptSchema.parse(JSON.parse(await readFile(join(data, SERVER_DIR, SETUP_FILE), 'utf8')));
  } catch {
    return {};
  }
}

interface Setup {
  data: string;
  port: number;
  host: string | undefined;
  plain: boolean;
  /** Nom donné par la personne ; `null` : celui de la machine. */
  address: string | null;
  /** Adresse publique, sans l'empreinte. */
  origin: string;
}
/** Vide ou absent : pas de réponse. Un mot inconnu est refusé : un réglage de chiffrement ne s'ignore pas en silence. */
function yes(text = ''): boolean | undefined {
  const word = text.trim().toLowerCase();
  if (word === '') return undefined;
  if (['1', 'true', 'oui', 'yes'].includes(word)) return true;
  if (['0', 'false', 'non', 'no'].includes(word)) return false;
  throw new Plain(`EQUIPE_SANS_TLS vaut 1 ou 0, pas « ${text} ».`);
}
async function setupOf(values: Record<string, string | boolean | undefined>): Promise<Setup> {
  const env = process.env;
  const data = (values.donnees as string | undefined) ?? env.EQUIPE_DONNEES;
  if (!data) throw new Plain('Dites où garder les données : --donnees DOSSIER.');
  const kept = await keptSetup(resolve(data));
  const port = Number(values.port ?? env.EQUIPE_PORT ?? kept.port ?? TEAM_SERVER_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Plain('Le port est un nombre de 1 à 65535.');
  const plain = values['sans-tls'] === true || (yes(env.EQUIPE_SANS_TLS) ?? kept.plain === true);
  const name = (values.adresse as string | undefined) ?? env.EQUIPE_ADRESSE ?? kept.address ?? null;
  if (plain && !name) throw new Plain('Avec --sans-tls, donnez l’adresse publique : --adresse equipe.exemple.fr.');
  const bare = (name ?? hostname()).replace(/^https:\/\//, '').replace(/\/$/, '');
  const text = `https://${bare}`;
  const parsed = parseServerAddress(text);
  if (parsed === null) throw new Plain(`Cette adresse n’est pas valable : ${bare}.`);
  // Le port 443 disparaît d'une adresse : il faut regarder ce qui a été écrit.
  const origin = plain || /:\d+$/.test(bare) || port === 443 ? parsed.origin : `${parsed.origin}:${port}`;
  return { data: resolve(data), port, host: (values.ecoute as string | undefined) ?? env.EQUIPE_ECOUTE ?? kept.host ?? undefined, plain, address: name, origin };
}

async function address({ data, origin, plain }: Setup, code: string | null): Promise<string> {
  const tls = plain ? null : await knownCertificate(join(data, SERVER_DIR));
  if (!plain && tls === null) throw new Plain('Démarrez d’abord le serveur : il fait son certificat à ce moment-là.');
  return serverAddressText({ origin, pin: tls?.pin ?? null, code });
}

async function start(setup: Setup): Promise<void> {
  await mkdir(join(setup.data, SERVER_DIR), { recursive: true, mode: 0o700 });
  let isReady = false;
  const held = await lock(setup.data, () => isReady);
  try {
    const store = await TeamStore.open(setup.data);
    const access = await Access.open(setup.data, store.teamId);
    const tls = setup.plain ? null : await serverCertificate(join(setup.data, SERVER_DIR));
    const server = new TeamServer({ store, access, tls, origin: setup.origin });
    // Dossier « serveur » perdu : l'équipe est là, et plus personne n'est reconnu.
    const isOrphan = !store.isEmpty && access.isEmpty;
    if ((store.isEmpty || isOrphan) && (await access.code()) === null) await access.drawCode(store.isEmpty);
    await server.listen(setup.port, setup.host);
    const { port, plain, host = null, address } = setup;
    try {
      await placeBytes(join(setup.data, SERVER_DIR), SETUP_FILE, [`${JSON.stringify({ port, plain, address, host })}\n`]);
    } catch (e) {
      // Sinon le programme garderait le port sans être prêt, et le suivant ne pourrait pas démarrer.
      await server.close();
      throw e;
    }
    // Prêt une fois ces réglages écrits : les commandes « verifier » et « lien » les lisent.
    isReady = true;
    console.log(`Le serveur d’équipe écoute sur le port ${setup.port}. Données : ${setup.data}`);
    // Le code ouvre le serveur : il se lit dans le dossier des données ou par la commande « lien », pas dans un journal.
    if (store.isEmpty) console.log('Aucune équipe pour le moment. La commande « lien » donne l’adresse à saisir dans Project OS.');
    else if (isOrphan) console.log('L’équipe est là, mais ce serveur ne reconnaît plus personne. Donnez l’adresse de la commande « lien » à un administrateur de l’équipe, qui passe le premier.');
    else console.log('L’équipe est en place.');
    if (plain) console.log(`Rien n’est chiffré sur ce port : un relais doit chiffrer devant, à l’adresse ${setup.origin}. Sinon, redémarrez avec EQUIPE_SANS_TLS=0.`);
    if (address === null) console.log(`Adresse prise du nom de cette machine : ${setup.origin}. Si les autres ordinateurs ne la connaissent pas sous ce nom, donnez --adresse.`);
    await new Promise<void>((done) => {
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => done());
    });
    await server.close();
  } finally {
    held.close();
  }
}

function targetOf(data: string, folder: string | undefined): string {
  if (!folder) throw new Plain('Dites dans quel dossier copier.');
  const target = resolve(folder);
  const refusal = targetRefusal(data, target);
  if (refusal !== null) throw new Plain(refusal);
  return target;
}

/** Le serveur peut tourner pendant la copie : s'il range un fichier au même moment, elle reprend, sans recopier ce qui l'est déjà. */
async function copy(data: string, target: string): Promise<number> {
  for (let left = 5; ; left -= 1) {
    try {
      const store = await TeamStore.open(data, { readOnly: true });
      if (store.teamId === null) throw new Plain('Aucune équipe sur ce serveur : rien à copier.');
      return (await store.copyTo(target)).files;
    } catch (e) {
      if (e instanceof Refusal && e.reason === 'otherTeam') throw new Plain('Ce dossier contient déjà une autre équipe. Choisissez-en un autre.');
      if (!(e instanceof Refusal) || e.reason !== 'busy' || left === 0) throw e;
    }
  }
}

/** Clé, certificat, admis et réglages, sans le code : remis avec une vieille copie, il servirait une seconde fois. Copiés un à un : le compte de service ne peut pas toujours lire les dossiers du dessus, que `cp` interroge. */
async function copyOwn(from: string, to: string): Promise<void> {
  await mkdir(to, { recursive: true, mode: 0o700 });
  for (const name of await readdir(from)) if (!name.startsWith(TEMPORARY) && name !== CODE_FILE) await placeBytes(to, name, [await readFile(join(from, name))]);
  await rm(join(to, CODE_FILE), { force: true });
}

async function run(argv: string[]): Promise<void> {
  const text = { type: 'string' } as const;
  let args;
  try {
    args = parseArgs({ args: argv, allowPositionals: true, options: { donnees: text, adresse: text, port: text, ecoute: text, 'sans-tls': { type: 'boolean' }, aide: { type: 'boolean' } } });
  } catch (e) {
    throw new Plain(`${(e as Error).message}\n\n${HELP}`);
  }
  const [command, folder] = args.positionals;
  if (args.values.aide || command === undefined) return void console.log(HELP);
  const setup = (): Promise<Setup> => setupOf(args.values);
  switch (command) {
    case 'demarrer':
      return start(await setup());
    case 'lien':
    case 'nouveau-code': {
      const at = await setup();
      // Écrits en dernier au premier démarrage : sans eux, l'adresse serait fausse.
      if ((await keptSetup(at.data)).port === undefined) throw new Plain(`Aucun serveur n’a encore démarré avec les données de ${at.data}. Vérifiez le dossier, ou attendez quelques secondes.`);
      const access = await Access.open(at.data, null);
      return void console.log(await address(at, command === 'lien' ? await access.code() : await access.drawCode()));
    }
    case 'sauvegarder':
    case 'exporter': {
      const at = await setup();
      const target = targetOf(at.data, folder);
      // Ce qui serait envoyé au serveur après la copie manquerait pour toujours au dossier, et arrêterait ceux qui l'auraient déjà lu.
      if (command === 'exporter' && (await isRunning(at.data))) throw new Plain('Arrêtez d’abord le serveur : ce qu’il recevrait après la copie manquerait au dossier partagé.');
      const files = await copy(at.data, target);
      if (command === 'sauvegarder') await copyOwn(join(at.data, SERVER_DIR), join(target, SERVER_DIR));
      return void console.log(`Copie faite dans ${target} : ${files} fichier(s) nouveau(x).`);
    }
    case 'verifier': {
      const { data } = await setup();
      if ((await asked(await lockPath(data)).catch(() => null)) !== READY) throw new Plain('Le serveur ne répond pas sur cette machine.');
      return void console.log('Le serveur répond.');
    }
    default:
      throw new Plain(`Commande inconnue : ${command}.\n\n${HELP}`);
  }
}

/** Les pannes courantes du système, dites en français. */
function said(e: NodeJS.ErrnoException & { dest?: string; port?: number; address?: string; hostname?: string }): string {
  const { code, port } = e;
  // Un fichier remplacé porte d'abord un nom provisoire, qui n'aide personne : on nomme sa place.
  const at = e.dest ?? e.path ?? '';
  switch (code) {
    case 'EACCES':
    case 'EPERM':
      return e.syscall === 'listen' && port !== undefined
        ? `Ce compte ne peut pas écouter sur le port ${port}. Choisissez un port au-dessus de 1024.`
        : `Ce compte (${process.getuid?.() ?? 'le compte courant'}) ne peut pas lire ou écrire ici : ${at}. Ouvrez-lui ce dossier, ou changez de compte.`;
    case 'EROFS':
      return `Ce disque est en lecture seule : ${at || e.address}. Pour un conteneur lancé avec --read-only, ajoutez --tmpfs /tmp.`;
    case 'ENOSPC':
    case 'EDQUOT':
      return 'Le disque est plein. Faites de la place, puis recommencez.';
    case 'EADDRINUSE':
      return `Un autre programme se sert déjà du port ${port}. Arrêtez-le, ou choisissez un autre port avec --port.`;
    case 'EADDRNOTAVAIL':
    case 'ENOTFOUND':
      return `Cette machine n’a pas l’adresse d’écoute ${e.address ?? e.hostname ?? ''}. Redonnez --ecoute, ou --ecoute 0.0.0.0 pour toutes.`;
    case 'ENOTDIR':
      return `Ce n’est pas un dossier : ${at}.`;
    case 'ENOENT':
      return `Ce dossier n’existe pas : ${at}.`;
    default:
      return e.message;
  }
}

run(process.argv.slice(2)).catch((e: unknown) => {
  console.error(e instanceof Plain ? e.message : said(e as Error));
  process.exitCode = 1;
});
