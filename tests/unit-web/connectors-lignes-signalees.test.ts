/**
 * Tranche CF-E0 (fiche `connecteurs-familles` v11) — lignes signalées et lignes en erreur d'une synchronisation :
 * `pendingRows` (aucune, une, douze lignes ; lignes `error` comprises), message de l'analyse sans écriture
 * (`SyncPanel`) et compte rendu de l'application par politique (`ConnectionAccess`). Avant CF-E0, l'analyse disait
 * « Rien à synchroniser : Project OS et le fichier sont à jour. » avec une ligne disparue, et le compte rendu de la
 * politique ne citait ni la ligne signalée ni la ligne en double.
 *
 * Lecteur partiel (règle R9 c) : les lignes citées viennent des lignes rendues, jamais du texte des raisons ; une raison
 * qui cite « ligne 9 » sans ligne 9 dans les lignes rendues ne fait pas citer « ligne 9 ».
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ConnectorPolicyRun, ConnectorSyncRow } from '../../src/core/contracts/api/connectors';
import { PolicyRunReport } from '../../src/renderer/features/connectors/ConnectionAccess';
import { NOTHING_TO_SYNC, nothingToDoMessage, pendingRows, policyPendingMessage } from '../../src/renderer/features/connectors/pending-rows';
import { NothingToDoNotice } from '../../src/renderer/features/connectors/SyncPanel';

const row = (over: Partial<ConnectorSyncRow>): ConnectorSyncRow => ({
  id: `line:${over.line ?? 0}`,
  kind: 'linked',
  line: null,
  itemId: null,
  ref: null,
  title: 'Ligne',
  status: 'unchanged',
  changes: [],
  state: null,
  decision: null,
  allowed: [],
  errors: [],
  warnings: [],
  decisionTaken: false,
  ...over,
});

/** Rendu sans balises ni entités. */
const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

const run = (over: Partial<ConnectorPolicyRun> & { rows: ConnectorSyncRow[] }): ConnectorPolicyRun =>
  ({
    applied: true,
    reasons: [],
    sync: { counts: { toProject: 1, toFile: 0 } },
    ...over,
    analysis: { rows: over.rows },
  }) as unknown as ConnectorPolicyRun;

const unchanged = row({ line: 2, ref: 'A-1', status: 'unchanged' });
const missing = row({ kind: 'missing_in_file', line: null, ref: 'A-2', itemId: 'i-2', title: 'Disparue du fichier', status: 'signal', decision: 'keep', allowed: ['keep', 'unlink'] });
const updated = row({ line: 3, ref: 'A-3', itemId: 'i-3', status: 'update' });
const duplicate = row({ kind: 'new_in_file', line: 5, ref: 'A-3', status: 'error', errors: ['Référence « A-3 » en double : déjà présente à la ligne 3. Retirez ou corrigez l’une des deux lignes.'] });

describe('pendingRows', () => {
  it('aucune ligne en attente', () => {
    expect(pendingRows([unchanged, updated])).toEqual({ count: 0, signals: 0, errors: 0, cited: [], more: 0 });
    expect(policyPendingMessage([unchanged, updated])).toBeNull();
    expect(nothingToDoMessage([unchanged])).toBe(NOTHING_TO_SYNC);
  });

  it('une ligne signalée sans numéro : citée par sa référence', () => {
    expect(pendingRows([unchanged, missing])).toEqual({ count: 1, signals: 1, errors: 0, cited: ['A-2'], more: 0 });
  });

  it('lignes en erreur comprises, dans l’ordre des lignes rendues', () => {
    expect(pendingRows([unchanged, missing, updated, duplicate])).toEqual({ count: 2, signals: 1, errors: 1, cited: ['A-2', 'ligne 5'], more: 0 });
  });

  it('douze lignes : dix citées, deux comptées en plus', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row({ line: i + 2, status: i % 3 === 0 ? 'error' : 'signal' }));
    const p = pendingRows(rows);
    expect(p.count).toBe(12);
    expect(p.errors).toBe(4);
    expect(p.cited).toEqual(Array.from({ length: 10 }, (_, i) => `ligne ${i + 2}`));
    expect(p.more).toBe(2);
    expect(policyPendingMessage(rows)).toBe(
      '12 ligne(s) signalée(s) ou en erreur n’ont pas été traitées (ligne 2, ligne 3, ligne 4, ligne 5, ligne 6, ligne 7, ligne 8, ligne 9, ligne 10, ligne 11 et 2 autre(s)) : utilisez « Analyser la synchronisation » pour choisir ou corriger le fichier.',
    );
  });

  it('ligne sans numéro ni référence : citée par son titre', () => {
    expect(pendingRows([row({ title: 'Sans repère', status: 'signal' })]).cited).toEqual(['« Sans repère »']);
  });
});

