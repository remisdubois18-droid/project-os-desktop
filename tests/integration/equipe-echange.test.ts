/** Boucle d'échange de l'équipe (D-534) : deux Espaces de travail réels, un dossier partagé, et un journal des lots tenu en mémoire. */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { getEventListeners } from 'node:events';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { EXCHANGE_TIMES, settleTeamExchange, teamExchangeOf } from '../../src/backend/modules/team/transport/exchange';
import { TEAM_FOLDER_CAUSES, TeamFolderAway } from '../../src/backend/modules/team/transport/folder/causes';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { TEAM_WATCH, type FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import type { OutgoingLots, OwnLots, TeamLedger } from '../../src/backend/modules/team/transport/ledger';
import { lookAtTeamPlace, storeTeamPlace, teamPlaceOf } from '../../src/backend/modules/team/transport/place';
import { sharedFolders } from '../../src/backend/shared/folders';
import type { TeamExchangeView } from '../../src/core/contracts/api/team';
import type { TeamHead, TeamTransport } from '../../src/core/contracts/team';
import { testEnv, type TestEnv } from '../helpers/backend';
import { empreinte, jamais, lot, octets, textes } from '../helpers/equipe-dossier';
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
  Object.assign(EXCHANGE_TIMES, { soonMs: 3600_000, againMs: 3600_000, openMs: 3600_000, retryMs: 3600_000 });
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

  it('longue réception arrêtée en route : dit où elle en est, et reprend sans rien relire', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.tranche = 1_000;
    a.journal.ecrit(1_000);
    await a.echange.now();
    const vus: (TeamExchangeView['incoming'] | null)[] = [];
    const debuts: number[] = [];
    const recevoir = b.journal.receive.bind(b.journal);
    b.journal.receive = (scope, de, from, envois) => {
      debuts.push(from);
      vus.push(b.echange.view().incoming ?? null);
      if (debuts.length === 3) throw new Error('arrêt');
      recevoir(scope, de, from, envois);
    };
    await b.echange.now();
    expect(vus).toEqual([null, { done: 50, total: 1_000 }, { done: 100, total: 1_000 }]);
    expect(b.journal.de(A)).toHaveLength(100);
    await b.echange.now();
    // Des parts de 50 lots (D-1323) ; la troisième, arrêtée, est la seule relue.
    expect(debuts).toEqual([1, 51, 101, ...Array.from({ length: 18 }, (_, i) => 101 + i * 50)]);
    expect(textes(b.journal.de(A))).toEqual(textes(a.journal.miens.team!));
    expect(b.echange.view().incoming).toBeUndefined();
  });

  it('part tout seul après un geste, et l’autre est prévenu', async () => {
    Object.assign(EXCHANGE_TIMES, { soonMs: 10, againMs: 10, openMs: 10 });
    TEAM_WATCH.everyMs = 50;
    const [a, b] = [await poste('a', A), await poste('b', B)];
    await expect.poll(() => a.echange.view().lastOkAt, { timeout: 10_000 }).not.toBeNull();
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
    expect(await a.passe()).toMatchObject({ place: null, toSend: 1, problem: { kind: 'other', message: expect.stringContaining('Montrez le dossier partagé') } });
  });
});

/** Transport d'un poste, dont un geste est remplacé ou suivi. */
type Interne = { transport: TeamTransport; timers: { any?: { at: number }; send?: { at: number } }; failures: number };
const interne = (p: { echange: unknown }) => p.echange as Interne;
const enregistre = (p: { session: BackendApp['currentSession'] }) =>
  p.session!.tx(() => void p.session!.record({ projectId: null, entityKind: 'workspace', entityId: p.session!.info.id, action: 'updated' }));
/** `ordinaire` : le vrai geste. */
function detourne<K extends 'read' | 'acknowledge' | 'heads'>(p: { echange: unknown }, geste: K, faire: (ordinaire: TeamTransport[K]) => TeamTransport[K]): void {
  const t = interne(p).transport;
  t[geste] = faire(t[geste].bind(t) as TeamTransport[K]);
}

