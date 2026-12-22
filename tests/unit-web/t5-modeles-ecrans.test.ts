/**
 * T5b, étape 7 (UC-16, UC-37) — fenêtres des modèles de carte, bouton « Garder comme modèle de carte » de la fiche et entrées de menu, rendu
 * statique, et phrases exactes. Le comportement (clics, focus, archivage, création) est prouvé par `tests/e2e/t5-modeles.spec.ts` et
 * `t5-modeles-creation`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BoardTemplateRecord } from '../../src/core/contracts/api/boards';
import { boardMenuEntries, columnMenuEntries, type BoardMenuState, type ColumnMenuState } from '../../src/core/domain/board-menu';
import { CardReuseView, SaveTemplateDialog, type CardReuseViewProps } from '../../src/renderer/features/projects/CardReuse';
import { KanbanFromTemplateDialog, type KanbanFromTemplateDialogProps } from '../../src/renderer/features/projects/views/KanbanFromTemplateDialog';
import { KanbanTemplatesDialog, type KanbanTemplatesDialogProps } from '../../src/renderer/features/projects/views/KanbanTemplatesDialog';
import * as M from '../../src/renderer/features/projects/views/kanban-template-messages';
import { BOARD_ENTRY, COLUMN_ENTRY } from '../../src/renderer/features/projects/views/kanban-menu-messages';

const tpl = (over: Partial<BoardTemplateRecord> = {}): BoardTemplateRecord => ({
  id: '00000000-0000-4000-8000-000000000001', typeKey: 'action', title: 'Compte rendu', usable: true, fields: {}, labelNames: ['Urgent'], entries: ['a', 'b'],
  createdAt: '2026-11-02T00:00:00.000Z', createdBy: 'Camille', archivedAt: null, archivedBy: null, ...over,
});
const list = (props: Partial<KanbanTemplatesDialogProps> = {}) =>
  renderToStaticMarkup(createElement(KanbanTemplatesDialog, { templates: [], loading: false, failed: false, canManage: true, typeLabel: () => 'Action', onArchive: async () => undefined, onRestore: async () => undefined, onClose: () => undefined, ...props }));
const fromT = (props: Partial<KanbanFromTemplateDialogProps> = {}) =>
  renderToStaticMarkup(createElement(KanbanFromTemplateDialog, { columnLabel: 'À faire', templates: [tpl()], typeLabel: () => 'Action', hasSteps: () => false, limitNote: null, create: async () => ({ sentences: [], created: true }), onClose: () => undefined, ...props }));

describe('phrases des modèles de carte (exactes)', () => {
  it('ce que garde un modèle, ce qu’on ne fait pas, les entrées de menu', () => {
    expect(M.TEMPLATE_HELP).toBe('Un modèle de carte garde le titre, les champs saisis, les étiquettes (par leur nom) et les cases de la liste à cocher d’une carte, à la suite dans une seule liste « Liste à cocher » (les titres des listes ne sont pas gardés). Il appartient à ce projet et suit le fichier du projet. Une étiquette renommée ou retirée n’est pas posée.');
    expect(M.TEMPLATE_NO_EDIT).toBe('Un modèle de carte ne se modifie pas : enregistrez-en un nouveau, puis archivez l’ancien.');
    expect(BOARD_ENTRY.templates).toBe('Modèles de carte…');
    expect(COLUMN_ENTRY.fromTemplate).toBe('Ajouter une carte depuis un modèle…');
    expect(M.SAVE_BUTTON).toBe('Garder comme modèle de carte');
  });
  it('résultats : étiquettes non retrouvées nommées entières, limite, rangement, filtre', () => {
    expect(M.fromTemplateMissingLabels(['Client'])).toBe('Cette étiquette n’existe plus et n’a pas été posée : « Client ».');
    expect(M.fromTemplateMissingLabels(['Client', 'Urgent'])).toBe('Ces étiquettes n’existent plus et n’ont pas été posées : « Client », « Urgent ».');
    expect(M.fromTemplateLimit('À faire', 5, 5)).toBe('La colonne « À faire » compte 5 cartes sur 5 : y ajouter une carte dépasse sa limite. Vous pouvez la créer quand même.');
    expect(M.fromTemplateDone('A-7')).toBe('Carte créée : A-7.');
    expect(M.fromTemplateHidden('A-7')).toBe('A-7 a été créée, mais le filtre la masque.');
    expect(M.templateSummary('Action', 2, 1)).toBe('Action · 2 cases · 1 étiquette');
    expect(M.templateSummary('Action', 0, 0)).toBe('Action');
  });
  it('un nom de colonne cité est entier ou coupé de façon idempotente ; « modèle » est toujours « modèle de carte » ; aucun jargon', () => {
    const cut = M.fromTemplateTitle('é'.repeat(80));
    expect(cut).toBe(M.fromTemplateTitle(cut.slice('Ajouter une carte depuis un modèle dans « '.length, -' »'.length)));
    const texts = [M.TEMPLATE_HELP, M.TEMPLATE_NO_EDIT, M.TEMPLATES_NONE, M.TEMPLATE_UNUSABLE, M.FROM_TEMPLATE_BOTTOM, M.FROM_TEMPLATE_STEPS, M.FROM_TEMPLATE_NONE, M.SAVE_SAVE_FIRST, M.SAVE_LABELS_UNREAD, M.SAVE_ENTRIES_UNREAD, M.TEMPLATES_READ_ONLY].join(' ');
    expect(texts).not.toMatch(/\bcopie\b/i);
    expect(texts).not.toMatch(/workflow|objet|trait\b|Studio|dérogation|supprim/i);
    for (const sentence of [M.TEMPLATES_NONE, M.TEMPLATES_ARCHIVED, M.FROM_TEMPLATE_NONE]) expect(sentence.replace(/modèle de carte|modèles de carte|Modèles de carte|Modèles archivés|Garder comme modèle de carte/g, '')).not.toMatch(/modèle/i);
  });
});

describe('fenêtre « Modèles de carte… »', () => {
  it('liste vide : phrases d’aide, section archivés, bouton Fermer ; pas de bouton Archiver', () => {
    const out = list();
    expect(out).toContain('>Modèles de carte<');
    expect(out).toContain(M.TEMPLATE_HELP);
    expect(out).toContain(M.TEMPLATE_NO_EDIT);
    expect(out).toContain('data-testid="templates-empty"');
    expect(out).toContain('>Modèles archivés<');
    expect(out).not.toContain('template-archive');
  });
  it('actifs avec « Archiver » (nom accessible avec le titre), archivés avec « Restaurer » ; titre hostile affiché comme texte', () => {
    const hostile = tpl({ id: '00000000-0000-4000-8000-000000000003', title: '<img src=x onerror=alert(1)>' });
    const out = list({ templates: [tpl(), hostile, tpl({ id: '00000000-0000-4000-8000-000000000002', title: 'Ancien', archivedAt: '2026-11-02T01:00:00.000Z', archivedBy: 'Camille' })] });
    expect(out).toContain('aria-label="Archiver le modèle de carte « Compte rendu »"');
    expect(out).toContain('aria-label="Restaurer le modèle de carte « Ancien »"');
    expect(out).toContain('Action · 2 cases · 1 étiquette');
    expect(out).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(out).not.toContain('<img');
    expect(out).toContain('data-testid="templates-archived"');
  });
  it('lecture seule : aucune commande, une phrase le dit ; chargement et échec dits ; un modèle illisible dit de l’enregistrer de nouveau', () => {
    const ro = list({ templates: [tpl()], canManage: false });
    expect(ro).toContain('data-testid="templates-readonly"');
    expect(ro).toContain(M.TEMPLATES_READ_ONLY);
    expect(ro).not.toContain('template-archive');
    expect(list({ templates: null, loading: true })).toContain(M.TEMPLATES_LOADING);
    const failed = list({ templates: null, failed: true });
    expect(failed).toContain('role="alert"');
    expect(failed).toContain(M.TEMPLATES_FAILED);
    expect(list({ templates: [tpl({ usable: false })] })).toContain(M.TEMPLATE_UNUSABLE);
  });
});

describe('fenêtre « Ajouter une carte depuis un modèle… »', () => {
  it('choix du modèle (type, cases, étiquettes), titre prérempli et modifiable, phrase du bas de colonne, Créer la carte', () => {
    const out = fromT({ templates: [tpl(), tpl({ id: '00000000-0000-4000-8000-000000000002', title: 'Autre' })] });
    expect(out).toContain('Ajouter une carte depuis un modèle dans « À faire »');
    expect(out).toContain('Compte rendu — Action · 2 cases · 1 étiquette');
    expect(out).toContain('value="Compte rendu"');
    expect(out).toContain(M.FROM_TEMPLATE_BOTTOM);
    expect(out).not.toContain(M.FROM_TEMPLATE_STEPS);
    expect(out).toContain('>Créer la carte<');
    expect(out).toContain('data-testid="from-template-choice"');
  });
  it('type à étapes : la phrase de l’étape de départ ; colonne à sa limite : la limite est dite dans la fenêtre, sans bouton de refus', () => {
    expect(fromT({ hasSteps: () => true })).toContain(M.FROM_TEMPLATE_STEPS);
    const limited = fromT({ limitNote: M.fromTemplateLimit('À faire', 3, 3) });
    expect(limited).toContain('data-testid="from-template-limit"');
    expect(limited).toContain('dépasse sa limite');
    expect(limited).toContain('data-testid="from-template-create"');
  });
  it('aucun modèle utilisable dans ce tableau : la phrase le dit, le bouton Créer la carte est inactif', () => {
    const out = fromT({ templates: [] });
    expect(out).toContain('data-testid="from-template-none"');
    expect(out).toMatch(/<button[^>]*disabled[^>]*data-testid="from-template-create"/);
  });
});

describe('fiche : « Garder comme modèle de carte »', () => {
  const base: CardReuseViewProps = { archived: false, hasSteps: false, dirty: false, busy: false, outcome: null, onCopy: () => undefined, onClose: () => undefined };
  const view = (over: Partial<CardReuseViewProps> = {}) => renderToStaticMarkup(createElement(CardReuseView, { ...base, ...over }));
  it('proposé avec le droit seulement ; inactif tant que la carte a des modifications non enregistrées, avec la raison', () => {
    expect(view()).not.toContain('card-reuse-save');
    const out = view({ canSave: true, onSave: () => undefined });
    expect(out).toContain('data-testid="card-reuse-save"');
    expect(out).toContain('>Garder comme modèle de carte<');
    const dirty = view({ canSave: true, onSave: () => undefined, dirty: true });
    expect(dirty).toContain('Une saisie n’est pas encore enregistrée : la copie reprend l’état enregistré.');
    expect(dirty).toContain('id="card-reuse-save-why"');
    expect(dirty).toContain('Le modèle de carte reprend lui aussi l’état enregistré.');
    expect(view({ dirty: true })).not.toContain('card-reuse-save-why');
    expect(view({ archived: true, canSave: true })).not.toContain('card-reuse-save');
    expect(view({ canSave: true, saveMessage: 'Modèle de carte enregistré.' })).toContain('data-testid="card-reuse-save-status"');
  });
  it('petite fenêtre : un seul champ, le nom du modèle (titre de la future carte), prérempli', () => {
    const out = renderToStaticMarkup(createElement(SaveTemplateDialog, { initialName: 'Titre de la carte', save: async () => '', onDone: () => undefined, onCancel: () => undefined }));
    expect(out).toContain('Garder comme modèle de carte');
    expect(out).toContain('value="Titre de la carte"');
    expect(out.match(/<input /g)).toHaveLength(1);
    expect(out).toContain('>Enregistrer<');
  });
});

describe('entrées de menu (modèle pur)', () => {
  const board: BoardMenuState = { status: 'active', canColumns: false, copy: false, canLabels: false, canClose: false, canReopen: false };
  const column: ColumnMenuState = { provisional: false, locked: false, canRename: false, canAddTop: false, canLimit: false };
  it('« Modèles de carte… » : projet actif, hors copie reçue, droit de lecture acquis ; absente sinon', () => {
    expect(boardMenuEntries({ ...board, canTemplates: true })).toContain('templates');
    expect(boardMenuEntries(board)).not.toContain('templates');
    expect(boardMenuEntries({ ...board, canTemplates: true, copy: true })).not.toContain('templates');
    expect(boardMenuEntries({ ...board, canTemplates: true, status: 'closed' })).not.toContain('templates');
    expect(boardMenuEntries({ ...board, canTemplates: true, status: 'archived' })).not.toContain('templates');
  });
  it('« Ajouter une carte depuis un modèle… » : après « Ajouter une carte en haut », absente en lecture seule, sur la colonne provisoire et sans droit', () => {
    expect(columnMenuEntries({ ...column, canAddTop: true, canFromTemplate: true })).toEqual(['addTop', 'fromTemplate']);
    expect(columnMenuEntries(column)).toEqual([]);
    expect(columnMenuEntries({ ...column, canFromTemplate: true, locked: true })).toEqual([]);
    expect(columnMenuEntries({ ...column, canFromTemplate: true, provisional: true })).toEqual([]);
  });
});
