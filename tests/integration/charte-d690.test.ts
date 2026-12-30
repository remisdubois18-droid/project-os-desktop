/** D-690 à D-692 — charte de l'Espace de travail : réglée une fois, reprise par les nouveaux modèles, les PDF et les diaporamas ; en équipe, réglée par un administrateur. */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readEntries } from '../../src/backend/modules/documents/package';
import { CHARTER_PROJECT, CREATED_FORMATS, RUNNING_PAGE, type Charter, type CreatedFormat, type SourceCatalog } from '../../src/core/contracts/api/documents';
import type { DeckDesign } from '../../src/core/contracts/api/documents-template-editor';
import { charterStylesXml, DEFAULT_CHARTER, stylesWrittenHere } from '../../src/core/documents/charter';
import { starterContent } from '../../src/core/documents/template-starters';
import { dressAll, publishDressed, type Caller } from '../../src/renderer/features/documents/charter/apply-to-all';
import { testEnv, type TestEnv } from '../helpers/backend';
import { admet, ana, equipeAssemblee, ordinateur, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const LOGO = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const CHARTE: Charter = { ...DEFAULT_CHARTER, accent: '7A1F5C', second: '1F5C7A', titleFont: 'Georgia', textFont: 'Verdana', footer: { left: `Suivi de ${CHARTER_PROJECT}`, center: '', right: `Page ${RUNNING_PAGE}` }, logoAlt: 'Emblème' };

describe('sur un ordinateur', () => {
  let env: TestEnv;
  let app: BackendApp;
  let printer: FakePrinter;
  let methodKey: string;
  let typeKey: string;
  let catalog: SourceCatalog;
  let projectId: string;
  beforeEach(async () => {
    env = testEnv();
    printer = fakePrinter();
    app = env.makeApp({ printer });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const m = (await app.call('methods.list', {})).find((x) => x.status === 'published')!;
    methodKey = m.key;
    typeKey = (await app.call('methods.get', { key: m.key, version: m.version })).definition.objectTypes.find((t) => t.traits.includes('document'))!.key;
    catalog = await app.call('documents.sources', { methodKey, typeKey });
    projectId = (await app.call('projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey })).id;
  });
  afterEach(() => env.cleanup());

  const create = (format: CreatedFormat, extra: { charter?: boolean } = {}) =>
    app.call('documents.createTemplate', { format, name: 'Mon modèle', methodKey, typeKey, ...starterContent(format, format === 'docx' ? 'note' : 'vide', 'Mon modèle', catalog), ...extra });
  const read = (versionId: string) => app.call('documents.readTemplateContent', { versionId });
  const textOf = async (documentId: string, format: string) => {
    const targetPath = join(env.root, `sortie-${documentId}.${format}`);
    await app.call('documents.exportNative', { documentId, format: 'original', targetPath } as never);
    return readEntries(targetPath, (d) => new Error(d) as never, []).map((e) => `${e.name}\n${e.data.toString('utf8')}`).join('\n');
  };
  const generated = async (templateId: string, versionId: string, format: string) => {
    await app.call('documents.publishTemplateVersion', { versionId });
    const { document } = await app.call('documents.generate', { projectId, templateId, title: 'Premier document' });
    return { id: document.item.id, text: await textOf(document.item.id, format) };
  };

  it('se règle, se relit, se retire, et le Journal garde ce qui a changé', async () => {
    expect(await app.call('documents.getCharter', {})).toEqual({ charter: null, logo: null, rev: 0, updatedAt: null, updatedBy: null });
    const saved = await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    expect(saved).toMatchObject({ charter: CHARTE, logo: { mime: 'image/png' }, rev: 1 });
    // Sans logo envoyé, il reste ; sans changement, rien n'est écrit.
    expect(await app.call('documents.saveCharter', { charter: CHARTE, rev: 1 })).toEqual(saved);
    expect((await app.call('documents.saveCharter', { charter: { ...CHARTE, accent: '000000' }, logo: null, rev: 1 })).logo).toBeNull();
    await expect(app.call('documents.saveCharter', { charter: CHARTE, rev: 1 })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('documents.removeCharter', { rev: 2 })).toMatchObject({ charter: null, rev: 3 });
    const said = app.requireSession().db.all<{ action: string }>("SELECT action FROM events WHERE entity_kind = 'document_charter' ORDER BY rowid").map((e) => e.action);
    expect(said).toEqual(['documents.charter_saved', 'documents.charter_saved', 'documents.charter_removed']);
  });

  it('refuse une police, une couleur ou un logo qui sortirait d’un fichier', async () => {
    for (const bad of [{ titleFont: 'Arial"; }' }, { accent: 'rouge' }, { header: { left: '{{x}}', center: '', right: '' } }]) await expect(app.call('documents.saveCharter', { charter: { ...CHARTE, ...bad } as Charter, rev: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('documents.saveCharter', { charter: CHARTE, logo: 'AAAA', rev: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('documents.getCharter', {})).rev).toBe(0);
  });

  it.each(CREATED_FORMATS)('un nouveau modèle %s la prend, et le document généré aussi', async (format) => {
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    const t = await create(format);
    const v = t.versions[0]!;
    expect(v.problems).toEqual([]);
    expect(v.notices).toEqual([]);
    const c = await read(v.id);
    expect(c).toMatchObject({ editable: true, takesCharter: true });
    if (format === 'docx') expect(c.running).toMatchObject({ footer: { left: expect.stringMatching(/^Suivi de \{\{/) }, header: { logo: expect.any(String) } });
    else expect(c.design).toMatchObject({ accent: '7A1F5C', fonts: { title: 'Georgia', text: 'Verdana' } });
    const doc = await generated(t.id, v.id, format);
    expect(doc.text).toContain('7A1F5C');
    expect(doc.text).toContain('Verdana');
    if (format !== 'xlsx') expect([...doc.text.matchAll(/<[aw]:t(?: [^>]*)?>([^<]*)</g)].map((m) => m[1]).join('')).toContain('Suivi de Accueil des nouveaux');
    expect(doc.text).not.toContain('{{');
  });

  it('une liste exportée en Excel la prend sur son en-tête, sans changer ses valeurs (D-756)', async () => {
    const exported = async (name: string) => {
      const targetPath = join(env.root, name);
      await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'xlsx', targetPath });
      const parts = new Map(readEntries(targetPath, (d) => new Error(d) as never, []).map((e) => [e.name, e.data.toString('utf8')]));
      return { styles: parts.get('xl/styles.xml')!, sheet: parts.get('xl/worksheets/sheet1.xml')! };
    };
    await app.call('items.create', { projectId, typeKey: 'action', title: 'Une action' });
    const plain = await exported('sans.xlsx');
    expect(plain.styles).toContain('<cellXfs count="1">');
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    const dressed = await exported('avec.xlsx');
    expect(dressed.styles).toMatch(/<name val="Verdana"\/>.*<name val="Georgia"\/>.*FF7A1F5C.*<cellXfs count="2">/s);
    expect(dressed.sheet).toMatch(/<c r="A1" s="1"/);
    expect(dressed.sheet).not.toMatch(/<c r="A2" s="1"/);
    expect(dressed.sheet.replaceAll(' s="1"', '')).toBe(plain.sheet);
  });

  it.each(CREATED_FORMATS)('un modèle %s écrit avant la prend à la demande, sans changer son texte', async (format) => {
    const t = await create(format);
    const before = await read(t.versions[0]!.id);
    await expect(app.call('documents.applyCharter', { versionId: before.versionId, baseSha256: before.sha256 })).rejects.toMatchObject({ code: 'CONFLICT' });
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    const after = await app.call('documents.applyCharter', { versionId: before.versionId, baseSha256: before.sha256 });
    expect(after.versionId).toBe(before.versionId);
    const words = (c: typeof after) => (c.blocks ?? []).map((b) => [b.kind, 'text' in b ? b.text : null]);
    expect(words(after)).toEqual(words(before));
    // Une seconde fois : même aspect, aucune donnée reliée en double.
    const again = await app.call('documents.applyCharter', { versionId: after.versionId, baseSha256: after.sha256 });
    expect(again.bindings).toHaveLength(after.bindings.length);
    // Le modèle reste modifiable ici, et sa charte survit à une réécriture.
    const kept = await app.call('documents.saveTemplateContent', { versionId: again.versionId, baseSha256: again.sha256, bindings: again.bindings, ...(again.design ? { design: again.design } : { blocks: again.blocks!.map((_, from) => ({ kind: 'keep' as const, from })) }) });
    expect(kept.editable).toBe(true);
    const doc = await generated(t.id, kept.versionId, format);
    expect(doc.text).toContain('7A1F5C');
  });

  it('la charte se donne à tous les modèles d’un coup (D-1085) : publié gardé, refus dit, second passage sans effet', async () => {
    const call = ((m: never, params: never) => app.call(m, params)) as unknown as Caller;
    const [word, deck, sheet] = [await create('docx'), await create('pptx'), await create('xlsx')];
    await app.call('documents.publishTemplateVersion', { versionId: word.versions[0]!.id });
    const library = (await app.call('documents.library'))[0]!;
    const provided = await app.call('documents.addFromLibrary', { libraryKey: library.key });
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    const steps: number[] = [];
    const first = await dressAll(call, (d) => steps.push(d) > 0);
    expect(first.dressed.map((t) => t.id).sort()).toEqual([word.id, deck.id, sheet.id].sort());
    expect(first).toMatchObject({ already: 0, refused: [], stopped: false });
    expect(first.foreign.map((t) => t.id)).toEqual([(provided as { id: string }).id]);
    expect(first.toPublish.map((t) => t.id)).toEqual([word.id]);
    expect(steps.at(-1)).toBe(4);
    // Appliquée deux fois avant de publier : le brouillon qui attend est nommé.
    expect(await dressAll(call, () => true)).toMatchObject({ already: 3, toPublish: [], drafts: [{ id: word.id }] });
    // Un brouillon retouché depuis ne part pas à l'insu de la personne.
    const [draft] = first.toPublish;
    expect(await publishDressed(call, [{ ...draft!, sha256: '0'.repeat(64) }])).toMatchObject([{ id: word.id, why: expect.stringContaining('a changé') }]);
    // La version publiée sert toujours ; le brouillon à la charte se publie d'un geste.
    expect((await app.call('documents.getTemplate', { templateId: word.id })).publishedVersion).toBe(1);
    expect(await publishDressed(call, first.toPublish)).toEqual([]);
    expect(await app.call('documents.getTemplate', { templateId: word.id })).toMatchObject({ publishedVersion: 2, draftVersion: null });
    const again = await dressAll(call, () => true);
    expect(again).toMatchObject({ dressed: [], already: 3, toPublish: [], refused: [] });
    expect(await dressAll(call, () => false)).toMatchObject({ stopped: true, already: 0 });
  });

  it('une présentation déjà pleine d’images refuse le logo de la charte et reste modifiable', async () => {
    const t = await create('pptx');
    const c = await read(t.versions[0]!.id);
    const id = createHash('sha256').update(Buffer.from(LOGO, 'base64')).digest('hex');
    const design: DeckDesign = { kind: 'pptx', accent: '2B5797', slides: [{ kind: 'free', title: '', blocks: Array.from({ length: 10 }, (_, i) => ({ kind: 'image' as const, x: i * 100, y: 0, w: 90, h: 90, picture: { id, alt: '' } })) }] };
    design.slides.push(structuredClone(design.slides[0]!));
    const full = await app.call('documents.saveTemplateContent', { versionId: c.versionId, baseSha256: c.sha256, design, pictures: [{ id, data: LOGO }], bindings: [] });
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    await expect(app.call('documents.applyCharter', { versionId: full.versionId, baseSha256: full.sha256 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('20 images') });
    expect(await read(full.versionId)).toEqual(full);
  });

  it('une page enregistrée par Word depuis n’est plus tenue pour écrite ici', () => {
    const styles = (inside: string) => `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${inside}</w:styles>`;
    expect(stylesWrittenHere(charterStylesXml(styles(''), CHARTE))).toBe(true);
    expect(stylesWrittenHere(styles('<w:style w:type="paragraph" w:styleId="Titre1"><w:name w:val="heading 1"/></w:style>'))).toBe(false);
    expect(stylesWrittenHere(styles('<w:latentStyles/>'))).toBe(false);
  });

  it('une couleur de titre s’annule jusque dans le fichier : il redevient « sans couleur » (D-1278)', async () => {
    const t = await create('docx');
    const first = await read(t.versions[0]!.id);
    expect(first.aspect).toMatchObject({ accent: null, second: null });
    const paint = async (from: typeof first, accent: string | null) =>
      app.call('documents.saveTemplateContent', { versionId: from.versionId, baseSha256: from.sha256, bindings: from.bindings, blocks: from.blocks!.map((_, i) => ({ kind: 'keep' as const, from: i })), aspect: { ...first.aspect!, accent, second: accent } });
    const green = await paint(first, '2E7D32');
    expect(green.aspect).toMatchObject({ accent: '2E7D32', second: '2E7D32' });
    const plain = await paint(green, null);
    expect(plain.aspect).toEqual(first.aspect);
    expect(plain.takesCharter).toBe(true);
    const doc = await generated(t.id, plain.versionId, 'docx');
    expect(doc.text).toContain('ProjectOsTitre');
    expect(doc.text).not.toContain('2E7D32');
  });

  it('« sans la charte » garde l’aspect de Project OS', async () => {
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    const c = await read((await create('docx', { charter: false })).versions[0]!.id);
    expect(c.running).toMatchObject({ header: null, footer: null });
  });

  it('un PDF porte ses couleurs, son logo et son pied de page ; sans charte, rien ne change', async () => {
    const pdf = async (name: string) => {
      await app.call('documents.exportRegister', { projectId, register: 'risks', today: '2026-12-27', format: 'pdf', targetPath: join(env.root, name) } as never);
      return printer.calls.at(-1)!.html;
    };
    await app.call('items.create', { projectId, typeKey: 'risque', title: 'Retard du prestataire' } as never);
    const plain = await pdf('a.pdf');
    expect(plain).not.toContain('Verdana');
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    const dressed = await pdf('b.pdf');
    expect(dressed).toContain('"Suivi de Accueil des nouveaux"');
    expect(dressed).toContain('#7A1F5C');
    expect(dressed).toContain(`data:image/png;base64,${LOGO}`);
    expect(dressed.length).toBeGreaterThan(plain.length);
  });

  it('une page Word à la charte s’imprime avec ses couleurs et son logo, sans second pied de page', async () => {
    await app.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    const t = await create('docx');
    const doc = await generated(t.id, t.versions[0]!.id, 'docx');
    await app.call('documents.exportNative', { documentId: doc.id, format: 'pdf', targetPath: join(env.root, 'page.pdf') } as never);
    const html = printer.calls.at(-1)!.html;
    expect(html).toContain('#7A1F5C');
    expect(html).toContain(`data:image/png;base64,${LOGO}`);
    expect(html.match(/@bottom-left/g) ?? []).toHaveLength(0);
  });
});

describe('dans une équipe', () => {
  equipeAssemblee();
  const accent = async (o: Ordinateur) => (await o.call('documents.getCharter', {})).charter?.accent ?? null;

  it('celle d’un administrateur vaut pour tous et suit ses changements ; un membre ne la change pas', async () => {
    const { bo } = await projetPartage();
    const saved = await ana.call('documents.saveCharter', { charter: CHARTE, logo: LOGO, rev: 0 });
    await tour(ana, bo);
    const lue = await bo.call('documents.getCharter', {});
    expect(lue).toMatchObject({ charter: CHARTE, logo: { mime: 'image/png' } });
    await expect(bo.call('documents.saveCharter', { charter: { ...CHARTE, accent: '000000' }, rev: lue.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(bo.call('documents.removeCharter', { rev: lue.rev })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await ana.call('documents.saveCharter', { charter: { ...CHARTE, accent: '111111' }, rev: saved.rev });
    await tour(ana, bo);
    expect(await accent(bo)).toBe('111111');
    await ana.call('documents.removeCharter', { rev: saved.rev + 1 });
    await tour(ana, bo);
    expect(await accent(bo)).toBeNull();
  }, 120_000);

  it('celle qu’un arrivant avait réglée laisse la place à celle de l’équipe, et le Journal le dit', async () => {
    await ana.call('documents.saveCharter', { charter: CHARTE, rev: 0 });
    const cy = await ordinateur('Cy');
    await cy.call('documents.saveCharter', { charter: { ...CHARTE, accent: '222222' }, rev: 0 });
    await admet(ana, cy);
    await tour(ana, cy, ana);
    expect([await accent(cy), await accent(ana)]).toEqual(['7A1F5C', '7A1F5C']);
    expect(cy.s.db.get<{ n: number }>("SELECT count(*) AS n FROM events WHERE action = 'documents.charter_aside'")!.n).toBe(1);
  }, 120_000);
});
