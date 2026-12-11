/**
 * Mandat D-288, tranche CH-RD (D-293 Q27) — noyau pur des réserves suivies : découpage, éligibilité de la méthode, brouillons
 * (provenance, aucun état choisi), règle unique `followedFrom` (clé stable, réserve supprimée exclue), `latestDecision`.
 */
import { describe, expect, it } from 'vitest';
import type { Item, MilestoneDecision } from '../../src/core/contracts/entities';
import {
  actionFollowDraft,
  decisionOrigin,
  decisionPlace,
  followLines,
  followTypes,
  followedFrom,
  hasUnfollowed,
  latestDecision,
  MAX_RESERVE_LINES,
  NO_ACTION_TYPE,
  NO_DESCRIPTION_FIELD,
  NO_RESERVE_TYPE,
  originKey,
  reserveFollowDraft,
  reserveLines,
  sourcePhrase,
} from '../../src/core/quality/reserve-follow';
import { item } from '../fixtures/bao14/items';
import { methodeRecette } from '../fixtures/bao14/methode';
import { methodeSuivi } from '../fixtures/mandat-ch-rd/methode';

const decision = (over: Partial<MilestoneDecision> = {}): MilestoneDecision => ({
  id: 'd1',
  projectId: 'p1',
  phaseKey: 'exigences',
  pointKey: 'go_mep',
  kind: 'approved_with_reserves',
  comment: null,
  reserves: '- Former les agents\n- Corriger le libellé',
  checks: [],
  decidedBy: 'Claire Martin',
  decidedAt: '2026-12-08T12:32:05.000Z',
  ...over,
});

describe('reserveLines', () => {
  it('puces, numéros, lignes vides, « ; » final, doublons sans casse ni espaces', () => {
    const t =
      '- Former les agents ;\n\n• Corriger  le libellé\n1. Mettre à jour la doc\n2) Prévoir un retour\n(3) Revoir le plan\na) Vérifier les droits\n* former les AGENTS\n— Tiret long\n· Point médian\n– Tiret moyen';
    expect(reserveLines(t)).toEqual({
      lines: [
        'Former les agents',
        'Corriger  le libellé',
        'Mettre à jour la doc',
        'Prévoir un retour',
        'Revoir le plan',
        'Vérifier les droits',
        'Tiret long',
        'Point médian',
        'Tiret moyen',
      ],
      dropped: 0,
    });
  });

  it('une seule ligne avec « ; » est découpée ; jamais sur la virgule ni le point', () => {
    expect(reserveLines('Former les agents ; corriger le libellé, puis relire. ; ').lines).toEqual(['Former les agents', 'corriger le libellé, puis relire.']);
    expect(reserveLines('Former les agents, corriger le libellé. Relire.').lines).toEqual(['Former les agents, corriger le libellé. Relire.']);
    expect(reserveLines('A ; B\nC').lines).toEqual(['A ; B', 'C']);
  });

  it('tiret ou astérisque collés au texte : pas une puce', () => {
    expect(reserveLines('-5 % de remise\n–5 % de délai\n*important* à revoir\n• Puce suivie d’une espace\n•collée').lines).toEqual([
      '-5 % de remise',
      '–5 % de délai',
      '*important* à revoir',
      'Puce suivie d’une espace',
      '•collée',
    ]);
  });

  it('un nombre de tête sans espace n’est pas une puce ; fins de ligne Windows', () => {
    expect(reserveLines('1.5 jour de retard\r\n2) suite').lines).toEqual(['1.5 jour de retard', 'suite']);
  });

  it('20 lignes au plus ; les suivantes sont comptées', () => {
    const t = Array.from({ length: 23 }, (_, i) => `Réserve ${i + 1}`).join('\n');
    const r = reserveLines(t);
    expect(r.lines).toHaveLength(MAX_RESERVE_LINES);
    expect(r.dropped).toBe(3);
  });

  it('ligne de plus de 500 signes : titre borné, texte entier dans la description', () => {
    const long = 'x'.repeat(620);
    const def = methodeSuivi();
    const t = followTypes(def);
    if (!t.ok) throw new Error(t.reason);
    const d = reserveFollowDraft(t.reserveType, long, 'Origine.');
    expect(d.title).toHaveLength(500);
    expect(d.fields.description).toBe(`Origine.\n${sourcePhrase(long)}\n${long}`);
  });
});

