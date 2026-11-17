/**
 * Aide d'essai **Windows réel** : un disque virtuel monté sans lettre de lecteur dans un dossier (D233-DISQUE-SANS-LETTRE, session 1c,
 * avenant D-234 ; demande P-9 n° 4 de D234-CHANGEMENT-DOSSIER). C'est le bloc du disque virtuel de
 * `tests/unit/d233-disque-sans-lettre-windows.test.ts` (session 1b-α), déplacé ici sans changement d'étapes ni de raisons de saut,
 * pour être appelé par plusieurs essais : jamais une seconde copie (CH-12).
 *
 * Étapes : disque virtuel de 64 Mo créé et attaché sans lettre (`diskpart`), identifiant de son volume (PowerShell), point de
 * montage dans `dossier` (`mountvol`), puis la fonction de l'essai ; sur demande (`donnerLettre`), le même disque reçoit une lettre
 * libre et reste monté au même point. Le point de montage est toujours retiré et le disque toujours détaché (`finally`), même après
 * un échec ou un saut. Sans le nécessaire (droits d'administrateur, `diskpart`, création, identifiant du volume, point de montage,
 * lettre libre), l'essai est **sauté** avec la raison écrite (`ctx.skip`) : le saut ne fait pas échouer la recette.
 *
 * Troisième recette Windows (D-238) : un seul disque à la fois (verrou entre fichiers d'essai), un nom de volume propre à chaque
 * appel, et un relevé écrit au journal avant l'essai (chemin réel du point de montage et de son parent, ou « illisible »).
 *
 * Cette aide modifie la machine de la recette (disque virtuel, point de montage, lettre). Les gestes du produit restent dans la
 * fonction passée ; aucune variable d'environnement n'est lue côté produit. Limite : sous Linux, elle n'est prouvée que par la
 * vérification des types et par le saut de l'essai ; elle ne tourne qu'à la troisième recette Windows.
 *
 * Avenant D-240 (étape 3, d'après la quatrième recette Windows) :
 * - la raison de chaque saut est écrite au journal (`[d233-disque-virtuel] essai sauté : …`) avant `ctx.skip` : la quatrième
 *   recette a sauté un essai sans que le journal dise pourquoi ;
 * - variante **sans point de montage** (`avecDisqueVirtuelParJonction`) : le disque est attaché sans lettre, puis une jonction
 *   `mklink /J <dossier> \\?\Volume{…}\` est posée (le dossier, absent, est créé par la jonction) ; elle est retirée par `rmdir`
 *   (la jonction elle-même, jamais le contenu du disque). Même verrou, même relevé au journal. Fait établi à la quatrième recette :
 *   un point de montage (`mountvol`) a un chemin réel lisible ; l'hypothèse « chemin réel illisible » reste à éprouver pour cette
 *   jonction (cinquième recette) ;
 * - le relevé (`cheminReel`, `releve`) est rendu à l'essai, qui peut échouer avec le fait observé.
 */
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import type { TestContext } from 'vitest';
import { removeTreeSync } from '../../src/backend/util/files';

const sh = (command: string, args: string[]): SpawnSyncReturns<string> => spawnSync(command, args, { encoding: 'utf8' });

/** Le disque virtuel monté sans lettre dans le dossier de l'essai. */
export interface DisqueVirtuel {
  /** Identifiant du volume (`\\?\Volume{…}\`). */
  readonly volume: string;
  /** Chemin réel du dossier, tel que Node le relève une fois le disque en place ; `null` s'il ne se relève pas. */
  readonly cheminReel: string | null;
  /** Le relevé écrit au journal (dossier, son chemin réel, celui de son parent) : le fait observé, pour le message d'un échec. */
  readonly releve: string;
  /**
   * Donne une lettre libre à ce même disque, qui reste monté au même point (« disque avec lettre encore monté dans le dossier »).
   * Rend la lettre ; le relevé refait est écrit au journal. Sans lettre libre, l'essai est sauté.
   */
  donnerLettre(): Promise<string>;
}

/** Comment le disque est posé dans le dossier : point de montage (`mountvol`) ou jonction vers le chemin du volume (`mklink /J`). */
type Pose = 'mountvol' | 'jonction';

/** Saut d'un essai : la raison est écrite au journal de la recette avant `ctx.skip` (qui lève : rien n'est joué après). */
export function sauter(ctx: Pick<TestContext, 'skip'>, raison: string): never {
  console.log(`[d233-disque-virtuel] essai sauté : ${raison}`);
  ctx.skip(raison);
  throw new Error(`essai sauté : ${raison}`); // jamais atteint : `ctx.skip` lève
}

/**
 * Monte un disque virtuel sans lettre sur `dossier` (un dossier vide, déjà créé), appelle `essai`, puis démonte et détache toujours.
 * `ctx` : le contexte de l'essai (`it('…', async (ctx) => …)`), pour sauter avec la raison.
 */
