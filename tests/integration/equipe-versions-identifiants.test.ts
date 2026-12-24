/**
 * L'identifiant d'une version fait foi (D-538) : quand la version d'un collègue arrive, les numéros peuvent se déplacer. Ce que l'écran a
 * lu reste ce qui est enregistré, et seules les versions vraiment lues sont dites reprises.
 */
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { DocumentDetail, NativeBlock, NativeDocument, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { emptyDiagram } from '../../src/core/diagrams';
import { alignSavedVersion, mergeNativeVersions, nativeMergeEdits } from '../../src/core/documents/native-merge';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { ana, env, equipeAssemblee, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
type Refus = { code: string; details: { latestVersion: number; latestVersionId: string } };
const lire = (o: Ordinateur, documentId: string) => o.call('documents.get', { documentId });
const ouvrir = (o: Ordinateur, documentId: string, versionId?: string) => o.call('documents.readNative', { documentId, ...(versionId ? { versionId } : {}) });
const texte = (blocks: readonly NativeBlock[]) => blocks.map((b) => ('text' in b ? b.text : b.kind)).join(' | ');
const garde = (doc: NativeDocument) => doc.blocks.map((_, from) => ({ kind: 'keep' as const, from }));
const ecrit = (text: string): NativeEditBlock => ({ kind: 'text', text });
const aPart = (d: DocumentDetail) => (d.apart ?? []).map((a) => a.versionId).sort();

/** Une page partagée, d'une version, « Départ ». */
async function page() {
  const { bo, projet } = await projetPartage();
  const { item } = await ana.call('documents.createPage', { projectId: projet, typeKey: 'document', title: 'Page', blocks: [{ kind: 'text', text: 'Départ' }] });
  await tour(ana, bo);
  return { bo, projet, id: item.id };
}
/** Ce que l'écran envoie : les versions lues, par leur numéro et leur identifiant. */
const enregistre = (o: Ordinateur, doc: NativeDocument, ajout: string, base = { baseVersion: doc.latestVersion, baseVersionId: doc.latestVersionId }) =>
  o.call('documents.saveNativeVersion', { documentId: doc.documentId, ...base, sourceVersion: doc.version, sourceVersionId: doc.versionId, blocks: [...garde(doc), ecrit(ajout)] });
/** La demande passe, ou est refusée parce qu'une version est arrivée : la personne enregistre alors après elle. */
async function apresRefus<T>(demande: (base?: { baseVersion: number; baseVersionId: string }) => Promise<T>): Promise<T> {
  try {
    return await demande();
  } catch (e) {
    const refus = e as Refus;
    expect(refus.code).toBe('CONFLICT');
    return demande({ baseVersion: refus.details.latestVersion, baseVersionId: refus.details.latestVersionId });
  }
}

it.each(['Ana', 'Bo'])('%s enregistre après l’arrivée de la version de l’autre : son texte reste le sien, celle de l’autre est à part', async (nom) => {
  const { bo, id } = await page();
  for (const o of [ana, bo]) await enregistre(o, await ouvrir(o, id), `Paragraphe de ${o.nom}`);
  const [moi, autre] = nom === 'Ana' ? [ana, bo] : [bo, ana];
  const [ouvert, ailleurs] = [await ouvrir(moi, id), await ouvrir(autre, id)];
  expect([ouvert.versionId, ailleurs.versionId]).toEqual([ouvert.latestVersionId, ailleurs.latestVersionId]);
  await tour(ana, bo, ana);

  const apres = await apresRefus((base) => enregistre(moi, ouvert, 'Suite', base));
  expect(texte((await ouvrir(moi, id)).blocks)).toBe(`Page | Départ | Paragraphe de ${moi.nom} | Suite`);
  expect(aPart(apres)).toEqual([ailleurs.versionId]);
  await tour(moi, autre);
  expect(aPart(await lire(autre, id))).toEqual([ailleurs.versionId]);
});

it('le refus nomme la dernière version par son identifiant, et un numéro envoyé avec un identifiant n’est pas lu', async () => {
  const { id } = await page();
  const un = await ouvrir(ana, id);
  await enregistre(ana, un, 'Deux');
  const deux = await ouvrir(ana, id);
  // Le numéro 2 est bien celui de la dernière version : l'identifiant dit que la personne avait lu l'autre.
  const refus: Refus = await enregistre(ana, un, 'Trois', { baseVersion: 2, baseVersionId: un.versionId }).then(() => Promise.reject(new Error('accepté')), (e) => e);
  expect(refus).toMatchObject({ code: 'CONFLICT', details: { baseVersion: 1, latestVersion: 2, latestVersionId: deux.versionId } });
  await enregistre(ana, { ...un, version: 2 }, 'Trois', { baseVersion: 1, baseVersionId: deux.versionId });
  expect(texte((await ouvrir(ana, id)).blocks)).toBe('Page | Départ | Trois');
});

it('fusion de deux versions pendant laquelle une troisième arrive : elle n’est pas dite reprise, et reste à part chez tous', async () => {
  const { bo, id } = await page();
  const depart = await ouvrir(bo, id);
  await enregistre(ana, await ouvrir(ana, id), 'Travail d’Ana');
  const travail = await ouvrir(ana, id);
  await enregistre(bo, depart, 'Bo A');
  const a = await ouvrir(bo, id);
  await enregistre(bo, depart, 'Bo B', { baseVersion: a.version, baseVersionId: a.versionId });
  const b = await ouvrir(bo, id);
  // L'écran de fusion est ouvert sur les deux versions de Bo ; celle d'Ana arrive.
  await tour(ana, bo);
  const apres = await apresRefus((base = { baseVersion: b.version, baseVersionId: b.versionId }) =>
    bo.call('documents.saveNativeVersion', {
      documentId: id,
      ...base,
      sourceVersion: b.version,
      sourceVersionId: b.versionId,
      merge: { other: a.version, otherId: a.versionId, common: depart.version, commonId: depart.versionId },
      blocks: [...garde(b), ecrit('Bo A')],
    }));
  await tour(bo, ana);
  for (const d of [apres, await lire(ana, id)]) {
    expect(aPart(d)).toEqual([travail.versionId]);
    const numero = (versionId: string) => d.versions.find((v) => v.id === versionId)!.version;
    expect(d.versions.at(-1)!.merged).toEqual({ versions: [numero(a.versionId), numero(b.versionId)].sort(), common: numero(depart.versionId) });
  }
  expect(texte((await ouvrir(ana, id)).blocks)).toBe('Page | Départ | Bo B | Bo A');
});

it('brouillon fusionné avec la version arrivée : la comparaison part de leur version commune, rien n’est perdu, rien n’est à part', async () => {
  const { bo, id } = await page();
  for (const o of [ana, bo]) await enregistre(o, await ouvrir(o, id), `Paragraphe de ${o.nom}`);
  const lus = new Map([[ana, await ouvrir(ana, id)], [bo, await ouvrir(bo, id)]]);
  await tour(ana, bo, ana);
  // Celui dont la version n'est plus la dernière est refusé ; il compare son brouillon à la version arrivée.
  const arrivee = await ouvrir(bo, id);
  const [moi, mien] = [...lus].find(([, doc]) => doc.versionId !== arrivee.versionId)!;
  const commune = await moi.call('documents.readNative', { documentId: id, versionId: arrivee.versionId, commonWith: mien.versionId });
  expect(texte(commune.blocks)).toBe('Page | Départ');
  const brouillon: NativeBlock[] = [...mien.blocks, { ...(mien.blocks.at(-1) as Extract<NativeBlock, { kind: 'text' }>), text: 'Suite', spans: [{ kind: 'text', text: 'Suite' }] }];
  const fusion = mergeNativeVersions(commune.blocks, alignSavedVersion(commune.blocks, brouillon), arrivee.blocks);
  const choix = Object.fromEntries(fusion.conflicts.map((id) => [id, 'both' as const]));
  const { edits } = nativeMergeEdits(fusion, choix, (i, at) => (at === null ? ecrit(texte([brouillon[i]!])) : { kind: 'keep', from: at })) as { edits: NativeEditBlock[] };
  const apres = await moi.call('documents.saveNativeVersion', { documentId: id, baseVersion: arrivee.version, baseVersionId: arrivee.versionId, draftVersionId: mien.versionId, blocks: edits });
  const lu = texte((await ouvrir(moi, id)).blocks);
  for (const mot of ['Paragraphe de Ana', 'Paragraphe de Bo', 'Suite']) expect(lu).toContain(mot);
  expect(apres.apart).toBeUndefined();
  // Déjà reprise par la dernière version, une version est leur version commune.
  expect((await moi.call('documents.readNative', { documentId: id, commonWith: mien.versionId })).versionId).toBe(mien.versionId);
});

it.each(['Ana', 'Bo'])('schéma : %s l’enregistre après l’arrivée de la version de l’autre', async (nom) => {
  const { bo, projet } = await projetPartage();
  const schema = (mot: string) => emptyDiagram('mindmap', mot);
  const { item } = await ana.call('documents.createDiagram', { projectId: projet, typeKey: 'document', title: 'Carte', content: schema('Départ') });
  await tour(ana, bo);
  const lit = (o: Ordinateur) => o.call('documents.readDiagram', { documentId: item.id });
  const garder = async (o: Ordinateur, lu: Awaited<ReturnType<typeof lit>>, mot: string) =>
    o.call('documents.saveDiagramVersion', { documentId: item.id, baseVersion: lu.latestVersion, baseVersionId: lu.latestVersionId, content: schema(mot) });
  for (const o of [ana, bo]) await garder(o, await lit(o), `Carte de ${o.nom}`);
  const [moi, autre] = nom === 'Ana' ? [ana, bo] : [bo, ana];
  const [ouvert, ailleurs] = [await lit(moi), await lit(autre)];
  await tour(ana, bo, ana);
  const derniere = await lit(moi);
  const apres = garder(moi, ouvert, 'Suite');
  // Sa version est encore la dernière : rien ne l'arrête. Sinon le refus nomme celle qui est arrivée.
  if (derniere.versionId === ouvert.versionId) expect(aPart(await apres)).toEqual([ailleurs.versionId]);
  else await expect(apres).rejects.toMatchObject({ code: 'CONFLICT', details: { latestVersionId: ailleurs.versionId } });
});

it.each(['Ana', 'Bo'])('visas : le circuit ouvert par %s suit la version visée, et le relancer part de celle qui est choisie', async (nom) => {
  const { bo, projet, id } = await page();
  const lus = new Map<Ordinateur, NativeDocument>();
  for (const o of [ana, bo]) {
    await enregistre(o, await ouvrir(o, id), `Paragraphe de ${o.nom}`);
    lus.set(o, await ouvrir(o, id));
  }
  const moi = nom === 'Ana' ? ana : bo;
  const visee = lus.get(moi)!;
  const { circuits } = await moi.call('docReview.open', { documentId: id, versionId: visee.versionId, version: visee.version, reviewers: [{ accountId: null, name: 'Alix' }] });
  await tour(ana, bo, ana, bo);
  for (const o of [ana, bo]) {
    const numero = (await lire(o, id)).versions.find((v) => v.id === visee.versionId)!.version;
    expect((await o.call('docReview.list', { documentId: id })).circuits).toMatchObject([{ versionId: visee.versionId, version: numero }]);
    expect(await o.call('docReview.pending', { projectId: projet })).toMatchObject([{ circuitId: circuits[0]!.id, version: numero }]);
  }
  // Un numéro devenu celui d'une autre version ne compte pas : la version choisie à l'écran est celle du nouveau circuit.
  const suite = (await enregistre(moi, await ouvrir(moi, id), 'Suite')).versions.at(-1)!;
  const apres = await moi.call('docReview.renew', { circuitId: circuits[0]!.id, versionId: suite.id, version: visee.version });
  expect(apres.circuits[0]).toMatchObject({ versionId: suite.id, version: suite.version, state: 'open' });
});

it('la version d’un modèle choisie par une personne reste celle qu’elle a choisie', async () => {
  const { bo, projet } = await projetPartage();
  const source = join(env.root, 'modele.docx');
  copyFileSync(join(CORPUS_DIR, 'texte/note.docx'), source);
  const publie = (o: Ordinateur, templateId: string) => {
    o.marque();
    o.s.tx(() => o.s.db.run("UPDATE document_template_versions SET status = 'published', published_at = created_at, published_by = created_by WHERE template_id = ? AND status <> 'published'", templateId));
  };
  const { id: templateId } = await ana.call('documents.importTemplate', { sourcePath: source, name: 'Note', methodKey: 'builtin.simple', typeKey: 'document', metadata: 'keep' });
  publie(ana, templateId);
  await tour(ana, bo, bo);
  const choisies: [Ordinateur, { id: string; version: number }][] = [];
  for (const o of [ana, bo]) {
    const t = await o.call('documents.importTemplateVersion', { templateId, sourcePath: source });
    publie(o, templateId);
    choisies.push([o, t.versions.find((v) => v.version === 2)!]);
  }
  await tour(ana, bo, ana, bo);
  for (const [o, { id: templateVersionId, version: templateVersion }] of choisies) {
    const choix = { projectId: projet, templateId, templateVersion, templateVersionId };
    const { version, document } = await o.call('documents.generate', { ...choix, title: `Note de ${o.nom}` });
    expect(version.templateVersionId).toBe(templateVersionId);
    expect(await o.call('documents.reusePlan', { ...choix, fromDocumentId: document.item.id })).toMatchObject({ mode: 'project' });
  }
});
