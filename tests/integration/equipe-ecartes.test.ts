/** D-545 : ce qu'un ordinateur écarté laisse dans le dossier partagé ne gêne personne, et ce qu'on apprend ensuite se juge pareil chez tous. */
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { BOOK_TIMES, TeamBook } from '../../src/backend/modules/team/changes/book';
import { teamChangesOf } from '../../src/backend/modules/team/changes/service';
import { Membership } from '../../src/backend/modules/team/members/membership';
import { teamHere } from '../../src/backend/modules/team/rights/port';
import { lastExchangeAt } from '../../src/backend/modules/team/transport/exchange';
import { openContainer, runsOf } from '../../src/backend/modules/team/transport/folder/layout';
import { canonicalJson } from '../../src/core/domain/canonical';
import { TeamState } from '../../src/core/team/acts';
import { admet, ana, dossier, equipeAssemblee, membre, ordinateur, passage, profil, renomme, soi, type Ordinateur } from '../helpers/equipe-assemblee';
import { sansLEnvoiDe, tours, vue } from '../helpers/equipe-dossier-retarde';

equipeAssemblee();
/** Ce que l'application n'essaie que toutes les quelques minutes se fait à chaque passage. */
beforeAll(() => void Object.assign(BOOK_TIMES, { relayMs: 0, heldMs: 0 }));

const entre = (o: Ordinateur, name: string): void => void o.s.tx(() => teamHere(o.s)!.act([{ kind: 'member-add', member: { id: crypto.randomUUID(), name, personId: null, admin: false } }]));
const dernierLot = (o: Ordinateur): number => o.s.db.get<{ n: number | null }>("SELECT max(seq) AS n FROM team_ops WHERE scope = 'team' AND device_id = ?", soi(o).device_id)!.n ?? 0;

describe('Ana, sortie de l’équipe, écrit encore', () => {
  /** Bo sort Ana, et tous l'ont reçu. `lots` : ce qu'elle dépose ensuite, en un seul fichier. */
  const sortie = async (lots = 1) => {
    const [bo, cy, dan] = [await ordinateur('Bo'), await ordinateur('Cy'), await ordinateur('Dan')];
    await admet(ana, bo, true);
    await admet(ana, cy, true);
    await admet(ana, dan);
    await tours(2, ana, bo, cy, dan);
    await bo.call('team.removeMember', { memberId: (await membre(ana)).id });
    await tours(3, bo, cy, dan);
    for (let i = 0; i < lots; i += 1) {
      ana.marque();
      entre(ana, 'autre');
    }
    await sansLEnvoiDe(bo, () => passage(ana));
    const base = readdirSync(dossier, { recursive: true, withFileTypes: true }).find((f) => f.isDirectory() && f.name === soi(ana).device_id)!;
    const dir = join(base.parentPath, base.name, 'team');
    const { name: nom, from } = runsOf(readdirSync(dir)).at(-1)!;
    return { bo, cy, dan, nom, from, fichier: join(dir, nom) };
  };

  it.each([
    ['son envoi est bon', () => undefined],
    [
      'son envoi est abîmé',
      (fichier: string) => {
        const bytes = readFileSync(fichier);
        bytes[bytes.length - 5]! ^= 1;
        writeFileSync(fichier, bytes);
      },
    ],
    ['son envoi est annoncé et n’existe pas', (fichier: string) => rmSync(fichier)],
  ])('%s : les autres sont à jour, sans alerte', async (_, change) => {
    const { bo, cy, dan, fichier } = await sortie();
    change(fichier);
    await tours(3, bo, cy, dan);
    for (const o of [bo, cy, dan]) {
      expect(await vue(o)).toBe('Bo* Cy* Dan');
      expect(await o.call('team.exchange')).toMatchObject({ toSend: 0, waiting: 0, problem: null });
      // Sans cela, les travaux automatiques des projets partagés s'arrêtent.
      expect(lastExchangeAt(o.s)).not.toBeNull();
    }
  }, 120_000);

  it('un lot faux, puis le vrai, que les autres citent : on continue de lire les autres', async () => {
    const { bo, cy, dan, fichier, nom, from } = await sortie();
    const { team_id: teamId, device_id: id } = soi(ana);
    const [vrai] = openContainer({ teamId, deviceId: id, scope: 'team', name: nom }, readFileSync(fichier))!;
    const livres = new Set<TeamBook>();
    const { next } = TeamBook.prototype;
    TeamBook.prototype.next = function (this: TeamBook, ...a) {
      livres.add(this);
      return next.apply(this, a);
    };
    await sansLEnvoiDe(ana, () => passage(dan)).finally(() => void (TeamBook.prototype.next = next));
    const faux = canonicalJson({ ...(JSON.parse(Buffer.from(vrai!).toString('utf8')) as object), signature: Buffer.alloc(64, 7).toString('base64') });
    dan.marque();
    expect(livres.size).toBe(1);
    expect(() => [...livres][0]!.receive('team', id, from, [Buffer.from(faux)])).toThrow();
    await tours(3, bo, cy);
    entre(cy, 'Zoé');
    await tours(4, cy, bo, dan);
    for (const o of [bo, dan]) expect(await vue(o)).toBe('Bo* Cy* Dan Zoé');
  }, 120_000);

  it('elle écrit beaucoup : on n’en lit qu’une partie, et les autres sont à jour', async () => {
    const { bo, dan } = await sortie(250);
    const lus = (): number => dan.s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_links WHERE device_id = ?', soi(ana).device_id)!.n;
    const avant = lus();
    await tours(2, dan, bo);
    expect(lus() - avant).toBeLessThanOrEqual(200);
    expect(lastExchangeAt(dan.s)).not.toBeNull();
  }, 120_000);

  it('elle écrit beaucoup, et les autres citent ce qu’ils en ont lu : la limite n’avance pas', async () => {
    const { bo, cy, dan } = await sortie(500);
    const lus = (): number => dan.s.db.get<{ n: number }>('SELECT count(*) AS n FROM team_links WHERE device_id = ?', soi(ana).device_id)!.n;
    const avant = lus();
    // À chaque tour, l'un écrit ce qu'il a lu d'elle, et l'autre l'apprend de lui sans voir l'envoi.
    for (const [i, [premier, second]] of [[bo, cy], [cy, bo], [bo, cy]].entries() as Iterable<[number, [Ordinateur, Ordinateur]]>) {
      await passage(premier);
      entre(premier, `P${String(i)}`);
      await passage(premier);
      await sansLEnvoiDe(ana, () => tours(4, second, premier));
      await tours(1, dan, second);
    }
    expect(lus() - avant).toBeGreaterThan(0);
    expect(lus() - avant).toBeLessThanOrEqual(200);
  }, 240_000);
});

