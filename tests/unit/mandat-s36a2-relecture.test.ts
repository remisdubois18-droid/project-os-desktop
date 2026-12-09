/**
 * Mandat D-288, tranche s36a2 (S36-a, suite ; UC-03, UC-22, UC-27) — règles pures de la relecture d'un dossier exporté et des
 * pièces jointes : lecture de `dossier.json`, contrôle des pièces (conformes, altérées, manquantes), phrase du résultat, noms des
 * pièces jointes dans l'archive, colonnes retenues (`DOSSIER_WITHHELD_COLUMNS`), lignes de « Ce qui n'est pas dans ce dossier ».
 */
import { describe, expect, it } from 'vitest';
import {
  DOSSIER_ENTRIES,
  DOSSIER_DATA_MAX_BYTES,
  DOSSIER_WITHHELD_COLUMNS,
  dossierSizeRefusal,
  attachmentEntryName,
  checkDossierPieces,
  dossierCheckText,
  dossierNotCarriedLines,
  isDossierEntryName,
  readDossierManifest,
  unexpectedDossierEntries,
  withholdColumns,
} from '../../src/core/backup/dossier';

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const SHA_C = 'c'.repeat(64);

const manifest = (over: Record<string, unknown> = {}) => ({
  format: 'project-os/project-dossier',
  formatVersion: 1,
  generatedAt: '2026-12-09T10:00:00.000Z',
  generatedBy: { id: 'u1', name: 'Claire' },
  appVersion: '1.0.0',
  encrypted: true,
  project: { id: 'p1', name: 'Intranet', code: 'INT' },
  pieces: [
    { documentId: 'd1', versionId: 'v1', version: 1, fileName: 'Cahier.docx', entry: 'documents/DOC-1/v1.docx', size: 10, sha256: SHA_A, state: 'copied' },
    { documentId: 'd1', versionId: 'v2', version: 2, fileName: 'Cahier.docx', entry: 'documents/DOC-1/v2.docx', size: 11, sha256: SHA_B, state: 'copied' },
    { documentId: 'd2', versionId: 'v3', version: 1, fileName: 'PV.pdf', entry: null, size: 12, sha256: SHA_C, state: 'missing' },
  ],
  attachments: [{ kind: 'meeting', itemId: 'm1', itemRef: 'R-1', attachmentId: 'a1', fileName: 'Plan.pdf', entry: 'reunions/R-1/pj1.pdf', size: 5, sha256: SHA_C, state: 'copied' }],
  ...over,
});

describe('s36a2 : lecture de dossier.json', () => {
  it('rend les pièces attendues (versions et pièces jointes copiées) et compte celles absentes dès l’export', () => {
    const m = readDossierManifest(manifest());
    expect(m.project).toEqual({ name: 'Intranet', code: 'INT' });
    expect(m.generatedBy).toBe('Claire');
    expect(m.expected.map((p) => p.entry)).toEqual(['documents/DOC-1/v1.docx', 'documents/DOC-1/v2.docx', 'reunions/R-1/pj1.pdf']);
    expect(m.expected[2]!.label).toContain('Plan.pdf');
    expect(m.notCopied).toBe(1);
  });

  it('un dossier de s36a1 (sans pièces jointes) se lit', () => {
    const { attachments: _a, ...old } = manifest();
    expect(readDossierManifest(old).expected).toHaveLength(2);
  });

  it('refuse ce qui n’est pas un dossier de projet, une version future, une empreinte ou un nom d’entrée non conformes', () => {
    expect(() => readDossierManifest({ format: 'project-os/export' })).toThrow(/n’est pas le dossier d’un projet/);
    expect(() => readDossierManifest(null)).toThrow(/n’est pas le dossier d’un projet/);
    expect(() => readDossierManifest(manifest({ formatVersion: 2 }))).toThrow(/version plus récente/);
    expect(() => readDossierManifest(manifest({ pieces: [{ ...manifest().pieces[0], sha256: 'xyz' }] }))).toThrow(/endommagé/);
    expect(() => readDossierManifest(manifest({ pieces: [{ ...manifest().pieces[0], entry: '../evil.docx' }] }))).toThrow(/endommagé/);
    expect(() => readDossierManifest(manifest({ pieces: [{ ...manifest().pieces[0], entry: 'dossier.json' }] }))).toThrow(/endommagé/);
    // `pieces` exigé ; deux entrées qui se confondent sans la casse refusées.
    expect(() => readDossierManifest(manifest({ pieces: undefined }))).toThrow(/endommagé/);
    const twin = { ...manifest().pieces[1], entry: 'documents/doc-1/v1.docx' };
    expect(() => readDossierManifest(manifest({ pieces: [manifest().pieces[0], twin] }))).toThrow(/endommagé/);
  });

  it('empreinte attendue : celle du contenu écrit dans l’archive (« autre contenu » dès l’export), sinon celle de la version', () => {
    const SHA_D = 'd'.repeat(64);
    const m = readDossierManifest(manifest({ pieces: [{ ...manifest().pieces[0], state: 'altered-copied', archiveSha256: SHA_D }] }));
    expect(m.expected[0]!.sha256).toBe(SHA_D);
    expect(() => readDossierManifest(manifest({ pieces: [{ ...manifest().pieces[0], archiveSha256: 'zz' }] }))).toThrow(/endommagé/);
  });
});

