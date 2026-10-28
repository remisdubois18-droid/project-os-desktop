/**
 * B2 (UC-24) — champs et contrôle visibles depuis l'espace des modèles : rendu statique de `FieldControlsView`
 * (affichage seulement : aucun bouton qui écrive). La garde de sortie, le lien vers « Méthodes » et le panneau d'un
 * modèle publié se prouvent à l'e2e (`b2-modeles-champs.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FieldControlsView } from '../../src/renderer/features/documents/FieldControlsPanel';
import { champsMethod } from '../fixtures/modeles-champs/method';

const fields = champsMethod().objectTypes.find((t) => t.key === 'note')!.fields;
const view = (over: Partial<Parameters<typeof FieldControlsView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(FieldControlsView, {
      methodKey: 'test.documents',
      methodName: 'Méthode de test documentaire',
      methodVersion: '1.0.0',
      typeLabel: 'Note',
      fields,
      usedKeys: ['nature', 'echeance'],
      onOpenMethods: () => undefined,
      ...over,
    }),
  );

describe('panneau des champs', () => {
  it('tableau Champ / Type / Obligatoire / Valeurs permises / Utilisé par le modèle', () => {
    const html = view();
    for (const th of ['Champ', 'Type', 'Obligatoire', 'Valeurs permises', 'Utilisé par le modèle']) expect(html).toContain(`>${th}<`);
    expect(html).toContain('Nature');
    expect(html).toContain('Liste (un choix)');
    expect(html).toContain('Information, Décision');
    expect(html).toContain('de 0 à 1000');
    expect(html).toContain('calculé');
  });

  it('dit de quelle méthode et de quelle version viennent les réglages, et le sort d’un projet resté sur une version plus ancienne', () => {
    const html = view();
    expect(html).toContain('Ces réglages viennent de la méthode « Méthode de test documentaire » (version 1.0.0).');
    expect(html).toContain('Un projet resté sur une version plus ancienne de la méthode suit les réglages de sa propre version.');
  });

  it('méthode de l’espace : nouvelle version, sans copie', () => {
    const html = view();
    expect(html).toContain('nouvelle version de la méthode');
    expect(html).toContain('sans la copier');
    expect(html).not.toContain('copiez la méthode');
  });

  it('méthode fournie ou prête à l’emploi : copie, projets passés à la copie, modèles copiés vers la copie', () => {
    const html = view({ methodKey: 'builtin.simple', methodName: 'Projet simple' });
    expect(html).toContain('copiez la méthode');
    expect(html).toContain('autre nom');
    expect(html).toContain('passez vos projets à la copie');
    expect(html).toContain('copiez les modèles vers la copie');
    expect(html).toContain('« Relier automatiquement »');
  });

  it('un seul bouton : « Régler ces champs dans Méthodes » ; rien qui écrive', () => {
    const html = view();
    expect(html).toContain('Régler ces champs dans Méthodes');
    expect((html.match(/<button/g) ?? []).length).toBe(1);
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<select');
  });

  it('modèle sans méthode : invite à la choisir', () => {
    const html = renderToStaticMarkup(createElement(FieldControlsView, { methodKey: null, methodName: null, methodVersion: null, typeLabel: null, fields: [], usedKeys: [], onOpenMethods: () => undefined }));
    expect(html).toContain('Choisissez la méthode pour voir les champs à remplir');
    expect(html).not.toContain('<table');
  });

  it('aucun mot interne ni clé technique', () => {
    const html = view();
    for (const mot of ['Studio', 'trait', 'rattachement', 'doc.fields', 'enum', 'multienum', 'test.documents', '(s)']) expect(html, mot).not.toContain(mot);
  });
});

describe('résumé de « Relier automatiquement »', () => {
  it('rendu : champs reliés, ambigus, non comparables, restants ; aucun mot interne', async () => {
    const { AutoBindSummary } = await import('../../src/renderer/features/documents/FieldControlsPanel');
    const result = {
      bindings: [],
      linked: [{ slot: 'redacteur', source: 'doc.fields.redacteur', label: 'Note — Rédacteur' }],
      ambiguous: [{ slot: 'description', choices: ['Projet — Description', 'Note — Description'] }],
      notComparable: ['日本語'],
      remaining: ['projet', 'objectif'],
      already: [],
      lists: [],
    };
    const html = renderToStaticMarkup(createElement(AutoBindSummary, { result }));
    expect(html).toContain('1 champ relié.');
    expect(html).toContain('À relier vous-même : projet, objectif.');
    expect(html).toContain('Ces champs ne peuvent pas être reliés automatiquement : 日本語.');
    expect(html).toContain('role="status"');
    expect(html).toContain('Rien n’est enregistré tant que vous ne cliquez pas sur « Enregistrer les correspondances ».');
    for (const mot of ['Studio', 'rattachement', 'emplacement', '(s)', 'doc.fields']) expect(html, mot).not.toContain(mot);
  });
});
