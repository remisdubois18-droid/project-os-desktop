/** Boucle d'échange de l'équipe (D-534) : deux Espaces de travail réels, un dossier partagé, et un journal des lots tenu en mémoire. */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { EXCHANGE_TIMES, settleTeamExchange, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_FOLDER_CAUSES } from '../../src/backend/modules/team/transport/folder/causes';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { TEAM_WATCH } from '../../src/backend/modules/team/transport/folder/transport';
import type { OutgoingLots, OwnLots, TeamLedger } from '../../src/backend/modules/team/transport/ledger';
import { lookAtTeamPlace, storeTeamPlace, teamPlaceOf } from '../../src/backend/modules/team/transport/place';
import { sharedFolders } from '../../src/backend/shared/folders';
import type { TeamExchangeView } from '../../src/core/contracts/api/team';
import type { TeamHead } from '../../src/core/contracts/team';
import { testEnv, type TestEnv } from '../helpers/backend';
import { empreinte, lot, octets, textes } from '../helpers/equipe-dossier';
import { PartageMuet } from '../helpers/partage-muet';

const EQUIPE = '10000000-0000-4000-8000-000000000001';
const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const B = 'bbbbbbbb-0000-4000-8000-000000000002';
const C = 'cccccccc-0000-4000-8000-000000000003';

/** Journal des lots d'un ordinateur, sans base ni clé. `nom` : qui écrit, lisible dans chaque lot. */
class Journal implements TeamLedger {
  readonly miens: Record<string, Uint8Array[]> = {};
  readonly deposes: Record<string, number> = {};
  readonly recus: Record<string, Record<string, Uint8Array[]>> = {};
  readonly instantanes: string[] = [];
  copies = 0;
  /** Lots par envoi. */
  tranche = 100;

  constructor(readonly nom: string, private readonly deviceId: string) {}

  ecrit(n: number, scope = 'team', nom = this.nom): void {
    const liste = (this.miens[scope] ??= []);
    for (let i = 0; i < n; i++) liste.push(lot(liste.length + 1, nom));
  }
  de(deviceId: string, scope = 'team'): Uint8Array[] {
    return this.recus[scope]?.[deviceId] ?? [];
  }

  outgoing(): OutgoingLots[] {
    if (this.copies > 0) return [];
    return Object.entries(this.miens).flatMap(([scope, tous]) => {
      const fait = this.deposes[scope] ?? 0;
      return tous.length > fait ? [{ scope, from: fait + 1, envelopes: tous.slice(fait, fait + this.tranche) }] : [];
    });
  }
  deposited(scope: string, last: number): void {
    this.deposes[scope] = last;
  }
  rewind(scope: string, last: number): void {
    this.deposes[scope] = last;
  }
  own(): Record<string, OwnLots> {
    return Object.fromEntries(Object.entries(this.miens).map(([scope, tous]) => {
      const fait = this.deposes[scope] ?? 0;
      return [scope, { made: tous.length, deposited: fait, sha256: fait === 0 ? null : empreinte(tous[fait - 1]!) }];
    }));
  }
  compare(scope: string, from: number, envelopes: readonly Uint8Array[]): 'same' | 'forked' | 'foreign' {
    const autres = envelopes.filter((e, i) => this.miens[scope]?.[from - 1 + i] === undefined || octets(e) !== octets(this.miens[scope][from - 1 + i]!));
    if (autres.length === 0) return 'same';
    if (!autres.some((e) => Buffer.from((JSON.parse(Buffer.from(e).toString()) as { data: string }).data, 'base64').toString().includes(` de ${this.nom} `))) return 'foreign';
    this.copies += 1;
    return 'forked';
  }
  next(head: TeamHead): number | null {
    const dernier = this.de(head.deviceId, head.scope).length;
    return head.deviceId === this.deviceId || head.seq <= dernier || this.instantanes.includes(head.deviceId) ? null : dernier + 1;
  }
  receive(scope: string, deviceId: string, from: number, envelopes: readonly Uint8Array[]): void {
    const liste = ((this.recus[scope] ??= {})[deviceId] ??= []);
    expect(from).toBe(liste.length + 1);
    liste.push(...envelopes);
  }
  needsSnapshot(head: TeamHead): void {
    this.instantanes.push(head.deviceId);
  }
  received(): Record<string, Record<string, number>> {
    return Object.fromEntries(Object.entries(this.recus).map(([scope, par]) => [scope, Object.fromEntries(Object.entries(par).map(([id, l]) => [id, l.length]))]));
  }
  counts(): { toSend: number; waiting: number } {
    return { toSend: Object.entries(this.miens).reduce((n, [scope, l]) => n + l.length - (this.deposes[scope] ?? 0), 0), waiting: 0 };
  }
}

let env: TestEnv;
let partage: string;
const DUREES = { ...EXCHANGE_TIMES };
beforeEach(() => {
  env = testEnv();
  partage = join(env.root, 'partage');
  mkdirSync(partage);
  // Rien ne part tout seul : chaque essai dit quand.
  Object.assign(EXCHANGE_TIMES, { soonMs: 3600_000, openMs: 3600_000, retryMs: 3600_000 });
  TEAM_WATCH.everyMs = 3600_000;
});
afterEach(() => {
  env.cleanup();
  Object.assign(EXCHANGE_TIMES, DUREES);
  TEAM_WATCH.everyMs = 10_000;
});