describe('s36a2 : contrôle des pièces contre l’empreinte de dossier.json', () => {
  const m = readDossierManifest(manifest());

  it('conformes, altérées (autre empreinte ou entrée illisible), manquantes', () => {
    const found = new Map<string, string | null>([
      ['documents/DOC-1/v1.docx', SHA_A],
      ['documents/DOC-1/v2.docx', SHA_A],
    ]);
    const r = checkDossierPieces(m.expected, found);
    expect(r.counts).toEqual({ conforming: 1, altered: 1, missing: 1 });
    expect(r.lines.map((l) => [l.entry, l.state])).toEqual([
      ['documents/DOC-1/v1.docx', 'conforming'],
      ['documents/DOC-1/v2.docx', 'altered'],
      ['reunions/R-1/pj1.pdf', 'missing'],
    ]);
    expect(checkDossierPieces(m.expected, new Map([['documents/DOC-1/v1.docx', null]])).lines[0]!.state).toBe('altered');
  });

  it('tout conforme', () => {
    const found = new Map(m.expected.map((p) => [p.entry, p.sha256] as const));
    expect(checkDossierPieces(m.expected, found).counts).toEqual({ conforming: 3, altered: 0, missing: 0 });
  });

  it('entrées inattendues : ni fixes, ni attendues', () => {
    const names = [...Object.values(DOSSIER_ENTRIES), ...m.expected.map((p) => p.entry), 'documents/DOC-9/v1.docx'];
    expect(unexpectedDossierEntries(names, m)).toEqual(['documents/DOC-9/v1.docx']);
  });

  it('phrase du résultat : « N pièces conformes, M altérées, K manquantes »', () => {
    expect(dossierCheckText({ conforming: 3, altered: 0, missing: 0 })).toBe('3 pièces conformes, 0 altérée, 0 manquante');
    expect(dossierCheckText({ conforming: 1, altered: 2, missing: 1 })).toBe('1 pièce conforme, 2 altérées, 1 manquante');
    expect(dossierCheckText({ conforming: 1, altered: 2, missing: 1 })).not.toContain('(s)');
  });
});

describe('s36a2 : noms des pièces jointes dans l’archive', () => {
  it('cartes/<référence>/pj<N><.ext> et reunions/<référence>/pj<N><.ext>, ASCII, bornés', () => {
    expect(attachmentEntryName('card', 'A-3', 1, 'Liste des cartons.TXT')).toBe('cartes/A-3/pj1.txt');
    expect(attachmentEntryName('meeting', 'R-12', 2, 'Plan d’accès')).toBe('reunions/R-12/pj2');
    const long = attachmentEntryName('meeting', 'X'.repeat(40), 999, 'a.abcdefghij');
    expect(isDossierEntryName(long)).toBe(true);
    expect(isDossierEntryName(attachmentEntryName('card', 'CON', 1, 'x.pdf'))).toBe(false);
  });
});

