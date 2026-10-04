/**
 * Chantier Q — garde de MC36-P-5 (MC38-Q-2) : quand le démarrage de `launchAvecCoffre` échoue après le lancement
 * d'Electron (ici, `connectOverCDP` remplacé à l'exécution par un échec, sans modifier `aides.ts`), l'erreur est propagée
 * et les processus de l'application lancée sont arrêtés. Les processus sont relevés par leur numéro au moment de l'échec
 * (descendants de ce processus de test), puis suivis par ce numéro. Aucun trousseau requis.
 */
import { chromium, expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { launchAvecCoffre, sandbox } from './aides';

/** Numéro du parent (champ 4 de `/proc/<n>/stat`), ou null si le processus n'existe plus. */
function parent(pid: number): number | null {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
  } catch {
    return null;
  }
}

/** Numéros des descendants vivants du processus `racine` (relevés par leur parent dans `/proc`). */
function descendants(racine: number): number[] {
  const tous = readdirSync('/proc').filter((d) => /^\d+$/.test(d)).map(Number);
  const trouves: number[] = [];
  let frontiere = [racine];
  while (frontiere.length) {
    frontiere = tous.filter((pid) => frontiere.includes(parent(pid) ?? -1) && vivant(pid));
    trouves.push(...frontiere);
  }
  return trouves;
}

/** Vivant et non zombie. */
function vivant(pid: number): boolean {
  try {
    return !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8'));
  } catch {
    return false;
  }
}

test('démarrage manqué après le lancement d’Electron : erreur propagée, processus de l’application arrêtés', async () => {
  test.skip(process.platform !== 'linux', 'relevé des processus par /proc');
  const s = sandbox();
  // Descendants déjà présents avant le lancement (par exemple le service esbuild laissé par `startPoint` d'un essai
  // précédent du même processus de test) : ils ne sont pas de cette application et sont écartés du relevé.
  const deja = new Set(descendants(process.pid));
  const origine = chromium.connectOverCDP;
  let releves: number[] = [];
  chromium.connectOverCDP = (async () => {
    releves = descendants(process.pid).filter((pid) => !deja.has(pid));
    throw new Error('échec simulé de connectOverCDP');
  }) as typeof chromium.connectOverCDP;
  try {
    await expect(launchAvecCoffre(s)).rejects.toThrow('échec simulé de connectOverCDP');
  } finally {
    chromium.connectOverCDP = origine;
  }
  console.log('processus relevés au moment de l’échec :', releves.length);
  expect(releves.length).toBeGreaterThan(0);
  // Le processus principal (fils direct de ce processus de test) est arrêté avant que l'erreur ne soit rendue ; ses
  // propres fils ont jusqu'à 5 s pour sortir.
  expect(releves.filter((pid) => parent(pid) === process.pid && vivant(pid))).toEqual([]);
  await expect.poll(() => releves.filter(vivant), { timeout: 5_000 }).toEqual([]);
});
