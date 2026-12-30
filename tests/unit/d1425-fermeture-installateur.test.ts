/** D-1425 : l'installateur demande à l'application de se fermer ; la saisie est mise à l'abri d'abord, la personne décide si c'est impossible. */
import { describe, expect, it } from 'vitest';
import { askedByInstaller, InstallerClose, SHELTER_PAUSE_MS, SHELTER_TRIES_MS } from '../../src/main/installer-close';
import type { ShelterAnswer } from '../../src/main/workspace-lock';
import { registerBeforeClose, registerStopOnClose, runBeforeClose, runWrites } from '../../src/renderer/components/before-close';

function harness(answers: (ShelterAnswer | Error)[]) {
  const state = { now: 0, steps: [] as string[] };
  const close = new InstallerClose({
    shelter: async () => {
      state.steps.push('abri');
      const a = answers.length > 1 ? answers.shift()! : answers[0]!;
      if (a instanceof Error) throw a;
      return a;
    },
    quit: () => void state.steps.push('ferme'),
    askPerson: () => void state.steps.push('question'),
    now: () => state.now,
    pause: async (ms) => void (state.now += ms),
  });
  return { state, close };
}

describe('fermeture demandée par l’installateur (D-1425)', () => {
  it('seulement si la session Windows continue', () => {
    expect(askedByInstaller(['close-app'])).toBe(true);
    for (const reasons of [[], ['shutdown'], ['logoff'], ['close-app', 'critical'], ['close-app', 'logoff']]) expect(askedByInstaller(reasons)).toBe(false);
  });

  it('saisie à l’abri, puis fermeture sans question', async () => {
    const { state, close } = harness(['ok']);
    await close.request();
    expect(state.steps).toEqual(['abri', 'ferme']);
  });

  it('écran occupé : réessayé, puis fermé', async () => {
    const { state, close } = harness(['busy', 'busy', 'ok']);
    await close.request();
    expect(state.steps).toEqual(['abri', 'abri', 'abri', 'ferme']);
    expect(state.now).toBe(2 * SHELTER_PAUSE_MS);
  });

  it('écran toujours occupé, saisie impossible à garder ou écran injoignable : la personne répond', async () => {
    const busy = harness(['busy']);
    await busy.close.request();
    expect(busy.state.steps.at(-1)).toBe('question');
    expect(busy.state.now).toBe(SHELTER_TRIES_MS);
    for (const answer of ['failed' as const, new Error('fenêtre détruite')]) {
      const { state, close } = harness([answer]);
      await close.request();
      expect(state.steps).toEqual(['abri', 'question']);
    }
  });

  it('deux demandes à la fois n’en font qu’une ; après un refus, une nouvelle demande recommence', async () => {
    const { state, close } = harness(['failed', 'ok']);
    await Promise.all([close.request(), close.request()]);
    expect(state.steps).toEqual(['abri', 'question']);
    await close.request();
    expect(state.steps).toEqual(['abri', 'question', 'abri', 'ferme']);
  });

  it('en cours pendant toute la mise à l’abri, plus après : le verrouillage de l’espace attend, puis reprend', async () => {
    const { close } = harness(['failed']);
    const done = close.request();
    expect(close.asking).toBe(true);
    await done;
    expect(close.asking).toBe(false);
  });

  it('mettre à l’abri écrit, sans rien arrêter ; seule la fermeture réelle arrête un enregistrement', async () => {
    const seen: string[] = [];
    const off = [registerBeforeClose(() => seen.push('écrit')), registerStopOnClose(() => seen.push('arrêté'))];
    await runWrites();
    expect(seen).toEqual(['écrit']);
    await runBeforeClose();
    expect(seen).toEqual(['écrit', 'écrit', 'arrêté']);
    for (const f of off) f();
    await runBeforeClose();
    expect(seen).toHaveLength(3);
  });
});
