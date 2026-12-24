/** Relecture de la version 2 (montee-2) : un projet resté sur l'ancienne version de sa méthode lit ce que la suivante ajoute, et où la prendre. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { simpleMethod } from '../../src/core/methods/builtin';
import { simpleMethod_1_15_0 } from '../../src/core/methods/builtin/simple-1.15.0';
import { newerSettings } from '../../src/core/studio/newer-settings';

let data: unknown = null;
vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data, error: null, loading: false, reload: () => undefined }) }));
const { MethodUpdateNote } = await import('../../src/renderer/features/projects/MethodUpdateNote');

describe('ce qu’une version plus récente ajoute à un écran', () => {
  it('par écran : seulement ce que le projet n’a pas', () => {
    expect(newerSettings('budget', simpleMethod_1_15_0, simpleMethod)).toContain('les virements entre lignes');
    expect(newerSettings('raid', simpleMethod_1_15_0, simpleMethod)).toEqual(expect.arrayContaining(['les opportunités', 'le coût probable et la réserve conseillée']));
    expect(newerSettings('decisions', simpleMethod_1_15_0, simpleMethod)).toContain('la date limite');
  });

  it('rien si le projet est à jour, s’il est en avance, ou si la méthode est une autre', () => {
    expect(newerSettings('budget', simpleMethod, simpleMethod)).toEqual([]);
    expect(newerSettings('budget', simpleMethod, simpleMethod_1_15_0)).toEqual([]);
    expect(newerSettings('budget', { ...simpleMethod_1_15_0, key: 'copie' }, simpleMethod)).toEqual([]);
  });

  it('la ligne dit la version, l’apport et mène à la fiche projet ; absente sans rien à dire', () => {
    const ctx = { project: { status: 'active', methodKey: 'k', methodVersion: '1.15.0' }, method: { definition: simpleMethod_1_15_0 }, showTab: () => undefined } as never;
    const html = () => renderToStaticMarkup(createElement(MethodUpdateNote, { ctx, screen: 'budget' }));
    data = { version: '1.16.0', adds: ['les virements entre lignes'] };
    expect(html()).toContain('La version 1.16.0 de la méthode ajoute ici : les virements entre lignes. Ce projet suit la version 1.15.0.');
    expect(html()).toContain('Voir « Version de la méthode »');
    data = null;
    expect(html()).toBe('');
  });
});