async function poste(nom: string, deviceId: string, sans = false) {
  const app = env.makeApp({ settingsDir: join(env.root, `reglages-${nom}`) });
  await app.call('workspace.create', { directory: join(env.workspacesDir, nom), name: nom });
  const session = app.currentSession!;
  const journal = new Journal(nom, deviceId);
  if (!sans) {
    const vu = await lookAtTeamPlace(partage, session.info.directory, EQUIPE);
    storeTeamPlace(app.settings, session.info.id, { teamId: EQUIPE, folder: vu.folder, real: vu.real, lastOkAt: null });
  }
  const echange = teamExchangeOf(session, app.settings);
  echange.start({ teamId: EQUIPE, deviceId, ledger: journal });
  return { app, session, journal, echange, passe: () => appel<TeamExchangeView>(app, 'team.exchangeNow') };
}
async function appel<T>(app: BackendApp, method: string, params: unknown = {}): Promise<T> {
  const r = await app.invoke(method, params);
  if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
  return r.data as T;
}

describe('échanges entre deux ordinateurs', () => {
  it('chacun reçoit les lots de l’autre, une fois et dans l’ordre', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(250);
    a.journal.ecrit(3, 'admins');
    b.journal.ecrit(2);
    expect(await appel(a.app, 'team.exchange')).toMatchObject({ toSend: 253, lastOkAt: null, running: false });
    expect(await a.passe()).toMatchObject({ toSend: 0, problem: null, running: false, place: { kind: 'folder', folderPath: partage }, lastOkAt: expect.any(String) });
    await b.passe();
    await a.passe();
    await a.passe();
    expect(textes(b.journal.de(A))).toEqual(textes(a.journal.miens.team!));
    expect(textes(b.journal.de(A, 'admins'))).toEqual(textes(a.journal.miens.admins!));
    expect(textes(a.journal.de(B))).toEqual(textes(b.journal.miens.team!));
  });

  it('part tout seul après un geste, et l’autre est prévenu', async () => {
    Object.assign(EXCHANGE_TIMES, { soonMs: 10, openMs: 10 });
    TEAM_WATCH.everyMs = 50;
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(1);
    a.session.tx(() => void a.session.record({ projectId: null, entityKind: 'workspace', entityId: a.session.info.id, action: 'updated' }));
    await expect.poll(() => b.journal.de(A).length, { timeout: 10_000 }).toBe(1);
  });

  it('attend la fin d’une opération en plusieurs étapes avant de toucher à la base', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(1);
    await a.passe();
    b.session.beginBatch();
    const passage = b.echange.now();
    // Dans l'opération elle-même, la réponse vient sans attendre.
    expect(await passage).toMatchObject({ toSend: 0 });
    const fond = (b.echange as unknown as { run(): Promise<void> }).run();
    await new Promise((fait) => setTimeout(fait, 400));
    expect(b.journal.de(A)).toEqual([]);
    b.session.abortBatch();
    await fond;
    expect(b.journal.de(A)).toHaveLength(1);
  });

  it('à la fermeture, dépose ce qui reste', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(1);
    await a.app.settleModules();
    await b.passe();
    expect(b.journal.de(A)).toHaveLength(1);
    await expect(settleTeamExchange(b.session, true)).resolves.toBeUndefined();
  });
});

