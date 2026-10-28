/**
 * C1-COMPTE-RENDU-CHOIX — étape 0 : l'instantané de source d'un brouillon sans texte parlé ni proposition d'assistant
 * doit rester IDENTIQUE à celui de la tête de départ (copie littérale écrite avant tout changement) : sinon tous les
 * brouillons existants seraient déclarés périmés (constat 8 de la fiche).
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fingerprintMinutesSource, minutesSourceSnapshot } from '../../src/core/meetings/fingerprint';
import type { MinutesInput } from '../../src/core/meetings/minutes';
import { buildMinutes } from '../../src/core/meetings/minutes';
import {
  classifySpoken,
  effectiveMinutesMode,
  NO_TRANSCRIPT_FALLBACK,
  SPOKEN_MAX_CHARS,
  SPOKEN_PARAGRAPH_GAP_MS,
  spokenTooLong,
  type SpokenSegment,
  type SpokenSource,
} from '../../src/core/meetings/spoken';

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const part = (name: string, attendance: 'present' | 'absent' = 'present') => ({ id: name, meetingId: 'm', name, role: null, attendance, position: 0, member: false, accountId: null });
const point = (position: number, title: string, notes = '') => ({ id: title, meetingId: 'm', position, title, itemId: null, notes, uncertain: false, updatedAt: '', updatedBy: '' });
const input = (): MinutesInput =>
  ({
    method: {},
    meetingType: { key: 'revue', label: 'Revue', sections: [] },
    meeting: {},
    agenda: [point(1, 'A', 'n1'), point(2, 'B')],
    participants: [part('Zed'), part('Ana')],
    generalNotes: 'notes',
    proposals: [],
    resultItems: new Map(),
    sectionItems: new Map(),
  }) as unknown as MinutesInput;

/** Objet relevé sur la tête de départ (49b7dee) avant tout changement. */
const EXPECTED_AT_START = {
  meetingType: 'revue',
  participants: [
    { name: 'Ana', role: null, attendance: 'present' },
    { name: 'Zed', role: null, attendance: 'present' },
  ],
  agenda: [
    { title: 'A', itemId: null, notes: 'n1', uncertain: false },
    { title: 'B', itemId: null, notes: '', uncertain: false },
  ],
  generalNotes: 'notes',
  proposals: [],
  resultItems: [],
  sectionItems: [],
};

describe('C1 étape 0 (d) : instantané de source inchangé sans texte parlé', () => {
  it('est identique à celui de la tête de départ', () => {
    expect(minutesSourceSnapshot(input())).toEqual(EXPECTED_AT_START);
    // Empreinte relevée sur la tête de départ (49b7dee) : un brouillon déjà généré ne doit pas devenir « périmé ».
    expect(fingerprintMinutesSource(input(), hash)).toBe('6b91a965eb9bda87646c2a615fe52bade1eccbaad9d400af3711cc538ac5653c');
  });
});

/* ------------------------------------------------------------------ étape 1 : noyau pur */
const seg = (startMs: number, text: string, durMs = 3000): SpokenSegment => ({ startMs, endMs: startMs + durMs, text });
const A = [{ id: 'pa' }, { id: 'pb' }, { id: 'pc' }];

