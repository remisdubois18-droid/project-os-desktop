/** Ajouts à la suite (coupuv-2) : le champ se vide à Entrée, chaque texte part entier et dans l'ordre, un refus ne perd rien. */
import { describe, expect, it } from 'vitest';
import { addQueue, notAddedText } from '../../src/renderer/components/add-queue';

function setup() {
  const s = { value: '', said: [] as string[], sent: [] as string[] };
  const gates: ((ok: boolean) => void)[] = [];
  const push = addQueue(() => ({ value: s.value, setValue: (v) => void (s.value = v), notAdded: (t) => void s.said.push(notAddedText(t)) }));
  const enter = () => {
    const text = s.value;
    return push(text, () => (s.sent.push(text), new Promise<boolean>((r) => gates.push(r))));
  };
  const answer = async (ok: boolean) => {
    gates.shift()!(ok);
    await new Promise((r) => setTimeout(r, 0));
  };
  return { s, enter, answer };
}

describe('poste lent', () => {
  it('trois titres tapés sans attendre : trois ajouts justes, un à la fois', async () => {
    const { s, enter, answer } = setup();
    for (const t of ['Alpha', 'Bravo', 'Charlie']) {
      s.value += t;
      void enter();
      expect(s.value).toBe('');
    }
    expect(s.sent).toEqual(['Alpha']);
    await answer(true);
    await answer(true);
    await answer(true);
    expect(s.sent).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect([s.value, s.said]).toEqual(['', []]);
  });
  it('un refus rend le texte au champ resté vide', async () => {
    const { s, enter, answer } = setup();
    s.value = 'Alpha';
    void enter();
    await answer(false);
    expect([s.value, s.said]).toEqual(['Alpha', []]);
  });
  it('un refus pendant une autre saisie : la saisie reste, les textes en attente sont nommés et ne partent pas', async () => {
    const { s, enter, answer } = setup();
    s.value = 'Alpha';
    void enter();
    s.value = 'Bravo';
    void enter();
    s.value = 'Char';
    await answer(false);
    expect([s.value, s.sent, s.said]).toEqual(['Char', ['Alpha'], ['Pas ajouté : « Alpha », « Bravo ».']]);
    s.value = 'Charlie';
    void enter();
    expect(s.sent).toEqual(['Alpha', 'Charlie']);
  });
});
