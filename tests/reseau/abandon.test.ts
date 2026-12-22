/**
 * Un programme bloqué sur un partage muet peut-il être abandonné ? (`docs/conception/DOSSIER_PARTAGE_ACCES.md`) : arrêt, relève par un
 * programme neuf, rien d'écrit après coup, fermeture et relance de l'application, remplacement de son exécutable.
 */
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, cpSync, existsSync, openSync, readdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { attendre, dossierEssai, dossierLocal, LIEUX, noter, Poste, relais, retablir, WINDOWS } from './montage';

const Mo = 1024 * 1024;
beforeEach(async () => void (await retablir()));
afterAll(async () => void (await relais('ouvert')));

const enVie = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
};
/** Essaie `geste` jusqu'à ce qu'il réussisse ; rend la durée, ou la dernière erreur au bout de `plafond`. */
async function obtenir(geste: () => void, plafond: number): Promise<{ ms: number | null; erreur: string }> {
  const debut = Date.now();
  let erreur = '';
  while (Date.now() - debut < plafond) {
    try {
      geste();
      return { ms: Date.now() - debut, erreur };
    } catch (e) {
      erreur = String((e as NodeJS.ErrnoException).code);
      await attendre(100);
    }
  }
  return { ms: null, erreur };
}
const enMs = (r: { ms: number | null; erreur: string }) => (r.ms === null ? `toujours refusé (${r.erreur})` : `possible après ${r.ms} ms${r.erreur ? ` (d’abord ${r.erreur})` : ''}`);

describe('programme bloqué sur un partage muet', () => {
  it('arrêté pendant une écriture : relève immédiate, rien d’écrit après le retour', async () => {
    const d = dossierEssai('abandon');
    const local = dossierLocal();
    const p = await Poste.ouvrir();
    const cible = join(d.relaye, 'etat.bin');
    await p.faire('ecrire', { cible, lettre: 'A', taille: Mo });
    void p.demander('ecrire', { cible, lettre: 'B', taille: 400 * Mo });
    for (let i = 0; i < 5000 && readdirSync(d.serveur).length < 2; i++) await attendre(2);
    await relais('muet');
    await attendre(2000);
    const fin = await p.tuer(20_000);
    noter('Arrêter un programme bloqué dans une écriture', 'fini en moins de 1 s', fin === null ? 'pas fini après 20 s' : `fini en ${fin} ms`, fin !== null && fin < 1000);
    const debut = Date.now();
    const q = await Poste.ouvrir();
    await q.faire('ecrire', { cible: join(local.chemin, 'x.bin'), lettre: 'C', taille: Mo });
    noter('Programme neuf prêt, puis une écriture sur le disque du poste', 'moins de 5 s', `${Date.now() - debut} ms`, Date.now() - debut < 5000);
    q.arreter();
    const avant = readdirSync(d.serveur).map((f) => [f, statSync(join(d.serveur, f)).size]);
    const delai = await retablir();
    await attendre(10_000);
    const apres = readdirSync(d.serveur).map((f) => [f, statSync(join(d.serveur, f)).size]);
    const ancien = readFileSync(join(d.serveur, 'etat.bin'));
    noter('Après le retour du partage : ce que le programme abandonné a encore écrit', 'rien sous le nom final', `partage revenu en ${delai} ms ; avant ${JSON.stringify(avant)}, après ${JSON.stringify(apres)}`, 'mesure');
    expect(ancien.length === Mo && ancien.every((o) => o === 65)).toBe(true);
    local.retirer();
  });

  it('application fermée, relancée et mise à jour pendant qu’un programme arrêté est encore bloqué', async () => {
    execFileSync(process.execPath, [resolve('node_modules/electron/install.js')], { stdio: 'inherit' });
    const source = readFileSync(resolve('node_modules/electron/path.txt'), 'utf8');
    const local = dossierLocal();
    cpSync(resolve('node_modules/electron/dist'), join(local.chemin, 'appli'), { recursive: true });
    const exe = join(local.chemin, 'appli', source);
    const journal = join(local.chemin, 'journal.txt');
    const lancer = (cible: string): Promise<{ code: number | null; ms: number }> => {
      const debut = Date.now();
      const env = { ...process.env, ABANDON_CIBLE: cible, ABANDON_JOURNAL: journal, ABANDON_PROFIL: join(local.chemin, 'profil') };
      const a = spawn(exe, [...(WINDOWS ? [] : ['--no-sandbox']), join(__dirname, 'abandon-app')], { env, stdio: 'ignore' });
      return new Promise((fini) => {
        const trop = setTimeout(() => (a.kill('SIGKILL'), fini({ code: null, ms: Date.now() - debut })), 60_000);
        a.once('exit', (code) => (clearTimeout(trop), fini({ code, ms: Date.now() - debut })));
      });
    };
    const lignes = (): { quoi: string; a: number }[] => (existsSync(journal) ? readFileSync(journal, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);
    await relais('muet');
    const premiere = await lancer(join(LIEUX.relaye, 'absent.txt'));
    const ferme = Date.now();
    const j = lignes();
    const heure = (quoi: string) => j.find((l) => l.quoi === quoi)?.a;
    const pid = Number(j.find((l) => l.quoi.startsWith('fils '))?.quoi.slice(5));
    noter('Fermer l’application pendant qu’un programme arrêté est bloqué', 'fermée en moins de 2 s', premiere.code === null ? 'toujours ouverte après 60 s' : `fermée ${ferme - heure('fermeture')!} ms après la demande`, premiere.code !== null && ferme - heure('fermeture')! < 2000);
    noter('Fin du programme arrêté, vue par l’application', 'moins de 1 s', heure('fils fini') === undefined ? 'pas vue en 3 s' : `${heure('fils fini')! - heure('fils arrêté')!} ms`, 'mesure');
    noter('Le programme arrêté après la fermeture de l’application', 'disparu', enVie(pid) ? 'encore là, bloqué par le partage' : 'disparu', 'mesure');
    const seconde = await lancer('');
    const rouverte = lignes().slice(j.length).map((l) => l.quoi);
    noter('Relancer l’application aussitôt', 'ouverte', `${rouverte.join(', ')} ; ${seconde.ms} ms en tout`, rouverte.includes('prête'));
    expect(rouverte).toContain('prête');
    const renomme = await obtenir(() => renameSync(exe, `${exe}.ancien`), 15_000);
    if (renomme.ms !== null) renameSync(`${exe}.ancien`, exe);
    const reecrit = await obtenir(() => closeSync(openSync(exe, 'r+')), 15_000);
    noter(`Remplacer ${basename(exe)} (mise à jour) : le renommer`, 'possible', enMs(renomme), renomme.ms !== null);
    noter(`Remplacer ${basename(exe)} (mise à jour) : le réécrire sur place`, 'possible', enMs(reecrit), reecrit.ms !== null);
    noter('Le programme arrêté, à la fin de ces gestes', 'disparu', enVie(pid) ? 'encore là' : 'disparu', 'mesure');
    await retablir();
    const parti = await obtenir(() => {
      if (enVie(pid)) throw Object.assign(new Error('là'), { code: 'ENCORE_LA' });
    }, 30_000);
    noter('Partage rétabli : le programme arrêté', 'disparu', enMs(parti).replace('possible', 'disparu').replace('refusé', 'là'), parti.ms !== null);
    await attendre(500);
    local.retirer();
  });
});
