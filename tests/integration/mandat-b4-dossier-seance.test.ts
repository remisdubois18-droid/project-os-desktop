/**
 * Mandat D-288, tranche B-4 — dossier de séance, pièces versionnées, V2 projetée, version présentée, répétition (service et
 * contrat réels, espace réel) :
 * - L2bis-D4 (question ouverte 1 de B-1) : `meetings.slideDeck` rend une pièce PDF ou image jointe à la réunion sans
 *   convertisseur, contrôlée sur ses octets (en-tête, type d'image conforme à l'extension, empreinte de la ligne, plafond de
 *   pixels) ;
 * - L2bis-A1, C2, C3 : une version choisie d'un document du projet (V2) jointe à la réunion telle quelle (« v2-… », même
 *   empreinte), l'original (V1) et l'historique gardés dans Documents ; la V2 jointe se projette (`slideDeck`) ;
 * - L2bis-E1 : la proposition faite pendant la projection garde la pièce présentée (identifiant, nom, empreinte) et la
 *   diapositive, dans le journal de la réunion ; refus d'une pièce d'une autre réunion (rien d'écrit) ; la provenance
 *   survit au retrait de la pièce ;
 * - L2bis-D10 : effets non restitués (transition, animation, vidéo, son) relevés par diapositive montrée ;
 * - accès limité : un compte qui écrit les réunions sans lire le document ne peut pas en joindre une version.
 */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { converterStatus, CONVERTER_ENV, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { slide1, slide2, writePptx } from '../fixtures/formats/pptx-builder';
import { makeGif, makeJpeg, makePng } from '../fixtures/visionneuse/image-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'Espace B-4' });
  await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
  const alpha = await app.call('projects.create', { name: 'Tablettes', methodKey: 'exemple.simple_documents' });
  const { meeting } = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Comité Tablettes', date: '2026-12-10' });
  const other = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Atelier', date: '2026-12-11' });
  const file = (name: string, data: Buffer) => {
    const p = join(env!.root, name);
    writeFileSync(p, data);
    return p;
  };
  return { app, wsDir, alpha, meetingId: meeting.id, otherMeetingId: other.meeting.id, file };
}

describe('B-4 · L2bis-D4 : pièce PDF ou image jointe, projetée sans convertisseur', () => {
  it('PDF : octets de la pièce, genre « pdf », aucun convertisseur ; image PNG, JPEG, GIF : genre « image » et type lu sur les octets', async () => {
    const { app, meetingId, file } = await setup();
    const pdf = makePdf(3);
    const a = await app.call('meetings.addAttachment', { meetingId, sourcePath: file('pv-recette.pdf', pdf) });
    // Sans convertisseur du tout : la voie PDF n'en demande aucun.
    const saved = process.env[CONVERTER_ENV];
    process.env[CONVERTER_ENV] = 'none';
    resetConverterCache();
    try {
      const r = await app.call('meetings.slideDeck', { id: a.id });
      expect(r.kind).toBe('pdf');
      expect(r.converter).toBe('');
      expect(Buffer.from(r.pdfBase64, 'base64').equals(pdf)).toBe(true);
      expect(r.effects).toBeUndefined();
      for (const [name, data, type] of [
        ['photo.png', makePng(40, 20), 'image/png'],
        ['photo.jpg', makeJpeg(), 'image/jpeg'],
        ['anim.gif', makeGif(), 'image/gif'],
      ] as const) {
        const img = await app.call('meetings.addAttachment', { meetingId, sourcePath: file(name, data) });
        const ri = await app.call('meetings.slideDeck', { id: img.id });
        expect(ri.kind).toBe('image');
        expect(ri.imageType).toBe(type);
        expect(Buffer.from(ri.pdfBase64, 'base64').equals(data)).toBe(true);
      }
    } finally {
      if (saved === undefined) delete process.env[CONVERTER_ENV];
      else process.env[CONVERTER_ENV] = saved;
      resetConverterCache();
    }
  });

  it('panne : faux PDF, image d’un autre type que son extension, image géante, fichier altéré sur le disque — refus clairs, rien de rendu', async () => {
    const { app, wsDir, meetingId, file } = await setup();
    const fakePdf = await app.call('meetings.addAttachment', { meetingId, sourcePath: file('faux.pdf', Buffer.from('ceci n’est pas un PDF')) });
    expect((await rejects(app.call('meetings.slideDeck', { id: fakePdf.id }), 'VALIDATION')).message).toBe('Ce fichier n’a pas pu être lu : il est abîmé ou n’est pas du format annoncé.');
    const pngNamedJpg = await app.call('meetings.addAttachment', { meetingId, sourcePath: file('trompe.jpg', makePng()) });
    await rejects(app.call('meetings.slideDeck', { id: pngNamedJpg.id }), 'VALIDATION');
    // En-tête PNG annonçant 20 000 × 20 000 pixels : refus avant tout rendu (même plafond que la visionneuse).
    const huge = makePng(4, 4);
    huge.writeUInt32BE(20_000, 16);
    huge.writeUInt32BE(20_000, 20);
    const big = await app.call('meetings.addAttachment', { meetingId, sourcePath: file('geante.png', huge) });
    expect((await rejects(app.call('meetings.slideDeck', { id: big.id }), 'UNSUPPORTED')).message).toContain('trop grande pour être projetée');
    // Fichier de la pièce remplacé sur le disque (même nom) : l'empreinte de la ligne ne correspond plus.
    const good = await app.call('meetings.addAttachment', { meetingId, sourcePath: file('support.pdf', makePdf(2)) });
    writeFileSync(join(wsDir, ...good.relativePath.split('/')), makePdf(5));
    await rejects(app.call('meetings.slideDeck', { id: good.id }), 'WORKSPACE_INVALID');
  });
});

