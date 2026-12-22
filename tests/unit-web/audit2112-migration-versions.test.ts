/**
 * Audit du 21/12/2026 (NOV-18) : une ligne commune aux versions plus récentes et antérieures ; le signal « importée d'un
 * fichier » (STU-01, demande n° 153) y reste, dans les deux listes.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VersionTarget } from '../../src/renderer/features/projects/MigrationPanel';

const version = (origin: 'created' | 'imported', key = 'org.ma-methode') => ({ key, version: '1.2.0', name: 'Ma méthode', status: 'published', origin }) as never;
const render = (v: never, newer: boolean) => renderToStaticMarkup(createElement(VersionTarget, { version: v, newer, onExamine: () => undefined }));

describe('ligne d’une version proposée à la migration', () => {
  it('plus récente ou antérieure, avec le bouton d’examen', () => {
    expect(render(version('created'), true)).toContain('plus récente');
    expect(render(version('created'), false)).toContain('antérieure');
    expect(render(version('created'), true)).toMatch(/<button[^>]*>Examiner le passage à la version 1\.2\.0<\/button>/);
  });
  it('version importée d’un fichier : signalée dans les deux listes', () => {
    expect(render(version('imported'), true)).toContain('importée d’un fichier');
    expect(render(version('imported'), false)).toContain('importée d’un fichier');
    expect(render(version('created'), true)).not.toContain('importée d’un fichier');
  });
});
