/**
 * NOV-01 (audit du 21/12/2026) : la note de cadrage par le bouton évident.
 * - `sheetGaps` : rubriques vides de la fiche projet reprises par un modèle (valeurs simples `project.fields.*` et la
 *   description), dans l'ordre de la fiche, chacune une fois, avec leur section ; listes et sections « à rédiger » ignorées.
 * - Fenêtre « Générer un document » sans modèle prêt : le chemin qui aboutit (« Créer une note de cadrage »), ni liste vide ni
 *   bouton « Générer » grisé ; sans fournisseur du geste, seule la phrase.
 * Rendu statique (`react-dom/server`) ; l'enchaînement complet se prouve à l'e2e (`nov01-note-cadrage.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Binding } from '../../src/core/contracts/api/documents';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const { simpleMethod } = await import('../../src/core/methods/builtin');
const { isEmptyValue, sectionToOpen, sheetGaps, sheetSectionAnchor } = await import('../../src/renderer/features/documents/sheet-gaps');
const { MOTS } = await import('../../src/renderer/features/documents/mots-modeles');

const scalar = (slot: string, source: string): Binding => ({ slot, kind: 'scalar', source, label: slot });

describe('sheetGaps', () => {
  const fieldKeys = simpleMethod.projectFields.map((f) => f.key);
  const bindings: Binding[] = [
    scalar('description', 'project.description'),
    ...fieldKeys.map((k) => scalar(k, `project.fields.${k}`)),
    scalar('nom', 'project.name'),
    scalar('section', 'redaction.texte'),
    { slot: 'risques', kind: 'list', typeKey: 'risque', label: 'Risques', filter: 'all', columns: [] },
  ];

  it('fiche vide : chaque rubrique reliée, une fois, dans l’ordre de la fiche, description en tête', () => {
    const gaps = sheetGaps(simpleMethod, { description: '', fields: {} }, [...bindings, ...bindings]);
    expect(gaps[0]).toEqual({ key: 'description', label: 'Description', section: null, collapsed: false });
    const computed = new Set(simpleMethod.projectFields.filter((f) => f.formula).map((f) => f.key));
    expect(gaps.slice(1).map((g) => g.key).sort()).toEqual(fieldKeys.filter((k) => !computed.has(k)).sort());
    expect(new Set(gaps.map((g) => g.key)).size).toBe(gaps.length);
  });

  it('les rubriques du cadrage portent leur section (dépliée à l’arrivée sur la fiche)', () => {
    const gaps = sheetGaps(simpleMethod, { description: 'x', fields: {} }, bindings);
    const cadrage = simpleMethod.projectForm?.sections.find((s) => s.collapsed);
    expect(cadrage).toBeDefined();
    const inCadrage = gaps.filter((g) => cadrage!.fields.includes(g.key));
    expect(inCadrage.length).toBeGreaterThan(0);
    expect(inCadrage.every((g) => g.section === cadrage!.key && g.collapsed)).toBe(true);
    // « Objectifs » (section « Le projet », dépliée) vient avant, mais c'est « Cadrage », repliée, qui s'ouvre.
    expect(gaps[0]!.collapsed).toBe(false);
    expect(sectionToOpen(gaps)).toBe(cadrage!.key);
    expect(sectionToOpen(gaps.filter((g) => !g.collapsed))).toBe(gaps[0]!.section);
    expect(sectionToOpen([{ key: 'description', label: 'Description', section: null, collapsed: false }])).toBeNull();
    expect(sheetSectionAnchor(cadrage!.key)).toBe(`fiche-section:${cadrage!.key}`);
  });

  it('une rubrique remplie, un nom ou une section « à rédiger » ne sont jamais signalés', () => {
    const first = simpleMethod.projectFields.find((f) => f.type === 'longtext' && !f.formula)!;
    const gaps = sheetGaps(simpleMethod, { description: 'Contexte', fields: { [first.key]: 'Rempli' } }, bindings);
    expect(gaps.map((g) => g.key)).not.toContain(first.key);
    expect(gaps.map((g) => g.key)).not.toContain('description');
    expect(gaps.map((g) => g.key)).not.toContain('name');
    expect(sheetGaps(simpleMethod, { description: '', fields: {} }, [scalar('a', 'redaction.texte'), scalar('b', 'project.fields.inconnu')])).toEqual([]);
  });

  it('valeur vide : absente, nulle, blanche, liste vide ; 0 et faux sont des valeurs', () => {
    expect([undefined, null, '  ', []].every((v) => isEmptyValue(v as never))).toBe(true);
    expect([0, false, 'a', ['x']].some((v) => isEmptyValue(v as never))).toBe(false);
  });

  it('phrase de l’avertissement, au singulier et au pluriel', () => {
    expect(MOTS.rubriquesVides(1, 'Note de cadrage')).toBe('Une rubrique de la fiche projet reprise par « Note de cadrage » est vide : la remplir maintenant ?');
    expect(MOTS.rubriquesVides(12, 'Note de cadrage')).toBe('12 rubriques de la fiche projet reprises par « Note de cadrage » sont vides : les remplir maintenant ?');
  });

  it('fenêtre « Générer un document » : la phrase compte et nomme les rubriques, trois au plus quand il y en a beaucoup', () => {
    expect(MOTS.rubriquesVidesModele(['Contexte'])).toBe('Une rubrique de la fiche projet reprise par ce modèle est vide : Contexte.');
    expect(MOTS.rubriquesVidesModele(['Contexte', 'Besoin'])).toBe('2 rubriques de la fiche projet reprises par ce modèle sont vides : Contexte, Besoin.');
    expect(MOTS.rubriquesVidesModele(['A', 'B', 'C', 'D', 'E'])).toBe('5 rubriques de la fiche projet reprises par ce modèle sont vides : A, B, C et 2 autres.');
  });
});

describe('fenêtre « Générer un document » sans modèle prêt', async () => {
  const { ToastProvider } = await import('../../src/renderer/components/toast');
  const { GenerateDialog } = await import('../../src/renderer/features/documents/GenerateDialog');
  const ctx = { project: { id: 'p', status: 'active', methodKey: 'builtin.simple' }, method: { definition: simpleMethod }, items: [] } as never;
  // Rendu statique : la liste des modèles n'est pas encore lue ; on vérifie que les mots du chemin existent et que la fenêtre se rend.
  it('se rend sans erreur avec et sans fournisseur du geste', () => {
    for (const onPrepare of [undefined, () => undefined]) {
      const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(GenerateDialog, { ctx, onClose: () => undefined, onDone: () => undefined, onPrepare })));
      expect(html).toContain('Générer un document');
    }
  });
  it('les mots de l’impasse mènent au modèle fourni, pas à une autre rubrique sans lien', () => {
    expect(MOTS.aucunModele).toContain('note de cadrage');
    expect(MOTS.creerNoteCadrage).toBe('Créer une note de cadrage');
    expect(MOTS.creerLivrable).toBe('Créer un livrable (note de cadrage…)');
  });
});

describe('copie prête pour une version plus récente que celle du projet (relecture)', async () => {
  const { otherVersionMessage } = await import('../../src/renderer/features/documents/create-deliverable-steps');
  it('dit aussi de faire passer le projet à la version du modèle', () => {
    const m = otherVersionMessage('PV (copie)', '1.14.0', '1.13.0', ['Champ absent.']);
    expect(m).toContain('« Nouvelle version »');
    expect(m).toContain('Ou bien faites passer ce projet à la version 1.14.0 de sa méthode');
  });
  it('modèle prêt pour une version plus ancienne : nouvelle version du modèle seulement, comme avant', () => {
    const m = otherVersionMessage('PV (copie)', '1.12.0', '1.13.0', ['Champ absent.']);
    expect(m).toContain('« Nouvelle version »');
    expect(m).not.toContain('Ou bien');
  });
});
