/**
 * D-386 (audit du 2026-12-16, chantier F3) — règles pures des raccords métier : fiche préremplie depuis une demande (FUN-N16), projets
 * homonymes (FUN-N24), fiche d'un élément d'un projet en lecture (FUN-N28), ce qui reste ouvert à la clôture (FUN-N29), contrôles de
 * la fiche du projet (FUN-N27). Valeurs attendues écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Project } from '../../src/core/contracts/entities';
import { closureRemaining, closureRemainingLines, closureTodo } from '../../src/core/domain/closure-remaining';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { distinctProjectNames, sameNameProjects } from '../../src/core/domain/project-homonyms';
import { projectReadOnlyReason } from '../../src/core/domain/project-writable';
import { evaluateProjectRules } from '../../src/core/domain/rules';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { requestProjectFields } from '../../src/core/portfolio/request-to-project';

const request = {
  ref: 'DEM-001',
  requester: 'Nadia Benali',
  direction: 'Direction des services techniques',
  sponsor: 'Olivier Garnier',
  need: 'Remplacer l’autocommutateur en fin de maintenance.',
  expectedResult: 'Téléphonie rétablie sans coupure.',
  constraints: 'Avant juin 2027.',
  desiredDate: '2027-06-30',
  urgency: 'high' as const,
  estimate: '40 jours',
  cost: null,
  currency: '€',
  loadDays: null,
};

describe('FUN-N16 — fiche du projet préremplie par la demande', () => {
  it('méthode par phases : besoin, contraintes, parties prenantes, contexte, moyens, date de fin', () => {
    expect(requestProjectFields(request, phasesMethod.projectFields)).toEqual({
      besoin: 'Remplacer l’autocommutateur en fin de maintenance.\nRésultat attendu : Téléphonie rétablie sans coupure.',
      contraintes: 'Avant juin 2027.',
      parties_prenantes: 'Demandeur : Nadia Benali (Direction des services techniques)\nSponsor pressenti : Olivier Garnier',
      contexte: 'Projet issu de la demande DEM-001.\nUrgence indiquée : haute.',
      moyens: 'Première estimation (demande DEM-001) : 40 jours',
      date_fin: '2027-06-30',
    });
  });
  it('coût et charge chiffrés à la demande : repris dans les moyens, à la suite de l’estimation (D-575)', () => {
    expect(requestProjectFields({ ...request, cost: 12500, loadDays: 40.5 }, phasesMethod.projectFields).moyens).toBe(
      'Première estimation (demande DEM-001) : 40 jours\nCoût prévu à la demande : 12\u00a0500,00 €\nCharge prévue à la demande : 40,5 j',
    );
  });
  it('méthode sans ces champs : rien ; champ vide de la demande : rien', () => {
    expect(requestProjectFields(request, [{ key: 'autre', label: 'Autre', type: 'longtext' }])).toEqual({});
    expect(requestProjectFields({ ...request, constraints: '  ', desiredDate: null, estimate: '' }, simpleMethod.projectFields)).not.toHaveProperty('contraintes');
    // Type incompatible : une date de fin en texte n'est jamais remplie avec la date.
    expect(requestProjectFields(request, [{ key: 'date_fin', label: 'Fin', type: 'text' }])).toEqual({});
  });
});

describe('FUN-N24 — projets homonymes', () => {
  const p = (id: string, name: string, code: string | null, createdAt: string) => ({ id, name, code, createdAt }) as Pick<Project, 'id' | 'name' | 'code' | 'createdAt'>;
  it('nom seul sans homonyme ; code, sinon date de création, quand le nom est partagé', () => {
    const names = distinctProjectNames([p('a', 'Portail des usagers', null, '2026-12-01T10:00:00.000Z'), p('b', 'portail des  Usagers', 'PDU-2', '2026-12-16T10:00:00.000Z'), p('c', 'Téléphonie', null, '2026-12-02T10:00:00.000Z')]);
    expect([...names.values()]).toEqual(['Portail des usagers (créé le 01/12/2026)', 'portail des  Usagers (PDU-2)', 'Téléphonie']);
  });
  it('même nom sans majuscules ni accents ni espaces superflus ; nom vide : aucun', () => {
    const list = [{ name: 'Téléphonie' }, { name: 'Portail' }];
    expect(sameNameProjects('  telephonie ', list)).toEqual([{ name: 'Téléphonie' }]);
    expect(sameNameProjects('   ', list)).toEqual([]);
  });
});

describe('FUN-N28 — fiche d’un élément d’un projet en lecture', () => {
  it('projet actif : aucune phrase ; clôturé ou archivé : la phrase et le chemin pour reprendre la main', () => {
    expect(projectReadOnlyReason({ status: 'active' })).toBeNull();
    expect(projectReadOnlyReason({ status: 'closed' })).toContain('Rouvrir le projet…');
    expect(projectReadOnlyReason({ status: 'archived' })).toContain('Sortez-le des archives');
  });
});

describe('FUN-N29 — ce qui reste ouvert à la clôture', () => {
  const it_ = (id: string, typeKey: string, state: string, fields: Record<string, string> = {}, deletedAt: string | null = null) =>
    ({ id, ref: id.toUpperCase(), title: id, typeKey, state, fields, deletedAt, projectId: 'p' }) as unknown as Item;
  it('éléments ouverts par type, dont en retard ; terminés, annulés et supprimés exclus', () => {
    const items = [
      it_('a-1', 'action', 'a_faire', { echeance: '2026-12-01' }),
      it_('a-2', 'action', 'en_cours', { echeance: '2027-01-01' }),
      it_('a-3', 'action', 'terminee'),
      it_('a-4', 'action', 'a_faire', {}, '2026-12-10T00:00:00.000Z'),
      it_('mep-1', 'mise_en_production', 'en_bascule'),
    ];
    const r = closureRemaining(simpleMethod, items, '2026-12-17');
    expect(r.byType.map((t) => t.label)).toEqual(['Actions (2)', 'Mises en production (1)']);
    expect(r.overdue).toBe(1);
    expect(closureRemainingLines(r)).toEqual([
      'Éléments encore ouverts : Actions (2), Mises en production (1).',
      'Dont 1 élément en retard : A-1.',
      'Après la clôture, ils ne figurent plus dans « Mon travail » ni parmi les retards et les échéances de « Rappels ». Vous pouvez clôturer quand même : la décision vous appartient.',
    ]);
    expect(closureRemainingLines(closureRemaining(simpleMethod, [it_('a-3', 'action', 'terminee')], '2026-12-17'))).toEqual([]);
  });
  it('D-1115 : les mêmes éléments, un par un, retards d’abord, puis par échéance, sans date à la fin', () => {
    const items = [
      it_('a-1', 'action', 'a_faire'),
      it_('a-2', 'action', 'en_cours', { echeance: '2027-01-01' }),
      it_('a-3', 'action', 'a_faire', { echeance: '2026-12-01', responsable: 'Alix' }),
      it_('a-4', 'action', 'terminee'),
      it_('a-5', 'action', 'a_faire', {}, '2026-12-10T00:00:00.000Z'),
      it_('mep-1', 'mise_en_production', 'en_bascule'),
    ];
    const todo = closureTodo(simpleMethod, items, '2026-12-17');
    expect(todo.map((g) => [g.label, g.rows.map((r) => r.ref)])).toEqual([['Actions', ['A-3', 'A-2', 'A-1']], ['Mises en production', ['MEP-1']]]);
    expect(todo[0]!.rows[0]).toMatchObject({ late: true, due: '2026-12-01', owner: 'Alix' });
    expect(todo.reduce((n, g) => n + g.rows.length, 0)).toBe(closureRemaining(simpleMethod, items, '2026-12-17').open);
  });
});

describe('FUN-N27 — contrôles de la fiche du projet', () => {
  it('fin avant début : erreur ; une date absente : rien', () => {
    expect(evaluateProjectRules(simpleMethod, { name: 'P', fields: { date_debut: '2027-03-01', date_fin: '2027-01-15' } }).errors.map((e) => e.message)).toEqual([
      'La date de fin prévue ne peut pas précéder la date de début.',
    ]);
    expect(evaluateProjectRules(simpleMethod, { name: 'P', fields: { date_fin: '2027-01-15' } }).errors).toEqual([]);
  });
  it('un contrôle de fiche sur un champ inconnu est signalé à la validation de la méthode', () => {
    const def = { ...simpleMethod, version: '9.0.0', projectRules: [{ key: 'x', severity: 'error' as const, message: 'X', condition: { op: 'filled' as const, field: 'inconnu' } }] };
    expect(validateMethodDefinition(def).issues.map((i) => i.message).join(' ')).toContain('champ inconnu de la fiche projet : inconnu');
  });
});