describe('B-4 · L2bis-A1, C2, C3 : version d’un document jointe au dossier de séance, puis projetée', () => {
  it('V2 jointe telle quelle (« v2-… », même empreinte) ; V1 et historique gardés ; la V2 jointe se projette', async () => {
    const { app, alpha, meetingId, file } = await setup();
    const v1 = file('Support.pdf', makePdf(2));
    const doc = await app.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: v1, title: 'Support du comité' });
    const v2src = file('Support-v2.pdf', makePdf(4));
    const after = await app.call('documents.importVersion', { documentId: doc.item.id, sourcePath: v2src, note: 'Tableau corrigé' });
    const v2 = after.versions.find((v) => v.version === 2)!;
    const joined = await app.call('meetings.addAttachment', { meetingId, sourcePath: v2.absolutePath });
    expect(joined.fileName).toBe(v2.fileName);
    expect(joined.fileName.startsWith('v2-')).toBe(true);
    expect(joined.sha256).toBe(v2.sha256);
    // Original et historique intacts dans Documents.
    const reread = await app.call('documents.get', { documentId: doc.item.id });
    expect(reread.versions.map((v) => [v.version, v.intact])).toEqual([[1, true], [2, true]]);
    expect(readFileSync(reread.versions.find((v) => v.version === 1)!.absolutePath).equals(readFileSync(v1))).toBe(true);
    // La V2 jointe se projette : ses quatre pages, octets identiques à la version.
    const deck = await app.call('meetings.slideDeck', { id: joined.id });
    expect(deck.kind).toBe('pdf');
    expect(Buffer.from(deck.pdfBase64, 'base64').equals(readFileSync(v2.absolutePath))).toBe(true);
  });
});

describe('B-4 · L2bis-E1 : version présentée gardée dans la provenance de la proposition', () => {
  it('proposition faite pendant la projection : pièce, nom, empreinte et diapositive gardés ; journal de la réunion ; survit au retrait de la pièce', async () => {
    const { app, alpha, meetingId, file } = await setup();
    const point = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Recette métier' });
    const piece = await app.call('meetings.addAttachment', { meetingId, sourcePath: file('v2-Support.pdf', makePdf(4)) });
    const mp = await app.call('meetings.createProposal', { meetingId, agendaId: point.id, targetTypeKey: 'action', title: 'Faire le test hors ligne', presented: { attachmentId: piece.id, slide: 3 } });
    expect(mp.presented).toEqual({ attachmentId: piece.id, fileName: 'v2-Support.pdf', sha256: piece.sha256, slide: 3 });
    expect(mp.agendaId).toBe(point.id);
    // Sans pièce projetée : aucune provenance (rien d'inventé).
    const plain = await app.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'Relancer le fournisseur' });
    expect(plain.presented).toBeNull();
    const events = (await app.call('history.list', { projectId: alpha.id })).filter((e) => e.action === 'meetings.proposal_presented');
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events[0]!.data)).toContain('diapositive 3');
    // La pièce est retirée ensuite : la provenance reste (nom et empreinte de la version présentée).
    await app.call('meetings.removeAttachment', { id: piece.id });
    const detail = await app.call('meetings.get', { meetingId });
    expect(detail.proposals.find((x) => x.proposal.id === mp.proposal.id)!.presented).toEqual({ attachmentId: piece.id, fileName: 'v2-Support.pdf', sha256: piece.sha256, slide: 3 });
    expect(detail.proposals.find((x) => x.proposal.id === plain.proposal.id)!.presented).toBeNull();
  });

  it('refus : pièce d’une autre réunion ou inconnue → VALIDATION, aucune proposition écrite', async () => {
    const { app, alpha, meetingId, otherMeetingId, file } = await setup();
    const foreign = await app.call('meetings.addAttachment', { meetingId: otherMeetingId, sourcePath: file('autre.pdf', makePdf(1)) });
    const before = (await app.call('proposals.list', { projectId: alpha.id })).length;
    const e = await rejects(app.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'X', presented: { attachmentId: foreign.id } }), 'VALIDATION');
    expect(e.message).toBe('La pièce projetée n’est pas une pièce jointe de cette réunion : rien n’a été enregistré.');
    await rejects(app.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'X', presented: { attachmentId: '01990000-0000-7000-8000-0000000000ff' } }), 'VALIDATION');
    expect((await app.call('proposals.list', { projectId: alpha.id })).length).toBe(before);
    // Diapositive hors bornes : refus du contrat.
    await rejects(app.call('meetings.createProposal', { meetingId, targetTypeKey: 'action', title: 'X', presented: { attachmentId: foreign.id, slide: 0 } }), 'VALIDATION');
  });
});