it.each([
  ['une première fois', null],
  ['après qu’Ana l’a renommé', 'Ana'],
  ['après l’avoir renommé lui-même', 'Bo'],
])('Bo démet Cy, %s : chacun en accuse réception, et la réponse de Cy, qui l’ignore, ne change rien', async (_, renommePar) => {
  const [bo, cy, dan, eli] = [await ordinateur('Bo'), await ordinateur('Cy'), await ordinateur('Dan'), await ordinateur('Eli')];
  await admet(ana, bo, true);
  await admet(ana, cy, true);
  await admet(ana, dan);
  await admet(ana, eli);
  const autres = [ana, bo, dan, eli];
  await tours(2, ...autres, cy);
  const ids = { bo: (await membre(bo)).id, cy: (await membre(cy)).id };
  if (renommePar !== null) {
    await bo.call('team.setAdmin', { memberId: ids.cy, admin: false });
    await tours(3, ...autres, cy);
    await (renommePar === 'Bo' ? bo : ana).call('team.setAdmin', { memberId: ids.cy, admin: true });
    await tours(3, ...autres, cy);
  }
  await bo.call('team.setAdmin', { memberId: ids.cy, admin: false });
  const avant = [dan, eli].map(dernierLot);
  await tours(3, bo, ana, dan, eli);
  expect([dan, eli].map(dernierLot)).toEqual(avant.map((n) => n + 1));
  await cy.call('team.removeMember', { memberId: ids.bo });
  await sansLEnvoiDe(bo, () => passage(cy));
  await tours(4, ...autres);
  for (const o of autres) expect(await vue(o)).toBe('Ana* Bo* Cy Dan Eli');
}, 150_000);

it.each([
  ['dit ce qu’il a reçu', false],
  ['ne dit rien avoir reçu', true],
])('le premier lot d’équipe de Dan %s : qui arrive ensuite voit le même projet que les autres', async (_, tait) => {
  const [bo, cy, dan] = [await ordinateur('Bo'), await ordinateur('Cy'), await ordinateur('Dan')];
  await admet(ana, bo, true);
  await admet(ana, cy, true);
  await admet(ana, dan);
  await tours(2, ana, bo, cy, dan);
  const projectId = (await ana.call('projects.create', { name: 'Site', code: 'SITE', methodKey: 'builtin.simple' })).id;
  const fiche = (await ana.call('items.create', { projectId, typeKey: 'action', title: 'Avant' })).id;
  const access = { kind: 'profile' as const, profileId: (await profil('Modification')).id };
  await ana.call('team.shareProject', { projectId, access: [{ memberId: (await membre(dan)).id, access }] });
  await tours(2, ana, dan, cy, bo);
  // Cy sort Bo, nommé avant lui : les retraits se jugent désormais ensemble.
  await cy.call('team.removeMember', { memberId: (await membre(bo)).id });
  await tours(2, cy, ana);
  await renomme(dan, fiche, 'Titre de Dan');

  // Son geste part d'abord, sans l'accusé de réception que l'application écrirait dans l'équipe.
  const accuse = Membership.prototype as unknown as { owesReceipt: () => boolean };
  const { owesReceipt } = accuse;
  accuse.owesReceipt = () => false;
  await passage(dan).finally(() => void (accuse.owesReceipt = owesReceipt));
  await passage(ana);
  expect(await ana.fiches(projectId)).toEqual(['Titre de Dan']);

  const changes = teamChangesOf(dan.s);
  const { register } = changes;
  const { deviceId } = register.writer()!;
  const act = changes.act.bind(changes);
  const received = register.received.bind(register);
  const calcul = TeamState.prototype as unknown as { isLate: () => boolean };
  const { isLate } = calcul;
  if (tait) {
    changes.act = (...a: Parameters<typeof act>) => {
      register.received = (scope) => (scope === 'team' ? Object.fromEntries(Object.entries(received(scope)).filter(([id]) => id === deviceId)) : received(scope));
      try {
        return act(...a);
      } finally {
        register.received = received;
      }
    };
    // Un autre logiciel ne se croirait pas sorti pour autant, et enverrait quand même.
    calcul.isLate = () => false;
  }
  await passage(dan).finally(() => void (calcul.isLate = isLate));
  changes.act = act;
  expect(dernierLot(dan)).toBe(1);
  await passage(dan);
  await tours(3, ana, cy);
  const zoe = await ordinateur('Zoé');
  await admet(ana, zoe);
  await ana.call('team.setAccess', { projectId, memberId: (await membre(zoe)).id, access });
  await tours(4, ana, zoe, cy);
  expect(await ana.fiches(projectId)).toEqual([tait ? 'Avant' : 'Titre de Dan']);
  expect(await zoe.fiches(projectId)).toEqual(await ana.fiches(projectId));
}, 200_000);
