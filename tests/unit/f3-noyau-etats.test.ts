import { describe, expect, it } from 'vitest';
import { canExtend, canGive, canHandBack, canReclaim, canonicalRows, judgeUntil, relayDue } from '../../src/core/domain/project-relay';
import type { RelayLine } from '../../src/core/contracts/project-relay';
import { dueText, bannerText, formatRelayDay } from '../../src/core/domain/relay-text';

const line = (role: RelayLine['role'], kind: RelayLine['kind'], state: RelayLine['state'] = 'open'): RelayLine => ({ role, kind, state });

describe('F3 noyau : machine d’états', () => {
  it('donner : libre sans relais ouvert, relay_busy si on a déjà donné, holding pour un prêt tenu, handed_on pour un détenteur définitif', () => {
    expect(canGive(null)).toEqual({ ok: true, closesHolding: false });
    expect(canGive(line('gave', 'lend'))).toEqual({ ok: false, reason: 'relay_busy' });
    expect(canGive(line('gave', 'transfer'))).toEqual({ ok: false, reason: 'relay_busy' });
    expect(canGive(line('holds', 'lend'))).toEqual({ ok: false, reason: 'holding' });
    expect(canGive(line('holds', 'transfer'))).toEqual({ ok: true, closesHolding: true });
    expect(canGive(line('holds', 'takeover'))).toEqual({ ok: true, closesHolding: true });
  });
  it('rendre : seulement un prêt tenu', () => {
    expect(canHandBack(line('holds', 'lend')).ok).toBe(true);
    for (const l of [null, line('holds', 'transfer'), line('holds', 'takeover'), line('gave', 'lend'), line('holds', 'lend', 'closed')]) expect(canHandBack(l)).toEqual({ ok: false, reason: 'not_lent' });
  });
  it('reprendre la main : seulement un don ouvert', () => {
    expect(canReclaim(line('gave', 'lend')).ok).toBe(true);
    expect(canReclaim(line('gave', 'transfer')).ok).toBe(true);
    for (const l of [null, line('holds', 'lend'), line('gave', 'lend', 'closed')]) expect(canReclaim(l)).toEqual({ ok: false, reason: 'not_given' });
  });
  it('prolonger : seulement un prêt ouvert qui a une date', () => {
    expect(canExtend(line('gave', 'lend'), true).ok).toBe(true);
    expect(canExtend(line('holds', 'lend'), true).ok).toBe(true);
    expect(canExtend(line('gave', 'transfer'), false)).toEqual({ ok: false, reason: 'not_lent' });
    expect(canExtend(null, true)).toEqual({ ok: false, reason: 'not_given' });
  });
});

