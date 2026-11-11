/**
 * g33 (D-195, Demande 2 de SM-33) — le visionneur d'une méthode dit l'unité de la durée indicative d'une étape :
 * « jours de travail » pour une méthode qui compte ainsi, « jours » (du calendrier) sinon, comme avant.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };
const { MethodDefinitionView } = await import('../../src/renderer/features/studio/MethodViewer');

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const def = (unit?: 'work' | 'calendar'): MethodDefinition => {
  const d = { ...structuredClone(phasesMethod), phases: structuredClone(phasesMethod.phases).map((p, i) => (i === 0 ? { ...p, suggestedDurationDays: 20 } : p)) };
  return (unit ? { ...d, durationUnit: unit } : d) as MethodDefinition;
};
const text = (d: MethodDefinition) => plain(renderToStaticMarkup(createElement(MethodDefinitionView, { def: d })));

describe('g33 : unité de la durée indicative dans le visionneur', () => {
  it('méthode en jours de travail : « 20 jours de travail »', () => {
    expect(text(def('work'))).toContain('durée indicative : 20 jours de travail');
  });
  it('témoin : sans unité ou en jours du calendrier, le texte d’avant (« 20 jours »)', () => {
    for (const d of [def(), def('calendar')]) {
      const t = text(d);
      expect(t).toContain('durée indicative : 20 jours (date de jalon suggérée');
      expect(t).not.toContain('jours de travail');
    }
  });
});
