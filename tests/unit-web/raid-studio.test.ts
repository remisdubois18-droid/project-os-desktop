/**
 * BAO-11, étape 1 — emplacement du Studio (`studioInserts`) : bouton « Ajouter un registre des problèmes (exemple à
 * valider) », types proposables comme problème (jamais un type de risque ou de décision), anomalies du bloc. Le rendu
 * n'appelle rien et n'applique rien : rien n'est enregistré avant « Enregistrer ». Clic réel : `tests/e2e/raid.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { raidMethod } from '../fixtures/raid/projet';

const calls = vi.hoisted(() => [] as string[]);
vi.mock('../../src/renderer/api/client', () => ({ call: (m: string) => void calls.push(m) }));
const { RaidStudioInsert } = await import('../../src/renderer/features/raid/RaidStudio');
const { raidFeature } = await import('../../src/renderer/features/raid/index');

const render = (draft: Parameters<typeof RaidStudioInsert>[0]['draft']) => {
  const apply = vi.fn();
  const h = renderToStaticMarkup(createElement(RaidStudioInsert, { draft, apply }));
  return { h, apply };
};

describe('emplacement RAID du Studio', () => {
  it('déclaré dans l’onglet « Types d’objets », clé distincte', () => {
    expect(raidFeature.studioInserts!.map((i) => [i.key, i.target])).toEqual([['raid-studio', 'types']]);
  });

  it('bouton de l’exemple ; types proposables sans risque ni décision ; rien appliqué ni appelé au rendu', () => {
    const { h, apply } = render(structuredClone(simpleMethod_1_3_0));
    expect(h).toContain('Ajouter un registre des problèmes (exemple à valider)');
    // Types de problème seulement (la liste des types d'hypothèse, audit US-035, vient après).
    const proposed = [...h.slice(0, h.indexOf('raid-studio-assumptions')).matchAll(/<label class="raid-check"><input type="checkbox"[^>]*\/> ([^<]+)<\/label>/g)].map((m) => m[1]);
    expect(proposed).toEqual(['Action', 'Réunion']);
    expect(apply).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('type désigné coché ; bloc invalide signalé avant la publication', () => {
    const ok = render(raidMethod(true)).h;
    expect(ok).toMatch(/<input type="checkbox" checked=""[^>]*\/> Problème/);
    expect(ok).not.toContain('studio-anomalies');
    const bad = render(raidMethod({ problems: [{ typeKey: 'inconnu' }] })).h;
    expect(bad).toContain('data-raid="studio-anomalies"');
    expect(bad).toContain('Type d’élément inconnu : inconnu.');
  });

  it('revue proposée seulement pour un type de risque configuré ; « pourquoi » : champs texte des types de décision', () => {
    const plain = render(structuredClone(simpleMethod_1_3_0)).h;
    expect(plain).toContain('Réglez d’abord le module Risques');
    const h = render(raidMethod({ decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }], riskReviews: [{ typeKey: 'risque', nextReviewField: 'prochaine_revue' }] })).h;
    expect(h).toMatch(/<input type="checkbox" checked=""[^>]*\/> Revue des\s*« Risques »/);
    expect(h).toContain('<label for="raid-next-risque">Prochaine revue</label>');
    const reason = h.match(/<select id="raid-reason-decision">(.*?)<\/select>/)![1]!;
    expect([...reason.matchAll(/<option value="([^"]*)"( selected="")?>/g)].map((m) => [m[1], !!m[2]])).toEqual([
      ['', false],
      ['description', false],
      ['pourquoi', true],
    ]);
  });
});

