/**
 * Audit du 2026-12-18, chantier C5 (GES-05, PAR-T06, MOT-07) : « Nouveau projet » présente chaque méthode par une phrase
 * courte, sans numéro de version ni jargon, la Méthode simple en tête avec l'étiquette « Conseillée ». Le parcours dans le
 * produit assemblé est couvert par `tests/e2e/c5-nouveau-projet-methodes.spec.ts`.
 */
import { describe, expect, it } from 'vitest';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { boardMethod_1_2_0 as boardMethod } from '../../src/core/methods/builtin/board-1.2.0';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { latestPublishedMethods } from '../../src/renderer/features/projects/method-choices';
import { BUILTIN_PITCHES, firstSentence, hasMoreDescription, methodPitch, recommendedFirst } from '../../src/renderer/features/projects/method-pitch';

const builtins = [simpleMethod, phasesMethod, boardMethod, blankMethod];
const JARGON = /RAID|Kanban|recette|bascule|garantie|jalon|prérequis|référence|espaces?\b|v\d+\.\d+/i;

describe('C5 — phrases courtes des méthodes fournies', () => {
  it('chaque méthode fournie a sa phrase : une seule, courte, sans jargon ni numéro de version', () => {
    for (const def of builtins) {
      const pitch = methodPitch({ key: def.key, origin: 'builtin', description: def.description });
      expect(pitch).toBe(BUILTIN_PITCHES[def.key]);
      expect(pitch.split(/\s+/).length).toBeLessThanOrEqual(20);
      expect(pitch).not.toMatch(JARGON);
      expect(hasMoreDescription({ key: def.key, origin: 'builtin', description: def.description })).toBe(false);
    }
  });

  it('méthode de l’espace : la première phrase de sa description ; le reste se lit dans le détail', () => {
    const m = { key: 'ws.travaux', origin: 'workspace', description: 'Suivi des chantiers. Avec lots, réserves et réceptions.' };
    expect(methodPitch(m)).toBe('Suivi des chantiers.');
    expect(hasMoreDescription(m)).toBe(true);
    expect(hasMoreDescription({ ...m, description: 'Une phrase.' })).toBe(false);
    expect(methodPitch({ ...m, description: undefined })).toBe('');
    expect(firstSentence('Sans point final')).toBe('Sans point final');
    expect(firstSentence('Version 2.1 du guide. Suite.')).toBe('Version 2.1 du guide.');
  });

  it('la Méthode simple vient en tête ; les autres gardent leur ordre', () => {
    const list = latestPublishedMethods(
      builtins.map((d) => ({ key: d.key, version: d.version, name: d.name, description: d.description, status: 'published', origin: 'builtin' }) as never),
    );
    expect(list[0]!.key).not.toBe('builtin.simple'); // ordre alphabétique partagé (aussi utilisé par l'import)
    const ordered = recommendedFirst(list);
    expect(ordered[0]!.key).toBe('builtin.simple');
    expect(ordered.slice(1).map((m) => m.key)).toEqual(list.filter((m) => m.key !== 'builtin.simple').map((m) => m.key));
    // Une méthode de l'espace portant la même clé n'est pas « conseillée ».
    const other = [{ key: 'a', origin: 'workspace' }, { key: 'builtin.simple', origin: 'workspace' }];
    expect(recommendedFirst(other)).toEqual(other);
  });
});
