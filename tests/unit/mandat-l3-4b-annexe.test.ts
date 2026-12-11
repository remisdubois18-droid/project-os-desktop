/**
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; L3.8-e, L3.8-d) — noyau et contrat de l'annexe d'un point :
 * - contrat : `report.update` accepte `edition` et `addedPieces` (ajout), schéma strict (aucun chemin local, aucun champ inconnu) ;
 *   schéma de l'annexe gardée (`reportAnnexSchema`) ;
 * - `readableAnnex` : éditions et pièces ajoutées réduites aux documents lus ; nombre de supprimés au seul lecteur de tout le projet ;
 * - `pointAnnexBlocks` : partie « Pièces ajoutées après le point », distincte des pièces du point, dans le texte du Word et du PDF ;
 * - diaporama (`pointDeckInput`, `reportDeckSlides`) : diapositive « Pièces ajoutées après le point ».
 */
import { describe, expect, it } from 'vitest';
import { reportAnnexSchema, reportParams, type ReportAnnex, type ReportFrozen } from '../../src/core/contracts/api/reports';
import type { CommunicationContext } from '../../src/core/communications/model';
import { ADDED_PIECES_TITLE, pieceLine, pointAnnexBlocks, pointDeckInput, readableAnnex, removedEditionsText, reportDeckSlides } from '../../src/core/reports';
import { newId } from '../../src/core/domain/ids';

const id = () => newId();
const DOC = id();
const OTHER = id();
const SHA = 'a'.repeat(64);
const edition = (documentId: string, version: number) => ({ documentId, versionId: id(), version, fileName: `rapport-v${version}.pdf`, sha256: SHA, size: 1200, at: '2027-01-14T10:00:00.000Z' });
const piece = (pid: string, title: string) => ({ id: pid, ref: 'DOC-2', title, version: 1 });

const annex = (): ReportAnnex => ({ editions: [edition(DOC, 1), edition(DOC, 2), edition(OTHER, 1)], addedPieces: [piece(OTHER, 'Cahier de recette')] });

describe('mandat-l3-4b — contrat de `report.update` et de l’annexe', () => {
  const upd = reportParams['report.update'];
  const base = { id: id(), weather: 'watch', weatherNote: '', rev: 1 };

  it('ajout seul : météo seule acceptée comme avant ; `edition` et `addedPieces` acceptés', () => {
    expect(upd.safeParse(base).success).toBe(true);
    expect(upd.safeParse({ ...base, edition: { documentId: DOC, versionId: id() } }).success).toBe(true);
    expect(upd.safeParse({ ...base, addedPieces: [DOC, OTHER] }).success).toBe(true);
  });

  it('schéma strict : aucun chemin local, aucun champ inconnu, pas de doublon, pas de liste vide', () => {
    expect(upd.safeParse({ ...base, edition: { documentId: DOC, versionId: id(), sourcePath: '/tmp/x.pdf' } }).success).toBe(false);
    expect(upd.safeParse({ ...base, targetPath: '/tmp/x.pdf' }).success).toBe(false);
    expect(upd.safeParse({ ...base, addedPieces: [DOC, DOC] }).success).toBe(false);
    expect(upd.safeParse({ ...base, addedPieces: [] }).success).toBe(false);
    expect(upd.safeParse({ ...base, addedPieces: Array.from({ length: 51 }, id) }).success).toBe(false);
  });

  it('annexe gardée : schéma strict, sans nom (aucun champ d’auteur), empreinte en hexadécimal', () => {
    expect(reportAnnexSchema.safeParse(annex()).success).toBe(true);
    expect(reportAnnexSchema.safeParse({ ...annex(), editions: [{ ...edition(DOC, 1), author: 'Camille' }] }).success).toBe(false);
    expect(reportAnnexSchema.safeParse({ ...annex(), editions: [{ ...edition(DOC, 1), sha256: 'pas-une-empreinte' }] }).success).toBe(false);
    expect(reportAnnexSchema.safeParse({ editions: [] }).success).toBe(false);
  });
});

