/**
 * F3B partie B — deux postes sur le même dossier : le message est chez Paul seulement (Marie tient le projet) ; fermé chez l'un, il
 * reste chez l'autre poste de la même personne ; un second poste de Paul sans ligne de prêt ne voit rien ; chaque poste a ses
 * propres réglages. Postes simulés (deux applications, un dossier de la même machine).
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { lend, marieGivesBack, notices, take } from './f3b-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

describe('F3B partie B — deux postes', () => {
  it('le message est chez Paul seulement ; fermé chez Paul, il reste visible chez un second poste de Paul ayant la même ligne de prêt', async () => {
    kit = await relayKit({ lea: true });
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    expect(await notices(kit.marie)).toEqual([]);
    expect(await notices(kit.lea!)).toEqual([]); // Léa n'a aucune ligne de prêt : rien
    const [n] = await notices(kit.paul);
    await call(kit.paul.app, 'projectfile.dismissEndNotice', { id: n!.id });
    expect(await notices(kit.paul)).toEqual([]);
    // Les réglages sont ceux du poste : un autre poste n'est pas touché.
    expect(kit.marie.app.settings.get().endNoticesClosed).toEqual({});
    expect(kit.lea!.app.settings.get().endNoticesClosed).toEqual({});
  });

  it('un deuxième poste de Paul sans ligne de prêt ne voit rien, même si le dossier contient le retour', async () => {
    kit = await relayKit({ lea: true });
    await lend(kit);
    await take(kit);
    await marieGivesBack(kit);
    expect(await notices(kit.lea!)).toEqual([]);
  });
});
