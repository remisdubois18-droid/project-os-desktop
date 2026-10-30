/**
 * F3 étape 6b — leçon 1 (résumé d'événement) : après chaque geste du relais, l'espace passe en équipe ; un compte à lecture
 * partielle ne lit, ni dans `portfolio.overview`, ni dans `history.list`, ni dans le Journal (`backup.auditQuery`), aucun texte des
 * événements de T3 (nom du destinataire, motif, date saisie) ; le propriétaire lit des libellés français, jamais ces textes
 * dans un résumé : le motif et le nom ne se lisent que dans `changes`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { call, relayKit, type RelayKit, type Station } from './f3-montage';
import { inspectAt, pathIn, takeAt } from './f3-retour-montage';

let kit: RelayKit;
afterEach(() => kit?.env.cleanup());

const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const NAME = 'Destinataire-CANARI-31';
const MOTIVE = 'Motif-CANARI-77';
const DATE = '2026-12-24';
const CANARIES = [NAME, MOTIVE, DATE];
const today = '2026-11-05';

/** Passe l'espace d'un poste en équipe, crée « Tia » (lit le portefeuille seulement), rend ce que chacun lit des événements. */
async function readings(s: Station): Promise<{ owner: Record<string, string>; tia: Record<string, string> }> {
  const owner = (await call(s.app, 'access.enableTeam', { confirm: true })).currentAccount;
  const acc = await call(s.app, 'access.createAccount', { name: 'Tia' });
  const role = await call(s.app, 'access.createRole', { name: 'Rôle de Tia', permissions: [group('portfolio')] });
  await call(s.app, 'access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  const read = async (): Promise<Record<string, string>> => {
    const out: Record<string, string> = {};
    const tryCall = async (key: string, m: string, p: unknown): Promise<void> => {
      try {
        out[key] = JSON.stringify(await call(s.app, m, p));
      } catch (e) {
        out[key] = `refusé:${(e as Error).message.length}`;
      }
    };
    await tryCall('portfolio', 'portfolio.overview', { today });
    await tryCall('history', 'history.list', { projectId: kit.seed.projectId, includeIncomingLinks: true });
    await tryCall('journal', 'backup.auditQuery', { limit: 200 });
    return out;
  };
  await call(s.app, 'access.selectAccount', { accountId: acc.id });
  const tia = await read();
  await call(s.app, 'access.selectAccount', { accountId: owner.id });
  return { owner: await read(), tia };
}

/** Résumés seuls (pas `changes`) : les champs `summary`, `subject`, `lastActivity.summary` des réponses. */
function summariesOf(json: string): string {
  const found: string[] = [];
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if (k === 'changes') continue;
        if (typeof x === 'string' && /summary|subject|label|description/i.test(k)) found.push(x);
        walk(x);
      }
    }
  };
  try {
    walk(JSON.parse(json));
  } catch {
    /* refus : pas de JSON */
  }
  return found.join('\n');
}

describe('F3 — résumé d’événement : aucun texte saisi hors de `changes`', () => {
  it('Paul : don, prolongation, reprise de la main — compte à lecture partielle et propriétaire', async () => {
    kit = await relayKit();
    await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: NAME, until: '2026-11-14' });
    await call(kit.paul.app, 'projectfile.extend', { projectId: kit.seed.projectId, until: DATE });
    await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: MOTIVE });
    const seen = await readings(kit.paul);
    for (const [key, text] of Object.entries(seen.tia)) for (const c of CANARIES) expect(text, `Tia ${key} ${c}`).not.toContain(c);
    for (const [key, text] of Object.entries(seen.owner)) expect(summariesOf(text), `propriétaire ${key}`).not.toMatch(new RegExp(CANARIES.join('|')));
    // Le propriétaire lit pourtant des libellés français, et le motif dans `changes` du Journal.
    expect(seen.owner.journal).toContain(MOTIVE);
    expect(seen.owner.journal).toMatch(/Projet donné|Main reprise|Date de fin/);
  });

  it('Marie : reprise sans accord (motif) et mise à jour par un retour — événements qui voyagent', async () => {
    kit = await relayKit();
    const ordinary = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
    await takeAt(pathIn(kit, ordinary), kit.marie, MOTIVE);
    const seen = await readings(kit.marie);
    for (const [key, text] of Object.entries(seen.tia)) for (const c of CANARIES) expect(text, `Tia ${key} ${c}`).not.toContain(c);
    for (const [key, text] of Object.entries(seen.owner)) expect(summariesOf(text), `propriétaire ${key}`).not.toMatch(new RegExp(CANARIES.join('|')));
    expect(seen.owner.history).toContain(MOTIVE); // le motif ne se lit que dans `changes`
    void inspectAt;
  });
});
