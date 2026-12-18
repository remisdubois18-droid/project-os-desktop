/**
 * E1-METHODE-GUIDEE, étape 3b (texte de publication et abandon d'UC-13) — preuves **unitaires** : constantes et fonctions pures de
 * `mots-methodes.ts`, rendu statique du dialogue de publication, lecture du source. Ce qui demande un geste (abandon seulement après la
 * confirmation, rappel après modification dans l'éditeur réel) se prouve à l'e2e (`tests/e2e/e-methode-essai.spec.ts`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { simulateMethod } from '../../src/core/studio/simulation';
import draftEditorSource from '../../src/renderer/features/studio/DraftEditor.tsx?raw';
import publishDialogSource from '../../src/renderer/features/studio/PublishDialog.tsx?raw';
import studioPageSource from '../../src/renderer/features/studio/StudioPage.tsx?raw';
import trialPanelSource from '../../src/renderer/features/studio/TrialPanel.tsx?raw';
import { withoutTags } from '../helpers/texte-html';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const words = await import('../../src/renderer/features/studio/mots-methodes');
const { PublishDialog } = await import('../../src/renderer/features/studio/DraftEditor');

const GLOSSARY = /workflow|\btraits?\b|clé technique|opérande|dérogation|empreinte|portée|\bpack\b|\bStudio\b/i;
const flat = (html: string) => withoutTags(html).replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&');
const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('texte de publication dit en clair', () => {
  it('le texte du choix 9, mot pour mot', () => {
    expect(words.PUBLISH_TEXT).toBe(
      'La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas.',
    );
    expect(words.PUBLISH_PARTS.strong).toBe('irréversible');
    expect(`${words.PUBLISH_PARTS.before}${words.PUBLISH_PARTS.strong}${words.PUBLISH_PARTS.after}`).toBe(words.PUBLISH_TEXT);
  });
  it('dit ce qui reste possible, sans mot du glossaire ni « (s) »', () => {
    expect(words.PUBLISH_TEXT).toContain('ne peut plus être modifiée');
    expect(words.PUBLISH_TEXT).not.toContain('mettre de côté'); // SM-11 : le texte d'E11 ne parle plus de mise de côté
    expect(words.PUBLISH_TEXT).toContain('nouvelle version');
    for (const text of [words.PUBLISH_TEXT, words.NO_TRIAL_REMINDER, words.TRY_FIRST_LABEL, words.TRY_LABEL, words.ABANDON_LABEL, words.PUBLISH_FORBIDDEN]) {
      expect(text).not.toMatch(GLOSSARY);
      expect(text).not.toMatch(/\(s\)/);
    }
  });
  it('le refus de publier dit que c’est réservé aux administrateurs', () => {
    expect(words.publishErrorMessage({ code: 'FORBIDDEN', message: 'Droit refusé.' })).toBe(words.PUBLISH_FORBIDDEN);
    expect(words.PUBLISH_FORBIDDEN).toContain('réservé aux administrateurs');
    expect(words.publishErrorMessage({ code: 'VALIDATION', message: 'Autre chose.' })).toBe('Autre chose.');
  });
});

describe('rappel d’essai : rattaché à la définition essayée, jamais à la session', () => {
  const def = (): MethodDefinition => structuredClone(simpleMethod_1_6_0);
  it('présent tant que la définition à publier n’est pas celle de la dernière définition ouverte dans l’essai', () => {
    expect(words.needsTrialReminder(def(), null)).toBe(true);
  });
  it('absent juste après un essai', () => {
    const d = def();
    expect(words.needsTrialReminder(d, words.triedMark(d))).toBe(false);
    // Même contenu, autre objet, autre ordre de propriétés : toujours essayé (forme canonique).
    const reordered = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(d).reverse()))) as MethodDefinition;
    expect(words.needsTrialReminder(reordered, words.triedMark(d))).toBe(false);
  });
  it('de nouveau présent après une modification', () => {
    const d = def();
    const mark = words.triedMark(d);
    const changed = { ...d, description: `${d.description} Modifiée.` };
    expect(words.needsTrialReminder(changed, mark)).toBe(true);
    // Revenir à la définition essayée supprime le rappel.
    expect(words.needsTrialReminder(d, mark)).toBe(false);
    // Un nouvel essai de la définition modifiée l'efface.
    expect(words.needsTrialReminder(changed, words.triedMark(changed))).toBe(false);
  });
});

describe('confirmation d’abandon : une seule constante, reprise partout', () => {
  it('texte exact, une seule confirmation, un seul libellé', () => {
    expect(words.ABANDON_LABEL).toBe('Archiver ce brouillon…');
    expect(words.abandonConfirm('Structure', '1.0.0')).toBe('Archiver le brouillon « Structure » v1.0.0 ? Il quitte la liste des méthodes ; rien n’est effacé : vous pourrez le restaurer depuis « Brouillons archivés ». Les versions publiées ne sont pas touchées.');
    expect(words.abandonCatalogName('Structure', '1.0.0')).toBe('Archiver le brouillon « Structure » v1.0.0');
  });
  it('le catalogue, l’éditeur et l’essai l’appellent (lecture du source) ; l’ancienne phrase et l’ancien libellé ont disparu', () => {
    // Le catalogue et l'essai gardent la confirmation simple ; l'éditeur ouvre la fenêtre d'archivage (motif facultatif, SM-11).
    for (const [file, source] of [['StudioPage.tsx', studioPageSource], ['TrialPanel.tsx', trialPanelSource]] as const) expect(source, file).toMatch(/abandonConfirm\(/);
    expect(draftEditorSource).toContain('ArchiveDraftDialog');
    for (const [file, source] of [['StudioPage.tsx', studioPageSource], ['DraftEditor.tsx', draftEditorSource], ['TrialPanel.tsx', trialPanelSource]] as const) {
      expect(source, file).not.toContain('Cette action est définitive');
    }
    expect(studioPageSource).toContain('abandonCatalogName(');
    expect(studioPageSource).not.toMatch(/Supprimer le brouillon/);
    expect(draftEditorSource).toContain('ABANDON_LABEL');
    expect(trialPanelSource).toContain('ABANDON_LABEL');
    // SM-11 : plus aucun appel qui supprime. Le catalogue (après sa confirmation) relit l'empreinte puis archive ; l'éditeur (`abandon`,
    // appelé depuis la fenêtre d'archivage ou la confirmation de l'essai) archive avec l'empreinte lue ; l'essai n'appelle jamais l'API.
    expect(studioPageSource).not.toContain('methods.deleteDraft');
    expect(draftEditorSource).not.toContain('methods.deleteDraft');
    expect(studioPageSource.match(/\bcall\('methods\.archiveDraft'/g)?.length).toBe(1);
    expect(draftEditorSource).toMatch(/const abandon = async \(reason = '', afterSave = false\) => \{[\s\S]*?methods\.archiveDraft/);
    expect(trialPanelSource).not.toMatch(/deleteDraft/);
  });
  it('le nom du bouton de publication et le mot « irréversible » ne changent pas (14 essais e2e les cliquent)', () => {
    // SM-10 : la fenêtre de publication vit dans PublishDialog.tsx ; son bouton garde « Publier définitivement la version ‹v› »
    // (ARB-I-11, `publishButtonLabel`, testé dans tests/unit/sm10-issue-text.test.ts) et la liste « erreur(s) de validation »
    // est remplacée par la liste des problèmes d'ARB-I-28 (`ProblemSummary`).
    expect(publishDialogSource).toContain('publishButtonLabel(def.version');
    expect(publishDialogSource).toContain('PUBLISH_PARTS.strong');
    expect(draftEditorSource).toContain('Validation : aucune erreur bloquante.');
    expect(publishDialogSource).toContain('Simulation : aucune alerte.');
    expect(draftEditorSource).toContain('ProblemSummary');
  });
});

describe('dialogue de publication rendu', () => {
  const def = structuredClone(simpleMethod_1_6_0);
  const render = (reminder: boolean) =>
    renderToStaticMarkup(
      createElement(PublishDialog, {
        def,
        issues: [],
        impact: [],
        impactError: null,
        report: simulateMethod(def),
        busy: false,
        error: null,
        reminder,
        onCancel: () => undefined,
        onConfirm: () => undefined,
        onTryFirst: () => undefined,
      }),
    );
  it('le texte en clair, « irréversible » en gras, le bouton gardé', () => {
    const html = render(false);
    expect(flat(html)).toContain(words.PUBLISH_TEXT);
    expect(html).toContain('<strong>irréversible</strong>');
    expect(plain(html)).toContain('Publier définitivement la version 1.6.0');
    expect(plain(html)).toContain('Validation : aucune erreur bloquante.');
    expect(plain(html)).toContain('Simulation : aucune alerte.');
  });
  it('le rappel d’essai avec « Essayer d’abord », jamais bloquant', () => {
    const html = render(true);
    expect(plain(html)).toContain(words.NO_TRIAL_REMINDER);
    expect(plain(html)).toContain('Essayer d’abord');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Publier définitivement/);
    expect(plain(render(false))).not.toContain(words.NO_TRIAL_REMINDER);
  });
});
