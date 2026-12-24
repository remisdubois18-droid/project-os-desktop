/** Programme du petit serveur d'équipe (D-541). Mode d'emploi : `docs/guide/SERVEUR-EQUIPE.md`. */
import { cp, mkdir, open, readFile, rm } from 'node:fs/promises';
import { hostname } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { parseServerAddress, serverAddressText, TEAM_SERVER_PORT } from '../core/contracts/team-server';
import { Access, SERVER_DIR } from './access';
import { serverCertificate } from './certificate';
import { Refusal } from './refusal';
import { TeamServer } from './server';
import { TeamStore } from './store';

const HELP = `Petit serveur d'équipe de Project OS

  demarrer              démarre le serveur et reste ouvert
  lien                  redonne l'adresse à saisir dans Project OS
  nouveau-code          fait un code pour reprendre la main, et redonne l'adresse
  sauvegarder DOSSIER   copie tout, clé du serveur comprise
  exporter DOSSIER      copie l'équipe seule, prête à servir de dossier partagé

Réglages (ou variable d'environnement) :
  --donnees DOSSIER     dossier des données (EQUIPE_DONNEES)
  --adresse NOM[:PORT]  nom par lequel les ordinateurs joignent ce serveur (EQUIPE_ADRESSE)
  --port ${TEAM_SERVER_PORT}           port d'écoute (EQUIPE_PORT)
  --ecoute ADRESSE      adresse réseau d'écoute, toutes par défaut (EQUIPE_ECOUTE)
  --sans-tls            un relais ou un hébergeur chiffre devant ce serveur (EQUIPE_SANS_TLS=1)
`;

/** Erreur à lire telle quelle, sans trace. */
class Plain extends Error {}

const LOCK = 'en-cours';
const isRunning = (pid: number): boolean => {
  if (!Number.isSafeInteger(pid) || pid <= 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};
/** Deux serveurs sur les mêmes données se contrediraient. Dans un conteneur, le numéro d'un serveur arrêté est souvent le nôtre : il ne compte pas. */
async function lock(dir: string): Promise<() => Promise<void>> {
  const file = join(dir, LOCK);
  for (let again = false; ; again = true) {
    try {
      const handle = await open(file, 'wx', 0o600);
      await handle.writeFile(String(process.pid));
      await handle.close();
      return () => rm(file, { force: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      if (again || isRunning(Number(await readFile(file, 'utf8').catch(() => '')))) throw new Plain(`Un serveur tourne déjà sur ces données. Si ce n’est pas le cas, effacez le fichier ${file}.`);
      await rm(file, { force: true });
    }
  }
}

interface Setup {
  data: string;
  port: number;
  host: string | undefined;
  plain: boolean;
  /** Adresse publique, sans l'empreinte. */
  origin: string;
}
function setupOf(values: Record<string, string | boolean | undefined>): Setup {
  const env = process.env;
  const data = (values.donnees as string | undefined) ?? env.EQUIPE_DONNEES;
  if (!data) throw new Plain('Dites où garder les données : --donnees DOSSIER.');
  const port = Number(values.port ?? env.EQUIPE_PORT ?? TEAM_SERVER_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Plain('Le port est un nombre de 1 à 65535.');
  const plain = values['sans-tls'] === true || env.EQUIPE_SANS_TLS === '1';
  const name = (values.adresse as string | undefined) ?? env.EQUIPE_ADRESSE;
  if (plain && !name) throw new Plain('Avec --sans-tls, donnez l’adresse publique : --adresse equipe.exemple.fr.');
  const bare = (name ?? hostname()).replace(/^https:\/\//, '').replace(/\/$/, '');
  const text = `https://${bare}`;
  const parsed = parseServerAddress(text);
  if (parsed === null) throw new Plain(`Cette adresse n’est pas valable : ${bare}.`);
  // Le port 443 disparaît d'une adresse : il faut regarder ce qui a été écrit.
  const origin = plain || /:\d+$/.test(bare) || port === 443 ? parsed.origin : `${parsed.origin}:${port}`;
  return { data: resolve(data), port, host: (values.ecoute as string | undefined) ?? env.EQUIPE_ECOUTE, plain, origin };
}

async function address({ data, origin, plain }: Setup, code: string | null): Promise<string> {
  return serverAddressText({ origin, pin: plain ? null : (await serverCertificate(join(data, SERVER_DIR))).pin, code });
}

async function start(setup: Setup): Promise<void> {
  await mkdir(join(setup.data, SERVER_DIR), { recursive: true, mode: 0o700 });
  const unlock = await lock(join(setup.data, SERVER_DIR));
  try {
    const store = await TeamStore.open(setup.data);
    const access = await Access.open(setup.data, store.teamId);
    const tls = setup.plain ? null : await serverCertificate(join(setup.data, SERVER_DIR));
    const server = new TeamServer({ store, access, tls, origin: setup.origin });
    if (store.isEmpty && (await access.code()) === null) await access.drawCode();
    await server.listen(setup.port, setup.host);
    console.log(`Le serveur d’équipe écoute sur le port ${setup.port}. Données : ${setup.data}`);
    // Le code ouvre le serveur : il se lit dans le dossier des données ou par la commande « lien », pas dans un journal.
    console.log(store.isEmpty ? 'Aucune équipe pour le moment. La commande « lien » donne l’adresse à saisir dans Project OS.' : 'L’équipe est en place.');
    await new Promise<void>((done) => {
      for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => done());
    });
    await server.close();
  } finally {
    await unlock();
  }
}

/** Une copie dans les données elles-mêmes se recopierait sans fin. */
function targetOf(data: string, folder: string | undefined): string {
  if (!folder) throw new Plain('Dites dans quel dossier copier.');
  const target = resolve(folder);
  if (`${target}${sep}`.startsWith(`${data}${sep}`)) throw new Plain('Choisissez un dossier en dehors des données du serveur.');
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
  const setup = (): Setup => setupOf(args.values);
  switch (command) {
    case 'demarrer':
      return start(setup());
    case 'lien':
    case 'nouveau-code': {
      const at = setup();
      const access = await Access.open(at.data, null);
      return void console.log(await address(at, command === 'lien' ? await access.code() : await access.drawCode()));
    }
    case 'sauvegarder':
    case 'exporter': {
      const at = setup();
      const target = targetOf(at.data, folder);
      const files = await copy(at.data, target);
      if (command === 'sauvegarder') await cp(join(at.data, SERVER_DIR), join(target, SERVER_DIR), { recursive: true, filter: (from) => !from.endsWith(`${sep}${LOCK}`) });
      return void console.log(`Copie faite dans ${target} : ${files} fichier(s) nouveau(x).`);
    }
    default:
      throw new Plain(`Commande inconnue : ${command}.\n\n${HELP}`);
  }
}

run(process.argv.slice(2)).catch((e: unknown) => {
  console.error(e instanceof Plain ? e.message : (e as Error).message);
  process.exitCode = 1;
});