describe('s36a2 : colonnes retenues (lien d’accès d’une réunion)', () => {
  it('la constante nomme meeting_details.access_link', () => {
    expect(DOSSIER_WITHHELD_COLUMNS).toEqual({ meeting_details: ['access_link'] });
  });

  it('retire la colonne et ses valeurs, compte les valeurs retirées, sans erreur si la colonne manque', () => {
    const tables = [
      { name: 'meeting_details', columns: ['meeting_id', 'lien_test', 'lieu'], rows: [['m1', 'https://visio.exemple/r?code=123', 'Salle A'], ['m2', null, 'Salle B']] },
      { name: 'items', columns: ['id', 'lien_test'], rows: [['i1', 'garde']] },
    ];
    const r = withholdColumns(tables, { meeting_details: ['lien_test', 'colonne_absente'] });
    expect(r.withheld).toBe(1);
    expect(r.tables[0]).toEqual({ name: 'meeting_details', columns: ['meeting_id', 'lieu'], rows: [['m1', 'Salle A'], ['m2', 'Salle B']] });
    expect(r.tables[1]).toBe(tables[1]);
    expect(JSON.stringify(r.tables)).not.toContain('code=123');
    // Colonne réelle absente de la base actuelle : aucun changement, aucune erreur.
    expect(withholdColumns(tables).tables).toEqual(tables);
  });

  it('« Ce qui n’est pas dans ce dossier » dit les liens d’accès retenus et ne dit plus les pièces jointes', () => {
    const lines = dossierNotCarriedLines({ meeting_access_links: 2 });
    expect(lines.find((l) => l.label.startsWith('Liens d’accès des réunions'))?.count).toBe(2);
    expect(dossierNotCarriedLines({}).find((l) => l.label.startsWith('Liens d’accès des réunions'))?.count).toBe(0);
    expect(lines.some((l) => l.label.startsWith('Pièces jointes'))).toBe(false);
    // Anciennes clés de s36a1 : aucune phrase trompeuse (« données propres à ce poste »).
    expect(dossierNotCarriedLines({ card_files: 3, meeting_attachments: 1 })).toEqual(dossierNotCarriedLines({}));
  });
});

describe('s36a2, relance 1 (R1) : bornes avant toute lecture ou écriture', () => {
  const ok = { dataSize: 1000, declared: 10_000, max: 1_000_000, free: 100 * 1024 * 1024, needed: 10_000 };
  it('rien à refuser', () => expect(dossierSizeRefusal(ok)).toBeNull());
  it('dossier.json au-delà de 64 Mo : « trop volumineuses », pas « endommagé »', () => {
    expect(dossierSizeRefusal({ ...ok, dataSize: DOSSIER_DATA_MAX_BYTES + 1 })).toMatch(/trop volumineuses/);
    expect(dossierSizeRefusal({ ...ok, dataSize: DOSSIER_DATA_MAX_BYTES })).toBeNull();
  });
  it('total déclaré au-delà de la borne : refus', () => {
    expect(dossierSizeRefusal({ ...ok, declared: 1_000_001 })).toMatch(/au-delà de la taille maximale admise/);
  });
  it('place libre insuffisante pour la copie : refus ; illisible : tentée ; sans copie : jamais', () => {
    expect(dossierSizeRefusal({ ...ok, free: 10_000 })).toMatch(/Espace disque insuffisant/);
    expect(dossierSizeRefusal({ ...ok, free: null })).toBeNull();
    expect(dossierSizeRefusal({ ...ok, free: 0, needed: 0 })).toBeNull();
  });
});
