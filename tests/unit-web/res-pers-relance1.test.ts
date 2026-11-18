/**
 * RES-PERS, relance 1 — écran : aucune lecture de la liste sans le droit (I1), lien à un compte confirmé avant tout appel et défait
 * par « Aucun compte » (B2), fenêtre de fusion qui dit tout ce qui est déplacé et ce que défaire rend (B3). Gardes de source et textes ;
 * le parcours réel est dans `tests/e2e/res-pers-personnes.spec.ts`.
 */
import { describe, expect, it, vi } from 'vitest';
import blockSource from '../../src/renderer/features/people/merge.tsx?raw';
import mergeSource from '../../src/renderer/features/people/merge-dialog.tsx?raw';
import pageSource from '../../src/renderer/features/people/PeopleList.tsx?raw';
import providerSource from '../../src/renderer/features/people/PeopleListProvider.tsx?raw';

vi.mock('../../src/renderer/api/client', async () => (await import('../helpers/client-pin-mock')).withPinned({
  call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)),
}));

const messages = await import('../../src/renderer/features/people/people-messages');

describe('I1 : la liste n’est lue qu’avec le droit', () => {
  it('garde de source : aucun `call(\'people.list\')` direct dans les trois écrans ; chacun passe par `callIfAllowed` (abstention, aucun refus inscrit)', () => {
    for (const [name, src] of [['PeopleListProvider', providerSource], ['merge', blockSource], ['PeopleList', pageSource]] as const) {
      expect(src.split("call('people.list')").length - 1, name).toBe(0);
      expect(src.split("callIfAllowed('people.list', undefined)").length - 1, name).toBe(1);
    }
  });
  it('sans le droit de lire la liste, l’écran le dit', () => {
    expect((messages as { PEOPLE_LIST_NO_RIGHT?: string }).PEOPLE_LIST_NO_RIGHT).toBe('Vous n’avez pas le droit de consulter la liste des personnes.');
    expect(pageSource).toContain('PEOPLE_LIST_NO_RIGHT');
  });
});

describe('B2 : lier un compte et renommer', () => {
  it('garde de source : le choix d’un compte n’écrit rien lui-même ; le lien à un compte d’un autre nom passe par une fenêtre de confirmation, seule à envoyer `confirmed: true`', () => {
    // Plus aucun appel dans le `onChange` de la liste déroulante.
    expect(pageSource).not.toMatch(/onChange=\{\(e\) => void run\(\(\) => call\('people\.setAccount'/);
    // Un seul envoi de `confirmed: true` pour `people.setAccount`, après la réponse de la fenêtre.
    expect(pageSource.split('confirmed: true').length - 1).toBe(1);
    expect(pageSource).toMatch(/if \(!\(await askConfirm\(\{[\s\S]*?linkConfirmText[\s\S]*?\}\)\)\) return;\s*await run\(\(\) => call\('people\.setAccount', \{ id: p\.id, accountId: account\.id, confirmed: true \}\)/);
    // « Aucun compte » propose de reprendre un ancien nom (`restoreName`).
    expect(pageSource).toContain('restoreName');
  });
  it('la confirmation du lien dit la fusion et comment la défaire ; renommer dit que l’ancien nom n’est plus compté avec la personne', () => {
    const m = messages as unknown as { linkConfirmText?: (person: string, account: string) => string; RENAME_NOTE?: string };
    expect(m.linkConfirmText?.('M. Petit', 'Marc Petit')).toBe(
      '« M. Petit » prendra le nom du compte, « Marc Petit », et « M. Petit » deviendra une autre écriture de ce compte : c’est une fusion de deux écritures. Les éléments des projets ne sont pas modifiés : ceux qui portent « M. Petit » seront comptés avec « Marc Petit ». Pour la défaire : « Aucun compte », en reprenant le nom « M. Petit ».',
    );
    expect(m.RENAME_NOTE).toBe('Renommer ne fusionne rien : les éléments qui portent l’ancien nom ne sont plus comptés avec la personne, sauf fusion confirmée ensuite.');
    expect(pageSource).toContain('RENAME_NOTE');
  });
});

describe('B3 : la fenêtre dit tout ce que la fusion déplace', () => {
  const text = messages.mergeConfirmText as unknown as (keep: string, absorb: string, ctx?: { keepListed: boolean; absorbListed: boolean }) => string;
  it('une seule écriture déplacée, dite ; personne gardée inscrite si elle ne l’était pas ; personne absorbée qui quitte la liste, et n’y revient pas si la fusion est défaite', () => {
    const plain = text('Jean Martin', 'J. Martin', { keepListed: true, absorbListed: false });
    expect(plain).toContain('Seule l’écriture « J. Martin » est déplacée : elle deviendra une autre écriture de « Jean Martin ».');
    expect(plain).toContain('« J. Martin » redeviendra un nom à part.');
    expect(plain).not.toContain('quittera la liste');
    expect(plain).not.toContain('sera inscrite');
    const created = text('Jean Martin', 'J. Martin', { keepListed: false, absorbListed: false });
    expect(created).toContain('« Jean Martin » sera inscrite dans la liste des personnes.');
    const absorbed = text('Jean Martin', 'Martin Jean', { keepListed: true, absorbListed: true });
    expect(absorbed).toContain('« Martin Jean » quittera la liste des personnes.');
    expect(absorbed).toContain('« Martin Jean » redeviendra un nom à part, hors liste : défaire la fusion ne la réinscrit pas.');
  });
  it('garde de source : la fenêtre reçoit les personnes inscrites et les passe au texte', () => {
    expect(mergeSource).toMatch(/mergeConfirmText\(keep, absorb, \{ keepListed: [\s\S]*?absorbListed: /);
    expect(blockSource).toMatch(/<MergeDialog [^>]*listed=\{/);
    expect(pageSource).toMatch(/<MergeDialog[\s\S]*?listed=\{/);
  });
});
