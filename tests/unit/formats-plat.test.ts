/**
 * Chantier L, mission 3, point 2 — documents ODF à plat (`.fodt`, `.fods`, `.fodp`) : banc des opérations. Un
 * document à plat réunit dans un seul fichier XML ce qu'un paquet range dans `content.xml`, `styles.xml` et `meta.xml` :
 * il est lu par le même moteur ODF (aucun second moteur) et doit donner la même inspection, le même aperçu et la même
 * relecture que le paquet équivalent. Contenu actif détecté comme pour l'ODF empaqueté ; refus expliqués.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { CONVERTER_ENV, locateConverter } from '../../src/backend/modules/documents/converter';
import { fodpAdapter, fodsAdapter, fodtAdapter, odpAdapter, odsAdapter, odtAdapter } from '../../src/backend/modules/documents/odt';
import type { RenderModel } from '../../src/core/documents/wordml';
import { FLAT_BASIC, flatImage, flatOdf, writeFlat } from '../fixtures/formats/flat-builder';
import { contentXml, IDENTIFYING_META, noteBody, ODP_TYPE, odpContentXml, odpStylesXml, ODS_TYPE, odsContentXml, ODT_TYPE, OTP_TYPE, OTT_TYPE, PNG_1X1, stylesXml, writeOdt } from '../fixtures/formats/odf-builder';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

const dir = mkdtempSync(join(tmpdir(), 'formats-plat-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const f = (name: string) => join(dir, name);

function errorOf(fn: () => unknown): (Error & { code?: string; details?: { detail?: string } }) | undefined {
  try {
    fn();
  } catch (e) {
    return e as Error & { code?: string; details?: { detail?: string } };
  }
  return undefined;
}

/** Modèle de rendu : une valeur par emplacement simple, une ligne pour chaque liste. */
function modelFor(slots: { slot: string; kind: string; columns?: string[] }[]): RenderModel {
  const m: RenderModel = { scalars: {}, lists: {} };
  for (const s of slots) {
    if (s.kind === 'list') m.lists[s.slot] = { label: s.slot, rows: [{ key: 'L-1', cells: Object.fromEntries((s.columns ?? []).map((c) => [c, { text: `Cellule ${c}`, label: c }])) }] };
    else m.scalars[s.slot] = { text: `Valeur ${s.slot}`, label: s.slot };
  }
  return m;
}
/** Retire les métadonnées (`office:meta`) d'un document à plat. */
const withoutMeta = (xml: string) => xml.replace(/<office:meta>[\s\S]*?<\/office:meta>/, '');

const KINDS = [
  { format: 'fodt', flat: fodtAdapter, packed: odtAdapter, type: ODT_TYPE, template: OTT_TYPE, content: contentXml(), styles: stylesXml(), out: '.fodt' },
  { format: 'fods', flat: fodsAdapter, packed: odsAdapter, type: ODS_TYPE, template: 'application/vnd.oasis.opendocument.spreadsheet-template', content: odsContentXml(), styles: stylesXml(), out: '.fods' },
  { format: 'fodp', flat: fodpAdapter, packed: odpAdapter, type: ODP_TYPE, template: OTP_TYPE, content: odpContentXml(), styles: odpStylesXml(), out: '.fodp' },
] as const;

