/**
 * FMT-PPTX (UC-28) — repères de relecture des présentations PowerPoint, logique pure (`core/documents/pptx-divergence.ts`) :
 * pose autour d'une valeur générée (moteur DrawingML), relecture après modification, repères abîmés jamais devinés,
 * texte de recherche et notes sans repères. Aucune relecture sans repère : une présentation sans repère ne rend aucune valeur.
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { markerTagOf, PPTX_MARKER_CHARS, readDrawingMarkers, stripMarkers, stripPartMarkers, valueMarkers } from '../../src/core/documents/pptx-divergence';
import type { RenderModel } from '../../src/core/documents/wordml';
import { parseXml, serializeXml, type XmlDocument } from '../../src/core/documents/xml';
import { DrawingRenderer, drawingParagraphTexts } from '../../src/core/presentations/drawingml';

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const run = (t: string, rPr = '<a:rPr lang="fr-FR"/>') => `<a:r>${rPr}<a:t>${t}</a:t></a:r>`;
const sp = (...paragraphs: string[]) => `<p:sp><p:txBody><a:bodyPr/>${paragraphs.map((p) => `<a:p>${p}</a:p>`).join('')}</p:txBody></p:sp>`;
const slide = (...shapes: string[]) => parseXml(`<p:sld ${NS}><p:cSld><p:spTree>${shapes.join('')}</p:spTree></p:cSld></p:sld>`);
const TABLE = `<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr><a:tc><a:txBody><a:bodyPr/><a:p>${run('{{actions.ref}}')}</a:p></a:txBody></a:tc><a:tc><a:txBody><a:bodyPr/><a:p>${run('{{actions.titre}}')}</a:p></a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;

function model(): RenderModel {
  return {
    scalars: {
      objectif: { text: 'Moderniser l’intranet', label: 'Objectif' },
      'rédacteur': { text: 'Camille Été', label: 'Rédacteur' },
      responsable: { text: null, label: 'Responsable' },
      multi: { text: 'ligne 1\nligne 2', label: 'Multi' },
    },
    lists: { actions: { label: 'Actions', rows: [{ key: 'A-1', cells: { ref: { text: 'A-1', label: 'Réf.' }, titre: { text: 'Recenser', label: 'Titre' } } }, { key: 'A 2', cells: { ref: { text: 'A 2', label: 'Réf.' }, titre: { text: 'Rédiger', label: 'Titre' } } }] } },
  };
}

function generated(markers = true): XmlDocument {
  const doc = slide(
    sp(`${run('Objectif : {{obj')}${run('ectif}}', '<a:rPr lang="fr-FR" b="1"/>')}${run(' fin')}`, run('Rédacteur : {{rédacteur}} — {{responsable}}'), run('{{multi}}')),
    TABLE,
  );
  const r = new DrawingRenderer(model());
  r.markers = markers;
  r.renderPart(doc);
  return parseXml(serializeXml(doc));
}

const byTag = (doc: XmlDocument) => Object.fromEntries(readDrawingMarkers(doc, 'Diapositive 1').map((c) => [c.tag, c.text]));

describe('repères posés à la génération', () => {
  it('chaque valeur générée est relue par son étiquette, sans changer le texte visible', () => {
    const doc = generated();
    expect(byTag(doc)).toEqual({
      'pos:objectif': 'Moderniser l’intranet',
      'pos:rédacteur': 'Camille Été',
      'pos:responsable': null,
      'pos:multi': 'ligne 1\nligne 2',
      'pos:actions[A-1].ref': 'A-1',
      'pos:actions[A-1].titre': 'Recenser',
      'pos:actions[A 2].ref': 'A 2',
      'pos:actions[A 2].titre': 'Rédiger',
    });
    // Texte visible identique à celui d'une génération sans repère (les repères sont des caractères invisibles).
    expect(drawingParagraphTexts(doc).map(stripMarkers)).toEqual(drawingParagraphTexts(generated(false)));
    expect(drawingParagraphTexts(generated(false)).join('')).not.toMatch(PPTX_MARKER_CHARS);
    expect(readDrawingMarkers(generated(false), 'x')).toEqual([]);
  });

  it('les repères sont des runs à part, avec la mise en forme de la valeur (la valeur garde son propre run)', () => {
    const xml = serializeXml(generated());
    expect(xml).toContain('<a:t>Moderniser l’intranet</a:t>');
    expect(xml).toMatch(/<a:r><a:rPr lang="fr-FR"\/><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"\/><a:t>Moderniser l’intranet<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"\/><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r>/u);
  });

  it('une valeur modifiée dans l’éditeur est relue telle quelle, runs fusionnés compris (enregistrement par Impress)', () => {
    const merged = serializeXml(generated()).replace(/<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"\/><a:t>/g, '').replace('Moderniser l’intranet', 'Objectif revu en séance');
    expect(byTag(parseXml(merged))['pos:objectif']).toBe('Objectif revu en séance');
  });

  it('une valeur retirée avec ses repères n’est plus relue (retrait réel, pas une supposition)', () => {
    const doc = generated();
    const xml = serializeXml(doc).replace(/<a:r><a:rPr lang="fr-FR"\/><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"\/><a:t>Camille Été<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"\/><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r>/u, '');
    expect(Object.keys(byTag(parseXml(xml)))).not.toContain('pos:rédacteur');
    expect(Object.keys(byTag(parseXml(xml)))).toContain('pos:objectif');
  });

  it('un repère abîmé (début ou fin effacé, fin d’une autre valeur) fait refuser la relecture, avec la valeur et la conduite', () => {
    const [open, close] = valueMarkers('pos:objectif');
    const shape = (t: string) => slide(sp(run(t)));
    for (const broken of [`${open}Moderniser`, `Moderniser${close}`, `${valueMarkers('pos:statut')[0]}x${close}`, `${[...open].slice(0, 3).join("")}x`]) {
      let err: unknown;
      try {
        readDrawingMarkers(shape(broken), 'Diapositive 2');
      } catch (e) {
        err = e;
      }
      expect(err, JSON.stringify(broken)).toBeInstanceOf(PosError);
      expect((err as PosError).message).toMatch(/Diapositive 2/);
      expect((err as PosError).message).toMatch(/régénérez|Régénérez/);
    }
    expect(() => readDrawingMarkers(shape(`${open}Moderniser`), 'Diapositive 2')).toThrow(/objectif/);
    try {
      readDrawingMarkers(shape(`${open}Moderniser`), 'Diapositive 2');
    } catch (e) {
      expect((e as PosError).details).toEqual({ where: 'Diapositive 2', slot: 'objectif' });
    }
  });

  it('un drapeau emoji (caractères d’étiquette Unicode) dans une valeur n’est ni un repère ni retiré', () => {
    const flag = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    const [open, close] = valueMarkers('pos:objectif');
    expect(byTag(slide(sp(run(`${open}Écosse ${flag}${close}`))))['pos:objectif']).toBe(`Écosse ${flag}`);
    expect(stripMarkers(`a${open}Écosse ${flag}${close}b`)).toBe(`aÉcosse ${flag}b`);
  });

  it('étiquettes : valeur simple et cellule de liste seulement (ni ligne vide, ni colonne hors ligne)', () => {
    expect(markerTagOf({ slot: 'objectif', rowKey: null, column: null })).toBe('pos:objectif');
    expect(markerTagOf({ slot: 'actions', rowKey: 'A-1', column: 'titre' })).toBe('pos:actions[A-1].titre');
    expect(markerTagOf({ slot: 'actions', rowKey: null, column: 'titre' })).toBeNull();
  });

  it('repères déjà présents dans un modèle (présentation produite réimportée) : retirés avant la génération', () => {
    const [open, close] = valueMarkers('pos:ancien');
    const doc = slide(sp(run(`${open}Ancienne valeur${close} et {{objectif}}`)));
    expect(stripPartMarkers(doc)).toBe(1);
    const r = new DrawingRenderer(model());
    r.markers = true;
    r.renderPart(doc);
    expect(Object.keys(byTag(doc))).toEqual(['pos:objectif']);
    expect(drawingParagraphTexts(doc).map(stripMarkers)).toEqual(['Ancienne valeur et Moderniser l’intranet']);
  });

  it('sans l’option, aucun repère : l’aperçu et les autres présentations restent inchangés', () => {
    expect(serializeXml(generated(false))).not.toMatch(PPTX_MARKER_CHARS);
  });
});