describe('classifySpoken', () => {
  it('sans repère : tout est non classé', () => {
    const r = classifySpoken([seg(0, 'Un.'), seg(3000, 'Deux.')], A, []);
    expect(r.byPoint.size).toBe(0);
    expect(r.unclassified).toBe('Un. Deux.');
  });
  it('un repère : le texte avant est non classé, le texte après appartient au point', () => {
    const r = classifySpoken([seg(0, 'Avant.'), seg(10_000, 'Pendant.')], A, [{ agendaId: 'pb', startMs: 9000 }]);
    expect(r.unclassified).toBe('Avant.');
    expect(r.byPoint.get('pb')).toBe('Pendant.');
  });
  it('repères dans le désordre : triés par instant', () => {
    const r = classifySpoken([seg(0, 'a'), seg(20_000, 'b'), seg(40_000, 'c')], A, [
      { agendaId: 'pc', startMs: 30_000 },
      { agendaId: 'pa', startMs: 0 },
      { agendaId: 'pb', startMs: 10_000 },
    ]);
    expect([r.byPoint.get('pa'), r.byPoint.get('pb'), r.byPoint.get('pc')]).toEqual(['a', 'b', 'c']);
    expect(r.unclassified).toBe('');
  });
  it('deux repères au même instant : le dernier dans l’ordre du jour reçoit le texte', () => {
    const r = classifySpoken([seg(5000, 'x')], A, [
      { agendaId: 'pb', startMs: 1000 },
      { agendaId: 'pa', startMs: 1000 },
    ]);
    expect(r.byPoint.get('pb')).toBe('x');
    expect(r.byPoint.has('pa')).toBe(false);
  });
  it('passages vides ignorés, passages hors ordre triés, un seul passage accepté', () => {
    const r = classifySpoken([seg(6000, 'fin'), seg(0, '   '), seg(3000, 'milieu')], A, []);
    expect(r.unclassified).toBe('milieu fin');
    expect(classifySpoken([seg(0, 'seul')], A, [{ agendaId: 'pa', startMs: 0 }]).byPoint.get('pa')).toBe('seul');
  });
  it(`saut de paragraphe quand l’écart atteint ${SPOKEN_PARAGRAPH_GAP_MS} ms`, () => {
    const r = classifySpoken([seg(0, 'a', 1000), seg(1000 + SPOKEN_PARAGRAPH_GAP_MS - 1, 'b', 1000), seg(4000 + SPOKEN_PARAGRAPH_GAP_MS, 'c', 1000)], A, []);
    expect(r.unclassified).toBe('a b\n\nc');
  });
  it('un repère sur un point inconnu est ignoré', () => {
    expect(classifySpoken([seg(0, 'x')], A, [{ agendaId: 'zz', startMs: 0 }]).unclassified).toBe('x');
  });
});

describe('paragraphes bornés', () => {
  it('un texte sans pause est coupé en paragraphes de 2 000 caractères au plus (l’impression refuse une cellule de plus de 32 767)', () => {
    const phrase = 'Une phrase assez longue du comité. ';
    const r = classifySpoken([seg(0, phrase.repeat(3000), 3000)], A, []);
    const paragraphs = r.unclassified.split('\n\n');
    expect(paragraphs.length).toBeGreaterThan(40);
    expect(Math.max(...paragraphs.map((p) => p.length))).toBeLessThanOrEqual(2000);
    expect(paragraphs.every((p) => p.endsWith('comité.'))).toBe(true);
    const noSpace = classifySpoken([seg(0, 'x'.repeat(4500), 3000)], A, []).unclassified.split('\n\n');
    expect(noSpace.map((p) => p.length)).toEqual([2000, 2000, 500]);
  });
});

describe('effectiveMinutesMode', () => {
  const base = { team: false, chosen: null, defaultMode: null, hasTranscript: true } as const;
  it('équipe → notes avec la raison ; sans transcription → notes avec la raison ; choix > défaut > notes', () => {
    expect(effectiveMinutesMode({ ...base, team: true, chosen: 'transcription' })).toMatchObject({ mode: 'notes', fallback: expect.stringMatching(/Espace d’équipe/) });
    expect(effectiveMinutesMode({ ...base, team: true })).toEqual({ mode: 'notes', fallback: null });
    expect(effectiveMinutesMode({ ...base, chosen: 'transcription', hasTranscript: false })).toEqual({ mode: 'notes', fallback: NO_TRANSCRIPT_FALLBACK });
    expect(effectiveMinutesMode({ ...base, chosen: 'transcription' })).toEqual({ mode: 'transcription', fallback: null });
    expect(effectiveMinutesMode({ ...base, defaultMode: 'transcription' }).mode).toBe('transcription');
    expect(effectiveMinutesMode({ ...base, chosen: 'notes', defaultMode: 'transcription' }).mode).toBe('notes');
    expect(effectiveMinutesMode(base).mode).toBe('notes');
    expect(effectiveMinutesMode({ ...base, chosen: 'ia', hasTranscript: false }).mode).toBe('ia');
  });
});

