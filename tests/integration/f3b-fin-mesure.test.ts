/**
 * F3B partie B — MESURE (jamais une promesse) : durée de `projectfile.endNotices` sur un dossier de 200 fichiers du projet, et sur
 * un dossier injoignable. Les chiffres vont au Journal de la fiche ; l'essai ne fige que des bornes larges (mesure sur ce poste
 * de construction, pas un budget) et le comportement (aucune erreur, liste vide pour l'injoignable).
 */
import { copyFileSync, renameSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { lend, marieGivesBack, names, take } from './f3b-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

describe('F3B partie B — mesure de endNotices', () => {
  it('200 fichiers, puis dossier injoignable', async () => {
    kit = await relayKit();
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    const { back } = names(kit);
    for (let i = 0; i < 199; i++) copyFileSync(`${kit.reserved}/${back}`, `${kit.reserved}/20261030-Copie-${String(i).padStart(3, '0')}.posprojet`);
    expect(kit.files().length).toBeGreaterThanOrEqual(200);
    const t0 = performance.now();
    const r = await call(kit.paul.app, 'projectfile.endNotices', {});
    const ms200 = Math.round(performance.now() - t0);
    expect(r.notices.length).toBe(1);
    renameSync(kit.shared, `${kit.shared}-ailleurs`);
    const t1 = performance.now();
    const gone = await call(kit.paul.app, 'projectfile.endNotices', {});
    const msGone = Math.round(performance.now() - t1);
    expect(gone.notices).toEqual([]);
    console.log(`MESURE endNotices : 200 fichiers ${ms200} ms ; dossier injoignable ${msGone} ms`);
    expect(ms200).toBeLessThan(10_000);
    expect(msGone).toBeLessThan(10_000);
  });
});
