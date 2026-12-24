/**
 * Arrêt brutal d'un processus à une étape précise (D-542). Une étape est une écriture qui dure : validation de la base, fichier posé, renommé ou
 * retiré, demande partie vers le serveur ou réponse reçue. Chacune compte deux fois, avant et après.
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
function etape(): void {
  pas += 1;
  if (pas === fin) process.kill(process.pid, 'SIGKILL');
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

/** À appeler une fois, avant tout travail. */
export function surveillerDisque(): void {
  entourer(fs, ['writeFileSync', 'renameSync', 'linkSync', 'unlinkSync', 'mkdirSync']);
  entourer(fs.promises, ['writeFile', 'rename', 'link', 'unlink', 'mkdir', 'rm']);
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