describe('borne du texte parlé', () => {
  it('refuse au-delà de la borne avec une phrase claire, jamais de coupe', () => {
    expect(spokenTooLong(SPOKEN_MAX_CHARS)).toBeNull();
    expect(spokenTooLong(SPOKEN_MAX_CHARS + 1)).toMatch(/Rien n’a été coupé/);
  });
});

const sections = (kinds: string[]) => kinds.map((k) => ({ key: k, kind: k, title: k.toUpperCase() }));
const full = (over: Partial<MinutesInput> = {}, kinds = ['facts', 'validated', 'pending', 'uncertain']): MinutesInput =>
  ({
    method: { objectTypes: [] },
    meetingType: { key: 'revue', label: 'Revue', sections: sections(kinds) },
    meeting: {},
    agenda: [point(1, 'Budget', 'tenu'), { ...point(2, 'Risque'), uncertain: true }, point(3, 'Divers')],
    participants: [],
    generalNotes: '',
    proposals: [],
    resultItems: new Map(),
    sectionItems: new Map(),
    ...over,
  }) as unknown as MinutesInput;
const spokenSrc = (over: Partial<SpokenSource> = {}): SpokenSource => ({
  recordingId: 'r1',
  transcriptId: 't1',
  version: 1,
  textSha256: 'a'.repeat(64),
  segments: [seg(0, 'Intro.'), seg(10_000, 'Le budget est tenu.'), seg(20_000, 'Un risque existe.')],
  marks: [
    { agendaId: 'Budget', startMs: 9000 },
    { agendaId: 'Risque', startMs: 19_000 },
  ],
  ...over,
});
const body = (s: { key: string; body: string }[], key: string) => s.find((x) => x.key === key)!.body;

describe('buildMinutes avec texte parlé', () => {
  it('le texte parlé s’ajoute sous les notes tapées, celui d’un point incertain va en « incertains », le non classé en fin de « faits »', () => {
    const s = buildMinutes(full({ mode: 'transcription', spoken: spokenSrc() }));
    expect(body(s, 'facts')).toContain('1. Budget\n   tenu\n   Texte parlé :\n      Le budget est tenu.');
    expect(body(s, 'facts')).toContain('Texte parlé non classé\n   Intro.');
    expect(body(s, 'facts')).not.toContain('Un risque existe.');
    expect(body(s, 'uncertain')).toContain('- Risque\n   Texte parlé :\n      Un risque existe.');
  });
  it('type de réunion sans section « faits » : section réservée _texte_parle à la fin', () => {
    const s = buildMinutes(full({ mode: 'transcription', spoken: spokenSrc() }, ['validated', 'pending']));
    expect(s.map((x) => x.key)).toEqual(['validated', 'pending', '_texte_parle']);
    expect(body(s, '_texte_parle')).toContain('1. Budget');
    expect(body(s, '_texte_parle')).toContain('Texte parlé non classé');
  });
  it('mode « notes » : aucune section ajoutée, texte parlé ignoré même s’il est fourni', () => {
    const s = buildMinutes(full({ mode: 'notes', spoken: spokenSrc() }));
    expect(s.map((x) => x.key)).toEqual(['facts', 'validated', 'pending', 'uncertain']);
    expect(body(s, 'facts')).not.toContain('Texte parlé');
  });
  it('mode « ia » : section _resume_ia vide placée après « faits », sans texte parlé', () => {
    const s = buildMinutes(full({ mode: 'ia', spoken: spokenSrc() }));
    expect(s.map((x) => x.key)).toEqual(['facts', '_resume_ia', 'validated', 'pending', 'uncertain']);
    expect(body(s, '_resume_ia')).toBe('');
    expect(body(s, 'facts')).not.toContain('Texte parlé');
  });
  it('refuse un texte trop long, sans coupe', () => {
    const big = spokenSrc({ segments: [seg(0, 'x'.repeat(SPOKEN_MAX_CHARS + 1))], marks: [] });
    expect(() => buildMinutes(full({ mode: 'transcription', spoken: big }))).toThrow(/Rien n’a été coupé/);
  });
});

