/**
 * Relecture de la version 2, documents-20 : un passage verrouillé garde un aperçu court à l'écran, et donne à côté son texte entier (`full`),
 * pour la copie. Ce texte n'entre ni dans la comparaison de deux versions ni dans l'enregistrement.
 */
import { describe, expect, it } from 'vitest';
import { NATIVE_LIMITS, nativeEditBlockSchema, type NativeBlock } from '../../src/core/contracts/api/documents-native';
import { contentOf, draftForMerge, initialDraft, nativeEdits } from '../../src/core/documents/native-draft';
import { compareNativeVersions, mergeNativeVersions } from '../../src/core/documents/native-merge';
import { W_NS } from '../../src/core/documents/wordml-build';
import { nativeApiBlocks, readNativeBody } from '../../src/core/documents/wordml-native';
import { parseXml } from '../../src/core/documents/xml';

type Locked = Extract<NativeBlock, { kind: 'locked' }>;
const run = (text: string, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (text: string) => `<w:p>${run(text)}</w:p>`;
const cell = (inner: string, props = '') => `<w:tc>${props ? `<w:tcPr>${props}</w:tcPr>` : ''}${inner}</w:tc>`;
const read = (body: string) => nativeApiBlocks(readNativeBody(parseXml(`<w:document xmlns:w="${W_NS}" xmlns:mc="m"><w:body>${body}</w:body></w:document>`))) as Locked[];
/** Un mot d'une autre police que les autres : Project OS ne sait pas réécrire ce paragraphe. */
const mixed = (text: string) => `<w:p>${run('Mot ', '<w:rFonts w:ascii="Arial"/>')}${run(text)}</w:p>`;

describe('documents-20 — texte entier d’un passage verrouillé', () => {
  it('un long paragraphe : aperçu de 300 signes, texte entier à côté', () => {
    const long = 'phrase '.repeat(230).trim();
    const [b] = read(mixed(long));
    expect(b).toMatchObject({ kind: 'locked', full: `Mot ${long}` });
    expect(b!.preview).toHaveLength(301);
  });

  it('un tableau : une ligne par ligne, une tabulation entre les cellules, celles qui sont fusionnées comprises', () => {
    const table = `<w:tbl><w:tr>${cell(p('fusionnée'), '<w:gridSpan w:val="2"/>')}${cell(p('e'))}</w:tr><w:tr>${cell(p(''))}${cell(p('x') + p('y'))}${cell(p('z'))}</w:tr></w:tbl>`;
    expect(read(table)[0]).toMatchObject({ kind: 'locked', full: 'fusionnée\t\te\n\tx y\tz' });
  });

  it('un court passage dont l’aperçu dit tout : rien de plus', () => {
    expect(read(mixed('court'))[0]).toEqual({ kind: 'locked', reason: expect.any(String), preview: 'Mot court' });
    expect(read('<w:p><w:r><w:object/></w:r></w:p>')[0]).toEqual({ kind: 'locked', reason: expect.any(String), preview: '[image]' });
  });

  it('une zone de texte de Word, écrite deux fois dans le fichier, n’est copiée qu’une fois', () => {
    const box = `<w:txbxContent>${p('Dans le cadre')}</w:txbxContent>`;
    const [b] = read(`<w:p><w:r><mc:AlternateContent><mc:Choice><w:drawing>${box}</w:drawing></mc:Choice><mc:Fallback><w:pict>${box}</w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>`);
    expect(b!.full).toBe('Dans le cadre');
  });

  it('un tiret insécable et un retour à la ligne ne collent pas deux mots', () => {
    expect(read('<w:p><w:r><w:t>peut</w:t><w:noBreakHyphen/><w:t>être</w:t><w:cr/><w:t>demain</w:t></w:r></w:p>')[0]!.full).toBe('peut\u2011être\ndemain');
  });

  it('un passage démesuré est coupé, et son texte le dit', () => {
    const [b] = read(mixed('a'.repeat(NATIVE_LIMITS.lockedText + 10)));
    expect(b!.full!.length).toBeLessThanOrEqual(NATIVE_LIMITS.lockedText + 100);
    expect(b!.full).toMatch(/a\n\[La suite de ce passage est dans le document d’origine\.\]$/);
  });

  it('lu vite, même avec des milliers de cellules', () => {
    const started = performance.now();
    const [b] = read(`<w:tbl>${`<w:tr>${cell(p('mot '.repeat(5)) + p('b')).repeat(20)}</w:tr>`.repeat(2_000)}</w:tbl>`);
    expect(b!.full!.split('\n')[0]!.split('\t')).toHaveLength(20);
    expect(performance.now() - started).toBeLessThan(10_000);
  });

  it('ni la comparaison, ni la fusion, ni l’enregistrement ne le voient', () => {
    const [b] = read(mixed('suite '.repeat(100)));
    const { full, ...bare } = b!;
    expect(full).toBeDefined();
    expect(contentOf(b!)).toBe(contentOf(bare));
    const mine = (block: NativeBlock) => draftForMerge(initialDraft({ blocks: [block] }));
    expect(mergeNativeVersions([bare], mine(b!), [bare])).toEqual(mergeNativeVersions([bare], mine(bare), [bare]));
    expect(compareNativeVersions([bare], [b!])).toEqual(compareNativeVersions([bare], [bare]));
    const edits = nativeEdits(initialDraft({ blocks: [b!] }));
    expect(edits).toEqual([{ kind: 'keep', from: 0 }]);
    expect(edits.every((e) => nativeEditBlockSchema.safeParse(e).success)).toBe(true);
  });
});