describe('message de l’analyse sans écriture (SyncPanel)', () => {
  it('aucune ligne signalée : « Rien à synchroniser … à jour »', () => {
    expect(plain(renderToStaticMarkup(createElement(NothingToDoNotice, { rows: [unchanged] })))).toBe('Rien à synchroniser : Project OS et le fichier sont à jour.');
  });

  it('une ligne disparue du fichier : « Rien à écrire » et la ligne citée, jamais « à jour »', () => {
    const t = plain(renderToStaticMarkup(createElement(NothingToDoNotice, { rows: [unchanged, missing] })));
    expect(t).toBe('Rien à écrire. 1 ligne(s) signalée(s) ci-dessous (A-2) attendent votre choix ou une correction du fichier.');
    expect(t).not.toContain('à jour');
  });
});

describe('compte rendu de l’application par politique (ConnectionAccess)', () => {
  it('appliquée avec une ligne signalée et une ligne en double : les deux citées, le nombre égal à leur compte', () => {
    const t = plain(renderToStaticMarkup(createElement(PolicyRunReport, { runResult: run({ rows: [unchanged, missing, updated, duplicate] }) })));
    expect(t).toContain('Synchronisation appliquée selon la politique : 1 ligne(s) reportée(s) dans le projet, 0 dans le fichier.');
    expect(t).toContain('2 ligne(s) signalée(s) ou en erreur n’ont pas été traitées (A-2, ligne 5) : utilisez « Analyser la synchronisation » pour choisir ou corriger le fichier.');
  });

  it('appliquée sans ligne en attente : aucun compte rendu de lignes', () => {
    const html = renderToStaticMarkup(createElement(PolicyRunReport, { runResult: run({ rows: [unchanged, updated] }) }));
    expect(html).not.toContain('data-policy-pending');
    expect(plain(html)).not.toContain('n’ont pas été traitées');
  });

  it('non appliquée : raisons, puis lignes en attente citées à partir des lignes rendues', () => {
    const t = plain(
      renderToStaticMarkup(createElement(PolicyRunReport, { runResult: run({ applied: false, sync: null, reasons: ['Rien à synchroniser.'], rows: [unchanged, missing] }) })),
    );
    expect(t).toContain('Rien n’a été appliqué par la politique : Rien à synchroniser.');
    expect(t).toContain('1 ligne(s) signalée(s) ou en erreur n’ont pas été traitées (A-2)');
  });

  it('lecteur partiel : une raison qui cite « ligne 9 » absente des lignes rendues ne fait pas citer « ligne 9 »', () => {
    const rows = [unchanged, row({ line: 4, status: 'signal' })];
    const r = run({ applied: false, sync: null, reasons: ['Rien n’est écrit : 2 ligne(s) signalée(s) attendent votre choix (ligne 4, ligne 9).'], rows });
    const message = policyPendingMessage(r.analysis.rows)!;
    expect(message).toBe('1 ligne(s) signalée(s) ou en erreur n’ont pas été traitées (ligne 4) : utilisez « Analyser la synchronisation » pour choisir ou corriger le fichier.');
    expect(message).not.toContain('ligne 9');
    const html = renderToStaticMarkup(createElement(PolicyRunReport, { runResult: r }));
    const pending = /data-policy-pending="true">([^<]*)</.exec(html)?.[1] ?? '';
    expect(pending).toContain('ligne 4');
    expect(pending).not.toContain('ligne 9');
  });
});
