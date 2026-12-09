/**
 * Mandat D-288, tranche s36a1 (S36-a) — index, LISEZMOI et journal du dossier d'un projet (code pur `core/backup/dossier.ts`).
 * Textes échappés, politique de contenu stricte, aucun script, liens relatifs vers les seules entrées de l'archive, ligne de visa
 * égale à `visaLine(...)` calculée ici (jamais écrite en dur : J4 peut changer la phrase), « Ce qui n'est pas dans ce dossier »,
 * pièces manquantes ou différentes ; journal produit depuis les événements collectés, formules neutralisées.
 */
import { describe, expect, it } from 'vitest';
import {
  DOSSIER_ENTRIES,
  DOSSIER_JOURNAL_HEADER,
  DOSSIER_PLAIN_WARNING,
  dossierIndexHtml,
  dossierJournalCsv,
  dossierNotCarriedLines,
  dossierReadme,
  relayText,
  type DossierIndexInput,
} from '../../src/core/backup/dossier';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { formatDateFr } from '../../src/core/domain/dates';
import { visaLine } from '../../src/core/doc-reviews';
import { PRINT_CSP } from '../../src/core/documents/print-html';
import { escapeXml } from '../../src/core/documents/xml';
import { journalActionText } from '../../src/core/journal/action-labels';
import { notCarriedText } from '../../src/core/domain/sharing-text';

const HOSTILE = '<script>alert("x")</script> & « Bail » <img src=x onerror=alert(1)>';

const input = (over: Partial<DossierIndexInput> = {}): DossierIndexInput => ({
  generatedAt: '2026-12-09T14:05:00.000Z',
  generatedBy: 'Claire',
  appVersion: '1.0.0',
  encrypted: false,
  team: false,
  project: { name: 'Intranet & co', code: 'INT', methodName: 'Méthode simple', methodKey: 'builtin.simple', methodVersion: '1.6.0', status: 'active', createdAt: '2026-11-02T08:00:00.000Z', relay: null },
  documents: [
    {
      reference: 'DOC-2',
      title: HOSTILE,
      typeLabel: 'Document',
      stateLabel: 'Validé',
      archived: false,
      deleted: false,
      templateName: null,
      versions: [
        { version: 1, createdAt: '2026-11-03T10:00:00.000Z', createdBy: 'Claire', source: 'imported', note: null, fileName: 'Bail.docx', size: 1234, sha256: 'a'.repeat(64), entry: 'documents/DOC-2/v1.docx', state: 'copied' },
        { version: 2, createdAt: '2026-11-04T10:00:00.000Z', createdBy: 'Claire', source: 'external', note: 'Relu', fileName: 'Bail.docx', size: 1300, sha256: 'b'.repeat(64), entry: 'documents/DOC-2/v2.docx', state: 'altered-copied' },
        { version: 3, createdAt: '2026-11-05T10:00:00.000Z', createdBy: 'Claire', source: 'generated', note: null, fileName: 'Bail.docx', size: 1400, sha256: 'c'.repeat(64), entry: 'documents/DOC-2/v3.docx', state: 'missing' },
      ],
      circuits: [
        {
          version: 2,
          state: 'open',
          openedAt: '2026-11-04T11:00:00.000Z',
          reviewers: [
            { name: 'Marie Martin', verdict: 'favorable', inscribed: true, source: 'courriel <du> 3 décembre', byName: 'Claire', givenAt: '2026-12-03T09:00:00.000Z' },
            { name: 'Lucie', verdict: null, inscribed: false, source: null, byName: null, givenAt: null },
          ],
        },
      ],
    },
  ],
  events: 820,
  notCarried: dossierNotCarriedLines({ 'station:recordings': 2, meeting_minutes_drafts: 1, card_files: 3, 'station:autre_table': 4 }),
  ...over,
});

