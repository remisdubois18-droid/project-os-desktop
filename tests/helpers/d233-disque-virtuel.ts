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
  /**
   * Donne une lettre libre à ce même disque, qui reste monté au même point (« disque avec lettre encore monté dans le dossier »).
   * Rend la lettre. Sans lettre libre, l'essai est sauté.
   */
  donnerLettre(): Promise<string>;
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
 * le sien (relecture de D-238). Attente bornée à `MAX_ATTENTE_MS`, sous le délai d'un essai sous Windows (120 s) : au-delà, l'essai
 * est sauté avec sa raison.
 */
const tmpCommun = (): string => {
  const t = tmpdir();
  return basename(t).startsWith('pos-vitest-') ? dirname(t) : t;
};
const VERROU = join(tmpCommun(), 'pos-d233-vhd.verrou');
const MAX_ATTENTE_MS = 60_000;
async function prendreVerrou(ctx: Pick<TestContext, 'skip'>): Promise<void> {
  const debut = Date.now();
  for (;;) {
    try {
      mkdirSync(VERROU);
      return;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      if (Date.now() - debut > MAX_ATTENTE_MS) return ctx.skip(`un autre disque virtuel d’essai est encore attaché après ${MAX_ATTENTE_MS / 1000} s`);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

/** Relevé écrit au journal avant l'essai : ce que Node voit du point de montage et de son parent (hypothèse libuv, D-238). */
function releve(dossier: string): string {
  const real = (p: string): string => {
    try {
      return realpathSync.native(p);
    } catch (e) {
      return `illisible (${(e as NodeJS.ErrnoException).code ?? 'erreur'})`;
    }
  };
  return `point de montage « ${dossier} » → chemin réel « ${real(dossier)} » ; parent → « ${real(dirname(dossier))} »`;
}

export async function avecDisqueVirtuel(ctx: Pick<TestContext, 'skip'>, dossier: string, essai: (disque: DisqueVirtuel) => Promise<void>): Promise<void> {
  if (sh('fltmc', []).status !== 0) ctx.skip('droits d’administrateur absents (fltmc) : disque virtuel impossible');
  if (sh('where', ['diskpart']).status !== 0) ctx.skip('diskpart absent');
  await prendreVerrou(ctx);
  try {
    await avecDisqueVirtuelVerrouille(ctx, dossier, essai);
  } finally {
    try {
      rmdirSync(VERROU);
    } catch {
      /* jamais masquer l'erreur de l'essai ; un verrou resté en place fait sauter les suivants, avec leur raison */
    }
  }
}

async function avecDisqueVirtuelVerrouille(ctx: Pick<TestContext, 'skip'>, dossier: string, essai: (disque: DisqueVirtuel) => Promise<void>): Promise<void> {
  const work = mkdtempSync(join(tmpdir(), 'pos-d233-vhd-'));
  // Nom de volume propre à cet appel (32 caractères au plus en NTFS) : jamais le volume d'un autre essai.
  const label = `D233${process.pid.toString(36)}${Date.now().toString(36)}`.slice(0, 32).toUpperCase();
  const vhd = join(work, 'disque.vhd');
  const script = (name: string, lines: string[]) => {
    const file = join(work, `${name}.txt`);
    writeFileSync(file, `${lines.join('\r\n')}\r\n`);
    return sh('diskpart', ['/s', file]);
  };
  let attached = false;
  let mounted = false;
  try {
    const created = script('creer', [`create vdisk file="${vhd}" maximum=64 type=expandable`, `select vdisk file="${vhd}"`, 'attach vdisk', 'create partition primary', 'automount disable', `format fs=ntfs quick label=${label}`]);
    attached = /attach/i.test(created.stdout ?? '') || created.status === 0;
    if (created.status !== 0) ctx.skip(`création du disque virtuel impossible (diskpart : ${(created.stdout ?? '').trim().slice(-160)})`);
    const volume = sh('powershell', ['-NoProfile', '-Command', `(Get-Volume -FileSystemLabel ${label} | Select-Object -First 1).UniqueId`]).stdout?.trim() ?? '';
    if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(volume)) ctx.skip(`identifiant du volume introuvable (PowerShell : « ${volume.slice(0, 80)} »)`);
    const mount = sh('mountvol', [dossier, volume]);
    if (mount.status !== 0) ctx.skip(`point de montage impossible (mountvol : ${`${mount.stdout}${mount.stderr}`.trim().slice(0, 120)})`);
    mounted = true;
    console.log(`[d233-disque-virtuel] ${releve(dossier)}`);
    await essai({
      volume,
      donnerLettre: async () => {
        const free = 'RSTUVWXYZ'.split('').find((l) => sh('cmd', ['/d', '/c', `if exist ${l}:\\ (exit 1)`]).status === 0);
        if (!free) return ctx.skip('aucune lettre libre pour le disque virtuel');
        script('lettre', [`select vdisk file="${vhd}"`, 'select partition 1', `assign letter=${free}`]);
        return free;
      },
    });
  } finally {
    if (mounted) sh('mountvol', [dossier, '/D']);
    if (attached) script('detacher', [`select vdisk file="${vhd}"`, 'detach vdisk']);
    removeTreeSync(work);
  }
}