describe('F3 noyau : date de fin et échéance', () => {
  const today = '2026-10-30';
  it('juge la date : hier refusé, aujourd’hui accepté, +3 ans accepté, +3 ans et un jour refusé, jour impossible refusé, null = définitif', () => {
    expect(judgeUntil('2026-10-29', today)).toEqual({ ok: false, reason: 'date_invalid' });
    expect(judgeUntil('2026-10-30', today)).toEqual({ ok: true, value: '2026-10-30' });
    expect(judgeUntil('2029-10-30', today).ok).toBe(true);
    expect(judgeUntil('2029-10-31', today)).toEqual({ ok: false, reason: 'date_invalid' });
    expect(judgeUntil('2026-02-30', today)).toEqual({ ok: false, reason: 'date_invalid' });
    expect(judgeUntil(null, today)).toEqual({ ok: true, value: null });
    for (const bad of [12, {}, '', 'demain', '2026-1-1']) expect(judgeUntil(bad, today)).toEqual({ ok: false, reason: 'date_invalid' });
  });
  it('+3 ans depuis un 29 février : la borne est le 28 février', () => {
    expect(judgeUntil('2031-02-28', '2028-02-29').ok).toBe(true);
    expect(judgeUntil('2031-03-01', '2028-02-29').ok).toBe(false);
  });
  it('échéance : aucune date, à venir (≤ 3 jours), aujourd’hui, en retard, loin ; 29 février et passage d’année', () => {
    expect(relayDue(null, today)).toEqual({ state: 'none', days: 0 });
    expect(relayDue('2026-10-30', today)).toEqual({ state: 'today', days: 0 });
    expect(relayDue('2026-11-02', today)).toEqual({ state: 'upcoming', days: 3 });
    expect(relayDue('2026-11-03', today)).toEqual({ state: 'later', days: 4 });
    expect(relayDue('2026-10-27', today)).toEqual({ state: 'overdue', days: 3 });
    expect(relayDue('2028-03-01', '2028-02-28')).toEqual({ state: 'upcoming', days: 2 });
    expect(relayDue('2027-01-02', '2026-12-31')).toEqual({ state: 'upcoming', days: 2 });
    expect(relayDue('2026-02-30', today).state).toBe('none');
  });
  it('dit l’échéance avec des mots', () => {
    expect(dueText(relayDue('2026-11-14', today), '2026-11-14')).toBe('À rendre le 14/11/2026');
    expect(dueText(relayDue('2026-10-30', today), '2026-10-30')).toBe('À rendre aujourd’hui');
    expect(dueText(relayDue('2026-10-27', today), '2026-10-27')).toBe('En retard de 3 jours');
    expect(dueText(relayDue('2026-10-29', today), '2026-10-29')).toBe('En retard de 1 jour');
    expect(dueText(relayDue(null, today), null)).toBe('');
    expect(formatRelayDay('pas une date')).toBe('pas une date');
  });
});

describe('F3 noyau : phrases du bandeau (aucune ne promet un verrou)', () => {
  const base = { open: true, counterpartName: 'Marie', until: '2026-11-14', openedAt: '2026-10-30T10:00:00.000Z', closedReason: null };
  it('dit ce qui est', () => {
    expect(bannerText({ ...base, role: 'gave', kind: 'lend' })).toBe('Chez Marie jusqu’au 14/11/2026');
    expect(bannerText({ ...base, role: 'gave', kind: 'transfer', until: null })).toBe('Donné à Marie le 30/10/2026');
    expect(bannerText({ ...base, role: 'holds', kind: 'lend', counterpartName: 'Paul' })).toBe('Prêté par Paul jusqu’au 14/11/2026');
    expect(bannerText({ ...base, role: 'holds', kind: 'takeover', counterpartName: 'Paul', until: null })).toBe('Repris sans l’accord de Paul le 30/10/2026');
    expect(bannerText({ ...base, open: false, role: 'gave', kind: 'lend' })).toBe('');
  });
  it('aucune phrase ne dit « verrouillé », « gelé » ni « bloqué »', () => {
    for (const role of ['gave', 'holds'] as const) for (const kind of ['lend', 'transfer', 'takeover'] as const) expect(bannerText({ ...base, role, kind })).not.toMatch(/verrou|gel|bloqu|interdit/i);
  });
});

describe('F3 noyau : lignes canoniques (état commun)', () => {
  const t = { name: 'items', columns: ['id', 'title'], rows: [['b', 'Deux'], ['a', 'Un']] as (string | number | null)[][] };
  it('est déterministe et indépendant de l’ordre des tables et des lignes', () => {
    const u = { name: 'links', columns: ['id'], rows: [['x']] as (string | number | null)[][] };
    expect(canonicalRows([t, u])).toBe(canonicalRows([u, { ...t, rows: [...t.rows].reverse() }]));
  });
  it('est sensible à une cellule, à une colonne et à un nom de table', () => {
    const base = canonicalRows([t]);
    expect(canonicalRows([{ ...t, rows: [['b', 'Deux'], ['a', 'Un.']] }])).not.toBe(base);
    expect(canonicalRows([{ ...t, columns: ['id', 'titre'] }])).not.toBe(base);
    expect(canonicalRows([{ ...t, name: 'items2' }])).not.toBe(base);
    expect(canonicalRows([{ ...t, rows: [['b', null], ['a', 'Un']] }])).not.toBe(canonicalRows([{ ...t, rows: [['b', ''], ['a', 'Un']] }]));
  });
});
