/** Petits fichiers réunis (D-534), sur l'équipe assemblée : vraies clés, vraies signatures, et quelqu'un qui entre après coup. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { GROUP_RULES, type FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, portee, profil, projetPartage, renomme, soi, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const regles = { ...GROUP_RULES };
afterEach(() => void Object.assign(GROUP_RULES, regles));

const suites = (o: Ordinateur): string[] => readdirSync(join(dossier, TEAM_DIR, soi(o).device_id, portee(ana))).filter((f) => f.endsWith('.lots'));
const reunir = async (o: Ordinateur): Promise<void> => {
  const { transport } = teamExchangeOf(o.s, o.app.settings) as unknown as { transport: FolderTransport };
  for (let i = 0; i < 4; i++) await transport.group(new AbortController().signal);
};

it('soixante envois réunis : les autres continuent, un nouveau venu reçoit tout, et l’auteur relancé ne redépose rien', { timeout: 120_000 }, async () => {
  GROUP_RULES.keepMs = -Infinity;
  const { bo, projet, fiche } = await projetPartage();
  for (let n = 1; n <= 60; n++) {
    await renomme(ana, fiche, `Titre ${n}`);
    await tour(ana);
  }
  expect(suites(ana).length).toBeGreaterThan(55);
  await reunir(ana);
  const apres = suites(ana);
  expect(apres.length).toBeLessThan(15);
  await renomme(bo, (await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'De Bo' })).id, 'De Bo, revu');
  await tour(bo, ana, bo);
  expect(await bo.fiches(projet)).toEqual(['De Bo, revu', 'Titre 60']);

  const zoe = await ordinateur('Zoé');
  await admet(ana, zoe);
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(zoe)).id, access: { kind: 'profile', profileId: (await profil('Lecture')).id } });
  await tour(ana, zoe, zoe);
  expect(await zoe.fiches(projet)).toEqual(['De Bo, revu', 'Titre 60']);

  await ana.call('workspace.close');
  await ana.demarre(false);
  await tour(ana);
  expect(suites(ana)).toEqual(apres);
  await renomme(ana, fiche, 'Après la reprise');
  await tour(ana, zoe, bo);
  expect(await zoe.fiches(projet)).toEqual(await bo.fiches(projet));
  expect(await zoe.fiches(projet)).toContain('Après la reprise');
});
