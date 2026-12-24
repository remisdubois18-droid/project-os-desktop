/** Cases de temps reçues toutes ensemble (D-539) : la vraie heure reste, quel que soit l'ordre. */
import { afterEach, describe, expect, it } from 'vitest';
import { teamScopeKey, type TeamScope } from '../../src/core/contracts/team';
import { cardIdOf } from '../../src/backend/modules/team/changes/people-cards';
import { timeScopeOf } from '../../src/backend/modules/team/changes/time-scope';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { echanger, ouvrirPoste, type Envoi, type Poste } from '../helpers/postes';

type Portee = Extract<TeamScope, { kind: 'project' }>;
const ouverts: Poste[] = [];
afterEach(() => ouverts.splice(0).forEach((p) => p.fermer()));
const LUI = cardIdOf('', 'Bo');
const [LUN, MAR] = ['2026-11-16', '2026-11-17'];

async function poste(nom: string): Promise<Poste> {
  const p = await ouvrirPoste(nom);
  ouverts.push(p);
  await p.app.call('methods.importDefinition', { definition: pilotageSimpleMethod() } as never);
  p.s.tx(() => p.s.db.run("INSERT INTO people (id, name, created_at) VALUES (?, 'Bo', '2026-01-01T00:00:00.000Z')", LUI));
  return p;
}
async function projet(p: Poste, code: string): Promise<{ id: string; scope: Portee }> {
  const { id } = (await p.app.call('projects.create', { name: code, code, methodKey: 'exemple.simple_pilotage' } as never)) as { id: string };
  return { id, scope: p.changes.shareProject(id) as Portee };
}
const fiche = async (p: Poste, projectId: string, title: string): Promise<string> => ((await p.app.call('items.create', { projectId, typeKey: 'action', title, fields: { charge: 5 } } as never)) as { id: string }).id;
const saisir = (p: Poste, projectId: string, itemId: string, day: string, quantity: number | null) => p.app.call('timesheets.setFor', { projectId, personId: LUI, entries: [{ itemId, day, quantity }] } as never);
/** Programme modifié : une case de ce projet sur la fiche d'un autre. */
function prend(p: Poste, x: { id: string; scope: Portee }, item: string, day: string, quantity = 70): void {
  const cells = { project_id: x.id, item_id: item, person_id: LUI, day, quantity, unit: 'j', updated_at: '2026-11-16T08:00:00.000Z', updated_by: p.nom };
  p.s.tx(() => (p.changes as unknown as { writeAll(x: unknown): void }).writeAll([{ scope: teamScopeKey(timeScopeOf(x.scope)), rows: [{ table: 'timesheets_entries', key: [item, LUI, day], kind: 'insert', cells: Object.entries(cells).map(([column, value]) => ({ column, value })) }], files: [] }]));
}
const heures = (p: Poste, projectId: string) => p.s.db.all<{ day: string; quantity: number }>('SELECT day, quantity FROM timesheets_entries WHERE project_id = ? ORDER BY day', projectId).map((r) => `${r.day} ${r.quantity}`);
const deCote = (p: Poste, x: { scope: Portee }) => p.s.db.all('SELECT key, reason FROM team_aside WHERE scope = ?', teamScopeKey(timeScopeOf(x.scope)));

async function monter() {
  const [cleo, ana] = [await poste('Cleo'), await poste('Ana')];
  // Les deux projets de Cléo sont plus anciens que celui d'Ana.
  const deux = await projet(cleo, 'DEUX');
  const trois = await projet(cleo, 'TROIS');
  await new Promise((r) => setTimeout(r, 5));
  const un = await projet(ana, 'UN');
  const f = await fiche(ana, un.id, 'Migration');
  await saisir(ana, un.id, f, LUN, 2);
  await saisir(ana, un.id, f, MAR, 3);
  cleo.changes.follow(un.scope);
  cleo.recevoir(ana.envoyer());
  return { cleo, ana, un, deux, trois, f };
}

/** Un lot gardé, tel qu'il a été envoyé. */
function deLigne({ envelope, sha256 }: { envelope: string; sha256: string }): Envoi {
  const { header, data: op } = JSON.parse(envelope) as { header: Envoi['header']; data: Envoi['op'] };
  return { header, op, sha256 };
}

