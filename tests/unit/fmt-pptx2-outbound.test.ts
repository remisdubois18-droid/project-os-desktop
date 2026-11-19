/**
 * FMT-PPTX2 (UC-28) — retrait des repères invisibles d'une partie XML qui sort de l'espace (logique pure,
 * `src/core/documents/pptx-outbound.ts`) : textes, attributs (texte de remplacement `descr`), commentaires, CDATA,
 * références numériques ; drapeaux emoji gardés ; partie sans repère inchangée.
 */
import { describe, expect, it } from 'vitest';
import { valueMarkers } from '../../src/core/documents/pptx-divergence';
import { isOutboundPresentation, rawXmlHasMarker, stripOutboundMarkers } from '../../src/core/documents/pptx-outbound';
import { parseXml, serializeXml } from '../../src/core/documents/xml';

const [open, close] = valueMarkers('pos:objectif', '0123456789ab');
const TAG_CHARS = /[\u{E0000}-\u{E007F}]/u;
/** Drapeau de l'Écosse : étiquettes `gbsct` terminées par U+E007F, sans U+E007B ni U+E007D. */
const FLAG = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';

const ncr = (s: string, hex = true) => [...s].map((c) => (c.codePointAt(0)! >= 0xe0000 ? (hex ? `&#x${c.codePointAt(0)!.toString(16).toUpperCase()};` : `&#${c.codePointAt(0)};`) : c)).join('');

function clean(xml: string): { out: string; changed: number } {
  const doc = parseXml(xml);
  const changed = stripOutboundMarkers(doc);
  return { out: serializeXml(doc), changed };
}

describe('stripOutboundMarkers', () => {
  it('texte d’un run : repères retirés, valeur gardée', () => {
    const xml = `<p:sld><a:r><a:t>${open}</a:t></a:r><a:r><a:t>Moderniser l’intranet &amp; co</a:t></a:r><a:r><a:t>${close}</a:t></a:r></p:sld>`;
    const { out, changed } = clean(xml);
    expect(changed).toBe(2);
    expect(out).toBe('<p:sld><a:r><a:t></a:t></a:r><a:r><a:t>Moderniser l’intranet &amp; co</a:t></a:r><a:r><a:t></a:t></a:r></p:sld>');
    expect(TAG_CHARS.test(out)).toBe(false);
    expect(rawXmlHasMarker(out)).toBe(false);
  });

  it('valeur repérée collée dans un attribut (descr), un commentaire et une section CDATA : retirée partout', () => {
    const xml = `<?xml version="1.0"?><!-- ${open}x${close} --><p:sld><p:cNvPr id="2" name="Image" descr="Logo ${open}PRJ${close} &quot;v1&quot;"/><c:v><![CDATA[${open}42${close}]]></c:v></p:sld>`;
    const { out, changed } = clean(xml);
    expect(changed).toBe(3);
    expect(out).toBe('<?xml version="1.0"?><!-- x --><p:sld><p:cNvPr id="2" name="Image" descr="Logo PRJ &quot;v1&quot;"/><c:v><![CDATA[42]]></c:v></p:sld>');
    expect(TAG_CHARS.test(out)).toBe(false);
  });

  it('références numériques (hexadécimales et décimales) : détectées et retirées', () => {
    for (const hex of [true, false]) {
      const xml = `<a:t>${ncr(open, hex)}Valeur${ncr(close, hex)}</a:t>`;
      expect(rawXmlHasMarker(xml)).toBe(true);
      const { out } = clean(xml);
      expect(out).toBe('<a:t>Valeur</a:t>');
      expect(rawXmlHasMarker(out)).toBe(false);
    }
    expect(rawXmlHasMarker('<a:t>&#x000e007d;</a:t>')).toBe(true);
    expect(rawXmlHasMarker('<a:t>&#0917627;</a:t>')).toBe(true);
    // Fin de repère seule (U+E007F) et autres étiquettes : pas un début ni une fin de repère.
    expect(rawXmlHasMarker('<a:t>&#xE007F;&#917631;</a:t>')).toBe(false);
  });

  it('drapeau emoji d’une valeur : gardé intact, repères autour retirés', () => {
    const xml = `<a:t>${open}Équipe ${FLAG}${close}</a:t>`;
    const { out } = clean(xml);
    expect(out).toBe(`<a:t>Équipe ${FLAG}</a:t>`);
    // Drapeau seul, sans repère : rien à faire.
    expect(clean(`<a:t>${FLAG}</a:t>`).changed).toBe(0);
  });

  it('m1 : repère coupé en deux textes : le reste (étiquette, # et sceau, U+E007F) est retiré, pas pris pour un drapeau', () => {
    const cut = open.indexOf('\u{E0023}') - 4; // coupure avant le « # » du sceau
    const head = open.slice(0, cut);
    const tail = open.slice(cut);
    const xml = `<p:sld><a:r><a:t>${head}</a:t></a:r><a:r><a:t>${tail}Valeur ${FLAG}</a:t></a:r><a:r><a:t>${close}</a:t></a:r></p:sld>`;
    expect(rawXmlHasMarker(`<a:t>${tail}</a:t>`)).toBe(true);
    const { out } = clean(xml);
    expect(out).toBe(`<p:sld><a:r><a:t></a:t></a:r><a:r><a:t>Valeur ${FLAG}</a:t></a:r><a:r><a:t></a:t></a:r></p:sld>`);
    // Seul le drapeau garde des étiquettes.
    expect(out.replace(FLAG, '')).not.toMatch(TAG_CHARS);
    expect(rawXmlHasMarker(`<a:t>${FLAG}</a:t>`)).toBe(false);
  });

  it('m2 : attribut nettoyé : les retours à la ligne et tabulations en références (&#10;, &#13;, &#9;) sont gardés', () => {
    const xml = `<p:cNvPr descr="Ligne 1&#10;${open}X${close}&#13;&#10;Ligne&#9;3"/>`;
    const { out } = clean(xml);
    expect(out).toBe('<p:cNvPr descr="Ligne 1&#10;X&#13;&#10;Ligne&#9;3"/>');
  });

  it('partie sans repère : aucun nœud modifié, sérialisation identique', () => {
    const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld xmlns:a="x"><a:t a="&lt;b&gt;">Texte &amp; «&#160;espace&#160;»</a:t><!-- note --></p:sld>';
    const { out, changed } = clean(xml);
    expect(changed).toBe(0);
    expect(out).toBe(xml);
    expect(rawXmlHasMarker(xml)).toBe(false);
  });
});

describe('isOutboundPresentation', () => {
  it('présentations OOXML seulement, casse ignorée', () => {
    for (const n of ['a.pptx', 'A.PPTX', 'm.potx', 'd.ppsx', 'x.pptm', 'x.potm', 'x.ppsm']) expect(isOutboundPresentation(n)).toBe(true);
    for (const n of ['a.odp', 'a.ppt', 'a.docx', 'a.pdf', 'pptx', 'a.pptx.txt']) expect(isOutboundPresentation(n)).toBe(false);
  });
});
