/**
 * BAO-7, étape 2, résultats 7 et 8 (UC-15, UC-29 en partie) : variables nouvelles des communications et texte fourni
 * « Rapport d'avancement ou de comité ».
 * - `meteo`, `meteo_commentaire`, `fait_depuis`, `ecarts` ajoutées **en fin** de `COMMUNICATION_VARIABLES` ; calculées par
 *   `buildCommunicationContext` à partir de l'entrée facultative `report` ; absentes : « à compléter ».
 * - Sans `report`, le rendu de chacun des seize textes fournis (quatre formats) est identique à l'octet à celui d'avant
 *   BAO-7 : empreinte relevée sur `claude/bao-7-meteo-rapport` à `0ece8f8` (code des communications inchangé depuis
 *   `4963815`), avant toute modification de `context.ts`.
 * - Texte `rapport_comite` ajouté en fin de liste : neutre, brouillon, toutes ses variables connues, aucune règle Exempleville,
 *   jamais `Expression_Besoin`. Prochaines échéances : `{{prochaine_action}}` et `{{prochaine_reunion}}` existantes.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildCommunicationContext,
  COMMUNICATION_FORMATS,
  COMMUNICATION_VARIABLE_NAMES,
  COMMUNICATION_VARIABLES,
  renderCommunication,
  STANDARD_COMMUNICATIONS,
  TO_COMPLETE,
  usedVariables,
  type CommunicationContext,
} from '../../src/core/communications';

// <fixture>
const entry = (ref: string, title: string, date: string | null, assignee: string | null = null) => ({ id: ref, ref, title, typeLabel: 'Action', stateLabel: 'À faire', date, assignee });
const fixtureInput = () => ({
  projectName: 'Alpha',
  projectCode: 'ALP',
  phase: 'Réalisation',
  today: '2026-11-19',
  calendarOf: null,
  author: 'Camille',
  assignee: 'Zed',
  cockpit: {
    progress: [{ typeKey: 'action', label: 'Actions', total: 4, done: 1, cancelled: 1, active: 1, todo: 1, open: 2, ratio: 0.25 }],
    overdue: [entry('A-1', 'Relancer', '2026-11-10', 'Zed')],
    blocked: [entry('A-2', 'Valider', '2026-11-30')],
    nextAction: entry('A-3', 'Préparer', '2026-11-25'),
    pendingDecisions: [entry('D-1', 'Choisir', null)],
    nextMeeting: entry('R-1', 'Comité', '2026-11-27'),
  },
  risks: [{ ref: 'R-9', title: 'Fournisseur', level: 'Élevé', score: 12 }],
  minutes: { meetingTitle: 'Comité', version: 2, publishedAt: '2026-11-18', sections: [{ title: 'Décisions', body: 'Aucune.' }] },
});
const renderAll = (context: CommunicationContext, templates = STANDARD_COMMUNICATIONS.slice(0, 16)) =>
  templates.map((t) => COMMUNICATION_FORMATS.map((f) => JSON.stringify(renderCommunication(t, context, f))).join('\n')).join('\n');
// </fixture>

/** Empreinte des seize textes (quatre formats) sans `report`, relevée avant toute modification de `context.ts`. */
const SIXTEEN_BEFORE = '1349fff044090f2759a7017ce61b83794cf79e72a7974bd6e064fe58c5fb84ce';

const NEW = ['meteo', 'meteo_commentaire', 'fait_depuis', 'ecarts'];
const REPORT = {
  weather: '⛅ À surveiller (point du 19/11/2026)',
  weatherNote: 'Comité jeudi',
  since: ['Terminé : A-4 — Livrer'],
  sinceEmpty: 'Aucun changement depuis le point du 01/11/2026.',
  gaps: ['A-1 — Relancer : échéance du 01/11/2026 au 10/11/2026 (+9 jours)'],
};