describe('une case prise ailleurs n’efface pas la vraie', () => {
  it('qui arrive après et reçoit tout d’un coup ne voit pas les mêmes heures', async () => {
    const { cleo, ana, un, deux, trois, f } = await monter();
    prend(cleo, deux, f, LUN);
    prend(cleo, deux, f, MAR);
    prend(cleo, trois, f, MAR);
    const dan = await poste('Dan');
    for (const p of [ana, dan]) for (const x of [deux, trois]) p.changes.follow(x.scope);
    dan.changes.follow(un.scope);
    const tout: Envoi[] = [...ana.s.db.all<{ envelope: string; sha256: string }>("SELECT envelope, sha256 FROM team_ops WHERE envelope IS NOT NULL AND scope <> 'x'").map((r) => deLigne(r)), ...cleo.envoyer()];
    ana.recevoir(tout);
    dan.recevoir(tout);
    expect(heures(ana, un.id)).toEqual([`${LUN} 2`, `${MAR} 3`]);
    expect({ heures: heures(dan, un.id), deCote: deCote(dan, un) }).toEqual({ heures: [`${LUN} 2`, `${MAR} 3`], deCote: [] });
  });

  const lots = (p: Poste): Envoi[] => p.s.db.all<{ envelope: string; sha256: string }>('SELECT envelope, sha256 FROM team_ops WHERE envelope IS NOT NULL').map((r) => deLigne(r));

  it('suites : une relecture ne la rend pas ; arrêt puis reprise du partage : Dan envoie son effacement à toute l’équipe', async () => {
    const { cleo, ana, un, deux, trois, f } = await monter();
    prend(cleo, deux, f, LUN);
    prend(cleo, deux, f, MAR);
    prend(cleo, trois, f, MAR);
    const dan = await poste('Dan');
    for (const p of [ana, dan]) for (const x of [deux, trois]) p.changes.follow(x.scope);
    dan.changes.follow(un.scope);
    const tout = [...lots(ana), ...cleo.envoyer()];
    ana.recevoir(tout);
    dan.recevoir(tout);
    const m = dan.changes as unknown as { asReceiver(fn: () => void): void; arranger: { settle(x: []): void } };
    m.asReceiver(() => m.arranger.settle([]));
    const relue = heures(dan, un.id);
    // Ana arrête le partage, puis le reprend ; Dan suit.
    for (const p of [ana, dan]) p.changes.unfollow(teamScopeKey(un.scope));
    ana.changes.shareProject(un.id);
    const reprise = dan.changes.resume(un.scope, un.scope, '');
    echanger([ana, dan]);
    expect({ relue, reprise, ana: heures(ana, un.id), dan: heures(dan, un.id) }).toEqual({ relue: [`${LUN} 2`, `${MAR} 3`], reprise: true, ana: [`${LUN} 2`, `${MAR} 3`], dan: [`${LUN} 2`, `${MAR} 3`] });
  });

  it('un seul projet suffit : une case prise sur une fiche pas encore reçue, une autre dans le même envoi que la vraie', async () => {
    const { cleo, ana, un, deux, f } = await monter();
    const g = await fiche(ana, un.id, 'Recette');
    await saisir(ana, un.id, g, LUN, 4);
    cleo.recevoir(ana.envoyer());
    const dan = await poste('Dan');
    for (const p of [ana, dan]) p.changes.follow(deux.scope);
    prend(cleo, deux, g, LUN);
    const nouveaux = cleo.envoyer();
    // Le projet d'Ana n'est pas encore suivi par Dan : ses lots sont ignorés, ceux de l'équipe rangés.
    const premier = [...lots(ana), ...lots(cleo), ...nouveaux];
    ana.recevoir(premier);
    dan.recevoir(premier);
    prend(cleo, deux, f, LUN);
    const second = cleo.envoyer();
    ana.recevoir(second);
    // Ana donne accès à Dan : tout le projet, et la nouvelle fausse case, lui arrivent ensemble.
    dan.changes.follow(un.scope);
    dan.recevoir([...lots(ana), ...second]);
    expect(heures(ana, un.id).sort()).toEqual([`${LUN} 2`, `${LUN} 4`, `${MAR} 3`]);
    expect({ heures: heures(dan, un.id).sort(), deCote: deCote(dan, un) }).toEqual({ heures: [`${LUN} 2`, `${LUN} 4`, `${MAR} 3`], deCote: [] });
  });
});
