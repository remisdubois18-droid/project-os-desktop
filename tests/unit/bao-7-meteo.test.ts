/**
 * BAO-7, étape 1, résultat 1 (UC-15) : noyau pur des points d'avancement — niveaux de météo dits en mots et en symbole
 * (jamais la couleur seule), validation d'un point, cliché d'un projet sans champ libre ni nom, borné à 5 000 éléments,
 * réduction du cliché aux éléments que le lecteur lit.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { REPORT_SNAPSHOT_MAX, WEATHER_LEVELS } from '../../src/core/contracts/api/reports';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import {
  buildReportSnapshot,
  readableSnapshot,
  validateReportInput,
  WEATHER_CARD_EMPTY,
  WEATHER_CARD_UNREAD,
  WEATHER_DISPLAY,
  weatherCardText,
  weatherText,
} from '../../src/core/reports';

const def = simpleMethod_1_6_0;
let n = 0;
function item(over: Partial<Item>): Item {
  n += 1;
  return {
    id: `id-${n}`,
    projectId: 'p',
    typeKey: 'action',
    ref: `A-${n}`,
    title: `Action ${n}`,
    state: 'a_faire',
    fields: {},
    phase: null,
    origin: { kind: 'manual' } as Item['origin'],
    createdAt: '2026-11-01T00:00:00.000Z',
    createdBy: 'Camille',
    updatedAt: '2026-11-01T00:00:00.000Z',
    updatedBy: 'Camille',
    rev: 1,
    deletedAt: null,
    ...over,
  };
}

describe('BAO-7 — météo', () => {
  it('trois niveaux, chacun avec un mot et un symbole distincts', () => {
    expect(WEATHER_LEVELS).toEqual(['good', 'watch', 'bad']);
    expect(WEATHER_LEVELS.map((l) => WEATHER_DISPLAY[l].label)).toEqual(['Bon', 'À surveiller', 'En difficulté']);
    const symbols = WEATHER_LEVELS.map((l) => WEATHER_DISPLAY[l].symbol);
    expect(new Set(symbols).size).toBe(3);
    for (const s of symbols) expect(s.trim()).not.toBe('');
    expect(weatherText('watch')).toBe(`${WEATHER_DISPLAY.watch.symbol} À surveiller`);
  });
});

describe('BAO-7 — texte de l’encart « Météo du projet » (Demande BAO-16-R2, une seule règle pour l’écran et l’export)', () => {
  const point = { weather: 'watch' as const, reportDate: '2026-11-19', updatedBy: 'Camille', weatherNote: 'Comité jeudi' };
  it('dernier point : météo en symbole et mot, date et auteur du point, commentaire, dans l’ordre de l’encart', () => {
    expect(weatherCardText(point)).toEqual({
      kind: 'point',
      level: 'watch',
      symbol: WEATHER_DISPLAY.watch.symbol,
      label: 'À surveiller',
      weather: `${WEATHER_DISPLAY.watch.symbol} À surveiller`,
      point: 'Point du 19/11/2026 · Camille',
      note: 'Comité jeudi',
      lines: [`${WEATHER_DISPLAY.watch.symbol} À surveiller`, 'Point du 19/11/2026 · Camille', 'Comité jeudi'],
    });
  });
  it('chaque niveau : la ligne de météo est celle de `weatherText` (jamais la couleur seule)', () => {
    for (const level of WEATHER_LEVELS) {
      const t = weatherCardText({ ...point, weather: level });
      expect(t.kind === 'point' && t.weather).toBe(weatherText(level));
      expect(t.kind === 'point' && t.label).toBe(WEATHER_DISPLAY[level].label);
    }
  });
  it('commentaire vide : aucune ligne de commentaire', () => {
    const t = weatherCardText({ ...point, weatherNote: '' });
    expect(t.kind === 'point' && t.note).toBeNull();
    expect(t.lines).toEqual([`${WEATHER_DISPLAY.watch.symbol} À surveiller`, 'Point du 19/11/2026 · Camille']);
  });
  it('aucun point : la phrase de l’encart vide, jamais un niveau inventé', () => {
    expect(WEATHER_CARD_EMPTY).toBe('Aucun point d’avancement.');
    expect(weatherCardText(null)).toEqual({ kind: 'empty', lines: ['Aucun point d’avancement.'] });
  });
  // Relance D-267, constat n1 : un compte qui ne lit pas la météo ne lit jamais « aucun point ».
  it('compte qui ne lit pas la météo : la phrase « non lu », distincte de « aucun point »', () => {
    expect(WEATHER_CARD_UNREAD).toBe('Votre compte ne lit pas la météo de ce projet.');
    expect(weatherCardText('unread')).toEqual({ kind: 'unread', lines: ['Votre compte ne lit pas la météo de ce projet.'] });
    expect(weatherCardText('unread').lines).not.toEqual(weatherCardText(null).lines);
  });
});

describe('BAO-7 — validation d’un point', () => {
  it('accepte un jour réel, une météo connue, un commentaire borné (espaces retirés)', () => {
    expect(validateReportInput({ reportDate: '2026-11-19', weather: 'good', weatherNote: '  RAS  ' })).toEqual({
      ok: true,
      value: { reportDate: '2026-11-19', weather: 'good', weatherNote: 'RAS' },
    });
  });
  it('refuse une date impossible, une météo inconnue, un commentaire trop long — avec un message en français', () => {
    const bad = (x: Parameters<typeof validateReportInput>[0]) => {
      const r = validateReportInput(x);
      expect(r.ok).toBe(false);
      return r.ok ? '' : r.message;
    };
    expect(bad({ reportDate: '2026-02-31', weather: 'good', weatherNote: '' })).toMatch(/date/i);
    expect(bad({ reportDate: '19/11/2026', weather: 'good', weatherNote: '' })).toMatch(/date/i);
    expect(bad({ reportDate: '2026-11-19', weather: 'rouge' as never, weatherNote: '' })).toMatch(/météo/i);
    expect(bad({ reportDate: '2026-11-19', weather: 'bad', weatherNote: 'x'.repeat(2001) })).toMatch(/2000|2 000/);
  });
});

describe('BAO-7 — relance 1 : caractère de marque des intertitres du Word', () => {
  it('le commentaire saisi perd le caractère d’usage privé U+E000 (marque interne des intertitres du fichier Word)', () => {
    const r = validateReportInput({ reportDate: '2026-11-19', weather: 'good', weatherNote: 'Ligne 1\nFaux titre' });
    expect(r).toEqual({ ok: true, value: { reportDate: '2026-11-19', weather: 'good', weatherNote: 'Ligne 1\nFaux titre' } });
  });
  it('une valeur rendue (commentaire, titre d’élément) qui commence par la marque ne devient jamais un intertitre du Word', async () => {
    const { buildCommunicationContext, standardCommunication } = await import('../../src/core/communications');
    const { renderedBlocks } = await import('../../src/core/reports');
    const context = buildCommunicationContext({
      projectName: 'Alpha',
      today: '2026-11-19',
      calendarOf: null,
      cockpit: { progress: [], overdue: [], blocked: [], nextAction: null, pendingDecisions: [], nextMeeting: null },
      report: { weather: 'w', weatherNote: 'Note\nFaux titre', since: ['Nouveau : A-1 — Titre piégé'], sinceEmpty: '', gaps: null },
    });
    const { blocks } = renderedBlocks(standardCommunication('rapport_comite')!, context);
    const headings = blocks.filter((b) => b.type === 'heading').map((b) => (b.type === 'heading' ? b.text : ''));
    expect(headings).not.toContain('Faux titre');
    expect(headings.some((h) => h.includes('Titre piégé'))).toBe(false);
    expect(JSON.stringify(blocks)).not.toContain('');
  });
});

describe('BAO-7 — cliché', () => {
  it('par élément non supprimé : identifiant, référence, titre, type, catégorie d’état, échéance — aucun champ, aucun nom', () => {
    const a = item({ title: 'Livrer', state: 'terminee', fields: { echeance: '2026-12-01', responsable: 'Zed', description: 'Secret' } });
    const d = item({ typeKey: 'decision', ref: 'D-1', title: 'Choisir', state: 'a_instruire', fields: { decideur: 'Zed' } });
    const gone = item({ deletedAt: '2026-11-02T00:00:00.000Z' });
    const r = buildReportSnapshot(def, [a, d, gone]);
    expect(r).toEqual({
      ok: true,
      snapshot: [
        { id: a.id, ref: a.ref, title: 'Livrer', typeKey: 'action', category: 'done', due: '2026-12-01' },
        { id: d.id, ref: 'D-1', title: 'Choisir', typeKey: 'decision', category: 'todo', due: null },
      ],
    });
    const text = JSON.stringify(r);
    expect(text).not.toContain('Zed');
    expect(text).not.toContain('Secret');
    expect(text).not.toContain('Camille');
  });

  it(`borné à ${REPORT_SNAPSHOT_MAX} éléments : refus expliqué au-delà, accepté à la borne`, () => {
    const many = Array.from({ length: REPORT_SNAPSHOT_MAX }, () => item({}));
    expect(buildReportSnapshot(def, many).ok).toBe(true);
    const r = buildReportSnapshot(def, [...many, item({})]);
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.message).toMatch(/5 000/);
    // Un élément supprimé ne compte pas dans la borne.
    expect(buildReportSnapshot(def, [...many, item({ deletedAt: '2026-11-02T00:00:00.000Z' })]).ok).toBe(true);
  });

  it('lecture : seuls les éléments que le lecteur lit maintenant restent', () => {
    const a = item({});
    const b = item({});
    const snap = (buildReportSnapshot(def, [a, b]) as { snapshot: ReturnType<typeof readableSnapshot> }).snapshot;
    expect(readableSnapshot(snap, new Set([b.id])).map((s) => s.id)).toEqual([b.id]);
    expect(readableSnapshot(snap, new Set())).toEqual([]);
  });
});
