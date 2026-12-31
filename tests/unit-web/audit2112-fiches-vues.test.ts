/**
 * Audit du 21/12/2026, chantier « fiches-vues » : référence précédée du code du projet (RCD-19), « À faire aujourd'hui » (ERG-15),
 * erreurs placées sous leur champ (NOV-11), manques dits à la création (ERG-14), colonnes des risques (ERG-12), montants (RCD-16).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { codedRef, lineRef, projectPrefix, splitQualified, withProjectCode } from '../../src/core/domain/qualified-ref';
import { formatMoney, sumAmounts } from '../../src/core/finance/format';
import type { CockpitEntry } from '../../src/core/domain/cockpit';
import { TodaySection } from '../../src/renderer/features/my-work/MyWorkToday';
import type { MyWorkRow, ProjectWork } from '../../src/renderer/features/my-work/data';
import { issuePlace, messagesByPlace, missingLeadText, ruleField } from '../../src/renderer/features/projects/item-issues';
import { defaultColumnKeys, readColumnChoice, shownColumnKeys } from '../../src/renderer/features/raid/RaidColumns';

const S = '\u00a0·\u00a0';

describe('RCD-19 — référence dans une vue qui mélange les projets', () => {
  it('code du projet, sinon son nom ; jamais le nom deux fois quand il est déjà à côté', () => {
    expect(withProjectCode({ code: ' SIRH ' })).toEqual({ projectCode: 'SIRH' });
    expect(withProjectCode({ code: null })).toEqual({});
    expect(lineRef({ projectName: 'Paie', projectCode: 'SIRH' }, 'A-3')).toBe(`SIRH${S}A-3`);
    expect(lineRef({ projectName: 'Paie' }, 'A-3')).toBe(`Paie${S}A-3`);
    expect(codedRef({ projectCode: 'SIRH' }, 'A-3')).toBe(`SIRH${S}A-3`);
    expect(codedRef({}, 'A-3')).toBe('A-3');
  });

  it('référence recopiée d’un écran : préfixe et reste séparés, espaces ordinaires ou insécables', () => {
    expect(splitQualified(`SIRH${S}A-3`)).toEqual({ prefix: 'SIRH', rest: 'A-3' });
    expect(splitQualified(' SIRH · A-3 ')).toEqual({ prefix: 'SIRH', rest: 'A-3' });
    // automv-4 : le point central ne se tape pas facilement.
    expect(splitQualified('SIRH a-3')).toEqual({ prefix: 'SIRH', rest: 'a-3', loose: true });
    expect(splitQualified('A-3')).toBeNull();
    expect(splitQualified('budget 2027')).toBeNull();
    expect(projectPrefix({ code: null, name: 'Paie' })).toBe('Paie');
  });
});

describe('ERG-15 — « À faire aujourd’hui »', () => {
  const p = { project: { id: 'p', name: 'Paie', code: 'SIRH' } as unknown as ProjectSummary } as ProjectWork;
  const row = (id: string, date: string): MyWorkRow => ({ p, e: { id, ref: id.toUpperCase(), title: `Titre ${id}`, date, assignee: null } as unknown as CockpitEntry });
  const html = (overdue: MyWorkRow[], week: MyWorkRow[]) =>
    renderToStaticMarkup(createElement(TodaySection, { today: '2026-12-22', overdue, week, mineTail: '', onOpen: () => {}, onFull: () => {} }));

  it('retards et jour même sous le titre, compte compris ; le reste sous « Plus tard cette semaine »', () => {
    const out = html([row('r1', '2026-12-20')], [row('j1', '2026-12-22'), row('s1', '2026-12-24')]);
    const [now, later] = out.split('Plus tard cette semaine') as [string, string];
    expect(now).toContain('Titre r1');
    expect(now).toContain('Titre j1');
    expect(now).not.toContain('Titre s1');
    expect(now).toContain('<span class="cockpit-count">2</span>');
    expect(later).toContain('Titre s1');
    expect(out).toContain(`SIRH${S}S1`);
  });

  it('rien aujourd’hui, une échéance dans la semaine : dit, sans dire que la semaine est vide', () => {
    const out = html([], [row('s1', '2026-12-24')]);
    expect(out).toContain('Aucun élément en retard ni à faire aujourd’hui.');
    expect(html([], [])).toContain('Aucun élément en retard ni à faire cette semaine.');
  });

  it('douze lignes au plus pour les deux listes ; chaque surplus garde son bouton, une seule fois', () => {
    const many = (n: number, prefix: string, date: string) => Array.from({ length: n }, (_, i) => row(`${prefix}${i}`, date));
    const out = html(many(10, 'r', '2026-12-20'), [...many(1, 'j', '2026-12-22'), ...many(5, 's', '2026-12-24')]);
    expect(out.match(/data-item-ref/g)).toHaveLength(12);
    expect(out.match(/Voir les 6 éléments/g)).toHaveLength(1);
    const full = html(many(13, 'r', '2026-12-20'), many(2, 'j', '2026-12-22'));
    expect(full).toContain('Voir les 13 éléments');
    expect(full).not.toContain('Voir les 2 éléments'); // D-1505 : le jour même est montré en entier, avant les retards
  });
});

describe('NOV-11 et ERG-14 — fiche', () => {
  const type = {
    key: 'action',
    label: 'Action',
    traits: ['action'],
    roles: { assignee: 'qui', due: 'fin' },
    fields: [
      { key: 'qui', label: 'Responsable', type: 'person' },
      { key: 'debut', label: 'Début', type: 'date' },
      { key: 'fin', label: 'Échéance', type: 'date' },
    ],
    rules: [
      {
        key: 'dates',
        severity: 'error',
        message: 'L’échéance ne peut pas précéder la date de début.',
        condition: { op: 'any', conditions: [{ op: 'not', condition: { op: 'filled', field: 'debut' } }, { op: 'gte', field: 'fin', otherField: 'debut' }] },
      },
      { key: 'etat', severity: 'error', message: 'État interdit.', condition: { op: 'neq', field: 'state', value: 'x' } },
    ],
  } as unknown as ObjectTypeDef;

  it('règle de dates : sous l’échéance ; règle sans champ de la fiche : reste dans le cadre', () => {
    expect(ruleField(type, 'dates')).toBe('fin');
    // Rôle « échéance » porté par un autre champ, ou absent : le plus tardif des deux champs comparés, dans les deux sens d'écriture.
    const other = { ...type, roles: {} } as unknown as ObjectTypeDef;
    expect(ruleField(other, 'dates')).toBe('fin');
    expect(ruleField({ ...other, rules: [{ key: 'dates', severity: 'error', message: '', condition: { op: 'lte', field: 'debut', otherField: 'fin' } }] } as unknown as ObjectTypeDef, 'dates')).toBe('fin');
    expect(issuePlace(type, 'rules.dates')).toBe('fields.fin');
    expect(issuePlace(type, 'rules.etat')).toBeNull();
    expect(issuePlace(type, 'fields.inconnu')).toBeNull();
    expect(issuePlace(type, undefined)).toBeNull();
  });

  it('un message par champ, jamais répété ; l’ancien refus d’une règle disparaît une fois la saisie corrigée', () => {
    const issue = { path: 'rules.dates', message: 'L’échéance ne peut pas précéder la date de début.' };
    expect([...messagesByPlace(type, [issue], [issue])]).toEqual([['fields.fin', issue.message]]);
    expect(messagesByPlace(type, [issue], []).size).toBe(0);
    expect(messagesByPlace(type, [{ path: 'title', message: 'Titre requis' }], []).get('title')).toBe('Titre requis');
  });

  it('manques dits à la création, selon les rôles de la méthode', () => {
    expect(missingLeadText(type, {})).toBe('sans responsable ni date');
    expect(missingLeadText(type, { qui: 'Léa' })).toBe('sans date');
    expect(missingLeadText(type, { fin: '2026-12-24', qui: '' })).toBe('sans responsable');
    expect(missingLeadText(type, { fin: '2026-12-24', qui: 'Léa' })).toBeNull();
    expect(missingLeadText({ ...type, roles: {} }, {})).toBeNull();
  });
});

describe('ERG-12 — colonnes des risques', () => {
  const columns = ['lead', 'level', 'state', 'assignee', 'date', 'score'].map((key) => ({ key }));
  it('cinq colonnes au plus à l’ouverture, référence et titre compris ; le choix s’ajoute à l’affichage d’origine', () => {
    expect(defaultColumnKeys(columns)).toEqual(['lead', 'level', 'state']);
    expect([...shownColumnKeys(columns, { date: true, level: false, disparue: true })]).toEqual(['lead', 'state', 'date']);
  });
  it('choix illisible : affichage d’origine', () => {
    for (const raw of [null, '{', '[]', 'null', '"x"']) expect(readColumnChoice(raw)).toEqual({});
    expect(readColumnChoice('{"date":true,"level":"oui"}')).toEqual({ date: true });
  });
});

describe('Montants — la somme des montants affichés fait le total affiché', () => {
  it('deux décimales toujours', () => {
    const lines = [0.105, 0.105, 0.105, 1200];
    const shown = lines.map((n) => Number(formatMoney(n).replace(/\u00a0/g, '').replace(',', '.')));
    expect(formatMoney(sumAmounts(lines))).toBe(formatMoney(shown.reduce((a, b) => a + b, 0)));
    expect(formatMoney(2000)).toBe('2\u00a0000,00');
  });
});
