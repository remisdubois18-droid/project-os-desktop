/**
 * Arrêt brutal d'un processus à une étape précise (D-542). Une étape est une écriture qui dure : validation de la base, fichier posé, renommé ou
 * retiré, demande partie vers le serveur ou réponse reçue. Chacune compte avant et après ; un contenu compte aussi à moitié écrit.
 */
import fs from 'node:fs';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';

let pas = 0;
let fin: number | null = null;

/** Le processus s'arrête à la n-ième étape à venir ; `null` : jamais, on ne fait que compter. */
export function armer(n: number | null): void {
  pas = 0;
  fin = n;
}
export const etapes = (): number => pas;
/** Dit à l'essai que cet arrêt est voulu, puis s'arrête : tout autre arrêt est un défaut. */
const [annoncer, ecrireDansFichier] = [fs.writeFileSync, fs.writeSync];
function mourir(): void {
  annoncer(process.env.POS_ESSAI_ARRET!, '');
  process.kill(process.pid, 'SIGKILL');
}
function etape(): void {
  pas += 1;
  if (pas === fin) mourir();
}
/** L'étape d'un contenu à moitié écrit : `moitie` ne l'écrit ainsi que si l'on s'arrête là. */
function aMoitie(contenu: unknown, moitie: (debut: Uint8Array) => void): void {
  pas += 1;
  if (pas !== fin) return;
  const octets = typeof contenu === 'string' ? Buffer.from(contenu) : (contenu as Uint8Array);
  moitie(octets.subarray(0, octets.length >> 1));
  mourir();
}

type Fonction = (this: unknown, ...args: never[]) => unknown;
function entourer(objet: object, noms: readonly string[]): void {
  const o = objet as Record<string, Fonction>;
  for (const nom of noms) {
    const vrai = o[nom]!;
    o[nom] = function (this: unknown, ...args: never[]) {
      etape();
      const rendu = vrai.apply(this, args);
      if (rendu instanceof Promise) return rendu.then((x: unknown) => (etape(), x));
      etape();
      return rendu;
    };
  }
}

/** Le petit serveur d'une copie écoute ailleurs que celui que l'équipe connaît : les demandes y sont conduites, comme par un nom de machine. */
export function conduire(port: number): void {
  const demander = https.request as (adresse: URL, ...reste: unknown[]) => ReturnType<typeof https.request>;
  https.request = ((adresse: URL, ...reste: unknown[]) => {
    const la = new URL(adresse);
    la.port = String(port);
    return demander(la, ...reste);
  }) as typeof https.request;
  syncBuiltinESMExports();
}

/** Un fichier ouvert puis rempli peu à peu : le petit serveur et les copies vers un partage écrivent ainsi. */
function surveillerOuverts(): void {
  const ouvrir = fs.promises.open;
  fs.promises.open = async (...args: Parameters<typeof ouvrir>) => {
    const fichier = await ouvrir(...args);
    const { fd } = fichier;
    const [ecrire, remplir] = [fichier.write.bind(fichier) as (...a: unknown[]) => Promise<unknown>, fichier.writeFile.bind(fichier)];
    fichier.write = (async (contenu: Uint8Array, debut = 0, longueur = contenu.length - debut, ...reste: unknown[]) => {
      etape();
      aMoitie(contenu.subarray(debut, debut + longueur), (x) => ecrireDansFichier(fd, x));
      const rendu = await ecrire(contenu, debut, longueur, ...reste);
      etape();
      return rendu;
    }) as typeof fichier.write;
    fichier.writeFile = async (contenu, ...reste) => {
      etape();
      aMoitie(contenu, (x) => ecrireDansFichier(fd, x));
      await remplir(contenu, ...reste);
      etape();
    };
    return fichier;
  };
}
/** Un fichier écrit d'un coup, arrêté aussi au milieu. */
function surveillerEcritures(): void {
  const [dUnCoup, promis] = [fs.writeFileSync, fs.promises.writeFile];
  fs.writeFileSync = (ou, contenu, options) => {
    etape();
    aMoitie(contenu, (x) => dUnCoup(ou, x, options));
    dUnCoup(ou, contenu, options);
    etape();
  };
  fs.promises.writeFile = async (ou, contenu, options) => {
    etape();
    aMoitie(contenu, (x) => dUnCoup(ou as string, x, options as fs.WriteFileOptions));
    await promis(ou, contenu, options);
    etape();
  };
}

/** À appeler une fois, avant tout travail. */
export function surveillerDisque(): void {
  surveillerOuverts();
  surveillerEcritures();
  entourer(fs, ['renameSync', 'linkSync', 'unlinkSync', 'mkdirSync']);
  entourer(fs.promises, ['rename', 'link', 'unlink', 'mkdir', 'rm']);
  const demander = https.request;
  https.request = ((...args: Parameters<typeof demander>) => {
    etape();
    return demander(...args).once('response', etape);
  }) as typeof demander;
  syncBuiltinESMExports();
}

/** Validations de la base : `db` est la connexion du pilote. */
export function surveillerBase(db: { exec(sql: string): unknown }): void {
  const vrai = db.exec.bind(db);
  db.exec = (sql) => {
    if (sql !== 'COMMIT') return vrai(sql);
    etape();
    const rendu = vrai(sql);
    etape();
    return rendu;
  };
}
