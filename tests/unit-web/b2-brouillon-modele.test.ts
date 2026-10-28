/**
 * B2 (UC-23) — corriger un brouillon de modèle : orchestration pure de `replace-draft.ts` avec un `call` simulé (ordre
 * exact inspection → import → liens → abandon, arrêts avant toute écriture, échec après l'import) et phrases de
 * `TemplateFileActions.tsx` (rendu statique). Les clics et la fenêtre du système se prouvent à l'e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { keptBindings } from '../../src/core/documents/auto-bindings';
import { DraftConsultNote, DraftCorrectionAdvice } from '../../src/renderer/features/documents/TemplateFileActions';
import { replaceDraft } from '../../src/renderer/features/documents/replace-draft';

const scalar = (slot: string, source = 'project.name') => ({ slot, kind: 'scalar' as const, source, label: slot });
const list = (slot: string) => ({ slot, kind: 'list' as const, typeKey: 'action', label: slot, filter: 'all' as const, columns: [] });
const draft = { id: 'v-old', bindings: [scalar('projet'), scalar('objectif', 'project.fields.objectif'), list('actions'), scalar('disparu')] };
const template = { id: 't-old', name: 'Note', description: 'Ma note', methodKey: 'm', typeKey: 'note', scope: 'private' as const };
const imported = (slots: { slot: string; kind: 'scalar' | 'list' }[]) => ({ id: 't-new', versions: [{ id: 'v-new', slots }] });

function fakeCall(over: Record<string, unknown> = {}) {
  const calls: [string, unknown][] = [];
  const call = vi.fn(async (method: string, params: unknown) => {
    calls.push([method, params]);
    if (method in over) {
      const v = over[method];
      if (v instanceof Error) throw v;
      return v;
    }
    switch (method) {
      case 'documents.inspectFile':
        return { problems: [], activeContent: [], slots: [] };
      case 'documents.importTemplate':
        return imported([{ slot: 'projet', kind: 'scalar' }, { slot: 'actions', kind: 'scalar' }, { slot: 'nouveau', kind: 'scalar' }]);
      default:
        return null;
    }
  });
  return { call: call as never, calls };
}
const input = (extra: object = {}) => ({ template, draft, sourcePath: '/tmp/corrige.docx', acceptActiveContent: false, ...extra }) as never;

describe('keptBindings : même nom, même nature', () => {
  it('garde les liens des emplacements conservés, écarte ceux dont le nom ou la nature a changé', () => {
    const slots = [{ slot: 'projet', kind: 'scalar' }, { slot: 'actions', kind: 'scalar' }, { slot: 'objectif', kind: 'scalar' }];
    expect(keptBindings(draft.bindings as never, slots)).toEqual([draft.bindings[0], draft.bindings[1]]);
    expect(keptBindings([], slots)).toEqual([]);
  });
});

describe('remplacer le fichier d’un brouillon', () => {
  it('ordre exact : inspection, import d’un modèle neuf, liens repris, abandon de l’ancien ; liens seulement pour même nom et même nature', async () => {
    const { call, calls } = fakeCall();
    const r = await replaceDraft(call, input());
    expect(calls.map(([m]) => m)).toEqual(['documents.inspectFile', 'documents.importTemplate', 'documents.setBindings', 'documents.discardTemplateDraft']);
    expect(calls[1]![1]).toEqual({ sourcePath: '/tmp/corrige.docx', name: 'Note', description: 'Ma note', methodKey: 'm', typeKey: 'note' });
    expect(calls[2]![1]).toEqual({ versionId: 'v-new', bindings: [draft.bindings[0]] });
    expect(calls[3]![1]).toEqual({ versionId: 'v-old' });
    expect(r).toMatchObject({ ok: true, templateId: 't-new', versionId: 'v-new', keptLinks: 1 });
  });

  it('modèle de la bibliothèque : l’import reste dans la bibliothèque (sans méthode)', async () => {
    const { call, calls } = fakeCall();
    await replaceDraft(call, input({ template: { ...template, methodKey: null, typeKey: null, scope: 'library' } }));
    expect(calls[1]![1]).toEqual({ sourcePath: '/tmp/corrige.docx', name: 'Note', description: 'Ma note', library: true });
  });

  it('aucun lien à reprendre : pas d’appel setBindings', async () => {
    const { call, calls } = fakeCall({ 'documents.importTemplate': imported([{ slot: 'autre', kind: 'scalar' }]) });
    await replaceDraft(call, input());
    expect(calls.map(([m]) => m)).toEqual(['documents.inspectFile', 'documents.importTemplate', 'documents.discardTemplateDraft']);
  });

  it('fichier illisible, problème de syntaxe ou contenu actif non accepté : arrêt avant toute écriture', async () => {
    for (const [over, texte] of [
      [{ 'documents.inspectFile': new Error('Ce fichier n’est pas un document Word (.docx) exploitable.') }, 'exploitable'],
      [{ 'documents.inspectFile': { problems: ['Emplacement mal formé : « {{a-b}} »'], activeContent: [], slots: [] } }, 'mal formé'],
      [{ 'documents.inspectFile': { problems: [], activeContent: ['Macros VBA'], slots: [] } }, 'contenu actif'],
    ] as const) {
      const { call, calls } = fakeCall(over);
      const r = await replaceDraft(call, input());
      expect(r).toMatchObject({ ok: false, stage: 'inspect', message: expect.stringContaining(texte) });
      expect(calls.map(([m]) => m)).toEqual(['documents.inspectFile']);
    }
  });

  it('contenu actif accepté (case cochée) : importTemplate reçoit acceptActiveContent et l’orchestration va au bout', async () => {
    const { call, calls } = fakeCall({ 'documents.inspectFile': { problems: [], activeContent: ['Macros VBA'], slots: [] } });
    const r = await replaceDraft(call, input({ acceptActiveContent: true }));
    expect(r.ok).toBe(true);
    expect(calls[1]![1]).toMatchObject({ acceptActiveContent: true });
    expect(calls.map(([m]) => m)).toContain('documents.discardTemplateDraft');
  });

  it('échec de l’import : rien n’a changé', async () => {
    const { call, calls } = fakeCall({ 'documents.importTemplate': new Error('Disque plein.') });
    const r = await replaceDraft(call, input());
    expect(r).toMatchObject({ ok: false, stage: 'import', message: expect.stringContaining('Disque plein.') });
    expect(r.ok === false && r.message).toContain('rien n’a changé');
    expect(calls.map(([m]) => m)).toEqual(['documents.inspectFile', 'documents.importTemplate']);
  });

  it('échec après l’import : les deux modèles restent et le message le dit', async () => {
    for (const failing of ['documents.setBindings', 'documents.discardTemplateDraft']) {
      const { call, calls } = fakeCall({ [failing]: new Error('Connexion perdue.') });
      const r = await replaceDraft(call, input());
      expect(r).toMatchObject({ ok: false, stage: 'after-import', templateId: 't-new' });
      expect(r.ok === false && r.message).toMatch(/les deux modèles existent|deux modèles/);
      expect(calls.map(([m]) => m)).not.toContain('documents.deleteTemplate');
    }
  });
});

describe('phrases', () => {
  it('sous « Consulter » d’un brouillon : récupérer une copie plutôt que d’enregistrer ici', () => {
    expect(renderToStaticMarkup(createElement(DraftConsultNote))).toContain('Pour modifier ce fichier, récupérez-en une copie : l’enregistrer ici le rendrait inutilisable.');
  });

  it('brouillon v2 ou plus : pas de bouton, la marche à suivre (gestes qui existent déjà)', () => {
    const html = renderToStaticMarkup(createElement(DraftCorrectionAdvice, { version: 2 }));
    expect(html).toContain('Abandonnez ce brouillon, puis importez la version corrigée (« Nouvelle version »)');
    expect(html).not.toContain('<button');
  });
});