describe('index.html du dossier', () => {
  it('textes saisis échappés, politique de contenu stricte, aucun script ni ressource', () => {
    const html = dossierIndexHtml(input());
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<(img|iframe|object|embed|link|form|base|meta http-equiv="refresh")\b/i);
    // Attributs des balises seulement (le texte échappé peut contenir « onerror= » : il n'est pas une balise).
    const tags = html.match(/<[^>]*>/g) ?? [];
    expect(tags.filter((t) => /\son[a-z]+=|\ssrc=/i.test(t))).toEqual([]);
    expect(html).toContain(escapeXml(HOSTILE));
    expect(html).toContain('Intranet &amp; co');
    expect(html).toContain(`<meta http-equiv="Content-Security-Policy" content="${escapeXml(PRINT_CSP)}">`);
    expect(PRINT_CSP).toContain("script-src 'none'");
  });

  it('liens relatifs vers les seules entrées de l’archive ; aucune pièce non copiée n’est liée', () => {
    const html = dossierIndexHtml(input());
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
    const allowed = new Set<string>([...Object.values(DOSSIER_ENTRIES), 'documents/DOC-2/v1.docx', 'documents/DOC-2/v2.docx']);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) {
      expect(allowed.has(h), h).toBe(true);
      expect(h).not.toMatch(/^[a-z]+:|^\/|\.\./i);
    }
    expect(hrefs).not.toContain('documents/DOC-2/v3.docx');
    expect(hrefs).toContain(DOSSIER_ENTRIES.journal);
  });

  it('ligne de visa égale à visaLine(...), visa attendu, état du circuit', () => {
    const html = dossierIndexHtml(input());
    const expected = visaLine({ name: 'Marie Martin', verdict: 'favorable', inscribed: true, source: 'courriel <du> 3 décembre', byName: 'Claire', date: `${formatDateFr('2026-12-03')} (UTC)`, team: false });
    expect(html).toContain(escapeXml(expected));
    expect(html).toContain('Lucie : visa attendu');
    expect(html).toContain('Version 2 — Circuit ouvert');
    const team = dossierIndexHtml(input({ team: true }));
    expect(team).toContain(escapeXml(visaLine({ name: 'Marie Martin', verdict: 'favorable', inscribed: true, source: 'courriel <du> 3 décembre', byName: 'Claire', date: `${formatDateFr('2026-12-03')} (UTC)`, team: true })));
  });

  it('versions, empreintes, sources, et « Pièces manquantes ou différentes »', () => {
    const html = dossierIndexHtml(input());
    for (const c of ['a', 'b', 'c']) expect(html).toContain(c.repeat(64));
    expect(html).toContain('importée');
    expect(html).toContain('rédigée');
    expect(html).toContain('générée');
    const problems = html.slice(html.indexOf('id="pieces-problemes"'));
    expect(problems).toContain('version 3, introuvable, non copiée');
    expect(problems).toContain('version 2, autre contenu que la version enregistrée, ne vaut pas preuve');
    expect(problems).not.toContain('version 1,');
    // Une ligne ne porte jamais deux fois « : » ; l'état à vérifier est dit par ses mots, en gras, pas seulement par la couleur.
    for (const li of problems.match(/<li>[^<]*<\/li>/g) ?? []) expect(li.split(' : ').length, li).toBeLessThanOrEqual(2);
    expect(html).toContain('<strong class="warn">À vérifier, introuvable, non copiée</strong>');
    expect(html).toContain('<strong class="warn">À vérifier, autre contenu que la version enregistrée, ne vaut pas preuve</strong>');
    expect(html).toContain('conforme, empreinte vérifiée');
    const none = dossierIndexHtml(input({ documents: [{ ...input().documents[0]!, versions: [input().documents[0]!.versions[0]!] }] }));
    expect(none.slice(none.indexOf('id="pieces-problemes"'))).toContain('Aucune : chaque pièce a l’empreinte de sa version enregistrée.');
  });

  it('« Ce qui n’est pas dans ce dossier » : lignes fixes même à zéro, autres données du poste comptées', () => {
    const html = dossierIndexHtml(input());
    const section = html.slice(html.indexOf('id="hors-dossier"'), html.indexOf('id="pieces-problemes"'));
    expect(section).toContain('Ce qui n’est pas dans ce dossier');
    expect(section).toContain('<td>Enregistrements audio des réunions (propres au poste)</td><td>2</td>');
    expect(section).toContain('<td>Transcriptions et extraits parlés (propres au poste)</td><td>0</td>');
    expect(section).toContain('<td>Brouillons de compte rendu qui reprennent du texte parlé</td><td>1</td>');
    expect(section).toContain('Liens d’accès des réunions (ils peuvent porter un code)');
    // Autre donnée du poste : la phrase du fichier du projet (`notCarriedText`), jamais le nom de la table.
    expect(section).toContain(`<td>${escapeXml(notCarriedText('station:autre_table', 4))}</td><td></td>`);
    expect(section).not.toContain('autre_table');
    // Table non classée : phrase générique, sans nombre (le décompte porte sur toute la table, pas sur le projet).
    const unclassified = dossierNotCarriedLines({ 'unclassified:table_inconnue': 999 });
    expect(unclassified.at(-1)).toEqual({ label: 'Des données que cette version du logiciel ne sait pas rattacher à un projet ne sont pas reprises.', count: null });
    expect(JSON.stringify(unclassified)).not.toContain('999');
    expect(html).toContain('820 événements');
  });

  it('situation d’un projet prêté ou donné', () => {
    expect(relayText({ role: 'gave', kind: 'lend', counterpartName: 'Marie', until: '2026-12-31' })).toBe('prêté à Marie jusqu’au 31/12/2026');
    expect(relayText({ role: 'gave', kind: 'transfer', counterpartName: 'Marie', until: null })).toBe('donné à Marie');
    expect(relayText({ role: 'holds', kind: 'lend', counterpartName: 'Paul', until: null })).toBe('emprunté à Paul');
    const html = dossierIndexHtml(input({ project: { ...input().project, relay: 'prêté à Marie jusqu’au 31/12/2026' } }));
    expect(html).toContain('<dt>Situation</dt><dd>prêté à Marie jusqu’au 31/12/2026</dd>');
  });
});