describe('followTypes', () => {
  it('méthode éligible : type réserve, type d’action du tableau', () => {
    const t = followTypes(methodeSuivi());
    expect(t.ok).toBe(true);
    if (t.ok) {
      expect(t.reserveType.key).toBe('reserve');
      expect(t.actionTypes.map((x) => x.key)).toEqual(['action']);
    }
  });
  it('sans type réserve', () => {
    expect(followTypes(methodeRecette('k', null))).toEqual({ ok: false, reason: NO_RESERVE_TYPE });
  });
  it('type réserve sans champ de description', () => {
    expect(followTypes(methodeSuivi('k', { description: false }))).toEqual({ ok: false, reason: NO_DESCRIPTION_FIELD });
  });
  it('champ de description calculé : non utilisable', () => {
    const def = methodeSuivi();
    def.objectTypes.find((x) => x.key === 'reserve')!.fields.find((f) => f.key === 'description')!.formula = { op: 'concat', args: [] } as never;
    expect(followTypes(def)).toEqual({ ok: false, reason: NO_DESCRIPTION_FIELD });
  });
  it('aucun type d’action au tableau', () => {
    const def = methodeSuivi();
    def.views = def.views.filter((v) => v.kind !== 'kanban' || !v.typeKeys.includes('action'));
    expect(followTypes(def)).toEqual({ ok: false, reason: NO_ACTION_TYPE });
  });
  it('le type réserve n’est jamais le type d’action', () => {
    const def = methodeSuivi();
    const r = def.objectTypes.find((x) => x.key === 'reserve')!;
    r.traits = ['action'];
    def.views.push({ key: 'k2', label: 'Réserves', kind: 'kanban', typeKeys: ['reserve'] });
    const t = followTypes(def);
    expect(t.ok && t.actionTypes.map((x) => x.key)).toEqual(['action']);
  });
});

describe('brouillons et provenance', () => {
  const def = methodeSuivi();
  const t = followTypes(def);
  if (!t.ok) throw new Error(t.reason);
  const d = decision();
  const local = new Date(d.decidedAt);
  const two = (n: number) => String(n).padStart(2, '0');
  const hh = `${two(local.getHours())}:${two(local.getMinutes())}:05`;

  it('phrase de provenance : nature, date et heure à la seconde, auteur, puis le jalon', () => {
    const place = decisionPlace(def, d);
    expect(place).toBe('point « Go MEP » de l’étape « Exigences »');
    expect(decisionOrigin(d, place)).toBe(
      `Réserve de la décision « Validé avec réserves » du ${two(local.getDate())}/12/2026 à ${hh} (Claire Martin), point « Go MEP » de l’étape « Exigences ».`,
    );
    expect(decisionPlace(def, { phaseKey: 'exigences', pointKey: null })).toBe('jalon « Exigences »');
    expect(decisionPlace(def, { phaseKey: null })).toBe('clôture du projet');
  });

  it('réserve : titre = ligne, provenance en description, aucun état choisi', () => {
    const origin = decisionOrigin(d, 'x');
    const r = reserveFollowDraft(t.reserveType, 'Former les agents', origin);
    expect(r).toEqual({ typeKey: 'reserve', title: 'Former les agents', fields: { description: `${origin}\n${sourcePhrase('Former les agents')}` } });
    expect(Object.keys(r)).not.toContain('state');
  });

  it('action : « Lever la réserve : … », objet puis provenance ; ni personne, ni échéance, ni état', () => {
    const origin = decisionOrigin(d, 'x');
    const a = actionFollowDraft(t.actionTypes[0]!, 'RS-1', 'Former les agents', origin);
    expect(a).toEqual({
      typeKey: 'action',
      title: 'Lever la réserve : Former les agents',
      fields: { description: `Action pour lever la réserve RS-1 « Former les agents ».\n${origin}` },
    });
  });
});