describe.each(KINDS)('document ODF à plat $format : même moteur, mêmes résultats que le paquet', (k) => {
  const flatFile = writeFlat(f(`note.${k.format}`), { type: k.type, content: k.content, styles: k.styles, meta: IDENTIFYING_META });
  const packedFile = writeOdt(f(`note-paquet.${k.format.slice(1)}`), { type: k.type, content: k.content, styles: k.styles, meta: IDENTIFYING_META });

  it(`importer : emplacements, métadonnées et relecture identiques au paquet ; choisi par son extension (formats:${k.format}:import)`, () => {
    expect(adapterFor(flatFile)).toBe(k.flat);
    const flat = k.flat.inspect(flatFile);
    const packed = k.packed.inspect(packedFile);
    expect(flat.slots).toEqual(packed.slots);
    expect(flat.slots.length).toBeGreaterThan(3);
    expect(flat.problems).toEqual(packed.problems);
    expect(flat.identifying).toEqual(packed.identifying);
    expect(flat.identifying).toContain('Auteur initial : Camille Martin');
    expect(flat.activeContent).toEqual([]);
    expect(flat.unreadable).toEqual([]);
    expect(flat.review).toEqual(packed.review);
  });

  it(`prévisualiser : même aperçu que le paquet (formats:${k.format}:preview)`, () => {
    const model = modelFor(k.flat.inspect(flatFile).slots);
    const flat = k.flat.preview(flatFile, model);
    const packed = k.packed.preview(packedFile, model);
    expect(flat.paragraphs).toEqual(packed.paragraphs);
    expect(flat.report).toEqual(packed.report);
    expect(flat.paragraphs.join('\n')).toContain('Valeur objectif');
    expect(flat.paragraphs.join('\n')).not.toContain('{{objectif}}');
  });

  it(`générer : document à plat, valeurs relues (signets, sauf présentation), même texte que le paquet généré (formats:${k.format}:generate)`, () => {
    const model = modelFor(k.flat.inspect(flatFile).slots);
    const out = f(`gen${k.out}`);
    const report = k.flat.render(flatFile, model, out);
    expect(report.missing).toEqual([]);
    expect(report.leftover).toEqual([]);
    expect(k.flat.outputExtension).toBe(k.out);
    const xml = readFileSync(out, 'utf8');
    expect(xml.startsWith('<?xml')).toBe(true);
    expect(xml).toMatch(new RegExp(`<office:document [^>]*office:mimetype="${k.type.replace(/\./g, '\\.')}"`));
    const packedOut = f(`gen-paquet.${k.format.slice(1)}`);
    k.packed.render(packedFile, model, packedOut);
    const read = k.flat.read(out);
    if (k.format === 'fodp') {
      // Présentation : aucun signet (LibreOffice Impress refuse de les ouvrir, mission 4) ; valeurs dans le texte.
      expect(xml).not.toContain('text:bookmark');
      expect(read.controls).toEqual([]);
      expect(read.text).toContain('Valeur objectif');
    } else {
      expect(xml).toContain('<text:bookmark-start text:name="pos:objectif"/>Valeur objectif<text:bookmark-end text:name="pos:objectif"/>');
      expect(read.controls.find((c) => c.tag === 'pos:objectif')?.text).toBe('Valeur objectif');
      expect(read.controls.find((c) => c.tag === 'pos:actions[L-1].titre')?.text).toBe('Cellule titre');
    }
    expect(read).toEqual(k.packed.read(packedOut));
    // Hors emplacements, tout est repris : métadonnées et styles intacts.
    expect(xml).toContain('<meta:initial-creator>Camille Martin</meta:initial-creator>');
    expect(k.flat.inspect(out).slots).toEqual([]);
    // Un modèle à plat produit un document (type annoncé par la racine).
    const template = writeFlat(f(`modele.${k.format}`), { type: k.template, content: k.content, styles: k.styles });
    const fromTemplate = f(`depuis-modele${k.out}`);
    k.flat.render(template, model, fromTemplate);
    expect(readFileSync(fromTemplate, 'utf8')).toContain(`office:mimetype="${k.type}"`);
    expect(readFileSync(fromTemplate, 'utf8')).not.toContain('-template"');
  });

  it(`exporter : copie sans métadonnées identifiantes, rien d’autre modifié (formats:${k.format}:export)`, () => {
    const out = f(`copie${k.out}`);
    const removed = k.flat.anonymizedCopy(flatFile, out);
    expect(removed).toEqual(k.packed.anonymizedCopy(packedFile, f(`copie-paquet.${k.format.slice(1)}`)));
    expect(k.flat.inspect(out).identifying).toEqual([]);
    expect(withoutMeta(readFileSync(out, 'utf8'))).toBe(withoutMeta(readFileSync(flatFile, 'utf8')));
    // Rien à retirer : copie à l'identique.
    const again = f(`copie-2${k.out}`);
    expect(k.flat.anonymizedCopy(out, again)).toEqual([]);
    expect(readFileSync(again).equals(readFileSync(out))).toBe(true);
  });
});