describe('pannes', () => {
  it('dossier absent : dit pourquoi et depuis quand, garde les lots, reprend au retour', async () => {
    const a = await poste('a', A);
    a.journal.ecrit(1);
    await a.passe();
    renameSync(partage, `${partage}-ailleurs`);
    a.journal.ecrit(1);
    const panne = await a.passe();
    expect(panne).toMatchObject({ toSend: 1, problem: { kind: 'unreachable', message: TEAM_FOLDER_CAUSES.gone } });
    expect((await a.passe()).problem?.since).toBe(panne.problem?.since);
    expect(panne.lastOkAt).not.toBeNull();
    // Un point de montage vide n'est pas rempli.
    mkdirSync(partage);
    expect((await a.passe()).problem?.message).toBe(TEAM_FOLDER_CAUSES.noTeam);
    expect(existsSync(join(partage, TEAM_DIR))).toBe(false);
    rmSync(partage, { recursive: true });
    renameSync(`${partage}-ailleurs`, partage);
    expect(await a.passe()).toMatchObject({ toSend: 0, problem: null });
  });

  it('serveur muet : l’écran a sa réponse, le passage continue', async () => {
    const muet = new PartageMuet(partage);
    const a = await poste('a', A);
    try {
      sharedFolders.stopAll();
      sharedFolders.useProgram(muet.launch);
      muet.muet = true;
      EXCHANGE_TIMES.answerMs = 200;
      a.journal.ecrit(1);
      expect(await a.passe()).toMatchObject({ running: true, toSend: 1 });
      expect(await appel(a.app, 'team.exchange')).toMatchObject({ running: true });
    } finally {
      muet.retire();
    }
  });

  it('le lot abîmé d’un ordinateur n’arrête pas ceux des autres', async () => {
    const [a, b, c] = [await poste('a', A), await poste('b', B), await poste('c', C)];
    for (const p of [a, b]) {
      p.journal.ecrit(1);
      await p.passe();
    }
    writeFileSync(join(partage, TEAM_DIR, A, 'team', 'lots-0000000001-0000000001.lots'), 'abîmé');
    c.journal.ecrit(1);
    expect(await c.passe()).toMatchObject({ toSend: 0, problem: { kind: 'damaged' } });
    expect(c.journal.de(B)).toHaveLength(1);
    expect(c.journal.de(A)).toEqual([]);
  });

  it('dossier restauré d’une ancienne copie : les lots perdus sont remis', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(1);
    await a.passe();
    a.journal.ecrit(1);
    await a.passe();
    rmSync(join(partage, TEAM_DIR, A, 'team', 'lots-0000000002-0000000002.lots'));
    a.echange.start({ teamId: EQUIPE, deviceId: A, ledger: a.journal });
    expect(await a.passe()).toMatchObject({ problem: null, toSend: 0 });
    await b.passe();
    expect(b.journal.de(A)).toHaveLength(2);
  });

  it('base restaurée : l’identité copiée est reconnue, même sans rien de neuf à envoyer', async () => {
    const a = await poste('a', A);
    a.journal.ecrit(3);
    await a.passe();
    const restaure = new Journal('a', A);
    restaure.ecrit(2);
    restaure.deposes.team = 2;
    a.echange.start({ teamId: EQUIPE, deviceId: A, ledger: restaure });
    await a.passe();
    expect(restaure.copies).toBe(1);
  });

  it('quelqu’un écrit à la place de cet ordinateur : son identité reste, et la panne est dite', async () => {
    const [a, faussaire] = [await poste('a', A), await poste('f', A)];
    faussaire.journal.ecrit(1);
    await faussaire.passe();
    a.journal.ecrit(1);
    expect(await a.passe()).toMatchObject({ toSend: 1, problem: { kind: 'damaged' } });
    expect(a.journal.copies).toBe(0);
  });

  it('lots partis au ménage : un instantané est demandé', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.tranche = 1;
    a.journal.ecrit(3, 'admins');
    await a.passe();
    await (a.echange as unknown as { transport: { retire(s: string, n: number, x: AbortSignal): Promise<void> } }).transport.retire('admins', 2, new AbortController().signal);
    await b.passe();
    expect(b.journal.instantanes).toEqual([A]);
  });

  it('sans dossier connu sur ce poste : rien n’est contacté, et l’écran le dit', async () => {
    const a = await poste('a', A, true);
    a.journal.ecrit(1);
    expect(await a.passe()).toMatchObject({ place: null, toSend: 1, problem: { kind: 'other', message: expect.stringContaining('Montrez où il est') } });
  });
});

describe('dossier montré', () => {
  const choisi = (app: BackendApp, methode: string, chemin: string) => app.call(methode as 'team.checkPlace', { folderPath: chemin });

  it('vide, déjà à une équipe, ou impossible avec sa raison', async () => {
    const a = await poste('a', A, true);
    expect(await choisi(a.app, 'team.checkPlace', partage)).toEqual({ state: 'empty', message: null });
    await lookAtTeamPlace(partage, a.session.info.directory, EQUIPE);
    expect(await choisi(a.app, 'team.checkPlace', partage)).toEqual({ state: 'team', message: null });
    expect(await choisi(a.app, 'team.checkPlace', join(partage, 'absent'))).toEqual({ state: 'unusable', message: TEAM_FOLDER_CAUSES.gone });
    expect(await choisi(a.app, 'team.checkPlace', join(a.session.info.directory, 'files'))).toEqual({ state: 'unusable', message: TEAM_FOLDER_CAUSES.inWorkspace });
    expect(await choisi(a.app, 'team.checkPlace', 'relatif')).toMatchObject({ state: 'unusable' });
  });

  it('dossier déplacé : adopté si c’est la même équipe, refusé sinon', async () => {
    const a = await poste('a', A);
    a.journal.ecrit(1);
    await a.passe();
    const autre = join(env.root, 'autre');
    mkdirSync(autre);
    await expect(choisi(a.app, 'team.movePlace', autre)).rejects.toMatchObject({ details: { cause: 'noTeam' } });
    await lookAtTeamPlace(autre, a.session.info.directory, C);
    await expect(choisi(a.app, 'team.movePlace', autre)).rejects.toMatchObject({ details: { cause: 'otherTeam' } });
    const neuf = join(env.root, 'neuf');
    renameSync(partage, neuf);
    expect(await choisi(a.app, 'team.movePlace', neuf)).toMatchObject({ place: { folderPath: neuf }, problem: null });
    expect(teamPlaceOf(a.app.settings, a.session.info.id, EQUIPE)).toMatchObject({ folder: neuf });
  });
});