describe('followedFrom, followLines, hasUnfollowed', () => {
  const def = methodeSuivi();
  const d = decision();
  const origin = decisionOrigin(d, 'point « Go MEP » de l’étape « Exigences »');
  const mk = (id: string, ref: string, title: string, description: string, extra: Partial<Item> = {}) =>
    item(id, 'reserve', 'ouverte', { description }, { ref, title, ...extra });

  it('clé stable : le libellé du jalon peut changer ; réserve supprimée, autre décision, autre type exclues', () => {
    const items = [
      mk('r2', 'RS-2', 'Corriger le libellé', decisionOrigin(d, 'point « Mise en production » de l’étape « Recette v2 »')),
      mk('r1', 'RS-1', 'Former les agents', origin),
      mk('r3', 'RS-3', 'Supprimée', origin, { deletedAt: '2026-12-09T00:00:00.000Z' }),
      mk('r4', 'RS-4', 'Autre', decisionOrigin(decision({ decidedAt: '2026-12-08T12:32:06.000Z' }), 'x')),
      item('a1', 'action', 'a_faire', { description: origin }, { ref: 'A-1', title: 'Lever la réserve : Former les agents' }),
      item('r5', 'reserve', 'levee', { description: origin }, { ref: 'RS-10', title: 'Levée' }),
    ];
    const f = followedFrom(def, d, items);
    expect(f.map((x) => [x.item.ref, x.status])).toEqual([
      ['RS-1', 'open'],
      ['RS-2', 'open'],
      ['RS-10', 'lifted'],
    ]);
  });

  it('ligne déjà suivie : marquée ; une ligne non suivie reste offerte', () => {
    const f = followedFrom(def, d, [mk('r1', 'RS-1', 'Former les agents', origin)]);
    const { lines } = followLines(d.reserves!, f);
    expect(lines.map((l) => [l.text, l.followed?.ref ?? null])).toEqual([
      ['Former les agents', 'RS-1'],
      ['Corriger le libellé', null],
    ]);
    expect(hasUnfollowed(d, f)).toBe(true);
    const all = followedFrom(def, d, [mk('r1', 'RS-1', 'Former les agents', origin), mk('r2', 'RS-2', 'Corriger le libellé', origin)]);
    expect(hasUnfollowed(d, all)).toBe(false);
    expect(hasUnfollowed(decision({ kind: 'approved' }), [])).toBe(false);
  });

  it('ligne modifiée dans la fenêtre : le texte d’origine est écrit dans la description et la ligne reste reconnue', () => {
    const t = followTypes(def);
    if (!t.ok) throw new Error(t.reason);
    const draft = reserveFollowDraft(t.reserveType, 'Former les agents du service paie', origin, 'Former les agents');
    expect(draft.fields.description).toBe(`${origin}\n${sourcePhrase('Former les agents')}`);
    const f = followedFrom(def, d, [mk('r1', 'RS-1', draft.title, String(draft.fields.description))]);
    expect(followLines(d.reserves!, f).lines.map((l) => l.followed?.ref ?? null)).toEqual(['RS-1', null]);
  });

  it('réserve renommée après coup : la ligne d’origine reste reconnue (phrase d’origine toujours écrite)', () => {
    const t = followTypes(def);
    if (!t.ok) throw new Error(t.reason);
    const draft = reserveFollowDraft(t.reserveType, 'Former les agents', origin);
    const f = followedFrom(def, d, [mk('r1', 'RS-1', 'Formation des agents (renommée)', String(draft.fields.description))]);
    expect(followLines(d.reserves!, f).lines.map((l) => l.followed?.ref ?? null)).toEqual(['RS-1', null]);
    // Réserve créée avant cette règle (sans phrase d'origine) : reconnue par son titre.
    const legacy = followedFrom(def, d, [mk('r2', 'RS-2', 'Corriger le libellé', origin)]);
    expect(followLines(d.reserves!, legacy).lines.map((l) => l.followed?.ref ?? null)).toEqual([null, 'RS-2']);
  });

  it('limite de 20 sur les lignes non suivies : les 20 premières suivies, les suivantes sont offertes', () => {
    const text = Array.from({ length: 25 }, (_, i) => `Réserve ${i + 1}`).join('\n');
    const first = followLines(text, []);
    expect(first.lines).toHaveLength(MAX_RESERVE_LINES);
    expect(first.dropped).toBe(5);
    const followed = first.lines.map((l, i) => ({ item: mk(`f${i}`, `RS-${i + 1}`, l.text, origin), status: 'open' as const, description: origin }));
    const next = followLines(text, followed);
    expect(next.lines.filter((l) => !l.followed).map((l) => l.text)).toEqual(['Réserve 21', 'Réserve 22', 'Réserve 23', 'Réserve 24', 'Réserve 25']);
    expect(next.dropped).toBe(0);
    expect(hasUnfollowed(decision({ reserves: text }), followed)).toBe(true);
  });

  it('champ de description d’une ligne (`text`, 500 signes) : texte borné plutôt qu’un refus', () => {
    const short = methodeSuivi();
    for (const k of ['reserve', 'action']) short.objectTypes.find((x) => x.key === k)!.fields.find((f) => f.key === 'description')!.type = 'text';
    const t = followTypes(short);
    if (!t.ok) throw new Error(t.reason);
    const long = 'y'.repeat(700);
    const r = reserveFollowDraft(t.reserveType, long, origin);
    const a = actionFollowDraft(t.actionTypes[0]!, 'RS-1', long, origin);
    for (const v of [r.fields.description!, a.fields.description!]) {
      expect(v.length).toBeLessThanOrEqual(500);
      expect(v).toContain(origin);
      expect(v).toContain('…');
    }
    expect(a.fields.description).toMatch(/^Action pour lever la réserve RS-1 « y+… »\. Réserve de la décision/);
  });

  it('clé de provenance figée : indépendante du libellé d’écran', () => {
    expect(originKey(d)).toMatch(/^décision « Validé avec réserves » du /);
  });

  it('méthode sans type réserve : rien', () => {
    expect(followedFrom(methodeRecette('k', null), d, [mk('r1', 'RS-1', 'x', origin)])).toEqual([]);
  });
});

describe('latestDecision', () => {
  it('la plus récente pour l’étape, le point et la nature ; à égalité, l’ordre du noyau (plus récente d’abord)', () => {
    const list = [
      decision({ id: 'x', pointKey: null, decidedAt: '2026-12-08T13:00:00.000Z' }),
      decision({ id: 'b', decidedAt: '2026-12-08T12:40:00.000Z' }),
      decision({ id: 'a', decidedAt: '2026-12-08T12:40:00.000Z' }),
      decision({ id: 'c', decidedAt: '2026-12-08T12:30:00.000Z' }),
      decision({ id: 'r', kind: 'rejected', decidedAt: '2026-12-08T14:00:00.000Z' }),
    ];
    expect(latestDecision(list, { phaseKey: 'exigences', pointKey: 'go_mep', kind: 'approved_with_reserves' })?.id).toBe('b');
    expect(latestDecision(list, { phaseKey: 'exigences', kind: 'approved_with_reserves' })?.id).toBe('x');
    expect(latestDecision(list, { phaseKey: 'autre' })).toBeNull();
  });
});

it('clé de provenance = partie immuable de la phrase', () => {
  const d = decision();
  expect(decisionOrigin(d, 'n’importe quel jalon')).toContain(originKey(d));
});