describe('document à plat : contenu actif, images, refus', () => {
  it('macros Basic incorporées (`office:scripts`), macro liée à un événement, objet OLE incorporé : signalés, jamais exécutés (formats:fodt:import)', () => {
    const body = noteBody() + '<text:p><draw:frame draw:name="Objet"><draw:object-ole><office:binary-data>0M8R4KGxGuE=</office:binary-data></draw:object-ole></draw:frame></text:p>';
    const events = '<office:event-listeners><script:event-listener script:language="ooo:script" script:event-name="dom:load" xlink:href="vnd.sun.star.script:Standard.Module1.Main?language=Basic&amp;location=document"/></office:event-listeners>';
    const xml = flatOdf({ content: contentXml(body), scripts: FLAT_BASIC + `<office:script script:language="ooo:script"/>` }).replace('<office:scripts>', `<office:scripts>${events}`);
    const file = f('macros.fodt');
    writeFileSync(file, xml);
    const a = fodtAdapter.inspect(file).activeContent.join('\n');
    expect(a).toMatch(/Script en ligne \(macros\.fodt : ooo:Basic\)/);
    expect(a).toMatch(/Macro liée à un événement \(macros\.fodt : dom:load\)/);
    expect(a).toMatch(/Lien qui lance une macro \(vnd\.sun\.star\.script:Standard\.Module1\.Main/);
    expect(a).toMatch(/Objet incorporé en ligne \(macros\.fodt, draw:object-ole\)/);
    // Témoin : sans ces éléments, rien.
    expect(fodtAdapter.inspect(writeFlat(f('sans.fodt'))).activeContent).toEqual([]);
  });

  it('images incorporées (base64) : comptées dans l’aide à la relecture et signalées (formats:fodt:import)', () => {
    const b64 = PNG_1X1.toString('base64');
    const file = writeFlat(f('image.fodt'), { content: contentXml(noteBody() + `<text:p>${flatImage('Logo', b64)}</text:p>`) });
    const i = fodtAdapter.inspect(file);
    expect(i.review.images).toEqual([{ name: 'Logo (incorporée)', bytes: PNG_1X1.length }]);
    expect(i.remarks.map((r) => r.code)).toContain('images');
  });

  it('refus expliqués : paquet ZIP renommé, autre racine, autre type, fichier trop grand en nœuds (formats:fodt:import)', () => {
    const zip = f('paquet.fodt');
    copyFileSync(writeOdt(f('p.odt')), zip);
    expect(errorOf(() => fodtAdapter.inspect(zip))).toMatchObject({ code: 'VALIDATION', message: 'Ce fichier n’est pas un texte ODF à plat (.fodt) exploitable.' });
    const content = f('contenu.fodt');
    writeFileSync(content, contentXml());
    expect(errorOf(() => fodtAdapter.inspect(content))).toMatchObject({ code: 'VALIDATION', details: { detail: expect.stringContaining('office:document attendu') } });
    const sheet = writeFlat(f('classeur.fodt'), { type: ODS_TYPE, content: odsContentXml() });
    expect(errorOf(() => fodtAdapter.inspect(sheet))).toMatchObject({ code: 'VALIDATION', details: { detail: expect.stringContaining('spreadsheet') } });
    expect(fodsAdapter.inspect(writeFlat(f('classeur.fods'), { type: ODS_TYPE, content: odsContentXml() })).slots.length).toBeGreaterThan(0);
    // Taille maximale d'un modèle (50 Mo), comme pour un paquet : un commentaire de 51 Mo (un seul nœud) est refusé.
    const big = f('gros.fodt');
    writeFileSync(big, flatOdf().replace('<office:body>', `<!--${' '.repeat(51 * 1024 * 1024)}--><office:body>`));
    expect(errorOf(() => fodtAdapter.inspect(big))).toMatchObject({ code: 'VALIDATION', details: { detail: 'fichier trop volumineux' } });
    const bomb = f('bombe.fodt');
    writeFileSync(bomb, flatOdf({ content: contentXml(`<text:p>{{projet}}</text:p>${'<text:p/>'.repeat(2_000_001)}`) }));
    expect(errorOf(() => fodtAdapter.inspect(bomb))).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Ce fichier ne peut pas être analysé : la partie bombe\.fodt contient plus de 2.000.000 nœuds XML/u) });
  }, 60_000);
});

