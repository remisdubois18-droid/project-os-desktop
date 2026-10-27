/**
 * CORR-UC06-MENU — menu « Profil d'outil » de l'assistant d'import : entrée neutre par défaut, aucun profil appliqué
 * sans choix explicite ; décision affichée d'une ligne « Inchangée ».
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ImportPreview } from '../../src/core/contracts/api/imports';
import { TOOL_PROFILES } from '../../src/core/imports/profiles';
import { decisionOptionLabel } from '../../src/renderer/features/imports/ImportWizard';
import { ToolProfileBar } from '../../src/renderer/features/imports/SavedMappingBar';

const preview = { columns: [], targets: [] } as unknown as ImportPreview;
const html = renderToStaticMarkup(createElement(ToolProfileBar, { preview, settings: {}, busy: false, onApply: () => undefined }));
const select = /<select id="imports-profile-choice"[^>]*>(.*?)<\/select>/s.exec(html)?.[1] ?? '';
const options = [...select.matchAll(/<option value="([^"]*)"([^>]*)>(.*?)<\/option>/gs)].map((m) => ({ value: m[1]!, selected: m[2]!.includes('selected'), label: m[3]! }));

describe('menu « Profil d’outil »', () => {
  it('commence par une entrée neutre sélectionnée, suivie de tous les profils', () => {
    expect(options[0]).toEqual({ value: '', selected: true, label: '— Choisir un outil —' });
    expect(options.slice(1).map((o) => o.value)).toEqual(TOOL_PROFILES.map((p) => p.key));
    expect(options.filter((o) => o.selected)).toHaveLength(1);
  });
  it('« Appliquer le profil » est inactif tant qu’aucun outil n’est choisi', () => {
    expect(/<button[^>]*disabled=""[^>]*>Appliquer le profil<\/button>/.test(html.replace(/<!-- -->/g, ''))).toBe(true);
  });
});

describe('décision affichée dans l’aperçu', () => {
  it('une ligne inchangée ne promet pas une mise à jour', () => {
    expect(decisionOptionLabel('update', { status: 'unchanged', proposed: 'update' })).toBe('Mettre à jour (rien à modifier)');
  });
  it('une ligne à mettre à jour garde « proposé »', () => {
    expect(decisionOptionLabel('update', { status: 'update', proposed: 'update' })).toBe('Mettre à jour (proposé)');
    expect(decisionOptionLabel('skip', { status: 'update', proposed: 'update' })).toBe('Ignorer');
  });
});
