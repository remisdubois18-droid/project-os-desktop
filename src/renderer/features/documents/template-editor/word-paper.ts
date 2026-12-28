/** Feuille d'une page Word (D-755) : ses mesures et ses polices, données à la feuille de style, et les blocs de sa palette. */
import type { CSSProperties } from 'react';
import type { TemplateContent, TemplatePage } from '../../../../core/contracts/api/documents-template-editor';
import type { PaletteBlock } from './EditorZones';

export const WORD_BLOCKS: readonly Omit<PaletteBlock, 'onAdd'>[] = [
  { key: 'h1', label: 'Titre', icon: 'block-title' },
  { key: 'text', label: 'Texte', icon: 'block-text' },
  { key: 'table', label: 'Tableau', icon: 'block-table' },
  { key: 'image', label: 'Image', icon: 'image' },
  { key: 'columns', label: 'Colonnes', icon: 'block-columns' },
  { key: 'callout', label: 'Encadré', icon: 'block-callout' },
  { key: 'page', label: 'Saut de page', icon: 'block-break' },
];

export function paperStyle(page: TemplatePage, aspect: TemplateContent['aspect']): CSSProperties {
  const { margins: m } = page;
  return {
    '--page-w': page.width,
    '--page-h': page.height,
    '--page-top': m.top,
    '--page-right': m.right,
    '--page-bottom': m.bottom,
    '--page-left': m.left,
    ...(aspect ? { '--page-text-font': `"${aspect.textFont}"`, '--page-title-font': `"${aspect.titleFont}"` } : {}),
    ...(aspect?.accent ? { '--page-accent': `#${aspect.accent}` } : {}),
    ...(aspect?.second ? { '--page-second': `#${aspect.second}` } : {}),
  } as CSSProperties;
}
