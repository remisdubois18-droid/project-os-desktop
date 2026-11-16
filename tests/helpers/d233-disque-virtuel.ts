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
 * Cette aide modifie la machine de la recette (disque virtuel, point de montage, lettre). Les gestes du produit restent dans la
 * fonction passée ; aucune variable d'environnement n'est lue côté produit. Limite : sous Linux, elle n'est prouvée que par la
 * vérification des types et par le saut de l'essai ; elle ne tourne qu'à la troisième recette Windows.
 */
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
export async function avecDisqueVirtuel(ctx: Pick<TestContext, 'skip'>, dossier: string, essai: (disque: DisqueVirtuel) => Promise<void>): Promise<void> {
  if (sh('fltmc', []).status !== 0) ctx.skip('droits d’administrateur absents (fltmc) : disque virtuel impossible');
  if (sh('where', ['diskpart']).status !== 0) ctx.skip('diskpart absent');
  const work = mkdtempSync(join(tmpdir(), 'pos-d233-vhd-'));
  const vhd = join(work, 'disque.vhd');
  const script = (name: string, lines: string[]) => {
    const file = join(work, `${name}.txt`);
    writeFileSync(file, `${lines.join('\r\n')}\r\n`);
    return sh('diskpart', ['/s', file]);
  };
  let attached = false;
  let mounted = false;
  try {
    const created = script('creer', [`create vdisk file="${vhd}" maximum=64 type=expandable`, `select vdisk file="${vhd}"`, 'attach vdisk', 'create partition primary', 'automount disable', 'format fs=ntfs quick label=D233SANSLETTRE']);
    attached = /attach/i.test(created.stdout ?? '') || created.status === 0;
    if (created.status !== 0) ctx.skip(`création du disque virtuel impossible (diskpart : ${(created.stdout ?? '').trim().slice(-160)})`);
    const volume = sh('powershell', ['-NoProfile', '-Command', "(Get-Volume -FileSystemLabel D233SANSLETTRE | Select-Object -First 1).UniqueId"]).stdout?.trim() ?? '';
    if (!/^\\\\\?\\Volume\{[0-9a-fA-F-]+\}\\$/.test(volume)) ctx.skip(`identifiant du volume introuvable (PowerShell : « ${volume.slice(0, 80)} »)`);
    const mount = sh('mountvol', [dossier, volume]);
    if (mount.status !== 0) ctx.skip(`point de montage impossible (mountvol : ${`${mount.stdout}${mount.stderr}`.trim().slice(0, 120)})`);
    mounted = true;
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