describe('LISEZMOI.txt', () => {
  it('fins de ligne Windows, ce qui manque, avertissement seulement en clair', () => {
    const plain = dossierReadme(input());
    expect(plain).toContain('\r\n');
    expect(plain.replace(/\r\n/g, '')).not.toContain('\n');
    expect(plain).toContain('certutil -hashfile');
    expect(plain).toContain('- Enregistrements audio des réunions (propres au poste) : 2');
    expect(plain).toContain(DOSSIER_PLAIN_WARNING);
    expect(dossierReadme(input({ encrypted: true }))).not.toContain(DOSSIER_PLAIN_WARNING);
  });
});

describe('journal.csv', () => {
  it('BOM, en-tête, une ligne par événement collecté, libellés de l’écran, formules neutralisées', () => {
    const events = [
      { at: '2026-11-03T10:00:00.000Z', actorName: 'Claire', entityKind: 'item', entityId: 'i1', action: 'created', changes: [], data: null },
      { at: '2026-11-04T10:00:00.000Z', actorName: '=HYPERLINK("x")', entityKind: 'document_review', entityId: 'r1', action: 'docReview.visaInscribed', changes: [{ field: 'verdict', before: null, after: 'favorable' }], data: { summary: 'Visa reçu' } },
    ];
    const csv = dossierJournalCsv(events, (k) => (k === 'item' ? 'Élément' : k === 'document_review' ? 'Visa d’un document' : k), (ev) => (ev.entityId === 'i1' ? 'A-1 Réserver le camion' : ''));
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    const expected =
      CSV_BOM +
      csvLines([
        DOSSIER_JOURNAL_HEADER,
        [1, events[0]!.at, 'Claire', 'Élément', 'A-1 Réserver le camion', journalActionText('created', 'item', []), '', '', 'i1', 'created'],
        [2, events[1]!.at, '=HYPERLINK("x")', 'Visa d’un document', '', journalActionText('docReview.visaInscribed', 'document_review', events[1]!.changes), 'verdict : (vide) → favorable', JSON.stringify({ summary: 'Visa reçu' }), 'r1', 'docReview.visaInscribed'],
      ]);
    expect(csv).toBe(expected);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(3);
  });
});
