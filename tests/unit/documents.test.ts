/**
 * Chantier D — logique pure des documents : XML maîtrisé, emplacements découpés par Word, rendu (valeurs absentes
 * signalées), relecture des contrôles balisés, sources de données, validation des correspondances, conversions.
 */
import { describe, expect, it } from 'vitest';
import type { Binding } from '../../src/core/contracts/api/documents';
import type { Item, Project } from '../../src/core/contracts/entities';
import { buildRenderModel, normalizeForCompare, parseDocumentValue, resolveScalar, sampleRenderModel, sourceCatalog, validateBindings, type DataContext } from '../../src/core/documents/sources';
import { extractText, inspectPart, parsePlaceholder, parseTag, readControls, Renderer, summarizeInspection, type PartInspection } from '../../src/core/documents/wordml';
import { parseXml, serializeXml, XmlError } from '../../src/core/documents/xml';
import { missingMarker } from '../../src/core/documents/missing-marker';
import { documentXml, headerXml, noteBody, p } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod, noteMethodRenamed } from '../fixtures/documents/method';

const bindings = NOTE_BINDINGS as unknown as Binding[];

function inspect(...xml: string[]) {
  const acc: PartInspection = { slots: new Map(), malformed: [] };
  for (const x of xml) inspectPart(parseXml(x), acc);
  return summarizeInspection(acc);
}

