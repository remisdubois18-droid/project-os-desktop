/**
 * BAO-11, étape 4 — centre « Rappels » (rendu statique) : le groupe « Risques, marchés et décisions à revoir » s'affiche après les groupes
 * existants, avec son nombre, la référence et le titre de la ligne, et s'ouvre sur la fiche de l'élément ; sans ligne de
 * module, aucune section nouvelle et le rendu est celui d'aujourd'hui.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { computeReminders, type ReminderProject } from '../../src/core/reminders/compute';
import { ReminderPanel } from '../../src/renderer/features/reminders/ReminderCenter';
import { centerGroups, GROUP_LABELS, lineRoute, REMINDERS_EMPTY } from '../../src/renderer/features/reminders/reminders-model';
import { item, raidMethod } from '../fixtures/raid/projet';

const TODAY = '2026-11-19';
const REVIEW = { typeKey: 'risque', nextReviewField: 'prochaine_revue' };
const project = (raid: boolean | Record<string, unknown>): ReminderProject => ({
  id: 'p1',
  name: 'Chantier école',
  definition: raidMethod(raid),
  items: [
    item('risque', 'RQ-1', 'Retard de livraison', 'identifie', { prochaine_revue: '2026-11-18' }),
    item('action', 'A-1', 'Relancer le fournisseur', 'a_faire', { echeance: '2026-11-17' }),
  ],
});
const render = (raid: boolean | Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(ReminderPanel, {
      reminders: computeReminders([project(raid)], TODAY),
      today: TODAY,
      settings: { available: true, enabled: true, frequency: 'launch' as const, hour: 9, background: false },
      skipped: { failed: 0, phases: 0 },
      onOpen: () => undefined,
      onSettings: () => undefined,
      settingsError: null,
    }),
  );

describe('centre « Rappels » : « Risques, marchés et décisions à revoir »', () => {
  it('libellé du groupe', () => {
    expect(GROUP_LABELS.modules).toBe('Risques, marchés et décisions à revoir');
  });

  it('section après « En retard », avec son nombre, la référence et le titre', () => {
    const html = render({ riskReviews: [REVIEW] });
    expect(html).toContain('data-group="modules"');
    expect(html).toContain('Risques, marchés et décisions à revoir (1)');
    expect(html).toContain('data-reminder-ref="RQ-1"');
    expect(html).toContain('Revue du risque : Retard de livraison');
    expect(html).toContain('Chantier école · en retard de 1 jour de travail (18/11/2026)');
    expect(html.indexOf('data-group="overdue"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-group="modules"')).toBeGreaterThan(html.indexOf('data-group="overdue"'));
    expect(html).not.toContain(REMINDERS_EMPTY);
  });

  it('la ligne ouvre la fiche de l’élément', () => {
    const g = centerGroups(computeReminders([project({ riskReviews: [REVIEW] })], TODAY)).find((x) => x.key === 'modules')!;
    expect(g.label).toBe('Risques, marchés et décisions à revoir');
    expect(lineRoute(g.lines[0]!)).toEqual({ kind: 'project', projectId: 'p1', itemId: 'id-RQ-1' });
  });

  it('sans bloc : aucune section nouvelle, rendu identique à celui d’un bloc sans revue', () => {
    const html = render(false);
    expect(html).not.toContain('data-group="modules"');
    expect(html).not.toContain('Risques, marchés et décisions à revoir');
    expect(html).toBe(render({ problems: [{ typeKey: 'probleme' }] }));
  });
});
