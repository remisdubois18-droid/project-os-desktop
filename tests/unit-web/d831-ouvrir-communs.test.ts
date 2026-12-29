/** D-831 : où mène un fournisseur, une salle ou un déroulé trouvé, et ce que dit sa ligne. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SearchHit } from '../../src/core/contracts/api/search';
import { SearchResults } from '../../src/renderer/features/search/SearchResults';
import { requestOpening } from '../../src/renderer/features/search/use-search';
import { readSupplierAnchor } from '../../src/renderer/shell/navigation';

const hit = (kind: SearchHit['kind'], more: Partial<SearchHit> = {}): SearchHit => ({ kind, id: 'x1', projectId: null, itemId: null, projectName: null, title: 'Horizon', ref: '', typeLabel: 'Salle · Premier étage', state: null, snippet: '', snippetField: null, ...more });
const html = (h: SearchHit) => renderToStaticMarkup(createElement(SearchResults, { hits: [h], listId: 'l', activeIndex: 0, labelledBy: 'h', onActive() {}, onOpen() {}, onKeyDown() {} }));

describe('D-831', () => {
  it('chacun s’ouvre à sa place', () => {
    const supplier = requestOpening(hit('supplier'));
    expect(supplier).toMatchObject({ kind: 'section', key: 'suppliers' });
    expect(readSupplierAnchor(supplier.kind === 'section' ? supplier.anchor! : null)).toBe('x1');
    // Un repère nu désigne un marché, au retour de sa fiche.
    expect(readSupplierAnchor('x1')).toBeNull();
    expect(requestOpening(hit('thing'))).toEqual({ kind: 'section', key: 'bookings', anchor: 'x1' });
    expect(requestOpening(hit('runsheet', { projectId: 'P' }))).toEqual({ kind: 'project', projectId: 'P', tab: 'tab:runsheets', anchor: 'x1' });
  });
  it('la ligne dit la sorte et le lieu ; une salle retirée n’est pas « Archivée »', () => {
    expect(html(hit('thing'))).toContain('Salle · Premier étage</span>');
    const retired = html(hit('thing', { state: 'archived' }));
    expect(retired).toContain('Retiré de la liste');
    expect(retired).not.toContain('Archivée');
  });
});
