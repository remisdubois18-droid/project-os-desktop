/** V2-6 (passe de lecture, même défaut que D-11 d’AUD-8) : « Personnaliser le menu » garde à l’enregistrement les rubriques inconnues d’un groupe (`layout.ts`). */
import { describe, expect, it } from 'vitest';
import type { MenuLayout } from '../../src/core/ui/layout';
import { layoutFromDraft, toDraft } from '../../src/renderer/shell/menu/MenuCustomizer';

const menu: MenuLayout = {
  format: 'project-os/ui-menu',
  version: 1,
  base: 'essentiel',
  groups: [{ key: 'g1', label: 'Mon groupe', entries: ['a', 'ext:disparue', 'b'] }],
  hidden: [],
  shownDespiteDenied: [],
  known: ['a', 'b'],
  landing: 'a',
};
const available = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }];

describe('V2-6 — Personnaliser le menu : rubrique inconnue', () => {
  it('une rubrique inconnue d’un groupe reste dans ce groupe à l’enregistrement', () => {
    const out = layoutFromDraft(menu, toDraft(menu, available), available);
    expect(out.groups.find((g) => g.key === 'g1')!.entries).toEqual(['a', 'b', 'ext:disparue']);
  });
  it('un groupe retiré par la personne emporte ses rubriques inconnues', () => {
    const d = toDraft(menu, available);
    const out = layoutFromDraft(menu, { ...d, groups: d.groups.filter((g) => g.key !== 'g1') }, available);
    expect(JSON.stringify(out.groups)).not.toContain('ext:disparue');
  });
});
