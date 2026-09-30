/** QA-01, QA-02 (lot R6) : détection de l'UTF-16 dans `decodeBytes`, BOM ou motif d'octets nuls sans ambiguïté. */
import { describe, expect, it } from 'vitest';
import { decodeBytes, detectUtf16WithoutBom, encodeWindows1252, hasNulBytes } from '../../src/core/imports/encoding';

const le = (t: string) => new Uint8Array(Buffer.from(t, 'utf16le'));
const be = (t: string) => {
  const b = Buffer.from(t, 'utf16le');
  for (let i = 0; i + 1 < b.length; i += 2) [b[i], b[i + 1]] = [b[i + 1]!, b[i]!];
  return new Uint8Array(b);
};

describe('détection de l’UTF-16 (QA-01, QA-02)', () => {
  it('BOM FF FE et FE FF : LE et BE, prioritaires sur un encodage imposé', () => {
    expect(decodeBytes(new Uint8Array([0xff, 0xfe, ...le('Clé')]))).toMatchObject({ text: 'Clé', encoding: 'utf-16le', bom: true, detected: true });
    expect(decodeBytes(new Uint8Array([0xfe, 0xff, ...be('Clé')]))).toMatchObject({ text: 'Clé', encoding: 'utf-16be', bom: true, detected: true });
    expect(decodeBytes(new Uint8Array([0xfe, 0xff, ...be('Clé')]), 'windows-1252')).toMatchObject({ encoding: 'utf-16be', detected: false });
  });

  it('sans BOM : motif net reconnu en détection automatique seulement', () => {
    const text = 'Intitulé\tResponsable\r\nRéunion\tZoë\r\n';
    expect(decodeBytes(le(text))).toMatchObject({ text, encoding: 'utf-16le', bom: false, detected: true });
    expect(decodeBytes(be(text))).toMatchObject({ text, encoding: 'utf-16be', bom: false, detected: true });
    expect(decodeBytes(le(text), 'utf-8').encoding).toBe('utf-8');
    expect(detectUtf16WithoutBom(le(text))).toBe('utf-16le');
  });

  it('aucune supposition : longueur impaire, texte sans motif, UTF-8 et Windows-1252 inchangés', () => {
    expect(detectUtf16WithoutBom(new Uint8Array([0x41, 0, 0x42]))).toBeNull();
    expect(detectUtf16WithoutBom(le('标题负责人任务'))).toBeNull();
    expect(decodeBytes(new TextEncoder().encode('Échéance;Clé')).encoding).toBe('utf-8');
    expect(decodeBytes(encodeWindows1252('Échéance;Clé'))).toMatchObject({ text: 'Échéance;Clé', encoding: 'windows-1252' });
    expect(hasNulBytes(new TextEncoder().encode('texte'))).toBe(false);
    expect(hasNulBytes(le('A'))).toBe(true);
  });
});
