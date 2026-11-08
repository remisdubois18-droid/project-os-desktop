/**
 * CAL-i (D-177) — un fichier de retour forgé dont une ligne de copie des jours (`workcal_project_copies`) a un identifiant vide (NULL) est refusé
 * comme « hostile ». SQLite accepte NULL dans une clé primaire TEXT sans `NOT NULL` : sans la contrainte, la ligne passait la vérification (une
 * valeur qui n'est pas un texte n'y est pas jugée) puis s'appliquait. Même montage que les fichiers forgés de `cal-pret-fichier.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { forgedCopy, pathIn, setDay, takeAt, tableOf } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());
const P = () => kit.seed.projectId;
const COPIES = 'workcal_project_copies';
const span = (from: string, to = from) => ({ from, to, part: 'day' as const });

async function setDays(): Promise<void> {
  await call(kit.paul.app, 'workcal.setTeam', { rhythm: null, closed: [span('2026-12-24')], worked: [], alsaceMoselle: false, holidaysOff: [] });
  await call(kit.paul.app, 'workcal.setPerson', { account: null, name: 'Claire', rhythms: [], off: [span('2026-08-10', '2026-08-14')], worked: [] });
  await call(kit.paul.app, 'items.create', { projectId: P(), typeKey: 'action', title: 'Carte de Claire', fields: { responsable: 'Claire' } });
}

describe('CAL-i : fichier de retour forgé, identifiant de copie vide', () => {
  const forge = async (kind: 'team' | 'person'): Promise<void> => {
    kit = await relayKit({ start: '2026-08-01T09:00:00.000Z' });
    await setDays();
    const lend = await call(kit.paul.app, 'projectfile.give', { projectId: P(), plain: true, to: 'Marie', until: '2026-11-20' });
    setDay(kit, '2026-08-02');
    await takeAt(pathIn(kit, lend), kit.marie);
    const back = await call(kit.marie.app, 'projectfile.handBack', { projectId: P(), plain: true });
    const bad = forgedCopy(kit, pathIn(kit, back), (body) => {
      const t = tableOf(body, COPIES);
      t.rows.find((r) => r[t.columns.indexOf('kind')] === kind)![t.columns.indexOf('id')] = null;
    });
    await expect(call(kit.paul.app, 'projectfile.inspect', { filePath: bad })).rejects.toMatchObject({ details: { reason: 'hostile' } });
  };
  it('la ligne de l’équipe a un `id` NULL : refusé comme « hostile »', () => forge('team'));
  it('la ligne d’une personne a un `id` NULL : refusé comme « hostile »', () => forge('person'));
});
