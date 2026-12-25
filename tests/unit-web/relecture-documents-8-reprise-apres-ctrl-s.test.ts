/**
 * documents-2 et 8, relus par un second agent : un texte repris après un arrêt garde la version faite par Ctrl + S. Sans elle, une
 * fusion repartait de la version d'avant et défaisait un changement sans rien demander.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { draftEdit, draftForMerge, initialDraft, mergeDraft, rebaseDraft } from '../../src/core/documents/native-draft';
import { mergeNativeVersions, missingChoices, nativeMergeEdits } from '../../src/core/documents/native-merge';
import { resumedText } from '../../src/renderer/features/documents/NativeEditor';

const T = (text: string) => ({ kind: 'text', text, links: [], spans: [{ kind: 'text', text }] }) as unknown as NativeBlock;
const kept = (content: unknown) => ({ id: 'c1', baseVersion: 2, content: JSON.stringify(content) }) as Parameters<typeof resumedText>[0];

describe('texte repris après un Ctrl + S', () => {
  const [un] = initialDraft({ blocks: [T('Budget 100')] });
  const written = [{ ...un!, block: T('Budget 200'), dirty: true }, { key: 'n1', from: null, dirty: true, block: T('Ajout') }];
  const draft = [un!, { ...written[1]!, block: T('Ajout retouché') }];
  const base = { v: 1, sourceVersionId: 'v1', note: '', slideDraft: {}, slideOrder: null, cellDraft: {}, pictures: {}, draft };

  it('la fusion part de la version enregistrée : le retour en arrière est gardé, l’ajout retouché n’est pas doublé', () => {
    const r = resumedText(kept({ ...base, written: { version: 2, versionId: 'v2', draft: written, office: '' } }))!;
    expect(r.written).toMatchObject({ version: 2, versionId: 'v2' });
    const saved = [T('Budget 200'), T('Ajout')];
    const mine = mergeDraft(rebaseDraft(r.draft, r.written!.draft, saved)!);
    expect(mine).toHaveLength(2);
    const merged = mergeNativeVersions(saved, draftForMerge(mine), [...saved, T('Venu d’ailleurs')]);
    expect(missingChoices(merged, {})).toEqual([]);
    const out = nativeMergeEdits(merged, {}, (i, at) => draftEdit(mine[i]!, at));
    expect(JSON.stringify(out)).toContain('Budget 100');
    expect(JSON.stringify(out)).toContain('Ajout retouché');
    expect('edits' in out && out.edits).toHaveLength(3);
    expect(mine.map((x) => x.from)).toEqual([0, 1]);
  });
  it('sans Ctrl + S, ou copie d’avant : reprise comme avant ; copie abîmée : refusée', () => {
    expect(resumedText(kept(base))).toMatchObject({ sourceVersionId: 'v1' });
    expect(resumedText(kept(base))!.written).toBeUndefined();
    expect(resumedText(kept({ v: 1 }))).toBeNull();
  });
});
