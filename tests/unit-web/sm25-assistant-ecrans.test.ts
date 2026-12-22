/**
 * SM-25 — textes et montage des écrans de l’assistant, lus dans les sources (`?raw`) : aucun écran n’est exécuté ici (le parcours
 * réel est prouvé par l’e2e `sm25-assistant`). Critères (2), (5) ; mots simples (§4) ; « règle de la méthode », jamais « règle » seul.
 */
import { describe, expect, it } from 'vitest';
import wizard from '../../src/renderer/features/studio/CreateMethodWizard.tsx?raw';
import pages from '../../src/renderer/features/studio/WizardPages.tsx?raw';
import studio from '../../src/renderer/features/studio/StudioPage.tsx?raw';
import flow from '../../src/renderer/features/studio/wizard-flow.ts?raw';

/** Textes entre guillemets ou balises, commentaires de code exclus (ils ne sont pas à l’écran). */
const textes = (code: string): string[] => {
  const src = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  return [...src.matchAll(/(?:>|['"`])([^<>'"`{}\n]*[A-Za-zÀ-ÿ]{3,}[^<>'"`{}\n]*)(?=<|['"`])/g)].map((m) => m[1]!);
};

describe('SM-25 (5) — les parcours actuels restent accessibles', () => {
  it('l’assistant actuel est derrière « Préciser davantage » et garde son titre et son code', () => {
    // Le bouton est dans l’assistant à 7 pages (pas seulement dans un commentaire) et le montage ouvre l’assistant actuel.
    expect(pages).toMatch(/>\s*Préciser davantage\s*</);
    expect(wizard).toContain('onDetail={setDetailed}');
    expect(wizard).toContain('<DetailedWizard');
    expect(wizard).toContain('createGuidedMethod');
    expect(wizard).toContain('Créer le brouillon');
    expect(wizard).toContain('title="Créer ma méthode"');
  });
});

describe('SM-25 — textes de l’assistant en 7 pages', () => {
  it('« Créer et essayer ma méthode », « Brouillon créé : rien n’est publié. » et les questions du plan', () => {
    const tout = pages + wizard + flow + studio;
    for (const t of [
      'Créer et essayer ma méthode',
      'Brouillon créé : rien n’est publié.', // annoncé par la page du Studio, une seule fois
      'Comment s’appelle votre méthode ?',
      'À quels projets s’applique-t-elle ? (facultatif)',
      'Ce texte aide à choisir la bonne méthode ; il ne change rien au fonctionnement des projets.',
      'Quelles sont vos grandes étapes ?',
      'Certaines étapes doivent-elles être validées ?',
      'Certaines règles de la méthode changent-elles selon le projet ?',
    ]) expect(tout, t).toContain(t);
  });
  it('aucune publication n’est appelée depuis l’assistant', () => {
    for (const src of [pages, wizard, flow]) {
      expect(src).not.toMatch(/methods\.publish|publishVersion|deleteDraft/);
    }
  });
  it('aucun « (s) », aucun « règle » seul, aucune Expression_Besoin dans les textes neufs', () => {
    expect(textes(pages + flow).length, 'le relevé des textes ne doit pas être vide').toBeGreaterThan(40);
    for (const t of textes(pages + flow)) {
      expect(t, t).not.toContain('(s)');
      expect(t.replace(/règles? de la méthode/gi, ''), t).not.toMatch(/\brègles?\b/i);
      expect(t).not.toContain('Expression_Besoin');
    }
  });
});
