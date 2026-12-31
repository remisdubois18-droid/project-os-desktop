/** D-1212 : une heure qui ne se lit pas n'entre pas dans un déroulé partagé, et ne coupe jamais les étapes du jour des autres projets. */
import { expect, it } from 'vitest';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { ana, equipeAssemblee, projetPartage, tour } from '../helpers/equipe-assemblee';
import { regles } from '../helpers/postes';

equipeAssemblee();

const debut = '2027-01-10T20:00:00.000Z';
const jour = { from: '2027-01-10T00:00:00.000Z', until: '2027-01-11T00:00:00.000Z' };
const steps = [{ track: 'main' as const, kind: 'step' as const, title: 'Couper le service', offsetMin: 0, durationMin: 5 }];

it('D-1212', async () => {
  const { bo, projet } = await projetPartage();
  const autre = (await ana.call('projects.create', { name: 'Autre projet', code: 'AUT', methodKey: 'builtin.simple' })).id;
  await ana.call('runsheet.create', { projectId: autre, title: 'Bascule d’Ana', startAt: debut, steps });
  const commun = await ana.call('runsheet.create', { projectId: projet, title: 'Bascule', startAt: debut, steps });
  await tour(ana, bo);
  bo.triche = true;
  bo.marque();
  teamChangesOf(bo.s).useLaw(regles());
  bo.s.tx(() => bo.s.db.run("UPDATE runsheets SET start_at = '9999-99-99T99:99:99Z' WHERE id = ?", commun.id));
  await tour(bo, ana);
  expect((await ana.call('runsheet.list', { projectId: projet }))[0]!.startAt).toBe(debut);
  expect(await ana.call('runsheet.upcoming', jour)).toHaveLength(2);
  // Déjà là, d'avant cette règle : le reste se montre, et le déroulé se corrige.
  ana.s.db.run("UPDATE runsheets SET start_at = 'demain' WHERE id = ?", commun.id);
  expect((await ana.call('runsheet.upcoming', jour)).map((s) => s.sheetTitle)).toEqual(['Bascule d’Ana']);
  ana.s.db.run('UPDATE runsheets SET start_at = ? WHERE id = ?', debut, commun.id);
}, 90_000);
