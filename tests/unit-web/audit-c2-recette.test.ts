/**
 * Audit du 18/12/2026, chantier C2 (REG-08) : la page « Recette » vide demandait de créer une campagne sans offrir de bouton.
 * Elle déclare désormais ses types à créer (bouton bleu de l'en-tête du projet : la campagne d'abord) et, quand il manque une
 * campagne ou un cas de test, des liens « + … » sous la phrase « Créez d'abord… ». Rendu statique (`react-dom/server`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { qualityFeature } from '../../src/renderer/features/quality';
import { missingToCreate, PreparePanel, qualityCreateTypes } from '../../src/renderer/features/quality/RecetteTab';
import { item } from '../fixtures/bao14/items';
import { cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

const def = methodeRecette();
const config = resolveQualityConfig(def).config!;
const call = (async () => undefined) as never;

const panel = (campaigns: Item[], tests: Item[], onCreate?: (k: string) => void) =>
  renderToStaticMarkup(
    createElement(PreparePanel, {
      projectId: 'p1',
      config,
      campaigns,
      tests,
      executions: [],
      decision: { permission: 'yes' },
      deleteDecision: { permission: 'yes' },
      call,
      create: missingToCreate(def, config, [...campaigns, ...tests]),
      ...(onCreate ? { onCreate } : {}),
    }),
  );

describe('REG-08 — page Recette : on peut commencer depuis la page', () => {
  it('l’onglet déclare ses types à créer, la campagne en premier (bouton bleu de l’en-tête)', () => {
    const types = qualityCreateTypes(def);
    expect(types[0]).toBe(config.campaigns!.typeKey);
    expect(types).toContain(config.tests!.typeKey);
    const tab = qualityFeature.projectTabs![0]!;
    expect(tab.createTypes?.({ method: { definition: def } } as never)).toEqual(types);
  });

  it('méthode sans bloc de recette valide : aucun type déclaré', () => {
    expect(qualityCreateTypes(cycleVCopie())).toEqual([]);
  });

  it('page vide : la phrase et un lien par élément manquant', () => {
    const html = panel([], [], () => undefined);
    expect(html).toContain('Créez d’abord une campagne et des cas de test.');
    expect(html).toContain('data-quality="creer"');
    const labels = missingToCreate(def, config, []).map((c) => c.label);
    expect(labels).toHaveLength(2);
    for (const l of labels) expect(html).toContain(`+ ${l}`);
  });

  it('seul le cas de test manque : un seul lien', () => {
    const campaign = item('c1', config.campaigns!.typeKey, 'en_cours');
    expect(missingToCreate(def, config, [campaign]).map((c) => c.typeKey)).toEqual([config.tests!.typeKey]);
  });

  it('sans geste de création (projet en lecture, copie) : la phrase seule', () => {
    const html = panel([], []);
    expect(html).toContain('Créez d’abord une campagne et des cas de test.');
    expect(html).not.toContain('data-quality="creer"');
  });
});