describe('rythme', () => {
  it('nouveauté arrivée pendant un passage : un autre le suit', async () => {
    Object.assign(EXCHANGE_TIMES, { soonMs: 20, againMs: 20 });
    const [a, b] = [await poste('a', A), await poste('b', B)];
    detourne(b, 'acknowledge', (dire) => async (...args) => {
      if (a.journal.miens.team === undefined) {
        a.journal.ecrit(1);
        await a.echange.now();
        b.echange.soon();
        await new Promise((fait) => setTimeout(fait, 50));
      }
      return dire(...args);
    });
    await b.passe();
    await expect.poll(() => b.journal.de(A).length, { timeout: 5_000 }).toBe(1);
  });

  it('lot annoncé mais pas encore visible : relu bientôt, sans autre nouveauté', async () => {
    Object.assign(EXCHANGE_TIMES, { soonMs: 20, againMs: 20 });
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(1);
    await a.passe();
    let caches = 2;
    detourne(b, 'read', (lire) => (...args) => (caches-- > 0 ? Promise.resolve([]) : lire(...args)));
    await b.passe();
    await expect.poll(() => b.journal.de(A).length, { timeout: 5_000 }).toBe(1);
  });

  it('échec après une réception : le prochain essai reste prévu', async () => {
    Object.assign(EXCHANGE_TIMES, { soonMs: 20, againMs: 20, retryMs: 300 });
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(1);
    await a.passe();
    let echecs = 1;
    detourne(b, 'acknowledge', (dire) => (...args) => {
      enregistre(b);
      return echecs-- > 0 ? Promise.reject(new TeamFolderAway('noAnswer')) : dire(...args);
    });
    expect((await b.passe()).problem?.kind).toBe('unreachable');
    b.journal.ecrit(1);
    await expect.poll(() => b.echange.view(), { timeout: 5_000 }).toMatchObject({ toSend: 0, problem: null });
  });

  it('portée bloquée : les essais s’espacent, les autres portées passent', async () => {
    Object.assign(EXCHANGE_TIMES, { soonMs: 20, againMs: 20 });
    const [a, faussaire] = [await poste('a', A), await poste('f', A)];
    faussaire.journal.ecrit(1);
    await faussaire.passe();
    let passages = 0;
    detourne(a, 'heads', (lire) => (...args) => ((passages += 1), lire(...args)));
    a.journal.ecrit(1);
    await a.passe();
    await new Promise((fait) => setTimeout(fait, 1_000));
    expect(passages).toBeLessThan(9);
    a.journal.ecrit(1, 'admins');
    enregistre(a);
    await expect.poll(() => a.journal.deposes.admins, { timeout: 5_000 }).toBe(1);
  });

  it('fermeture pendant un passage : le dernier geste part aussi', async () => {
    const a = await poste('a', A);
    a.journal.ecrit(1);
    detourne(a, 'acknowledge', (dire) => (...args) => {
      if (a.journal.miens.team!.length === 1) a.journal.ecrit(1);
      return dire(...args);
    });
    void a.echange.now();
    await settleTeamExchange(a.session, false);
    expect(a.journal.deposes.team).toBe(2);
  });

  it('un seul signal pour toute la séance : rien ne s’y accumule', async () => {
    const a = await poste('a', A);
    const { signal } = (a.echange as unknown as { stopped: AbortController }).stopped;
    for (let i = 0; i < 3; i++) await a.passe();
    expect(getEventListeners(signal, 'abort')).toEqual([]);
  });
});