/**
 * Un seul disque virtuel à la fois sur le poste, même entre fichiers d'essai joués en parallèle (troisième recette Windows, D-238 :
 * deux essais ont pu créer leur disque en même temps, sous le même nom de volume ; l'un a été sauté). Verrou : un dossier créé de
 * façon exclusive dans le dossier temporaire **commun** du système. `tests/setup-tmpdir.ts` donne à chaque fichier d'essai son propre
 * dossier temporaire (`pos-vitest-<n>-…`, sous celui du système) : le verrou est posé dans son parent, sinon chaque fichier aurait
 * le sien (relecture de D-238). Attente bornée à `MAX_ATTENTE_MS`, sous le délai des essais qui l'appellent (240 s, relecture de D-240) : au-delà, l'essai
 * est sauté avec sa raison.
 */
const tmpCommun = (): string => {
  const t = tmpdir();
  return basename(t).startsWith('pos-vitest-') ? dirname(t) : t;
};
const VERROU = join(tmpCommun(), 'pos-d233-vhd.verrou');
const MAX_ATTENTE_MS = 90_000;
/** Création d'un disque : tentatives au plus, et pause entre deux tentatives et après un détachement (cinquième recette, D-242). */
const MAX_ESSAIS_CREATION = 3;
const PAUSE_DISQUE_MS = 5_000;
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function prendreVerrou(ctx: Pick<TestContext, 'skip'>): Promise<void> {
  const debut = Date.now();
  for (;;) {
    try {
      mkdirSync(VERROU);
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      if (Date.now() - debut > MAX_ATTENTE_MS) sauter(ctx, `un autre disque virtuel d’essai est encore attaché après ${MAX_ATTENTE_MS / 1000} s`);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

/** Relevé écrit au journal avant l'essai : ce que Node voit du dossier et de son parent (hypothèse libuv, D-238 ; avenant D-240). */
function releve(dossier: string, pose: Pose): { cheminReel: string | null; texte: string } {
  let cheminReel: string | null = null;
  const real = (p: string, garder: boolean): string => {
    try {
      const r = realpathSync.native(p);
      if (garder) cheminReel = r;
      return r;
    } catch (e) {
      return `illisible (${(e as NodeJS.ErrnoException).code ?? 'erreur'})`;
    }
  };
  const nom = pose === 'jonction' ? 'jonction vers le volume' : 'point de montage';
  const texte = `${nom} « ${dossier} » → chemin réel « ${real(dossier, true)} » ; parent → « ${real(dirname(dossier), false)} »`;
  return { cheminReel, texte };
}

/**
 * Point de montage (`mountvol`) : `dossier` est un dossier vide, déjà créé. Fait établi à la quatrième recette Windows : son chemin
 * réel se relève (le point de montage tel qu'il a été donné, suivi d'une barre) ; le produit le tient pour à sa place (avenant D-240).
 */
export async function avecDisqueVirtuel(ctx: Pick<TestContext, 'skip'>, dossier: string, essai: (disque: DisqueVirtuel) => Promise<void>): Promise<void> {
  await avecDisqueVirtuelPose(ctx, dossier, 'mountvol', essai);
}

/**
 * Variante sans point de montage (avenant D-240) : le disque est attaché sans lettre, puis `dossier` (**absent** : la jonction le
 * crée ; son parent existe) devient une jonction vers le chemin du volume (`\\?\Volume{…}\`). La jonction est toujours retirée par
 * `rmdir` (elle seule, jamais le contenu du disque), puis le disque détaché. Même verrou, même relevé au journal.
 */
export async function avecDisqueVirtuelParJonction(ctx: Pick<TestContext, 'skip'>, dossier: string, essai: (disque: DisqueVirtuel) => Promise<void>): Promise<void> {
  await avecDisqueVirtuelPose(ctx, dossier, 'jonction', essai);
}

async function avecDisqueVirtuelPose(ctx: Pick<TestContext, 'skip'>, dossier: string, pose: Pose, essai: (disque: DisqueVirtuel) => Promise<void>): Promise<void> {
  if (sh('fltmc', []).status !== 0) sauter(ctx, 'droits d’administrateur absents (fltmc) : disque virtuel impossible');
  if (sh('where', ['diskpart']).status !== 0) sauter(ctx, 'diskpart absent');
  await prendreVerrou(ctx);
  try {
    await avecDisqueVirtuelVerrouille(ctx, dossier, pose, essai);
  } finally {
    try {
      rmdirSync(VERROU);
    } catch {
      /* jamais masquer l'erreur de l'essai ; un verrou resté en place fait sauter les suivants, avec leur raison */
    }
  }
}

async function avecDisqueVirtuelVerrouille(ctx: Pick<TestContext, 'skip'>, dossier: string, pose: Pose, essai: (disque: DisqueVirtuel) => Promise<void>): Promise<void> {
  const work = mkdtempSync(join(tmpdir(), 'pos-d233-vhd-'));
  // Nom de volume propre à cet appel (32 caractères au plus en NTFS) : jamais le volume d'un autre essai.
  const label = `D233${process.pid.toString(36)}${Date.now().toString(36)}`.slice(0, 32).toUpperCase();
  let vhd = join(work, 'disque-1.vhd');
  const script = (name: string, lines: string[]) => {
    const file = join(work, `${name}.txt`);
    writeFileSync(file, `${lines.join('\r\n')}\r\n`);
    return sh('diskpart', ['/s', file]);
  };
  let attached = false;
  let mounted = false;
  try {
    // Création en `MAX_ESSAIS_CREATION` tentatives au plus, chacune sur un fichier neuf (cinquième recette, D-242 : juste après le
    // détachement d'un disque, `diskpart` a refusé trois créations, « The device is not ready »). Une tentative refusée est écrite
    // au journal et son disque détaché avant la suivante ; après la dernière, l'essai est sauté avec la raison.
    for (let tentative = 1; ; tentative += 1) {
      vhd = join(work, `disque-${tentative}.vhd`);
      // `automount enable` d'abord (sixième recette, D-244) : `automount disable` vaut pour tout le poste ; seul le premier disque
      // d'une recette créait sa partition avec le montage automatique encore actif, les suivants avaient un volume non monté et le
      // formatage échouait (« The device is not ready »). Chaque création suit maintenant l'ordre qui a réussi pour le premier.
      const created = script(`creer-${tentative}`, ['automount enable', `create vdisk file="${vhd}" maximum=64 type=expandable`, `select vdisk file="${vhd}"`, 'attach vdisk', 'create partition primary', 'automount disable', `format fs=ntfs quick label=${label}`]);
      attached = /attach/i.test(created.stdout ?? '') || created.status === 0;
      if (created.status === 0) break;
      const raison = `création du disque virtuel impossible, tentative ${tentative} sur ${MAX_ESSAIS_CREATION} (diskpart : ${(created.stdout ?? '').trim().slice(-400)})`;
      if (attached) script(`detacher-${tentative}`, [`select vdisk file="${vhd}"`, 'detach vdisk']);
      attached = false;
      if (tentative >= MAX_ESSAIS_CREATION) sauter(ctx, raison);
      console.log(`[d233-disque-virtuel] ${raison} ; nouvelle tentative dans ${PAUSE_DISQUE_MS / 1000} s`);
      await pause(PAUSE_DISQUE_MS);
    }
    const volume = sh('powershell', ['-NoProfile', '-Command', `(Get-Volume -FileSystemLabel ${label} | Select-Object -First 1).UniqueId`]).stdout?.trim() ?? '';
    if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(volume)) sauter(ctx, `identifiant du volume introuvable (PowerShell : « ${volume.slice(0, 80)} »)`);
    if (pose === 'jonction') {
      // Sans point de montage ni lettre : une jonction vers le chemin du volume ; `mklink /J` crée le dossier.
      const mk = sh('cmd', ['/d', '/c', 'mklink', '/J', dossier, volume]);
      if (mk.status !== 0) sauter(ctx, `jonction vers le volume impossible (mklink : ${`${mk.stdout}${mk.stderr}`.trim().slice(0, 120)})`);
    } else {
      const mount = sh('mountvol', [dossier, volume]);
      if (mount.status !== 0) sauter(ctx, `point de montage impossible (mountvol : ${`${mount.stdout}${mount.stderr}`.trim().slice(0, 120)})`);
    }
    mounted = true;
    const vu = releve(dossier, pose);
    console.log(`[d233-disque-virtuel] ${vu.texte}`);
    await essai({
      volume,
      cheminReel: vu.cheminReel,
      releve: vu.texte,
      donnerLettre: async () => {
        const free = 'RSTUVWXYZ'.split('').find((l) => sh('cmd', ['/d', '/c', `if exist ${l}:\\ (exit 1)`]).status === 0);
        if (!free) sauter(ctx, 'aucune lettre libre pour le disque virtuel');
        const lettre = script('lettre', [`select vdisk file="${vhd}"`, 'select partition 1', `assign letter=${free}`]);
        if (lettre.status !== 0) sauter(ctx, `lettre ${free}: refusée par diskpart (${(lettre.stdout ?? '').trim().slice(-160)})`);
        console.log(`[d233-disque-virtuel] après la lettre ${free}: : ${releve(dossier, pose).texte}`);
        return free;
      },
    });
  } finally {
    // Point de montage : démonté. Jonction : retirée elle-même par `rmdir` (sans `/s` : jamais le contenu du disque).
    if (mounted) {
      const retrait = pose === 'jonction' ? sh('cmd', ['/d', '/c', 'rmdir', dossier]) : sh('mountvol', [dossier, '/D']);
      if (retrait.status !== 0) console.log(`[d233-disque-virtuel] retrait impossible (${pose}) : ${`${retrait.stdout}${retrait.stderr}`.trim().slice(0, 120)}`);
    }
    if (attached) {
      script('detacher', [`select vdisk file="${vhd}"`, 'detach vdisk']);
      await pause(PAUSE_DISQUE_MS); // le disque suivant n'est créé qu'une fois celui-ci tout à fait détaché (D-242)
    }
    removeTreeSync(work);
  }
}
