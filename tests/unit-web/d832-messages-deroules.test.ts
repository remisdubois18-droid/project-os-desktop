/** D-832, D-833 : messages à l'écran d'une étape qui approche et d'un déroulé déplacé avec sa vague. */
import { expect, it } from 'vitest';
import { localInstant } from '../../src/core/reminders/personal';
import type { UpcomingStep } from '../../src/core/runsheets/upcoming';
import { movedText, stepsToldText } from '../../src/renderer/features/reminders/runsheet-notices';

it('étape qui approche : l’heure et le nom, ou le nombre', () => {
  const at = localInstant('2026-12-30', '00:05')!;
  const s: UpcomingStep = { projectId: 'p', projectName: 'Essai', projectCode: null, sheetId: 'r', sheetTitle: 'Bascule', stepId: 's', title: 'Couper les accès', kind: 'step', assignee: 'Camille Roy', at, planned: at, until: at, running: false, live: false };
  expect(stepsToldText([s], '2026-12-29')).toBe('Étape de déroulé bientôt : demain 00:05, « Couper les accès ».');
  expect(stepsToldText([s, s], '2026-12-29')).toBe('2 étapes de déroulé à faire bientôt, dont « Couper les accès ».');
});

it('déroulé déplacé : son nom et sa nouvelle date, ou le nombre', () => {
  const r = { id: 'r', projectId: 'p', title: 'Bascule', startAt: localInstant('2031-03-17', '20:00')! };
  expect(movedText([r])).toBe('Déroulé déplacé lui aussi : « Bascule », le 17/03/2031 à 20:00.');
  expect(movedText([r, r])).toBe('2 déroulés déplacés eux aussi.');
});