describe('fautes dans le dossier', () => {
  it('le dossier fautif d’un ordinateur n’arrête pas les autres', async () => {
    const [a, b, c] = [await poste('a', A), await poste('b', B), await poste('c', C)];
    for (const p of [a, b]) {
      p.journal.ecrit(1);
      await p.passe();
    }
    rmSync(join(partage, TEAM_DIR, A, 'team'), { recursive: true });
    symlinkSync(env.root, join(partage, TEAM_DIR, A, 'team'), 'junction');
    c.journal.ecrit(1);
    expect(await c.passe()).toMatchObject({ toSend: 0, problem: { kind: 'damaged' } });
    expect(c.journal.de(B)).toHaveLength(1);
  });

  it.each([
    ['au milieu, manquant', 'team', 2, 'manque'],
    ['au milieu, portée d’un projet', 'admins', 2, 'manque'],
    ['le premier, manquant', 'team', 1, 'manque'],
    ['le premier, portée d’un projet', 'admins', 1, 'manque'],
    ['le dernier, vide', 'team', 4, 'vide'],
    ['le dernier, manquant', 'admins', 4, 'manque'],
  ])('un de ses lots : %s, il est remis par son auteur', async (_cas, scope, n, faute) => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.tranche = 1;
    a.journal.ecrit(4, scope);
    await a.passe();
    const fichier = join(partage, TEAM_DIR, A, scope, `lots-${String(n).padStart(10, '0')}-${String(n).padStart(10, '0')}.lots`);
    if (faute === 'vide') writeFileSync(fichier, '');
    else rmSync(fichier);
    a.echange.start({ teamId: EQUIPE, deviceId: A, ledger: a.journal });
    expect(await a.passe()).toMatchObject({ toSend: 0, problem: null });
    await b.passe();
    expect(textes(b.journal.de(A, scope))).toEqual(textes(a.journal.miens[scope]!));
  });

  it('dernier lot abîmé après un ménage : remis, sans redemander ce qui est parti', async () => {
    const a = await poste('a', A);
    a.journal.tranche = 1;
    a.journal.ecrit(5, 'admins');
    await a.passe();
    await interne(a).transport.retire('admins', 2, jamais);
    writeFileSync(join(partage, TEAM_DIR, A, 'admins', 'lots-0000000005-0000000005.lots'), '');
    a.echange.start({ teamId: EQUIPE, deviceId: A, ledger: a.journal });
    expect(await a.passe()).toMatchObject({ toSend: 0, problem: null });
    const [tete] = await interne(await poste('b', B)).transport.heads(jamais);
    expect(tete).toMatchObject({ first: 3, seq: 5, sha256: empreinte(a.journal.miens.admins![4]!) });
  });

  it('sa fiche changée par un autre, remise à une ancienne ou abîmée : refaite d’après ses fichiers', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    a.journal.ecrit(1);
    await a.passe();
    const fiche = join(partage, TEAM_DIR, A, 'ou-j-en-suis.json');
    const ancienne = JSON.parse(readFileSync(fiche, 'utf8')) as { n: number; scopes: { team: { sha256: string } } };
    a.journal.ecrit(1);
    await a.passe();
    const juste = { seq: 2, sha256: empreinte(a.journal.miens.team![1]!) };
    const vue = async () => (await interne(b).transport.heads(jamais)).find((h) => h.deviceId === A);
    writeFileSync(fiche, JSON.stringify({ ...ancienne, n: 50 }));
    expect(await vue()).toMatchObject({ seq: 1 });
    await a.passe();
    expect(await vue()).toMatchObject(juste);
    writeFileSync(fiche, 'abîmée');
    await a.passe();
    expect(await vue()).toMatchObject(juste);
    const { scopes, ...reste } = JSON.parse(readFileSync(fiche, 'utf8')) as typeof ancienne;
    writeFileSync(fiche, JSON.stringify({ ...reste, scopes: { team: { ...scopes.team, sha256: 'f'.repeat(64) } } }));
    a.echange.start({ teamId: EQUIPE, deviceId: A, ledger: a.journal });
    a.journal.ecrit(1);
    expect(await a.passe()).toMatchObject({ toSend: 0, problem: null });
  });

  it('contenu : l’exemplaire faux ne cache pas le bon', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    const ref = { scope: 'admins', kind: 'file', name: 'c' } as const;
    await interne(a).transport.putBlob(ref, Buffer.from('faux'), jamais);
    await interne(b).transport.putBlob(ref, Buffer.from('juste'), jamais);
    const lu = await (interne(b).transport as FolderTransport).getBlob(ref, jamais, (x) => Buffer.from(x).toString() === 'juste');
    expect(Buffer.from(lu!).toString()).toBe('juste');
  });

  it('contenu : un exemplaire tenu ou démesuré ne cache pas le bon, et n’est dit que faute de mieux', async () => {
    const [a, b, c] = [await poste('a', A), await poste('b', B), await poste('c', C)];
    const ref = { scope: 'team', kind: 'join', name: 'demande' } as const;
    await interne(a).transport.putBlob(ref, Buffer.from('tenu'), jamais);
    const fichier = (id: string) => join(partage, TEAM_DIR, id, 'team', 'entrees', 'c-demande.bin');
    await interne(b).transport.putBlob(ref, Buffer.from('gros'), jamais);
    truncateSync(fichier(B), 300 * 1024 * 1024);
    const muet = new PartageMuet(partage);
    try {
      sharedFolders.stopAll();
      sharedFolders.useProgram(muet.launch);
      let apportes = 0;
      muet.codeRefus = 'EACCES';
      // Premier exemplaire refusé : celui de A, premier dans l'ordre.
      muet.refus = (geste) => geste === 'bring' && ++apportes === 1;
      await expect(interne(c).transport.getBlob(ref, jamais)).rejects.toMatchObject({ reason: 'away', why: 'noAccess' });
      expect(apportes).toBe(1);
      await interne(c).transport.putBlob(ref, Buffer.from('juste'), jamais);
      apportes = 0;
      expect(Buffer.from((await interne(c).transport.getBlob(ref, jamais))!).toString()).toBe('juste');
      expect(apportes).toBe(2);
    } finally {
      muet.retire();
    }
    await expect(interne(c).transport.putBlob(ref, Buffer.alloc(8 * 1024 * 1024 + 1), jamais)).rejects.toMatchObject({ details: { reason: 'tooBig' } });
  });

  it('fichier d’un seul ordinateur refusé après les lots : les échanges ne sont pas arrêtés', async () => {
    const a = await poste('a', A);
    const journal = a.journal as TeamLedger;
    journal.tend = () => Promise.reject(new TeamFolderAway('noAccess'));
    a.journal.ecrit(1);
    expect(await a.passe()).toMatchObject({ toSend: 0, problem: { kind: 'unreachable' } });
    expect(interne(a).failures).toBe(0);
  });

  it('dernier signe des autres, sans réseau', async () => {
    const [a, b] = [await poste('a', A), await poste('b', B)];
    await b.passe();
    expect(a.echange.lastSeenAt(B)).toBeNull();
    await a.passe();
    expect(a.echange.lastSeenAt(B)).toMatch(/^\d{4}-/);
  });

  it('création de l’équipe arrêtée en route : elle se reprend', async () => {
    mkdirSync(join(partage, TEAM_DIR));
    writeFileSync(join(partage, TEAM_DIR, 'equipe.json'), '');
    const a = await poste('a', A);
    expect(await a.passe()).toMatchObject({ problem: null });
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
