/**
 * Un « poste » de l'essai du dossier partagé : processus séparé qui exécute les fonctions **du produit** sur ordre du
 * programme d'essai (canal de `fork`). Un partage coupé peut bloquer un appel synchrone plusieurs minutes : ce blocage reste
 * ici, et se mesure de l'extérieur. Regroupé par esbuild (`montage.ts`), jamais livré.
 */
import { tmpdir } from 'node:os';
import { closeSync, existsSync, lstatSync, openSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { probeFolder, probeFolderSync } from '../../src/backend/modules/documents/folder';
import { writeNewFile } from '../../src/backend/modules/projectfile/write';
import { copyFileAtomic, removeTreeSync, renameWithRetrySync, writeFileAtomic } from '../../src/backend/util/files';
import { sharedFolders } from '../../src/backend/shared/folders';
import { programLauncher } from '../../src/backend/shared/runner';
import { WorkspaceLock } from '../../src/backend/workspace/lock';
import { isNetworkDirectory } from '../../src/backend/workspace/network';
import { fieldsOf } from '../../src/backend/shared/inspect';
import { TEST_SERVERS } from '../../src/backend/shared/location';
import { partieServie, roots } from '../helpers/partie-servie';

const FAILURE = 'Écriture impossible (essai).';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const codeOf = (e: unknown): string => String((e as { code?: unknown }).code ?? 'SANS_CODE');
const verrous = new Map<string, WorkspaceLock>();
const ouverts = new Map<string, number>();
let app: BackendApp | null = null;
let servie: Awaited<ReturnType<typeof partieServie>> | null = null;

/** Contenu reconnaissable : une lettre répétée. Un fichier entier n'en contient qu'une. */
const contenu = (lettre: string, taille: number) => Buffer.alloc(taille, lettre);
function entier(octets: Buffer, taille: number): string | null {
  if (octets.length !== taille) return null;
  const premiere = octets[0]!;
  return octets.every((o) => o === premiere) ? String.fromCharCode(premiere) : null;
}

type Args = Record<string, any>;
const ORDRES: Record<string, (a: Args) => unknown> = {
  /** Version figée : mise en lecture seule par le produit. */
  ecrireVersion: (a) => writeFileAtomic(a.cible, contenu(a.lettre, a.taille), { readOnly: true, failure: FAILURE }),
  ecrire: (a) => writeFileAtomic(a.cible, contenu(a.lettre, a.taille), { failure: FAILURE }),
  ecrireNouveau: (a) => writeNewFile(a.cible, contenu(a.lettre, a.taille)),
  copier: (a) => copyFileAtomic(a.source, a.cible, { failure: FAILURE }),
  copierPlusieurs: async (a) => {
    for (const n of a.noms as string[]) await copyFileAtomic(`${a.source}${a.sepSource}${n}`, `${a.cible}${a.sepCible}${n}`, { failure: FAILURE });
  },
  retirer: (a) => removeTreeSync(a.chemin),
  renommer: (a) => renameWithRetrySync(a.de, a.vers),
  sonder: (a) => probeFolder(a.dossier),
  sonderSync: (a) => probeFolderSync(a.dossier),
  /** Le contrôle borné rend la main, mais l'appel au système reste en attente : que devient une lecture sur le disque du poste ? */
  sonderPuisLireLocal: async (a) => {
    await Promise.all(Array.from({ length: a.fois }, () => probeFolder(a.dossier)));
    const debut = Date.now();
    await readFile(a.local);
    return Date.now() - debut;
  },
  reseau: (a) => isNetworkDirectory(a.dossier),
  existe: (a) => existsSync(a.chemin),
  /** Présence sans confondre « absent » et « injoignable » : code d'erreur rendu tel quel. */
  presence: (a) => {
    try {
      lstatSync(a.chemin);
      return 'présent';
    } catch (e) {
      return codeOf(e);
    }
  },
  lister: (a) => readdirSync(a.dossier).sort(),
  verifier: (a) => {
    const octets = readFileSync(a.chemin);
    return { taille: octets.length, entier: entier(octets, a.taille) };
  },
  ouvrir: (a) => void ouverts.set(a.chemin, openSync(a.chemin, a.mode ?? 'r')),
  fermer: (a) => {
    closeSync(ouverts.get(a.chemin)!);
    ouverts.delete(a.chemin);
  },
  /** Regarde sans arrêt jusqu'à voir l'état attendu ; rend l'heure où il est vu (même horloge pour tous les postes de l'essai). */
  guetter: async (a) => {
    const vu = (): boolean => {
      try {
        if (a.quoi === 'present') return existsSync(a.chemin);
        if (a.quoi === 'absent') return !existsSync(a.chemin);
        if (a.quoi === 'liste') return readdirSync(a.dossier).includes(a.nom);
        if (a.quoi === 'taille') return statSync(a.chemin).size === a.taille;
        return readFileSync(a.chemin).toString('latin1', 0, 1) === a.lettre;
      } catch {
        return false;
      }
    };
    const fin = Date.now() + a.delai;
    while (Date.now() < fin) {
      if (vu()) return Date.now();
      await pause(5);
    }
    return null;
  },
  /** Relit sans arrêt un fichier que l'autre poste remplace : une lecture n'est jamais tronquée ni mélangée. */
  relire: async (a) => {
    const bilan = { lectures: 0, abimees: 0, refus: {} as Record<string, number> };
    const fin = Date.now() + a.duree;
    while (Date.now() < fin) {
      try {
        if (entier(readFileSync(a.chemin), a.taille) === null) bilan.abimees++;
        bilan.lectures++;
      } catch (e) {
        bilan.refus[codeOf(e)] = (bilan.refus[codeOf(e)] ?? 0) + 1;
      }
      await pause(1);
    }
    return bilan;
  },
  ecrireEnBoucle: async (a) => {
    const bilan = { ecrites: 0, echecs: {} as Record<string, number>, plusLongue: 0 };
    const fin = Date.now() + a.duree;
    for (let i = 0; Date.now() < fin; i++) {
      const debut = Date.now();
      try {
        writeFileAtomic(a.cible, contenu(i % 2 === 0 ? 'A' : 'B', a.taille), { failure: FAILURE });
        bilan.ecrites++;
      } catch (e) {
        const m = String((e as { details?: { message?: string } }).details?.message ?? codeOf(e)).slice(0, 60);
        bilan.echecs[m] = (bilan.echecs[m] ?? 0) + 1;
      }
      bilan.plusLongue = Math.max(bilan.plusLongue, Date.now() - debut);
      await pause(a.pause ?? 2);
    }
    return bilan;
  },
  prendreVerrou: (a) => {
    verrous.set(a.chemin, WorkspaceLock.acquire(a.chemin, 'essai', new Date().toISOString(), { user: a.poste, account: true, station: a.poste, ...(a.reprise ? { takeOver: a.reprise } : {}) }));
  },
  tientVerrou: (a) => verrous.get(a.chemin)!.stillOwned(),
  rendreVerrou: (a) => {
    verrous.get(a.chemin)!.release();
    verrous.delete(a.chemin);
  },
  /** Deux postes se disputent le même verrou ; l'arbitre est un fichier exclusif du **disque local**, hors du partage. */
  courseVerrou: async (a) => {
    const bilan = { pris: 0, refuses: 0, ensemble: 0, autres: {} as Record<string, number> };
    const fin = Date.now() + a.duree;
    while (Date.now() < fin) {
      let verrou: WorkspaceLock | null = null;
      try {
        verrou = WorkspaceLock.acquire(a.chemin, 'essai', new Date().toISOString(), { user: a.poste, station: a.poste });
      } catch (e) {
        if (codeOf(e) === 'WORKSPACE_LOCKED') bilan.refuses++;
        else bilan.autres[codeOf(e)] = (bilan.autres[codeOf(e)] ?? 0) + 1;
      }
      if (verrou) {
        bilan.pris++;
        try {
          closeSync(openSync(a.arbitre, 'wx'));
          await pause(Math.random() * 6);
          unlinkSync(a.arbitre);
        } catch {
          bilan.ensemble++;
        }
        try {
          verrou.release();
        } catch (e) {
          const code = `rendu ${codeOf(e)}`;
          bilan.autres[code] = (bilan.autres[code] ?? 0) + 1;
        }
      }
      await pause(Math.random() * 6);
    }
    return bilan;
  },
  lancerAppli: (a) => {
    app = new BackendApp({
      settingsDir: a.reglages,
      appName: 'Project OS',
      appVersion: '0.0.0-essai',
      platform: process.platform,
      desktop: false,
      defaultWorkspacesDir: a.espaces,
      defaultUserName: a.nom,
      rememberWithoutProtection: true,
      secrets: new MemorySecretStore(),
    });
  },
  appeler: (a) => app!.call(a.methode, a.params ?? {}),
  /** Ce qui fait reconnaître un dossier : numéro du disque, numéro du dossier, date de création. */
  repere: (a) => fieldsOf(statSync(a.dossier, { bigint: true })),
  /** Partie locale servie comme dans l'application (file des opérations, fichiers choisis), avec le vrai programme des dossiers partagés. */
  servir: async (a) => {
    // Répétition sans réseau (montage FUSE gelé) : le système n'y voit pas un partage, ce réglage le dit à sa place.
    if (process.env.POS_RESEAU_REPETITION) TEST_SERVERS.push(process.env.POS_RESEAU_REPETITION);
    servie = await partieServie({ chosenRoots: a.choisis });
    sharedFolders.useProgram(programLauncher(a.programme));
    return { projectId: servie.projectId, racine: roots[0] };
  },
  /** La personne choisit ce fichier dans une fenêtre, ce qui vaut accord. */
  choisir: async (a) => {
    servie!.dialogs.confirm = true;
    const r = await servie!.invoke('shell.confirmPath', { path: a.path, access: a.access });
    if (!r.ok) throw new Error(r.error.message);
    return r.data;
  },
  /** Lancement d'un programme des dossiers partagés, jusqu'à sa première réponse, sans toucher à aucun disque. */
  lancement: (a) => sharedFolders.warmUp(a.nom, tmpdir()),
  ecran: async (a) => {
    const r = await servie!.invoke(a.methode, a.params);
    if (r.ok) return r.data;
    throw Object.assign(new Error(r.error.message), { code: r.error.code, details: r.error.details });
  },
  /** Crée des éléments jusqu'à la première erreur ; rend le nombre d'éléments que l'application a dits enregistrés. */
  saisirSansArret: async (a) => {
    let dits = 0;
    const fin = Date.now() + a.duree;
    try {
      while (Date.now() < fin) {
        await app!.call('items.create', { projectId: a.projectId, typeKey: 'action', title: `Action ${dits + 1}` });
        dits++;
        if (dits % 10 === 0) await pause(0);
      }
      return { dits, erreur: null };
    } catch (e) {
      return { dits, erreur: `${codeOf(e)} : ${(e as Error).message}` };
    }
  },
  fermerAppli: () => {
    app?.dispose();
    app = null;
  },
  renommerBrut: (a) => renameSync(a.de, a.vers),
};

process.on('message', async (m: { id: number; ordre: string; args: Args }) => {
  const debut = Date.now();
  try {
    const valeur = await ORDRES[m.ordre]!(m.args);
    process.send!({ id: m.id, ok: true, valeur: valeur ?? null, ms: Date.now() - debut, fin: Date.now() });
  } catch (e) {
    const err = e as Error & { details?: Record<string, unknown> };
    process.send!({ id: m.id, ok: false, code: codeOf(e), message: err.message, cause: String(err.details?.message ?? ''), details: JSON.parse(JSON.stringify(err.details ?? null)), ms: Date.now() - debut, fin: Date.now() });
  }
});
process.send!({ id: 0, ok: true });
