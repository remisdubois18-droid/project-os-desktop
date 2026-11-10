/**
 * SM-33 (D-145) — l'écran des étapes de la méthode propose l'unité des durées : « jours du calendrier » (d'office) ou « jours de travail ».
 * Rendu statique (`renderToStaticMarkup`) : textes rendus pour une définition donnée ; le geste se prouve à l'e2e. La fonction pure du choix
 * (`withDurationUnit`) s'importe sans type tant qu'elle n'existe pas (le typecheck reste à 0, écart dit à la fiche).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import source from '../../src/renderer/features/studio/ViewsPhasesEditor.tsx?raw';

(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };
const mod = (await import('../../src/renderer/features/studio/ViewsPhasesEditor')) as unknown as Record<string, unknown>;
const PhasesEditor = mod.PhasesEditor as (props: { def: MethodDefinition; onChange: (def: MethodDefinition) => void }) => ReactElement;
const withDurationUnit = mod.withDurationUnit as (def: MethodDefinition, unit: 'calendar' | 'work') => MethodDefinition;

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, '’')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
const base = (): MethodDefinition => ({ ...structuredClone(phasesMethod), phases: structuredClone(phasesMethod.phases).map((p, i) => (i === 0 ? { ...p, suggestedDurationDays: 20 } : p)) });
const render = (def: MethodDefinition) => renderToStaticMarkup(createElement(PhasesEditor, { def, onChange: () => undefined }));

describe('SM-33 : choix de l’unité des durées (écran des étapes)', () => {
  it('le choix est écrit en toutes lettres, « jours du calendrier » d’office, et le libellé du champ de durée reste celui d’avant (« jours »)', () => {
    const text = plain(render(base()));
    expect(text).toContain('Les durées des étapes se comptent en');
    expect(text).toContain('jours du calendrier');
    expect(text).toContain('jours de travail');
    expect(text).toContain('Durée indicative de la phase 1 (jours, facultatif)');
    expect(render(base())).toMatch(/<option value="calendar" selected/);
  });
  it('méthode en jours de travail : le choix et le libellé du champ le disent, avec l’explication des calendriers', () => {
    const def = { ...base(), durationUnit: 'work' } as unknown as MethodDefinition;
    const html = render(def);
    expect(html).toMatch(/<option value="work" selected/);
    const text = plain(html);
    expect(text).toContain('Durée indicative de la phase 1 (jours de travail, facultatif)');
    expect(text).toContain('calendrier de la personne nommée pour l’étape, sinon celui de l’équipe');
  });
  it('aucune clé technique à l’écran, aucun « (s) »', () => {
    for (const def of [base(), { ...base(), durationUnit: 'work' } as unknown as MethodDefinition]) {
      const text = plain(render(def));
      expect(text).not.toMatch(/durationUnit|\bcalendar\b|\bwork\b|\(s\)/);
    }
    expect(source).not.toMatch(/\(s\)/);
  });
  it('withDurationUnit : « jours de travail » écrit le choix, « jours du calendrier » le retire ; le reste est identique, l’entrée n’est pas modifiée', () => {
    const def = base();
    const before = structuredClone(def);
    const work = withDurationUnit(def, 'work');
    expect((work as unknown as { durationUnit?: string }).durationUnit).toBe('work');
    expect({ ...work, durationUnit: undefined }).toEqual({ ...def, durationUnit: undefined });
    expect(def).toEqual(before);
    const back = withDurationUnit(work, 'calendar');
    expect('durationUnit' in back).toBe(false);
    expect(back).toEqual(def);
  });
});