describe('XML maîtrisé', () => {
  it('relit et réécrit une partie à l’identique (attributs, espaces, entités, déclaration)', () => {
    const src = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="x"><w:body><w:p w:rsidR="00A1"><w:r><w:t xml:space="preserve"> A &amp; B &lt;c&gt; </w:t></w:r></w:p><!-- note --></w:body></w:document>`;
    expect(serializeXml(parseXml(src))).toBe(src);
  });

  it('refuse un XML mal formé ou une DTD (aucune résolution d’entité externe)', () => {
    expect(() => parseXml('<a><b></a>')).toThrow(XmlError);
    expect(() => parseXml('<a>')).toThrow(XmlError);
    expect(() => parseXml('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>')).toThrow(XmlError);
    expect(() => parseXml('texte seul')).toThrow(XmlError);
  });
});

describe('emplacements des modèles', () => {
  it('analyse la syntaxe {{nom}} et {{liste.colonne}}', () => {
    expect(parsePlaceholder(' objectif ')).toEqual({ slot: 'objectif', column: null });
    expect(parsePlaceholder('actions.titre')).toEqual({ slot: 'actions', column: 'titre' });
    expect(parsePlaceholder('a.b.c')).toBeNull();
    expect(parsePlaceholder('é')).toEqual({ slot: 'é', column: null });
    expect(parsePlaceholder('')).toBeNull();
  });

  it('détecte les emplacements découpés en plusieurs runs (correcteur) et la liste du tableau', () => {
    const r = inspect(documentXml(noteBody()), headerXml('Référence {{reference}}'));
    expect(r.problems).toEqual([]);
    expect(r.slots).toEqual([
      { slot: 'actions', kind: 'list', columns: ['echeance', 'ref', 'titre'], occurrences: 3 },
      { slot: 'date', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'objectif', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'projet', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'redacteur', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'reference', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'responsable', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'statut', kind: 'scalar', columns: [], occurrences: 1 },
    ]);
  });

  it('signale les emplacements mal formés, une liste hors tableau et un usage mixte', () => {
    const r = inspect(documentXml(p('{{mal formé}}') + p('{{liste.col}}') + p('{{x}}') + p('{{x.y}}')));
    expect(r.problems.map((x) => x.message)).toEqual([
      expect.stringContaining('Emplacement mal formé : « {{mal formé}} »'),
      expect.stringContaining('La liste « liste » doit être placée dans une ligne de tableau'),
      expect.stringContaining('« x » est utilisé à la fois comme valeur simple et comme liste'),
      expect.stringContaining('La liste « x » doit être placée dans une ligne de tableau'),
    ]);
  });
});

describe('emplacements non remplaçables (liens, révisions, champs, contrôles, sauts de ligne)', () => {
  const cases: [string, string, string][] = [
    ['lien hypertexte', '<w:p><w:hyperlink r:id="rId9"><w:r><w:t>{{lien}}</w:t></w:r></w:hyperlink></w:p>', '{{lien}}'],
    ['révision suivie non acceptée', '<w:p><w:ins w:id="1" w:author="A" w:date="2026-01-01T00:00:00Z"><w:r><w:t>{{revise}}</w:t></w:r></w:ins></w:p>', '{{revise}}'],
    ['champ Word', '<w:p><w:fldSimple w:instr=" PAGE "><w:r><w:t>{{champ}}</w:t></w:r></w:fldSimple></w:p>', '{{champ}}'],
    ['contrôle de contenu existant', '<w:p><w:sdt><w:sdtPr><w:tag w:val="x"/></w:sdtPr><w:sdtContent><w:r><w:t>{{ctl}}</w:t></w:r></w:sdtContent></w:sdt></w:p>', '{{ctl}}'],
    ['coupé par un saut de ligne, une tabulation, une image ou un champ', '<w:p><w:r><w:t>{{cou</w:t><w:br/><w:t>pe}}</w:t></w:r></w:p>', '{{coupe}}'],
  ];
  it.each(cases)('%s : signalé à l’import (bloque la publication) et au compte rendu de génération', (reason, body, placeholder) => {
    const r = inspect(documentXml(p('{{ok}}') + body));
    expect(r.slots.map((x) => x.slot)).toEqual(['ok']);
    expect(r.problems.map((x) => x.message)).toEqual([expect.stringMatching(new RegExp(`Emplacement non remplaçable : ${placeholder.replace(/[\\{}]/g, '\\$&')} \\(${reason}\\)`))]);
    const doc = parseXml(documentXml(p('{{ok}}') + body));
    const renderer = new Renderer({ scalars: { ok: { text: 'Valeur {{pas un emplacement}}', label: 'Ok' } }, lists: {} });
    renderer.renderPart(doc);
    // Le texte d'une valeur insérée n'est pas pris pour un emplacement ; l'emplacement ignoré, lui, est signalé.
    expect(renderer.report.leftover).toEqual([placeholder]);
  });

  it('zone de texte : emplacement détecté et remplacé', () => {
    const body =
      '<w:p><w:r><w:drawing><wp:inline><a:graphic><a:graphicData><wps:wsp><wps:txbx><w:txbxContent><w:p><w:r><w:t>{{zone}}</w:t></w:r></w:p></w:txbxContent></wps:txbx></wps:wsp></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
    expect(inspect(documentXml(body))).toEqual({ slots: [{ slot: 'zone', kind: 'scalar', columns: [], occurrences: 1 }], problems: [] });
    const doc = parseXml(documentXml(body));
    const renderer = new Renderer({ scalars: { zone: { text: 'Dans la zone', label: 'Zone' } }, lists: {} });
    renderer.renderPart(doc);
    expect(serializeXml(doc)).toContain('Dans la zone');
    expect(renderer.report.leftover).toEqual([]);
  });

  it('texte supprimé d’une révision suivie : ignoré (ce n’est plus du contenu)', () => {
    const body = '<w:p><w:del w:id="2" w:author="A" w:date="2026-01-01T00:00:00Z"><w:r><w:delText>{{ancien}}</w:delText></w:r></w:del></w:p>';
    expect(inspect(documentXml(body)).problems).toEqual([]);
  });
});

describe('rendu et relecture', () => {
  const model = {
    scalars: {
      projet: { text: 'Refonte intranet', label: 'Projet — Nom' },
      objectif: { text: 'Moderniser\nl’intranet', label: 'Projet — Objectif' },
      responsable: { text: null, label: 'Projet — Responsable du projet' },
      redacteur: { text: 'Camille', label: 'Note — Rédacteur' },
      statut: { text: 'Brouillon', label: 'Note — Statut' },
      date: { text: '26/09/2026', label: 'Date' },
    },
    lists: {
      actions: {
        label: 'Actions',
        rows: [
          { key: 'A-1', cells: { ref: { text: 'A-1', label: 'A-1 — Réf' }, titre: { text: 'Recenser & prioriser', label: 'A-1 — Titre' }, echeance: { text: null, label: 'A-1 — Échéance' } } },
          { key: 'A-3', cells: { ref: { text: 'A-3', label: 'A-3 — Réf' }, titre: { text: 'Déployer', label: 'A-3 — Titre' }, echeance: { text: '01/12/2026', label: 'A-3 — Échéance' } } },
        ],
      },
    },
  };

  it('remplace chaque emplacement par un contrôle balisé, répète la ligne, signale les absences', () => {
    const doc = parseXml(documentXml(noteBody()));
    const r = new Renderer(model);
    r.renderPart(doc);
    const xml = serializeXml(doc);
    // Plus aucun emplacement brut ; XML toujours bien formé.
    expect(xml).not.toContain('{{');
    expect(() => parseXml(xml)).not.toThrow();
    // Mise en forme du premier run conservée (gras), marques du correcteur conservées.
    expect(xml).toContain('<w:tag w:val="pos:projet"/>');
    expect(xml).toMatch(/<w:sdtContent><w:r><w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">Refonte intranet<\/w:t><\/w:r><\/w:sdtContent>/);
    expect(xml).toContain('<w:proofErr w:type="spellStart"/>');
    // Valeur absente : marqueur visible, surligné à la bonne place des propriétés, signalé au compte rendu.
    expect(xml).toContain('À compléter : responsable du projet');
    expect(xml).toContain('<w:highlight w:val="yellow"/>');
    expect(r.report.missing).toEqual([
      { slot: 'responsable', rowKey: null, column: null, label: 'Projet — Responsable du projet' },
      { slot: 'actions', rowKey: 'A-1', column: 'echeance', label: 'A-1 — Échéance' },
    ]);
    expect(r.report.unbound).toEqual([]);
    // Ligne répétée pour A-1 et A-3 ; en-tête du tableau intact ; saut de ligne conservé.
    expect(xml.match(/<w:tr>/g)).toHaveLength(3);
    expect(xml).toContain('pos:actions[A-3].echeance');
    expect(xml).toContain('Moderniser</w:t><w:br/><w:t xml:space="preserve">l’intranet');
    expect(xml).toContain('Recenser &amp; prioriser');

    const controls = readControls(doc);
    const byTag = Object.fromEntries(controls.map((c) => [c.tag, c.text]));
    expect(byTag['pos:projet']).toBe('Refonte intranet');
    expect(byTag['pos:objectif']).toBe('Moderniser\nl’intranet');
    expect(byTag['pos:responsable']).toBeNull();
    expect(byTag['pos:actions[A-1].titre']).toBe('Recenser & prioriser');
    expect(byTag['pos:actions[A-1].echeance']).toBeNull();
    expect(controls.find((c) => c.tag === 'pos:actions[A-3].titre')!.parsed).toEqual({ kind: 'cell', slot: 'actions', rowKey: 'A-3', column: 'titre' });
    const text = extractText(doc);
    expect(text).toContain('Note — Refonte intranet');
    expect(text).toContain('Déployer');
  });

  it('liste vide : une seule ligne « Aucun élément » ; emplacement sans correspondance signalé', () => {
    const doc = parseXml(documentXml(noteBody()));
    const r = new Renderer({ scalars: { projet: { text: 'P', label: 'Projet' } }, lists: { actions: { label: 'Actions', rows: [] } } });
    r.renderPart(doc);
    const xml = serializeXml(doc);
    expect(xml.match(/<w:tr>/g)).toHaveLength(2);
    expect(xml).toContain('pos:actions[]');
    expect(xml).toContain('Aucun élément');
    expect(r.report.unbound.sort()).toEqual(['date', 'objectif', 'redacteur', 'responsable', 'statut']);
    expect(readControls(doc).find((c) => c.tag === 'pos:actions[]')!.parsed).toEqual({ kind: 'empty', slot: 'actions' });
  });

  it('balises : lecture défensive', () => {
    expect(parseTag('pos:x')).toEqual({ kind: 'scalar', slot: 'x' });
    expect(parseTag('autre:x')).toBeNull();
    expect(parseTag('pos:x[A-1]')).toBeNull();
  });
});

describe('sources de données et correspondances', () => {
  const def = noteMethod();
  const note = def.objectTypes.find((t) => t.key === 'note')!;
  const project: Project = {
    id: 'p1', code: 'PRJ', name: 'Refonte', description: '', methodKey: def.key, methodVersion: def.version, status: 'active', currentPhase: null,
    fields: { objectif: 'Moderniser', date_debut: '2026-10-01' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1,
  };
  const item = (id: string, typeKey: string, ref: string, title: string, state: string, fields = {}): Item => ({
    id, projectId: 'p1', typeKey, ref, title, state, fields, origin: { kind: 'manual' }, phase: null, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null,
  });
  const doc = item('n1', 'note', 'N-1', 'Note de lancement', 'brouillon', { redacteur: 'Camille' });
  const ctx: DataContext = {
    def, project, methodName: def.name, doc, docType: note,
    items: [doc, item('a2', 'action', 'A-2', 'Déployer', 'terminee'), item('a1', 'action', 'A-1', 'Recenser', 'a_faire', { echeance: '2026-10-15' }), item('a10', 'action', 'A-10', 'Former', 'en_cours')],
    generation: { date: '2026-09-26', author: 'Camille', version: 3 },
  };

  it('catalogue : champs du projet, de l’objet document, génération et listes des autres types', () => {
    const cat = sourceCatalog(def, note);
    expect(cat.scalars.map((s) => s.source)).toEqual(expect.arrayContaining(['project.name', 'project.fields.objectif', 'doc.ref', 'doc.fields.redacteur', 'generation.date']));
    // Doc-B3 : « Tableau à remplir dans le document » proposé à la fin.
    expect(cat.lists.map((l) => l.typeKey)).toEqual(['action', 'decision', 'reunion', '@a_remplir']);
    expect(cat.lists[0]!.columns.map((c) => c.source)).toContain('fields.echeance');
  });

  it('résout les valeurs avec provenance ; valeur absente = null avec motif, jamais inventée', () => {
    expect(resolveScalar('project.fields.objectif', ctx)).toMatchObject({ text: 'Moderniser', provenance: 'Champ « Objectif » du projet PRJ « Refonte »' });
    expect(resolveScalar('project.fields.date_debut', ctx).text).toBe('01/10/2026');
    expect(resolveScalar('project.fields.responsable', ctx)).toMatchObject({ text: null, reason: 'Donnée non renseignée' });
    expect(resolveScalar('project.fields.inexistant', ctx)).toMatchObject({ text: null, reason: `Ce champ n’existe pas dans la méthode « ${ctx.def.name} » (version ${ctx.def.version})` });
    expect(resolveScalar('doc.state', ctx).text).toBe('Brouillon');
    expect(resolveScalar('doc.fields.redacteur', ctx)).toMatchObject({ text: 'Camille', itemId: 'n1' });
    expect(resolveScalar('generation.version', ctx).text).toBe('3');
    expect(resolveScalar('inconnu.x', ctx).text).toBeNull();
  });

  it('modèle de rendu : lignes ouvertes triées par numéro, cellules absentes signalées', () => {
    const built = buildRenderModel(bindings, ctx);
    expect(built.rows.actions).toEqual(['A-1', 'A-10']);
    expect(built.model.lists.actions!.rows[0]!.cells.echeance).toEqual({ text: '15/10/2026', typed: { kind: 'date', iso: '2026-10-15', code: 'dd/mm/yyyy' }, label: 'A-1 — Échéance' });
    expect(built.missing.map((m) => `${m.slot}${m.rowKey ? `[${m.rowKey}].${m.column}` : ''}`)).toEqual(['responsable', 'actions[A-10].echeance']);
    expect(built.values['actions[A-1].titre']).toMatchObject({ text: 'Recenser', provenance: 'Titre de A-1 « Recenser »', itemId: 'a1' });
    const sample = sampleRenderModel(bindings, [{ slot: 'objectif', kind: 'scalar', columns: [], occurrences: 1 }, { slot: 'libre', kind: 'scalar', columns: [], occurrences: 1 }]);
    expect(sample.scalars.objectif!.text).toBe('‹Projet — Objectif›');
    expect(sample.scalars.libre!.text).toBe('‹libre›');
  });

  it('validation : tout est relié dans la version de référence', () => {
    const slots = inspect(documentXml(noteBody()), headerXml('Référence {{reference}}')).slots;
    expect(validateBindings(bindings, slots, { def, docTypeKey: 'note' })).toEqual([]);
  });

  it('validation : champ supprimé, champ renommé (suggestion), colonne renommée, emplacement non relié', () => {
    const slots = inspect(documentXml(noteBody() + p('{{nouveau}}'))).slots;
    const issues = validateBindings(bindings, slots, { def: noteMethodRenamed(), docTypeKey: 'note' });
    const errors = issues.filter((i) => i.severity === 'error');
    expect(errors.find((i) => i.slot === 'objectif')).toMatchObject({
      message: expect.stringContaining('Un champ de même nom existe : « Objectif »'),
      detail: 'objectif → objectif_projet',
      suggestion: { source: 'project.fields.objectif_projet', label: 'Objectif' },
    });
    expect(errors.find((i) => i.slot === 'responsable')!.message).toContain('a été supprimé ou renommé dans la méthode « Méthode de test documentaire » (version 1.1.0)');
    expect(errors.find((i) => i.slot === 'actions')).toMatchObject({ suggestion: { column: 'echeance', source: 'fields.date_limite' } });
    expect(errors.find((i) => i.slot === 'nouveau')!.message).toContain('n’a pas de correspondance');
    // Emplacement de l'en-tête absent de ce fichier : correspondance inutile signalée sans bloquer.
    expect(issues.find((i) => i.slot === 'reference')).toMatchObject({ severity: 'warning' });
  });

  it('validation : type non documentaire, nature incohérente, doublon', () => {
    const def2 = noteMethod();
    const slots = [{ slot: 'x', kind: 'list' as const, columns: ['a'], occurrences: 1 }];
    expect(validateBindings([], [], { def: def2, docTypeKey: 'action' })[0]!.message).toContain('n’est pas un type de document');
    expect(validateBindings([{ slot: 'x', kind: 'scalar', source: 'project.name', label: 'Nom' }], slots, { def: def2, docTypeKey: 'note' })[0]!.message).toContain('est une liste dans le modèle');
    const dup: Binding[] = [
      { slot: 'x', kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: [{ column: 'a', source: 'title', label: 'Titre' }] },
      { slot: 'x', kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: [{ column: 'a', source: 'title', label: 'Titre' }] },
    ];
    expect(validateBindings(dup, slots, { def: def2, docTypeKey: 'note' }).map((i) => i.message)).toContain('« x » a plusieurs correspondances.');
  });
});

describe('conversion d’une valeur relue', () => {
  const f = (type: string, extra = {}) => ({ key: 'k', label: 'Champ', type, ...extra }) as never;
  it('convertit sans deviner', () => {
    expect(parseDocumentValue(f('text'), '  Bonjour  ')).toEqual({ value: 'Bonjour' });
    expect(parseDocumentValue(f('number'), '1 234,5')).toEqual({ value: 1234.5 });
    expect(parseDocumentValue(f('number'), 'beaucoup')).toHaveProperty('issue');
    expect(parseDocumentValue(f('date'), '05/11/2026')).toEqual({ value: '2026-11-05' });
    expect(parseDocumentValue(f('date'), '31/02/2026')).toHaveProperty('issue');
    expect(parseDocumentValue(f('enum', { options: [{ key: 'haute', label: 'Haute' }] }), 'haute')).toEqual({ value: 'haute' });
    expect(parseDocumentValue(f('enum', { options: [{ key: 'haute', label: 'Haute' }] }), 'Très haute')).toHaveProperty('issue');
    expect(parseDocumentValue(f('boolean'), 'Oui')).toEqual({ value: true });
    expect(parseDocumentValue(f('reference'), 'A-1')).toHaveProperty('issue');
    expect(parseDocumentValue(f('text'), null)).toEqual({ value: null });
    expect(normalizeForCompare(' a   b \r\n c ')).toBe('a b\nc');
  });

  it('même règle que l’import pour les nombres, dates et oui/non (CH-06)', async () => {
    const { parseBoolean, parseDate, parseNumber } = await import('../../src/core/domain/values');
    const { normalizeFieldValue } = await import('../../src/core/domain/fields');
    const same = (type: string, text: string, parse: (t: string) => { ok: boolean; value?: unknown; error?: string }) => {
      const p = parse(text);
      expect(parseDocumentValue(f(type), text)).toEqual(p.ok ? { value: p.value } : { issue: p.error });
    };
    for (const text of ['1.234,5', '1,234.5', '1 234,5', '12 €', '1,5E+3', '0x10', '.5', '12%', 'beaucoup']) same('number', text, parseNumber);
    for (const text of ['05/11/2026', '5.11.2026', '2026-11-05', '2026-11-05 00:00', '2026-11-05 10:30', '05/11/26', '31/02/2026']) same('date', text, parseDate);
    for (const text of ['Oui', 'non', '1', '0', 'yes', 'peut-être']) same('boolean', text, parseBoolean);
    expect(parseDocumentValue(f('number'), '0x10')).toHaveProperty('issue');
    // Normalisation des champs : un nombre reçu sous forme de texte suit la même règle ; aucune valeur devinée.
    expect(normalizeFieldValue(f('number'), '1 234,5')).toEqual({ value: 1234.5 });
    expect(normalizeFieldValue(f('number'), '0x10')).toMatchObject({ value: null, issue: expect.stringContaining('nombre') });
    expect(normalizeFieldValue(f('number'), 12)).toEqual({ value: 12 });
  });
});

describe('bibliothèque générique et anonymisation (logique pure)', () => {
  it('chaque modèle fourni est anonyme : noms d’emplacements neutres, aucun problème, aucune donnée identifiante', async () => {
    const { LIBRARY, libraryDocumentXml, previewLibrary, findIdentifyingMetadata } = await import('../../src/core/documents/library');
    const { minimalPackageParts } = await import('../../src/core/documents/wordml-build');
    for (const t of LIBRARY) {
      const pv = previewLibrary(t);
      expect(pv.problems).toEqual([]);
      expect(pv.slots.length).toBeGreaterThan(0);
      for (const s of pv.slots) expect(s.slot).toMatch(/^[a-z_]+$/);
      const xml = libraryDocumentXml(t);
      expect(findIdentifyingMetadata('word/document.xml', xml)).toEqual([]);
      expect(minimalPackageParts(xml).map((p) => p.name)).not.toContain('docProps/core.xml');
      expect(() => parseXml(xml)).not.toThrow();
    }
  });

  it('anonymisation : auteurs, société, propriétés personnalisées ; valeurs neutres non resignalées', async () => {
    const { anonymizePart, findIdentifyingMetadata } = await import('../../src/core/documents/library');
    const core = '<cp:coreProperties xmlns:cp="c" xmlns:dc="d"><dc:title>Titre</dc:title><dc:creator>Camille</dc:creator><cp:lastModifiedBy>Dom</cp:lastModifiedBy></cp:coreProperties>';
    expect(findIdentifyingMetadata('docProps/core.xml', core).map((f) => f.label)).toEqual(['Auteur', 'Dernière modification par']);
    const clean = anonymizePart('docProps/core.xml', core)!;
    expect(clean).toContain('<dc:title>Titre</dc:title>');
    expect(findIdentifyingMetadata('docProps/core.xml', clean)).toEqual([]);
    const custom = '<Properties xmlns:vt="v"><property name="Service"><vt:lpwstr>Direction X</vt:lpwstr></property></Properties>';
    expect(findIdentifyingMetadata('docProps/custom.xml', custom)).toHaveLength(1);
    expect(findIdentifyingMetadata('docProps/custom.xml', anonymizePart('docProps/custom.xml', custom)!)).toEqual([]);
    const body = '<w:document xmlns:w="w"><w:body><w:p><w:ins w:author="Camille" w:initials="C"><w:r><w:t>x</w:t></w:r></w:ins></w:p></w:body></w:document>';
    const b2 = anonymizePart('word/document.xml', body)!;
    expect(b2).toContain('w:author="Anonyme"');
    expect(findIdentifyingMetadata('word/document.xml', b2)).toEqual([]);
    expect(anonymizePart('word/document.xml', b2)).toBeNull();
    const appXml = '<Properties><Template>C:\\Users\\cmartin\\Modeles\\Service.dotm</Template><Company>Org</Company><Pages>1</Pages></Properties>';
    expect(findIdentifyingMetadata('docProps/app.xml', appXml).map((f) => f.label)).toEqual(['Modèle d’origine', 'Société']);
    const a2 = anonymizePart('docProps/app.xml', appXml)!;
    expect(a2).toContain('<Pages>1</Pages>');
    expect(a2).not.toContain('cmartin');
  });
});

/**
 * Doc-B1 (mandat D-288, L2.3-b et L2.3-c) — relevé de décisions et procès-verbal de mise en production : deux modèles neutres
 * de la bibliothèque. Valeurs attendues écrites à la main. Le relevé porte sur toutes les décisions du projet (choix de la
 * session, à confirmer) ; décision go/no-go, date et signataires du procès-verbal sont saisis par une personne, jamais
 * préremplis ni reliés seuls par le nom.
 */
describe('Doc-B1 — relevé de décisions et procès-verbal de mise en production (L2.3-b, L2.3-c)', () => {
  const RELEVE = 'generique.releve_decisions';
  const PV_MEP = 'generique.pv_mep';
  const SAISIS = ['decision', 'date_decision', 'signataires'];

  const modele = async (key: string) => {
    const lib = await import('../../src/core/documents/library');
    const t = lib.libraryTemplate(key);
    if (!t) throw new Error(`modèle absent de la bibliothèque : ${key}`);
    return { t, lib };
  };

  it('deux modèles en version 1, ajoutés après les livrables existants, retrouvés par leur clé', async () => {
    const { LIBRARY } = await import('../../src/core/documents/library');
    // x-e (mandat D-288) : le dossier d'exploitation suit ces deux modèles (essai recalé, dit dans la note x-e).
    expect(LIBRARY.slice(-3, -1).map((t) => `${t.key} v${t.version}`)).toEqual([`${RELEVE} v1`, `${PV_MEP} v1`]);
    expect(LIBRARY.slice(-3, -1).map((t) => t.name)).toEqual(['Relevé de décisions (modèle générique)', 'Procès-verbal de mise en production (modèle générique)']);
    // Les sept modèles d'avant gardent leur clé, leur version et leur place.
    expect(LIBRARY.slice(0, 7).map((t) => `${t.key} v${t.version}`)).toEqual([
      'generique.note v1', 'generique.compte_rendu v1', 'generique.suivi v1', 'generique.note_cadrage v1', 'generique.fiche_projet v1', 'generique.pv_recette v2', 'generique.bilan_projet v2',
    ]);
  });

  it('relevé : emplacements, colonnes et intitulés attendus', async () => {
    const { t, lib } = await modele(RELEVE);
    const pv = lib.previewLibrary(t);
    expect(pv.problems).toEqual([]);
    expect(pv.slots).toEqual([
      { slot: 'chef_projet', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'code', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'date', kind: 'scalar', columns: [], occurrences: 1 },
      { slot: 'decisions', kind: 'list', columns: ['date_decision', 'decideur', 'ref', 'statut', 'titre'], occurrences: 5 },
      { slot: 'nom', kind: 'scalar', columns: [], occurrences: 1 },
    ]);
    expect(pv.paragraphs).toEqual(expect.arrayContaining(['Relevé de décisions — ‹nom›', 'Date du relevé : ‹date›', 'Décisions du projet', 'Réf.', 'Intitulé', 'Décideur', 'Date', 'Statut']));
  });

  it('procès-verbal de mise en production : emplacements attendus ; décision, date et signataires laissés à une personne', async () => {
    const { t, lib } = await modele(PV_MEP);
    const pv = lib.previewLibrary(t);
    expect(pv.problems).toEqual([]);
    expect(pv.slots.map((s) => `${s.slot}:${s.kind}${s.columns.length ? `(${s.columns.join(',')})` : ''}`)).toEqual([
      'date_decision:scalar', 'decision:scalar', 'fenetre:scalar', 'mises_en_production:list(changement,debut,fin,ref,statut,titre)', 'nom:scalar', 'objet:scalar', 'participants:scalar',
      'reserves:scalar', 'reserves_suivies:list(ref,statut,titre)', 'retour_arriere:scalar', 'signataires:scalar', 'version_livree:scalar',
    ]);
    expect(pv.paragraphs).toEqual(expect.arrayContaining([
      'Fenêtre de mise en production : ‹fenetre›', 'Mises en production et changements', 'Retour arrière prévu', 'Réserves', 'Décision', 'Visas',
      'Décision (go / no-go) : ‹decision›', 'Date de la décision : ‹date_decision›', 'Signataires : ‹signataires›', 'Nom, fonction, date, visa : ',
    ]));
    // Trois lignes de visa vides, comme le procès-verbal de recette, et rien après elles.
    expect(pv.paragraphs.slice(pv.paragraphs.lastIndexOf('Visas') + 1)).toEqual(['Nom, fonction, date, visa : ', 'Nom, fonction, date, visa : ', 'Nom, fonction, date, visa : ']);
    // Texte d'aide : les formulations sont proposées, jamais choisies ; chaque emplacement saisi est seul dans son paragraphe.
    expect(pv.paragraphs.join('\n')).toContain('À compléter par une personne habilitée. Formulations possibles : « go », « go avec réserves », « no-go ».');
    for (const slot of SAISIS) {
      const blocs = t.blocks.filter((b) => 'text' in b && b.text.includes(`{{${slot}}}`));
      expect(blocs.map((b) => ('text' in b ? b.text : '')), slot).toEqual([`{{${slot}}}`]);
    }
  });

  it('liaison par le nom sur chaque méthode fournie : la décision, sa date et les signataires ne sont jamais reliés seuls', async () => {
    const { previewLibrary } = await import('../../src/core/documents/library');
    const { autoBind } = await import('../../src/core/documents/auto-bindings');
    const { METHOD_LIBRARY } = await import('../../src/core/methods/library');
    const { typesWithTrait } = await import('../../src/core/domain/method-model');
    const pv = await modele(PV_MEP);
    const releve = await modele(RELEVE);
    // Emplacements des lignes « Décision », « Date de la décision », « Signataires », retrouvés par leur libellé (pas par leur nom).
    const saisis = pv.t.blocks.flatMap((b) => (b.kind === 'field' && ['Décision (go / no-go)', 'Date de la décision', 'Signataires'].includes(b.label) ? [...b.text.matchAll(/\{\{([^}]+)\}\}/g)].map((m) => m[1]!) : []));
    let essais = 0;
    for (const { definition: def } of METHOD_LIBRARY) {
      for (const docType of typesWithTrait(def, 'document')) {
        const { scalars } = sourceCatalog(def, docType);
        const lies = autoBind(previewLibrary(pv.t).slots, [], scalars).linked.map((l) => l.slot);
        expect(lies.filter((s) => saisis.includes(s)), `${def.key} ${def.version}`).toEqual([]);
        // Le relevé : seules des données du projet ou de la génération se relient seules ; jamais la liste des décisions.
        const r = autoBind(previewLibrary(releve.t).slots, [], scalars);
        expect(r.lists).toEqual(['decisions']);
        for (const l of r.linked) expect(l.source, `${def.key} ${def.version} ${l.slot}`).toMatch(/^(project|generation)\./);
        essais++;
      }
    }
    expect(essais).toBeGreaterThan(10);
    expect(saisis).toEqual(SAISIS);
  });

  /** Projet fictif sur la méthode fournie « Services et changements » 2.2.0 (décisions, mises en production, documents). */
  const contexte = async () => {
    const { services_2_2_0: def } = await import('../../src/core/methods/library/services-2.2.0');
    const docType = def.objectTypes.find((t) => t.key === 'document')!;
    const project: Project = {
      id: 'p1', code: 'SVC', name: 'Messagerie fictive', description: '', methodKey: def.key, methodVersion: def.version, status: 'active', currentPhase: null,
      fields: { chef_projet: 'Camille Exemple' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1,
    };
    const item = (id: string, typeKey: string, ref: string, title: string, state: string, fields = {}, deletedAt: string | null = null): Item => ({
      id, projectId: 'p1', typeKey, ref, title, state, fields, origin: { kind: 'manual' }, phase: null, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt,
    });
    const doc = item('doc1', 'document', 'DOC-1', 'Relevé', 'brouillon');
    const items = [
      doc,
      item('d2', 'decision', 'D-2', 'Choisir l’hébergement', 'prise', { decideur: 'Dominique Exemple', date_decision: '2026-11-04' }),
      item('d1', 'decision', 'D-1', 'Lancer le projet', 'prise', { decideur: 'Alex Exemple', date_decision: '2026-10-01' }),
      item('d3', 'decision', 'D-3', 'Reporter la bascule', 'abandonnee', { decideur: 'Alex Exemple', date_decision: '2026-11-20' }),
      item('d10', 'decision', 'D-10', 'Arbitrer la formation', 'a_instruire'),
      item('d4', 'decision', 'D-4', 'Décision supprimée', 'prise', { decideur: 'Alex Exemple', date_decision: '2026-11-21' }, '2026-11-22T00:00:00Z'),
      item('m1', 'mise_en_production', 'MEP-1', 'Bascule de la messagerie', 'planifiee', { debut: '2026-12-12', fin: '2026-12-13' }),
    ];
    const ctx: DataContext = { def, project, methodName: def.name, doc, docType, items, generation: { date: '2026-12-07', author: 'Camille Exemple', version: 1 } };
    return { def, ctx };
  };
  const LISTE_DECISIONS: Binding = {
    slot: 'decisions', kind: 'list', typeKey: 'decision', label: 'Décisions', filter: 'all',
    columns: [
      { column: 'ref', source: 'ref', label: 'Réf.' }, { column: 'titre', source: 'title', label: 'Titre' }, { column: 'decideur', source: 'fields.decideur', label: 'Décideur' },
      { column: 'date_decision', source: 'fields.date_decision', label: 'Date de décision' }, { column: 'statut', source: 'state', label: 'Statut' },
    ],
  };

  it('relevé rendu : toutes les décisions du projet (à instruire, prises, abandonnées), décideur et date ; décideur absent signalé', async () => {
    const { t, lib } = await modele(RELEVE);
    const { ctx } = await contexte();
    const bindings: Binding[] = [
      LISTE_DECISIONS,
      { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
      { slot: 'code', kind: 'scalar', source: 'project.code', label: 'Projet — Code' },
      { slot: 'chef_projet', kind: 'scalar', source: 'project.fields.chef_projet', label: 'Projet — Chef de projet' },
      { slot: 'date', kind: 'scalar', source: 'generation.date', label: 'Date de génération' },
    ];
    const built = buildRenderModel(bindings, ctx);
    // Toutes les décisions vivantes, dans l'ordre des numéros ; la décision supprimée n'y est pas.
    expect(built.rows.decisions).toEqual(['D-1', 'D-2', 'D-3', 'D-10']);
    const doc = parseXml(lib.libraryDocumentXml(t));
    const r = new Renderer(built.model);
    r.renderPart(doc);
    expect(r.report.leftover).toEqual([]);
    expect(r.report.unbound).toEqual([]);
    const lignes = extractText(doc);
    expect(lignes).toContain('Relevé de décisions — Messagerie fictive');
    expect(lignes).toContain('Responsable : Camille Exemple');
    expect(lignes).toMatch(/D-1\s*Lancer le projet\s*Alex Exemple\s*01\/10\/2026\s*Prise/);
    expect(lignes).toMatch(/D-3\s*Reporter la bascule\s*Alex Exemple\s*20\/11\/2026\s*Abandonnée/);
    expect(lignes).toMatch(/D-10\s*Arbitrer la formation\s*[\u200c\u200d]{24}À compléter : décideur\s*[\u200c\u200d]{24}À compléter : date de décision\s*À instruire/);
    expect(lignes).not.toContain('Décision supprimée');
    expect(built.missing.map((m) => `${m.slot}[${m.rowKey}].${m.column}`)).toEqual(['decisions[D-10].decideur', 'decisions[D-10].date_decision']);
  });

  it('procès-verbal rendu sans saisie : décision, date et signataires signalés absents, aucune formulation choisie', async () => {
    const { t, lib } = await modele(PV_MEP);
    const { ctx } = await contexte();
    const bindings: Binding[] = [
      { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
      ...SAISIS.map((slot) => ({ slot, kind: 'scalar', source: 'doc.fields.description', label: 'Document — Description' }) as Binding),
      {
        slot: 'mises_en_production', kind: 'list', typeKey: 'mise_en_production', label: 'Mises en production', filter: 'all',
        columns: [['ref', 'ref'], ['titre', 'title'], ['changement', 'fields.changement'], ['debut', 'fields.debut'], ['fin', 'fields.fin'], ['statut', 'state']].map(([column, source]) => ({ column: column!, source: source!, label: column! })),
      },
    ];
    const built = buildRenderModel(bindings, ctx);
    const doc = parseXml(lib.libraryDocumentXml(t));
    const r = new Renderer(built.model);
    r.renderPart(doc);
    const texte = extractText(doc);
    expect(texte).toMatch(/MEP-1\s*Bascule de la messagerie\s*[\u200c\u200d]{24}À compléter : changement\s*12\/12\/2026\s*13\/12\/2026\s*Planifiée/);
    expect(texte).toContain(`Décision (go / no-go) : ${missingMarker('Document — Description')}`);
    expect(built.missing.filter((m) => m.rowKey === null).map((m) => m.slot)).toEqual(SAISIS);
    // Les autres emplacements sans correspondance restent signalés, jamais remplis.
    expect(r.report.unbound.sort()).toEqual(['fenetre', 'objet', 'participants', 'reserves', 'reserves_suivies', 'retour_arriere', 'version_livree']);
    const controles = Object.fromEntries(readControls(doc).map((c) => [c.tag, c.text]));
    for (const slot of SAISIS) expect(controles[`pos:${slot}`], slot).toBeNull();
  });

  it('UC-24 : décideur renommé dans une nouvelle version de la méthode, la correction est proposée', async () => {
    const { t, lib } = await modele(RELEVE);
    const { def } = await contexte();
    const renomme = structuredClone(def);
    const decision = renomme.objectTypes.find((x) => x.key === 'decision')!;
    decision.fields = decision.fields.map((f) => (f.key === 'decideur' ? { ...f, key: 'arbitre' } : f));
    decision.roles = { ...decision.roles, assignee: 'arbitre' };
    const slots = lib.previewLibrary(t).slots;
    const scalaires: Binding[] = ['nom', 'code', 'chef_projet', 'date'].map((slot) => ({ slot, kind: 'scalar', source: 'project.name', label: 'Projet — Nom' }) as Binding);
    expect(validateBindings([LISTE_DECISIONS, ...scalaires], slots, { def, docTypeKey: 'document' })).toEqual([]);
    const issues = validateBindings([LISTE_DECISIONS, ...scalaires], slots, { def: renomme, docTypeKey: 'document' });
    expect(issues).toEqual([
      expect.objectContaining({ slot: 'decisions', severity: 'error', message: expect.stringContaining('Un champ de même nom existe : « Décideur »'), detail: 'decideur → arbitre', suggestion: { column: 'decideur', source: 'fields.arbitre', label: 'Décideur' } }),
    ]);
  });
});
