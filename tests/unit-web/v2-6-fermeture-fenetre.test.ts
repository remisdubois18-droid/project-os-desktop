/**
 * V2-6 (D-9 d’AUD-8) : la fermeture de la fenêtre tient compte de toute saisie gardée par `dirtyGuards()` (fiche, assistant…),
 * pas seulement du brouillon du Studio : saisie modifiée → question posée, fenêtre gardée ; rien de modifié → fermeture tout de suite.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { handleCloseRequest, registerDirtyGuard, registerGeneralClosePresenter } from '../../src/renderer/components/leave-guard';
import { watchWindow } from '../../src/renderer/components/window-typing';

const g = globalThis as unknown as { projectOsClose: object; document: object };
const answers: boolean[] = [];
const off: (() => void)[] = [];
afterEach(() => {
  while (off.length) off.pop()!();
  answers.length = 0;
});
function setup(): { asked: () => number } {
  g.projectOsClose = { onRequest: () => () => undefined, answer: (b: boolean) => answers.push(b) };
  g.document = { activeElement: null };
  let n = 0;
  off.push(registerGeneralClosePresenter(() => void n++));
  return { asked: () => n };
}
const wait = () => new Promise((r) => setTimeout(r, 30));

describe('V2-6 — fermeture de la fenêtre et saisies gardées', () => {
  it('une fiche modifiée non enregistrée : la question est posée, la fenêtre est gardée', async () => {
    const { asked } = setup();
    off.push(registerDirtyGuard({ dirty: () => true }));
    handleCloseRequest();
    await wait();
    expect(asked()).toBe(1);
    expect(answers).toEqual([false]);
  });
  it('un formulaire ouvert mais inchangé : la fenêtre se ferme, rien n’est demandé', async () => {
    const { asked } = setup();
    off.push(registerDirtyGuard({ dirty: () => false }));
    handleCloseRequest();
    await wait();
    expect(asked()).toBe(0);
    expect(answers).toEqual([true]);
  });
  it('une fenêtre où l’on a tapé, sans formulaire déclaré : la question est posée ; sans frappe, non', async () => {
    const { asked } = setup();
    let typed = true;
    off.push(watchWindow(() => typed));
    handleCloseRequest();
    await wait();
    expect(asked()).toBe(1);
    expect(answers).toEqual([false]);
    typed = false;
    handleCloseRequest();
    expect(asked()).toBe(1);
    expect(answers).toEqual([false, true]);
  });
  it('aucune saisie gardée : réponse tout de suite, rien demandé', () => {
    const { asked } = setup();
    handleCloseRequest();
    expect(answers).toEqual([true]);
    expect(asked()).toBe(0);
  });
});
