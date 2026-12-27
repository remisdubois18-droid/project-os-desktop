/**
 * SM-19 — Câblage des écrans du modèle de document : la fiche d'un document attendu du Studio propose « Modèle de document » et
 * écrit par `documents.setDeliverableTemplate` ; l'écran de génération liste les modèles qui servent le projet et dit d'où vient un
 * modèle hérité. Lecture des sources (les gestes se prouvent à l'e2e `sm19-modele-document.spec.ts`). Aucune clé à l'écran.
 */
import { describe, expect, it } from 'vitest';
import generateSource from '../../src/renderer/features/documents/GenerateDialog.tsx?raw';
import deliverablesSource from '../../src/renderer/features/studio/DeliverableTemplate.tsx?raw';

describe('SM-19 — fiche d’un document attendu (Studio)', () => {
  it('propose « Modèle de document » et écrit le lien par le module Documents', () => {
    expect(deliverablesSource).toContain('Modèle de document');
    expect(deliverablesSource).toContain('documents.setDeliverableTemplate');
    expect(deliverablesSource).toContain('templateChoices');
  });
  it('ne met le lien ni dans la définition ni à l’écran sous forme de clé', () => {
    expect(deliverablesSource).not.toMatch(/template(Id|_id)?\s*:\s*[^,}]*\bonChange\b/);
    expect(deliverablesSource).not.toContain('{t.id}</');
  });
});

describe('SM-19 — écran de génération', () => {
  it('liste les modèles qui servent le projet (propres et hérités), pas seulement ceux de sa clé', () => {
    expect(generateSource).toContain('projectId: ctx.project.id');
    expect(generateSource).not.toContain("call('documents.listTemplates', { methodKey: ctx.project.methodKey })");
  });
  it('dit « Modèle de la méthode d’origine « ‹nom› » » pour un modèle hérité', () => {
    expect(generateSource).toContain('originLine');
  });
});