// Fichiers produits par LibreOffice lui-même (présent sur la machine) : robustesse, pas une preuve de la matrice.
// Ignoré quand LibreOffice n'est pas installé ou ne sait pas convertir (paquet « core » seul, sans Writer, Calc ni Impress).
// D-228 : hors Linux, LibreOffice retenu par la recherche du produit (`locateConverter` sans PROJECT_OS_CONVERTER : sous
// Windows soffice.exe puis soffice.com du PATH, puis Program Files) ; sous Linux, les deux chemins d'avant. Profil désigné
// par `pathToFileURL(…).href`, comme le produit (`file://${chemin}` donnait `file://C:\…`, adresse mal formée sous
// Windows ; identique sous Linux pour un chemin sans caractère à échapper).
const sansVariable = (): string | null => {
  const saved = process.env[CONVERTER_ENV];
  delete process.env[CONVERTER_ENV];
  try { return locateConverter().path; } finally { if (saved !== undefined) process.env[CONVERTER_ENV] = saved; }
};
const SOFFICE = process.platform === 'linux' ? ['/usr/bin/soffice', '/usr/lib/libreoffice/program/soffice'].find((p) => existsSync(p)) : sansVariable() ?? undefined;
const convert = (source: string, ext: string, out: string) =>
  spawnSync(SOFFICE!, ['--headless', `-env:UserInstallation=${pathToFileURL(join(out, 'profil')).href}`, '--convert-to', ext, '--outdir', out, source], { encoding: 'utf8', timeout: 120_000 });
// Exigé par la recette Windows qui l'a installé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : introuvable ou sans conversion, le
// fichier échoue (tests/helpers/exigence-composants.mts).
const CONVERTS = exigerLibreOffice((() => {
  if (!SOFFICE) return false;
  const out = mkdtempSync(join(dir, 'sonde-'));
  convert(join(CORPUS_DIR, 'texte/note.odt'), 'fodt', out);
  return readdirSync(out).some((n) => n.endsWith('.fodt'));
})(), SOFFICE ? `${SOFFICE} : note.odt non converti en .fodt` : 'LibreOffice introuvable');
describe.skipIf(!CONVERTS)('documents à plat écrits par LibreOffice (présent sur la machine)', () => {
  it.each([
    ['texte/note.odt', 'fodt', fodtAdapter, odtAdapter],
    ['tableur/note.ods', 'fods', fodsAdapter, odsAdapter],
    ['presentation/note.odp', 'fodp', fodpAdapter, odpAdapter],
  ] as const)('%s converti en .%s par LibreOffice : mêmes emplacements, aperçu et génération faits', (source, ext, flat, packed) => {
    const out = mkdtempSync(join(dir, 'lo-'));
    const r = convert(join(CORPUS_DIR, source), ext, out);
    const file = readdirSync(out).find((n) => n.endsWith(`.${ext}`));
    expect(file, r.stderr).toBeDefined();
    const path = join(out, file!);
    const slots = flat.inspect(path).slots;
    expect(slots.map((s) => s.slot)).toEqual(packed.inspect(join(CORPUS_DIR, source)).slots.map((s) => s.slot));
    const model = modelFor(slots);
    expect(flat.preview(path, model).paragraphs.join('\n')).toContain('Valeur objectif');
    flat.render(path, model, join(out, `gen.${ext}`));
    const read = flat.read(join(out, `gen.${ext}`));
    if (ext === 'fodp') expect(read.text).toContain('Valeur objectif');
    else expect(read.controls.find((c) => c.tag === 'pos:objectif')?.text).toBe('Valeur objectif');
  }, 180_000);
});
