/**
 * EQUIPE-DROITS, étape 3b (UC-36 ; D-219, AUD-5 D-1, V2-5 D-10) — l'aperçu des droits (« Mes permissions », « Aperçu des
 * permissions ») accorde ses nombres avec `plural` : « 1 accordée », « 3 accordées », jamais « (s) ». Rendu réel
 * (`react-dom/server`) de `PermissionsTable` ; ni colonne, ni filtre, ni badge ne change.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { EffectivePermissions } from '../../src/core/contracts/api/access';
import { PermissionsTable } from '../../src/renderer/features/access/PermissionsTable';

const data = (counts: EffectivePermissions['counts']): EffectivePermissions => ({
  account: { id: 'acc-tom', name: 'Tom', active: true },
  target: { kind: 'workspace' },
  capabilities: [],
  counts,
  notices: [],
  consequences: [],
  reach: [],
});
const summary = (counts: EffectivePermissions['counts']) => {
  const html = renderToStaticMarkup(createElement(PermissionsTable, { data: data(counts), idPrefix: 'essai' }));
  const p = /<p class="muted">([\s\S]*?)<\/p>/.exec(html)![1]!.replace(/<!-- -->/g, '');
  return { html, p };
};

describe('EQUIPE-DROITS 3b — aperçu des droits sans « (s) »', () => {
  it('1 accordée, 0 refusée : singulier', () => {
    const { html, p } = summary({ granted: 1, partial: 1, denied: 0, always: 1 });
    expect(p).toBe('Compte « Tom » — tout l’espace : 1 accordée, 1 accordée ailleurs ou sous condition, 0 refusée, 1 toujours permise.');
    expect(html).not.toContain('(s)');
  });

  it('3 accordées : pluriel', () => {
    const { html, p } = summary({ granted: 3, partial: 2, denied: 0, always: 4 });
    expect(p).toBe('Compte « Tom » — tout l’espace : 3 accordées, 2 accordées ailleurs ou sous condition, 0 refusée, 4 toujours permises.');
    expect(html).not.toContain('(s)');
  });
});
