/**
 * R-48, lot L0 (ADR-K11 v4 §A, v5 §4) : contrôle des portées déclarées, formes figées du protocole 2 et de la copie de
 * réunion, intitulé neutre (Q-21 (b)).
 */
import { describe, expect, it } from 'vitest';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import type { BackendModule } from '../../src/backend/modules/types';
import { guestMeetingDocumentSchema, meetingsR48Params } from '../../src/core/contracts/api/meetings';
import { guestAgendaTitle, neutralAgendaTitle } from '../../src/core/meetings/guest';
import { copyDocumentSchema, pullResponseV2Schema, rowScopeSchema, SYNC_PROTOCOL_V2 } from '../../src/core/sync/protocol';
import { SYNC_PROTOCOL } from '../../src/core/sync';

const mod = (id: string, extra: Partial<BackendModule>): BackendModule => ({ id, migrations: [], ...extra });
const columns: Record<string, string[]> = {
  items: ['id', 'project_id'],
  notes: ['id', 'item_id', 'project_id'],
  prefs: ['account_key', 'scope'],
  liens: ['project_id', 'to_id'],
};
const columnsOf = (t: string) => columns[t] ?? null;

describe('portées déclarées (L0)', () => {
  it('déclarations valides : aucun problème ; tables répliquées sans portée relevées, jamais refusées avant L2', () => {
    const report = checkTableScopes(
      [
        mod('a', {
          replication: { replicatedTables: ['notes', 'prefs', 'liens', 'sans_portee'], reproducedTables: ['journal'], stationTables: ['poste'] },
          tableScopes: {
            notes: { kind: 'project', project: { column: 'item_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] } },
            prefs: { kind: 'account', column: 'account_key', noAccountValues: ['local'] },
            liens: { kind: 'link', ends: [{ column: 'project_id' }, { column: 'to_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] }] },
          },
        }),
      ],
      columnsOf,
    );
    expect(report.problems).toEqual([]);
    expect(report.unscoped).toEqual([
      { module: 'a', table: 'sans_portee' },
      { module: 'a', table: 'journal' },
    ]);
  });

  it('refus dits : nom invalide, table propre au poste, double déclaration, colonne ou table absente', () => {
    const report = checkTableScopes(
      [
        mod('a', { replication: { stationTables: ['poste'] }, tableScopes: { poste: { kind: 'workspace' }, 'x y': { kind: 'workspace' }, notes: { kind: 'project', project: { column: 'absente' } } } }),
        mod('b', { tableScopes: { notes: { kind: 'workspace' }, prefs: { kind: 'account', column: 'compte' }, autre: { kind: 'project', project: { column: 'id', via: [{ table: 'inconnue', key: 'id', column: 'project_id' }] } } } }),
      ],
      columnsOf,
    );
    const said = report.problems.map((p) => `${p.module}/${p.table}: ${p.message}`);
    expect(said).toEqual([
      'a/poste: table propre au poste : jamais de portée',
      'a/x y: nom de table invalide',
      'a/notes: chemin du projet : colonne « notes.absente » absente',
      'b/notes: portée déjà déclarée par le module « a »',
      'b/prefs: colonne du compte : colonne « prefs.compte » absente',
      'b/autre: chemin du projet : table « autre » absente',
      'b/autre: chemin du projet, clé : table « inconnue » absente',
      'b/autre: chemin du projet, colonne : table « inconnue » absente',
    ]);
  });
});

describe('protocole 2 (formes figées, non branchées)', () => {
  it('nom distinct du protocole 1 ; portée d’une ligne ; documents de copie stricts', () => {
    expect(SYNC_PROTOCOL_V2).not.toBe(SYNC_PROTOCOL);
    expect(rowScopeSchema.parse({ kind: 'account', accountId: 'c1' })).toEqual({ kind: 'account', accountId: 'c1' });
    expect(rowScopeSchema.safeParse({ kind: 'project' }).success).toBe(false);
    expect(copyDocumentSchema.parse({ kind: 'withdraw', copyKind: 'meeting', id: 'r1', seq: 4 })).toMatchObject({ kind: 'withdraw' });
    expect(copyDocumentSchema.safeParse({ kind: 'meeting', id: 'r1', seq: 4, document: {} }).success).toBe(false);
    const pull = { ops: [], copies: [], last: 3 };
    expect(pullResponseV2Schema.parse(pull)).toEqual(pull);
    // Leçon MC36-KS-1 : corps strict, jamais un champ inconnu accepté en silence.
    expect(pullResponseV2Schema.safeParse({ ...pull, extra: 1 }).success).toBe(false);
  });
});

describe('copie de réunion pour un invité (Q-21 (b))', () => {
  it('intitulé neutre seulement pour un point repris d’un élément ; compte rendu et brouillon gardés tels quels', () => {
    expect(neutralAgendaTitle(3)).toBe('Point 3 — élément du projet');
    expect(guestAgendaTitle({ position: 2, title: 'R-12 — Budget', itemId: 'i1' })).toBe('Point 2 — élément du projet');
    expect(guestAgendaTitle({ position: 1, title: 'Tour de table', itemId: null })).toBe('Tour de table');
    const section = { key: 'agenda', kind: 'agenda' as const, title: 'Ordre du jour', body: '1. R-12 — Budget' };
    const doc = {
      meetingId: 'm1', projectId: 'p1', projectName: 'Alpha', title: 'Comité', date: '2026-10-06', meetingTypeLabel: 'Pilotage', category: null,
      generalNotes: '', agenda: [{ position: 1, title: neutralAgendaTitle(1), fromItem: true, notes: '', uncertain: false }],
      participants: [{ position: 1, name: 'Béa', role: null, attendance: 'present' as const, member: true }], attachments: [], produced: [],
      minutesDraft: { sections: [section], rev: 2, updatedAt: '2026-10-06T10:00:00Z', updatedBy: 'Ana' },
      minutesVersions: [{ version: 1, sections: [section], publishedAt: '2026-10-06T11:00:00Z', publishedBy: 'Ana', reason: null }],
      computedAt: '2026-10-06T11:00:01Z',
    };
    const parsed = guestMeetingDocumentSchema.parse(doc);
    expect(parsed.minutesVersions[0]!.sections[0]!.body).toBe('1. R-12 — Budget');
    expect(guestMeetingDocumentSchema.safeParse({ ...doc, recordings: [] }).success).toBe(false);
    expect(meetingsR48Params['meetings.listInvited'].parse({ from: '2026-10-01', limit: 30 })).toEqual({ from: '2026-10-01', limit: 30 });
  });
});