describe('mandat-l3-4b — lecture réduite au lecteur (`readableAnnex`)', () => {
  it('éditions et pièces ajoutées des seuls documents lus ; aucun compte de supprimés pour un lecteur partiel', () => {
    const a = annex();
    expect(readableAnnex(a, new Set([DOC]), false)).toEqual({ editions: a.editions.slice(0, 2), addedPieces: [] });
    expect(readableAnnex(a, new Set(), false)).toEqual({ editions: [], addedPieces: [] });
  });

  it('lecteur de tout le projet, supprimés compris : nombre d’éditions et de pièces supprimées, sans titre', () => {
    const a = annex();
    const got = readableAnnex(a, new Set([DOC]), true);
    expect(got.editionsRemoved).toBe(1);
    expect(got.addedPiecesRemoved).toBe(1);
    expect(JSON.stringify(got)).not.toContain('Cahier de recette');
    expect(removedEditionsText(1)).toBe('1 édition supprimée');
    expect(removedEditionsText(2)).toBe('2 éditions supprimées');
    // Rien de supprimé : aucune clé ajoutée (réponse identique).
    expect(readableAnnex(a, new Set([DOC, OTHER]), true)).toEqual(a);
  });
});

describe('mandat-l3-4b — pièces ajoutées après le point dans les exports', () => {
  const frozen = { pieces: [piece(DOC, 'Plan de déploiement')] } as Pick<ReportFrozen, 'pieces' | 'piecesRemoved'>;

  it('Word et PDF : « Pièces ajoutées après le point » après « Pièces du point », une ligne par pièce, supprimées dites par leur nombre', () => {
    const blocks = pointAnnexBlocks(null, frozen, { addedPieces: [piece(OTHER, 'Cahier de recette')], addedPiecesRemoved: 1 });
    const headings = blocks.filter((b) => b.type === 'heading').map((b) => (b as { text: string }).text);
    expect(headings).toEqual(['Pièces du point', ADDED_PIECES_TITLE]);
    expect(blocks.at(-1)).toEqual({ type: 'bullets', items: [pieceLine(piece(OTHER, 'Cahier de recette')), '1 pièce supprimée depuis le point'] });
    // Sans annexe : les blocs d'avant, à l'identique.
    expect(pointAnnexBlocks(null, frozen, undefined)).toEqual(pointAnnexBlocks(null, frozen));
    expect(pointAnnexBlocks(null, frozen, { addedPieces: [] })).toEqual(pointAnnexBlocks(null, frozen));
  });

  it('diaporama : diapositive « Pièces ajoutées après le point » après « Pièces du point » ; sans annexe, inchangé', () => {
    const f = { asOf: '2027-01-14', phase: null, progressTypes: [], overdue: [], blocked: [], pendingDecisions: [], nextAction: null, nextMeeting: null, risks: null, baselineGaps: null, incompleteParts: [], pieces: frozen.pieces } as ReportFrozen;
    const context = { date: { kind: 'text', value: '14/01/2027' } } as unknown as CommunicationContext;
    const deckOf = (a?: ReportAnnex) => reportDeckSlides({ projectLabel: 'Tablettes', reportDate: '2027-01-14', context, ...pointDeckInput(f, [], null, a) });
    const titles = deckOf({ editions: [edition(DOC, 1)], addedPieces: [piece(OTHER, 'Cahier de recette')] }).map((s) => s.title);
    expect(titles.slice(-2)).toEqual(['Pièces du point', ADDED_PIECES_TITLE]);
    const last = deckOf({ editions: [], addedPieces: [piece(OTHER, 'Cahier de recette')] }).at(-1) as unknown as { items: string[] };
    expect(last.items).toEqual(['DOC-2 — Cahier de recette (version 1)']);
    expect(deckOf(undefined)).toEqual(reportDeckSlides({ projectLabel: 'Tablettes', reportDate: '2027-01-14', context, ...pointDeckInput(f, [], null) }));
    // Les éditions ne sont pas une partie du diaporama (le fichier diffusé est l'édition).
    expect(JSON.stringify(deckOf({ editions: [edition(DOC, 1)], addedPieces: [] }))).not.toContain('rapport-v1.pdf');
  });
});