describe('BAO-7 — variables des communications', () => {
  it('quatre variables nouvelles, en fin de liste, connues', () => {
    expect(COMMUNICATION_VARIABLES.slice(-4).map((v) => v.name)).toEqual(NEW);
    expect(COMMUNICATION_VARIABLES.slice(0, -4).some((v) => NEW.includes(v.name))).toBe(false);
    for (const n of NEW) expect(COMMUNICATION_VARIABLE_NAMES.has(n)).toBe(true);
  });

  it('sans point : les quatre absentes, rendues « à compléter »', () => {
    const c = buildCommunicationContext(fixtureInput());
    expect(c.meteo).toEqual({ kind: 'text', value: null });
    expect(c.meteo_commentaire).toEqual({ kind: 'text', value: null });
    expect((c.fait_depuis as { items: unknown }).items).toBeNull();
    expect((c.ecarts as { items: unknown }).items).toBeNull();
    const r = renderCommunication({ title: 't', subject: '{{meteo}}', body: '{{fait_depuis}}\n{{ecarts}}\n{{meteo_commentaire}}' }, c, 'text');
    expect(r.subject).toBe(TO_COMPLETE);
    expect(r.missing.sort()).toEqual([...NEW].sort());
  });

  it('avec un point : valeurs du serveur rendues telles quelles ; listes vides dites par leur phrase', () => {
    const c = buildCommunicationContext({ ...fixtureInput(), report: REPORT });
    const r = renderCommunication({ title: 't', subject: '{{meteo}}', body: '{{meteo_commentaire}}\n\n{{fait_depuis}}\n\n{{ecarts}}' }, c, 'text');
    expect(r.subject).toBe(REPORT.weather);
    expect(r.body).toContain('Comité jeudi');
    expect(r.body).toContain('Terminé : A-4 — Livrer');
    expect(r.body).toContain('A-1 — Relancer');
    expect(r.missing).toEqual([]);
    const empty = buildCommunicationContext({ ...fixtureInput(), report: { ...REPORT, weatherNote: null, since: [], gaps: [] } });
    const e = renderCommunication({ title: 't', subject: '', body: '{{fait_depuis}}\n\n{{ecarts}}\n\n{{meteo_commentaire}}' }, empty, 'text');
    expect(e.body).toContain(REPORT.sinceEmpty);
    expect(e.body).toContain('Aucun écart relevé.');
    expect(e.missing).toEqual(['meteo_commentaire']);
  });

  it('sans point, le rendu des seize textes fournis est identique à l’octet à celui d’avant BAO-7', () => {
    const digest = createHash('sha256').update(renderAll(buildCommunicationContext(fixtureInput()))).digest('hex');
    expect(digest).toBe(SIXTEEN_BEFORE);
    // Et avec `report: null` explicite.
    expect(createHash('sha256').update(renderAll(buildCommunicationContext({ ...fixtureInput(), report: null }))).digest('hex')).toBe(SIXTEEN_BEFORE);
  });
});

describe('BAO-7 — texte fourni « Rapport d’avancement ou de comité »', () => {
  const t = STANDARD_COMMUNICATIONS.find((s) => s.key === 'rapport_comite');
  it('ajouté en fin de liste, après les seize textes d’avant', () => {
    expect(STANDARD_COMMUNICATIONS.at(-1)?.key).toBe('rapport_comite');
    expect(STANDARD_COMMUNICATIONS).toHaveLength(17);
    expect(t?.title).toBe('Rapport d’avancement ou de comité');
  });
  it('toutes ses variables sont connues ; il reprend météo, fait depuis, avancement, retards, blocages, écarts, risques, décisions, échéances', () => {
    const used = usedVariables(t!);
    for (const v of used) expect(COMMUNICATION_VARIABLE_NAMES.has(v), v).toBe(true);
    for (const v of ['meteo', 'meteo_commentaire', 'fait_depuis', 'avancement', 'retards', 'blocages', 'ecarts', 'risques', 'decisions_attendues', 'prochaine_action', 'prochaine_reunion']) expect(used, v).toContain(v);
  });
  it('neutre : aucune règle d’une organisation, jamais `Expression_Besoin`', () => {
    const all = `${t!.title} ${t!.purpose} ${t!.subject} ${t!.body}`;
    expect(all).not.toMatch(/Exempleville|Expression_Besoin|expression de besoin|DSI|structure/i);
  });
  it('rendu complet avec un point : aucune variable inconnue, seules les valeurs absentes restent à compléter', () => {
    const r = renderCommunication(t!, buildCommunicationContext({ ...fixtureInput(), report: REPORT }), 'text');
    expect(r.unknown).toEqual([]);
    expect(r.missing).toEqual([]);
    expect(r.body).toContain('⛅ À surveiller');
  });
});