describe('propositions d’assistant', () => {
  const prop = (id: string, status: string, extra: object = {}) => ({
    id,
    status,
    sourceKind: 'ai',
    sourceId: 'm',
    targetTypeKey: 'action',
    payload: { title: `Action ${id}`, fields: {} },
    sourceExcerpt: 'CITATION-TECHNIQUE sha256:abcdef',
    decidedBy: null,
    decisionNote: null,
    resultItemId: null,
    ...extra,
  });
  it('en attente, validée, écartée : mention « proposée par un assistant », jamais la citation technique', () => {
    const s = buildMinutes(full({ proposals: [prop('1', 'pending'), prop('2', 'accepted', { decidedBy: 'Alice' }), prop('3', 'rejected', { decisionNote: 'hors sujet' })] as never }, ['validated', 'pending', 'rejected']));
    expect(body(s, 'pending')).toBe('- [action] Action 1 — proposée par un assistant, à vérifier');
    expect(body(s, 'validated')).toContain('Action 2 — validation : Alice — proposée par un assistant');
    expect(body(s, 'rejected')).toContain('motif : hors sujet — proposée par un assistant');
    expect(JSON.stringify(s)).not.toContain('CITATION-TECHNIQUE');
  });
  it('une proposition de la réunion garde son extrait', () => {
    const s = buildMinutes(full({ proposals: [prop('1', 'pending', { sourceKind: 'meeting' })] as never }, ['pending']));
    expect(body(s, 'pending')).toContain('Extrait : « CITATION-TECHNIQUE');
  });
});

describe('instantané de source avec texte parlé', () => {
  const f = (i: MinutesInput) => fingerprintMinutesSource(i, hash);
  const t = () => full({ mode: 'transcription', spoken: spokenSrc() });
  it('inchangé sans texte parlé ni mode (même avec le mode « notes »)', () => {
    expect(f(full({ mode: 'notes' }))).toBe(f(full()));
    expect(f(full({ mode: 'transcription' }))).toBe(f(full({ mode: 'transcription', spoken: undefined })));
  });
  it.each([
    ['le texte (empreinte)', (i: MinutesInput) => ({ ...i, spoken: spokenSrc({ textSha256: 'b'.repeat(64) }) })],
    ['la version', (i: MinutesInput) => ({ ...i, spoken: spokenSrc({ version: 2 }) })],
    ['un repère', (i: MinutesInput) => ({ ...i, spoken: spokenSrc({ marks: [{ agendaId: 'Budget', startMs: 1 }] }) })],
    ['le mode', (i: MinutesInput) => ({ ...i, mode: 'ia' as const, spoken: undefined })],
    ['une proposition d’assistant', (i: MinutesInput) => ({ ...i, proposals: [{ id: 'p', status: 'pending', sourceKind: 'ai', payload: { title: 'x', fields: {} } }] as never })],
  ])('change avec %s', (_l, g) => {
    expect(f(g(t()))).not.toBe(f(t()));
  });
  it('le texte lui-même n’entre pas dans l’instantané', () => {
    expect(JSON.stringify(minutesSourceSnapshot(t()))).not.toContain('Le budget est tenu');
  });
});