describe('B-4 · L2bis-D10 : effets non restitués relevés avant la séance', () => {
  const transition = '<p:transition spd="slow"><p:fade/></p:transition>';
  const timing =
    '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst><p:par><p:cTn id="3" fill="hold"><p:childTnLst><p:par><p:cTn id="4" presetID="10" presetClass="entr" fill="hold" nodeType="clickEffect"><p:childTnLst><p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="5" dur="500"/><p:tgtEl><p:spTgt spid="2"/></p:tgtEl></p:cBhvr></p:animEffect></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>';
  const withTail = (slide: string, tail: string) => slide.replace('</p:sld>', `${tail}</p:sld>`);
  const video = (slide: string) => slide.replace('</p:spTree>', '<p:pic><p:nvPicPr><p:cNvPr id="9" name="Vidéo"/><p:cNvPicPr/><p:nvPr><a:videoFile r:link="rIdV"/></p:nvPr></p:nvPicPr><p:blipFill/><p:spPr/></p:pic></p:spTree>');

  it('transition, animation, vidéo par diapositive montrée (masquée ignorée, rang = page du PDF) ; présentation sans effet : liste vide', async (context) => {
    const { app, meetingId } = await setup();
    const status = await converterStatus(true);
    if (!exigerLibreOffice(!!status.path && status.families.presentation, status.detail)) context.skip(`LibreOffice (Impress) absent : ${status.detail}`);
    const src = join(env!.root, 'effets.pptx');
    // Diapositive 2 masquée (porte une vidéo, ignorée) ; la 3 devient la page 2 et porte une vidéo et une animation.
    writePptx(src, { slides: [withTail(slide1(), transition), video(slide2()), withTail(video(slide1()), timing)], hidden: [2] });
    const deck = await app.call('meetings.addAttachment', { meetingId, sourcePath: src });
    const r = await app.call('meetings.slideDeck', { id: deck.id });
    expect(r.effects).toEqual([
      { slide: 1, kinds: ['transition'] },
      { slide: 2, kinds: ['animation', 'video'] },
    ]);
    const plainSrc = join(env!.root, 'sobre.pptx');
    copyFileSync(resolveFixture('tests/fixtures/formats/presentation/note.pptx'), plainSrc);
    const plain = await app.call('meetings.addAttachment', { meetingId, sourcePath: plainSrc });
    expect((await app.call('meetings.slideDeck', { id: plain.id })).effects).toEqual([]);
  }, 90_000);
});

function resolveFixture(p: string): string {
  return join(process.cwd(), p);
}

describe('B-4 · accès limité : joindre une version suppose de lire le document', () => {
  it('compte qui écrit les réunions du projet sans lire le document : refus « fichier source », rien de joint ; lecteur du projet : permis', async () => {
    const { app, alpha, meetingId, file } = await setup();
    const doc = await app.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: file('Support.pdf', makePdf(2)), title: 'Support confidentiel' });
    const versionPath = doc.versions[0]!.absolutePath;
    const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Cheffe' })).currentAccount!;
    const scope = { kind: 'project', projectId: alpha.id } as const;
    const member = async (name: string, permissions: AccessPermission[]) => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      return acc;
    };
    const lou = await member('Lou', [{ grant: { kind: 'group', group: 'meetings' }, scope: { kind: 'workspace' } }]);
    const dan = await member('Dan', [{ grant: { kind: 'group', group: 'meetings' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'read' }, scope }]);
    await app.call('access.selectAccount', { accountId: lou.id });
    const e = await rejects(app.call('meetings.addAttachment', { meetingId, sourcePath: versionPath }), 'FORBIDDEN');
    expect(e.message).toContain('le fichier source dépend d’un élément');
    await app.call('access.selectAccount', { accountId: dan.id });
    const ok = await app.call('meetings.addAttachment', { meetingId, sourcePath: versionPath });
    expect(ok.sha256).toBe(doc.versions[0]!.sha256);
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('meetings.get', { meetingId })).attachments.map((a) => a.fileName)).toEqual([ok.fileName]);
  }, 60_000);
});
