/**
 * FMT-PPTX (UC-28) — repères de relecture des présentations PowerPoint, logique pure (`core/documents/pptx-divergence.ts`) :
 * pose autour d'une valeur générée (moteur DrawingML), relecture après modification, repères abîmés jamais devinés,
 * texte de recherche et notes sans repères. Aucune relecture sans repère : une présentation entière sans repère est refusée
 * (relance 1, B1 : jamais « valeur retirée » pour chaque emplacement) ; une partie sans repère ne rend aucune valeur.
 * Relance 1 : début dans un repère ouvert refusé (I1, coût linéaire), valeur collée depuis une autre présentation refusée
 * (I2, sceau de génération), caractères de repère retirés des valeurs à la pose (m2), longueur des repères au budget (m1).
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { markerTagOf, markValueRuns, PPTX_MARKER_CHARS, readDrawingMarkers, readPresentationMarkers, stripMarkers, stripPartMarkers, valueMarkers } from '../../src/core/documents/pptx-divergence';
import { RenderBudget } from '../../src/core/documents/wordml';
import type { RenderModel } from '../../src/core/documents/wordml';
import { parseXml, rootElement, serializeXml, type XmlDocument } from '../../src/core/documents/xml';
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

const SEAL = '0123456789ab';

function generated(markers = true, m: RenderModel = model()): XmlDocument {
  const doc = slide(
    sp(`${run('Objectif : {{obj')}${run('ectif}}', '<a:rPr lang="fr-FR" b="1"/>')}${run(' fin')}`, run('Rédacteur : {{rédacteur}} — {{responsable}}'), run('{{multi}}')),
    TABLE,
  );
  const r = new DrawingRenderer(m);
  r.markers = markers ? SEAL : null;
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
    // Une partie sans repère ne rend rien ; une présentation **entière** sans repère est refusée (B1).
    expect(readDrawingMarkers(generated(false), 'x')).toEqual([]);
    expect(readPresentationMarkers([{ doc: generated(), where: 'Diapositive 1' }, { doc: generated(false), where: 'Diapositive 2' }]).map((c) => c.tag)).toHaveLength(8);
  });

  it('les repères sont des runs à part, avec la mise en forme de la valeur (la valeur garde son propre run)', () => {
    const xml = serializeXml(generated());
    expect(xml).toContain('<a:t>Moderniser l’intranet</a:t>');
    expect(xml).toMatch(/<a:r><a:rPr lang="fr-FR"><a:ea typeface="Segoe UI Emoji"\/><\/a:rPr><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"\/><a:t>Moderniser l’intranet<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"><a:ea typeface="Segoe UI Emoji"\/><\/a:rPr><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r>/u);
  });

  it('une valeur modifiée dans l’éditeur est relue telle quelle, runs fusionnés compris (enregistrement par Impress)', () => {
    const merged = serializeXml(generated()).replace(/<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"(?:\/>|><a:ea [^>]*><\/a:rPr>)<a:t>/g, '').replace('Moderniser l’intranet', 'Objectif revu en séance');
    expect(byTag(parseXml(merged))['pos:objectif']).toBe('Objectif revu en séance');
  });

  it('une valeur retirée avec ses repères n’est plus relue (retrait réel, pas une supposition)', () => {
    const doc = generated();
    const xml = serializeXml(doc).replace(/<a:r><a:rPr lang="fr-FR"><a:ea typeface="Segoe UI Emoji"\/><\/a:rPr><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"\/><a:t>Camille Été<\/a:t><\/a:r><a:r><a:rPr lang="fr-FR"><a:ea typeface="Segoe UI Emoji"\/><\/a:rPr><a:t>[\u{E0000}-\u{E007F}]+<\/a:t><\/a:r>/u, '');
    expect(Object.keys(byTag(parseXml(xml)))).not.toContain('pos:rédacteur');
    expect(Object.keys(byTag(parseXml(xml)))).toContain('pos:objectif');
  });

  it('un repère abîmé (début ou fin effacé, fin d’une autre valeur) fait refuser la relecture, avec la valeur et la conduite', () => {
    const [open, close] = valueMarkers('pos:objectif', SEAL);
    const shape = (t: string) => slide(sp(run(t)));
    for (const broken of [`${open}Moderniser`, `Moderniser${close}`, `${valueMarkers('pos:statut', SEAL)[0]}x${close}`, `${[...open].slice(0, 3).join("")}x`]) {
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
      expect((e as PosError).details).toEqual({ where: 'Diapositive 2', slot: 'objectif', cause: 'cut' });
    }
  });

  it('la police du repère prend sa place dans l’ordre du schéma, sans toucher à celle de la valeur', () => {
    const rPr = '<a:rPr lang="fr-FR"><a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/></a:rPr>';
    const nodes = [...rootElement(parseXml(`<r xmlns:a="a">${run('Valeur', rPr)}</r>`)).children];
    markValueRuns(nodes, { slot: 'objectif', rowKey: null, column: null }, SEAL);
    const written = nodes.map((n) => serializeXml({ nodes: [n] } as never));
    expect(written[0]).toContain('<a:latin typeface="Arial"/><a:ea typeface="Segoe UI Emoji"/><a:cs typeface="Arial"/></a:rPr>');
    expect(written[1]).toContain(rPr);
  });

  it('un drapeau emoji (caractères d’étiquette Unicode) dans une valeur n’est ni un repère ni retiré', () => {
    const flag = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    const [open, close] = valueMarkers('pos:objectif', SEAL);
    expect(byTag(slide(sp(run(`${open}Écosse ${flag}${close}`))))['pos:objectif']).toBe(`Écosse ${flag}`);
    expect(stripMarkers(`a${open}Écosse ${flag}${close}b`)).toBe(`aÉcosse ${flag}b`);
  });

  it('étiquettes : valeur simple et cellule de liste seulement (ni ligne vide, ni colonne hors ligne)', () => {
    expect(markerTagOf({ slot: 'objectif', rowKey: null, column: null })).toBe('pos:objectif');
    expect(markerTagOf({ slot: 'actions', rowKey: 'A-1', column: 'titre' })).toBe('pos:actions[A-1].titre');
    expect(markerTagOf({ slot: 'actions', rowKey: null, column: 'titre' })).toBeNull();
  });

  it('repères déjà présents dans un modèle (présentation produite réimportée) : retirés avant la génération', () => {
    const [open, close] = valueMarkers('pos:ancien', 'ffffffffffff');
    const doc = slide(sp(run(`${open}Ancienne valeur${close} et {{objectif}}`)));
    expect(stripPartMarkers(doc)).toBe(1);
    const r = new DrawingRenderer(model());
    r.markers = SEAL;
    r.renderPart(doc);
    expect(Object.keys(byTag(doc))).toEqual(['pos:objectif']);
    expect(drawingParagraphTexts(doc).map(stripMarkers)).toEqual(['Ancienne valeur et Moderniser l’intranet']);
  });

  it('sans l’option, aucun repère : l’aperçu et les autres présentations restent inchangés', () => {
    expect(serializeXml(generated(false))).not.toMatch(PPTX_MARKER_CHARS);
  });
});

describe('relance 1 : présentations sans repère, repères imbriqués, valeurs collées, valeurs du projet', () => {
  const shape = (t: string) => slide(sp(run(t)));
  const caught = (f: () => unknown): PosError => {
    try {
      f();
    } catch (e) {
      return e as PosError;
    }
    throw new Error('aucune erreur');
  };

  it('B1 : présentation entière sans aucun repère (produite avant FMT-PPTX, ou repères retirés) : refusée, jamais « retirée »', () => {
    const e = caught(() => readPresentationMarkers([{ doc: generated(false), where: 'Diapositive 1' }, { doc: slide(sp(run('Notes'))), where: 'Notes' }]));
    expect(e).toBeInstanceOf(PosError);
    expect(e.message).toMatch(/Aucun repère dans cette présentation/);
    expect(e.message).toMatch(/régénérez-la/i);
    expect(e.details).toMatchObject({ slot: null, cause: 'none' });
    expect(() => readPresentationMarkers([])).toThrow(/Aucun repère/);
  });

  it('I1 : un début de repère dans un repère déjà ouvert est un repère abîmé (la génération n’imbrique jamais deux valeurs)', () => {
    const [o1, c1] = valueMarkers('pos:objectif', SEAL);
    const [o2, c2] = valueMarkers('pos:statut', SEAL);
    const e = caught(() => readDrawingMarkers(shape(`${o1}a${o2}b${c2}c${c1}`), 'Diapositive 3'));
    expect(e).toBeInstanceOf(PosError);
    expect(e.message).toMatch(/Diapositive 3/);
    expect(e.details).toMatchObject({ where: 'Diapositive 3', slot: 'objectif' });
  });

  it('I1 : coût linéaire sur un fichier non fiable (débuts de repère non fermés en grand nombre)', () => {
    const [o1] = valueMarkers('pos:objectif', SEAL);
    const hostile = `${o1}x`.repeat(40_000);
    const t0 = Date.now();
    expect(() => readDrawingMarkers(shape(hostile), 'Diapositive 1')).toThrow(PosError);
    // Borne large (le rouge d'avant la correction était un manque de mémoire, pas une lenteur de quelques secondes) :
    // évite un échec sur une machine lente sans laisser passer un coût quadratique.
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  it('I2 : valeur repérée collée depuis une autre présentation (autre sceau de génération) : relecture refusée et dite', () => {
    const doc = generated();
    const [open, close] = valueMarkers('pos:objectif', 'fedcba987654');
    const pasted = slide(sp(run(`${open}Valeur d’une autre présentation${close}`)));
    const e = caught(() => readPresentationMarkers([{ doc, where: 'Diapositive 1' }, { doc: pasted, where: 'Diapositive 4' }]));
    expect(e).toBeInstanceOf(PosError);
    expect(e.message).toMatch(/Diapositive 4/);
    expect(e.message).toMatch(/autre présentation/);
    expect(e.details).toMatchObject({ where: 'Diapositive 4', slot: 'objectif', cause: 'foreign' });
    // Même sceau (valeur recopiée dans la même présentation) : relue, comme un emplacement placé deux fois.
    const [o, c] = valueMarkers('pos:objectif', SEAL);
    expect(readPresentationMarkers([{ doc, where: 'Diapositive 1' }, { doc: slide(sp(run(`${o}Recopiée${c}`))), where: 'Diapositive 4' }]).filter((x) => x.tag === 'pos:objectif').map((x) => x.text)).toEqual(['Moderniser l’intranet', 'Recopiée']);
  });

  it('I2 : un repère sans sceau ou de sceau illisible est un repère abîmé', () => {
    const [open, close] = valueMarkers('pos:objectif', SEAL);
    const unsealed = (m: string) => m.replace(/\u{E0023}[\u{E0030}-\u{E0039}\u{E0061}-\u{E0066}]+/u, '');
    expect(() => readDrawingMarkers(shape(`${unsealed(open)}v${unsealed(close)}`), 'Diapositive 1')).toThrow(PosError);
    expect(() => valueMarkers('pos:objectif', 'pas un sceau')).toThrow();
    // Début et fin de même étiquette mais de sceaux différents : repère abîmé.
    expect(() => readDrawingMarkers(shape(`${open}v${valueMarkers('pos:objectif', 'ffffffffffff')[1]}`), 'Diapositive 1')).toThrow(PosError);
    expect(close).not.toBe(valueMarkers('pos:objectif', 'ffffffffffff')[1]);
  });

  it('m2 : une valeur du projet qui contient des caractères de repère ne forge ni ne casse un repère (retirés à la pose)', () => {
    const [fo, fc] = valueMarkers('pos:statut', SEAL);
    const m = model();
    m.scalars.objectif = { text: `avant ${fo}forgé${fc} après \u{E007B}\u{E007D}fin`, label: 'Objectif' };
    const doc = generated(true, m);
    const read = byTag(doc);
    expect(Object.keys(read)).not.toContain('pos:statut');
    expect(read['pos:objectif']).toBe('avant forgé après fin');
  });

  it('m1 : la longueur des repères est comptée au budget du rendu, et le plan compte leurs nœuds', () => {
    const doc = () => slide(sp(run('{{objectif}}')));
    const tight = (markers: string | null, chars: number, nodes = 1_000_000) => {
      const r = new DrawingRenderer(model(), new RenderBudget(chars, nodes));
      r.markers = markers;
      r.renderPart(doc());
    };
    const valueLength = 'Moderniser l’intranet'.length;
    const [o, c] = valueMarkers('pos:objectif', SEAL);
    expect(() => tight(null, valueLength + 20)).not.toThrow();
    // Avec les repères, le même budget de caractères ne suffit plus : leurs caractères comptent.
    expect(() => tight(SEAL, valueLength + o.length + c.length - 1)).toThrow(/caractères/);
    expect(() => tight(SEAL, valueLength + o.length + c.length + 20)).not.toThrow();
    // Budget du rendu (distinct du plan) : il reçoit la longueur exacte de la valeur et de ses deux repères.
    class Spy extends RenderBudget {
      spentChars = 0;
      calls = 0;
      override spend(chars: number, nodes = 0): void {
        this.spentChars += chars;
        this.calls++;
        super.spend(chars, nodes);
      }
    }
    const spy = new Spy();
    const r = new DrawingRenderer(model(), spy);
    r.markers = SEAL;
    r.renderPart(doc());
    expect(spy.spentChars).toBe(valueLength + o.length + c.length);
    // Plan : une valeur repérée compte au moins 9 nœuds (trois runs) : refusée par le plan, avant tout rendu.
    const early = new Spy(1_000_000, 8);
    const r2 = new DrawingRenderer(model(), early);
    r2.markers = SEAL;
    expect(() => r2.renderPart(doc())).toThrow(/nœuds/);
    expect(early.calls).toBe(0);
  });
});
