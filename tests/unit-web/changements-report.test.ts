/**
 * BAO-15, étape 3 — section « Report au planning » et son aperçu, rendus réels (lectures simulées, comme `changements-fins.test.ts`) : bouton seulement
 * sur un projet modifiable et si les liens sont lus ; impact nul, négatif ou décimal dit, sans bouton ; second report refusé tant que
 * la trace existe ; aperçu (concernés puis successeurs, nouvelles dates, éléments non déplacés, mention des jours) calculé par le vrai code.
 * Jours de l'équipe du lundi au vendredi ; valeurs comptées à la main (octobre 2031 : 13 lu, 17 ve, 20 lu, 24 ve).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { computeChangeImpacts } from '../../src/core/changes/impacts';
import type { Item, Link } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { phasesMethod } from '../../src/core/methods/builtin';

let reported: unknown = [];
let deps: unknown = [];
let failing: string | null = null;
let team: unknown = null;
let dueRefresh: ((n: readonly { action: string; entityKind: string; projectId: string | null }[]) => boolean) | null = null;
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: async () => ({}) }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>, _deps: unknown, refresh?: typeof dueRefresh) => {
    const src = fn.toString();
    const q = (data: unknown) =>
      failing !== null && src.includes(failing)
        ? { data: undefined, error: { message: 'Fichier verrouillé.' }, loading: false, reload: () => undefined }
        : { data, error: null, loading: false, reload: () => undefined };
    if (src.includes('loadReportedLinks')) return q(reported);
    if (src.includes('loadDependencyLinks')) return q(deps);
    if (src.includes('loadTeamCalendar')) return q(team);
    if (src.includes('loadDueDays')) {
      dueRefresh = refresh ?? null;
      return q({ of: () => ({ ok: false }) });
    }
    return q(undefined);
  },
}));

const S = await import('../../src/renderer/features/changes/ReportSection');
const R = await import('../../src/renderer/features/changes/report');

const CONFIG = { types: [{ typeKey: 'changement', delayField: 'impact_delai' }] };
const item = (id: string, typeKey: string, state: string, fields: Record<string, unknown> = {}) => ({ id, ref: id.toUpperCase(), title: `T ${id}`, typeKey, state, fields, rev: 1 }) as unknown as Item;
const ITEMS = [
  item('c1', 'changement', 'approuvee', { impact_delai: 3 }),
  item('c2', 'changement', 'approuvee', { impact_delai: 0 }),
  item('c3', 'changement', 'approuvee', { impact_delai: -2 }),
  item('c4', 'changement', 'approuvee', { impact_delai: 1.5 }),
  item('c5', 'changement', 'demandee', { impact_delai: 4 }),
  item('a1', 'action', 'a_faire', { debut: '2031-10-13', echeance: '2031-10-17' }),
  item('a2', 'action', 'a_faire', { debut: '2031-10-20', echeance: '2031-10-21', responsable: 'Paule' }),
  item('a3', 'action', 'terminee', { debut: '2031-10-13', echeance: '2031-10-14' }),
];
const link = (id: string, fromId: string, toId: string, kind: string) => ({ id, projectId: 'p1', fromId, toId, kind, createdAt: '', createdBy: '' }) as unknown as Link;
const AFFECTS = [link('l1', 'c1', 'a1', 'changes.affects'), link('l2', 'c1', 'a3', 'changes.affects')];
const DEPS = [link('d1', 'a2', 'a1', 'depends_on')];
const TEAM = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] }), origin: 'team' as const, person: null };
const rows = computeChangeImpacts(phasesMethod, CONFIG, ITEMS).rows;
const ctx = (status = 'active') => ({ project: { id: 'p1', status }, method: { definition: phasesMethod }, items: ITEMS, openItem: () => undefined }) as never;
const render = (status?: string) => renderToStaticMarkup(createElement(S.ReportSection, { ctx: ctx(status), rows, affects: AFFECTS }));
const entry = (html: string, ref: string) => new RegExp(`data-report="${ref}"[^]*?</li>`).exec(html)?.[0] ?? '';

describe('section « Report au planning »', () => {
  it('bouton pour l’approuvée à impact positif ; impact nul, négatif, décimal dits ; demande en attente absente', () => {
    reported = [];
    deps = DEPS;
    team = TEAM;
    const html = render();
    expect(entry(html, 'C1')).toContain('aria-label="Aperçu du report de C1"');
    expect(entry(html, 'C1')).toContain('+3 jours de travail');
    expect(entry(html, 'C2')).toContain(S.REPORT_REFUSAL.zero);
    expect(entry(html, 'C3')).toContain(S.REPORT_REFUSAL.negative);
    expect(entry(html, 'C4')).toContain(S.REPORT_REFUSAL.not_integer);
    for (const r of ['C2', 'C3', 'C4']) expect(entry(html, r)).not.toContain('Aperçu du report');
    expect(html).not.toContain('data-report="C5"');
    expect(html).toContain('les jalons d’étape ne bougent pas');
  });

  it('projet non modifiable : aucun bouton, phrase', () => {
    const closed = render('archived');
    expect(closed).not.toContain('Aperçu du report de C1');
    expect(closed).toContain(S.REPORT_READONLY);
  });

  it('second report refusé tant que la trace `changes.reported` existe', () => {
    reported = [link('r1', 'c1', 'a1', 'changes.reported')];
    const html = render();
    expect(entry(html, 'C1')).not.toContain('Aperçu du report de C1');
    expect(entry(html, 'C1')).toContain(S.REPORT_ALREADY(['A1']));
    reported = [];
  });

  it('traces ou dépendances non lues (lecture en échec) : aucun bouton, la phrase le dit, jamais une roue sans fin', () => {
    for (const [loader, sentence] of [['loadReportedLinks', S.REPORT_LINKS_UNREAD], ['loadDependencyLinks', S.REPORT_DEPS_UNREAD]] as const) {
      failing = loader;
      const html = render();
      expect(html).toContain(sentence);
      expect(html).not.toContain('Aperçu du report de C1');
      expect(entry(html, 'C1')).toContain('+3 jours de travail');
    }
    failing = null;
    expect(entry(render(), 'C1')).toContain('Aperçu du report de C1');
  });

  it('aperçu : concerné repoussé de 3 jours de travail, successeur juste assez avec la mention de l’équipe, terminé non déplacé', () => {
    const data = { def: phasesMethod, items: ITEMS, dependencies: DEPS, team: TEAM, dueDays: () => ({ ok: false }) as never };
    const p = S.buildPreview(data, rows.find((r) => r.ref === 'C1')!, AFFECTS);
    // A1 13-17 + 3 → 16-22 ; A2 (après A1) 20-21 → 23-24 (jours de l'équipe : ceux de Paule non lus).
    expect(p.writes.map((w) => [w.ref, w.days, w.fields, w.before, w.direct])).toEqual([
      ['A1', 3, { debut: '2031-10-16', echeance: '2031-10-22' }, { debut: '2031-10-13', echeance: '2031-10-17' }, true],
      ['A2', 3, { debut: '2031-10-23', echeance: '2031-10-24' }, { debut: '2031-10-20', echeance: '2031-10-21' }, false],
    ]);
    const html = renderToStaticMarkup(createElement(S.ReportPreview, { preview: p, busy: false, onConfirm: () => undefined, onClose: () => undefined }));
    expect(html).toMatch(/data-report-step="A1"[^]*?concerné par la demande[^]*?3 jours de travail[^]*?du 16\/10\/2031 au 22\/10\/2031/);
    expect(html).toMatch(/data-report-step="A2"[^]*?successeur[^]*?du 23\/10\/2031 au 24\/10\/2031/);
    expect(html).toContain('1 élément non déplacé : A3 est terminé.');
    expect(html).toContain('Jours comptés :');
    expect(html).toContain('jours de Paule non lus');
    expect(html).toContain('Confirmer le report');
  });

  it('aperçu refusé : jours de l’équipe non lus → phrase, aucun bouton de confirmation', () => {
    const data = { def: phasesMethod, items: ITEMS, dependencies: DEPS, team: null, dueDays: null };
    const p = S.buildPreview(data, rows.find((r) => r.ref === 'C1')!, AFFECTS);
    expect(p.plan).toEqual({ status: 'no_calendar' });
    const html = renderToStaticMarkup(createElement(S.ReportPreview, { preview: p, busy: false, onConfirm: () => undefined, onClose: () => undefined }));
    expect(html).toContain(S.REPORT_REFUSAL.no_calendar);
    expect(html).not.toContain('Confirmer le report');
  });

  it('message de fin : « N éléments repoussés »', () => {
    expect(S.reportDone(2)).toBe('2 éléments repoussés.');
    expect(S.reportDone(1)).toBe('1 élément repoussé.');
  });

  it('« Annuler » retire les traces et le dit ; une trace refusée est dite', async () => {
    const calls: string[] = [];
    let refused = false;
    const fake = (async (method: string) => {
      calls.push(method);
      if (refused) throw new Error('lien introuvable');
      return {};
    }) as never;
    const undo = { shift: { kind: 'shift' as const, steps: [] }, linkIds: ['t1', 't2'] };
    const removed = await R.undoReport(fake, undo);
    expect(calls).toEqual(['links.delete', 'links.delete']);
    expect(removed.linksKept).toEqual([]);
    expect(S.undoLinksSentence(removed)).toBe('Traces du report retirées.');
    refused = true;
    expect(S.undoLinksSentence(await R.undoReport(fake, undo))).toBe('2 traces du report non retirées (lien introuvable).');
  });

  it('relance 1 : élément introuvable au moment des écritures → jamais l’identifiant brut', () => {
    const r = R.reportWrites(phasesMethod, [{ id: 'zz-identifiant-interne', days: 2, start: '2031-10-15', end: '2031-10-17', direct: true, mention: null }] as never, () => undefined, new Map(), TEAM.calendar);
    expect(r.writes).toEqual([]);
    expect(r.kept).toHaveLength(1);
    expect(JSON.stringify(r.kept)).not.toContain('zz-identifiant-interne');
  });

  it('relance 1 : jours des personnes relus sur toute écriture du projet et au changement d’espace (comme le Gantt)', () => {
    dueRefresh = null;
    render();
    expect(dueRefresh).not.toBeNull();
    expect(dueRefresh!([{ action: 'items.update', entityKind: 'item', projectId: 'p1' }])).toBe(true);
    expect(dueRefresh!([{ action: 'workspace.open', entityKind: 'workspace', projectId: null }])).toBe(true);
    expect(dueRefresh!([{ action: 'items.update', entityKind: 'item', projectId: 'p2' }])).toBe(false);
  });
});
