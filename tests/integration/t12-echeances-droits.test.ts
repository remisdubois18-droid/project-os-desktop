/**
 * T12c (UC-36, UC-37) — droits d'une règle d'échéance, comptes à lecture limitée, lecture du Journal. Le tour de l'écran lit les droits **sans trace** : un compte qui
 * ne lit pas le projet entier ne fait rien, ne dit rien et ne laisse aucun refus au Journal ; `rule.listFired` et `rule.claimFired` donnent **le même refus** que le
 * projet ait des règles, n'en ait pas ou n'existe pas ; aucune phrase d'une exécution d'échéance ne renseigne un compte qui ne lit pas la carte (ni nom de règle,
 * ni titre, ni nom de colonne ou d'étiquette, ni nombre, ni date). Horloge injectée (2026-03-10).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { spy } from './t11-exec-montage';
import { addRule, dueRule, firedOf, setDue, setup, tour, TODAY, type RulesWorld } from './t12-echeances-montage';

let w: RulesWorld;
let ownerId: string;
const WS = { kind: 'workspace' } as const;
const RULE_NAME = 'RÈGLE-ÉCHÉANCE-CONFIDENTIELLE-4417';
const SECRET_TITLE = 'Carte cachée 4417';
const readObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId } });
const writeObject = (objectId: string): AccessPermission => ({ grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'object', objectId } });
const readGroup = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g as never, nature: 'read' }, scope: WS });
const app = (): BackendApp => w.app;

async function member(name: string, permissions: AccessPermission[]) {
  await app().call('access.selectAccount', { accountId: ownerId });
  const acc = await app().call('access.createAccount', { name });
  const role = await app().call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app().call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  await app().call('access.selectAccount', { accountId: acc.id });
  return acc;
}
/** Le droit lu sans trace, comme le fait l'écran (`readProjectRights`) : « selon l'élément » compte pour « non ». */
async function okFor(projectId: string): Promise<(m: string) => boolean> {
  const mine = await app().call('access.myPermissions', { projectId });
  const granted = new Set(mine.capabilities.filter((c) => c.decision === 'always' || c.decision === 'granted').map((c) => c.method));
  return (m) => granted.has(m);
}
const refusal = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    const x = e as { code?: string; message?: string };
    return `${x.code}|${x.message}`;
  }
};
/** Même refus (code et permission refusée) ; seul le nom du projet que le compte voit ou non diffère dans la phrase du noyau, comme pour toute méthode. */
const norm = (t: string | null) => (t ?? '').replace(/sur (le projet «[^»]*»|l’espace \([^)]*\))/, 'sur <cible>');
const claimParams = (projectId: string, ruleId: string, itemId: string) => ({ projectId, ruleId, itemId, fireKey: `${TODAY}:today`, today: TODAY });

let openId: string;
let secretId: string;
let ruleId: string;
let emptyProjectId: string;
let def: MethodDefinition;

beforeEach(async () => {
  w = await setup(2);
  openId = w.items[0]!.id;
  const secret = await w.app.call('items.create', { projectId: w.projectId, typeKey: 'action', title: SECRET_TITLE, fields: { echeance: TODAY } });
  secretId = secret!.id;
  await setDue(w.app, openId, TODAY);
  ruleId = await addRule(w.app, w.projectId, RULE_NAME, dueRule({ kind: 'dueToday' }, [{ kind: 'comment', text: 'Pour aujourd’hui' }, { kind: 'label', mode: 'add', label: w.urgent }]));
  emptyProjectId = (await w.app.call('projects.create', { name: 'Sans règle', methodKey: 'essai.libre' })).id;
  def = (await w.app.call('projects.get', { id: w.projectId })).method.definition as MethodDefinition; // l'écran a déjà la méthode du projet qu'il affiche
  ownerId = (await w.app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
});
afterEach(() => w.env.cleanup());

describe('T12c : droits des règles d’échéance (équipe)', () => {
  it('le propriétaire lit les marques, réclame et fait agir ; le Journal garde les lignes de T12a, sans nom sur la carte', async () => {
    const r = await tour(w, { def, ok: await okFor(w.projectId), solo: false });
    expect(r.lines).toEqual(['Des règles d’échéance ont agi sur 2 cartes.']);
    expect(firedOf(w.app)).toHaveLength(2);
    const lines = await w.app.call('history.list', { projectId: w.projectId, limit: 500 });
    const onCard = lines.filter((e) => e.action === 'rules.fired');
    expect(onCard.map((e) => e.entityId).sort()).toEqual([openId, secretId].sort());
    for (const e of onCard) expect(e.data).toEqual({ summary: 'Une règle automatique a agi sur cette carte' });
    expect(lines.filter((e) => e.action === 'rules.applied').map((e) => (e.data as { Règle: string }).Règle)).toEqual([RULE_NAME, RULE_NAME]);
  });

  it.each([
    ['lecteur d’un seul objet', () => [readObject(openId)]],
    ['écrivain d’un seul objet', () => [writeObject(openId)]],
    ['compte qui ne lit que l’historique', () => [readGroup('history')]],
    ['compte sans aucun droit', () => []],
  ] as const)('%s : le tour ne fait rien, ne dit rien, ne tente aucun appel refusé et ne laisse aucune ligne de refus', async (_label, perms) => {
    await member('Léa', perms());
    const ok = await okFor(w.projectId);
    const before = JSON.stringify(await app().call('history.list', { projectId: w.projectId, limit: 500 }).catch(() => []));
    const eventsBefore = w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const s = spy(w.app);
    expect(await tour(w, { def, call: s.call, ok, solo: false })).toEqual({ lines: [], wrote: false });
    for (const m of ['rule.claimFired', 'rule.begin', 'rule.finish', 'rule.skip', 'comment.add', 'label.attach', 'board.placeCard', 'board.archiveCards']) expect(s.count(m), m).toBe(0);
    expect(w.app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(eventsBefore); // pas une ligne de refus
    expect(firedOf(w.app)).toEqual([]);
    expect(JSON.stringify(await app().call('history.list', { projectId: w.projectId, limit: 500 }).catch(() => []))).toBe(before);
  });

  it('lire et réclamer : même refus que le projet ait des règles, n’en ait pas ou n’existe pas ; rien d’écrit', async () => {
    await member('Léa', [readObject(openId)]);
    const ghost = '00000000-0000-4000-8000-0000000000ab';
    const list = [await refusal(app().call('rule.listFired', { projectId: w.projectId })), await refusal(app().call('rule.listFired', { projectId: emptyProjectId })), await refusal(app().call('rule.listFired', { projectId: ghost }))];
    expect(list[0]).toMatch(/^FORBIDDEN/);
    expect(new Set(list.map(norm)).size).toBe(1);
    const claim = [
      await refusal(app().call('rule.claimFired', claimParams(w.projectId, ruleId, openId))),
      await refusal(app().call('rule.claimFired', claimParams(emptyProjectId, ruleId, openId))),
      await refusal(app().call('rule.claimFired', claimParams(ghost, ghost, ghost))),
    ];
    expect(claim[0]).toMatch(/^FORBIDDEN/);
    expect(new Set(claim.map(norm)).size).toBe(1);
    expect(firedOf(w.app)).toEqual([]);
  });

  it('écrivain d’un seul objet : réclamer pour une autre carte est refusé comme pour une carte inexistante (le droit est celui du projet)', async () => {
    await member('Max', [writeObject(openId)]);
    const forOther = await refusal(app().call('rule.claimFired', claimParams(w.projectId, ruleId, secretId)));
    const forGhost = await refusal(app().call('rule.claimFired', claimParams(w.projectId, ruleId, '00000000-0000-4000-8000-0000000000cd')));
    expect(forOther).toMatch(/^FORBIDDEN/);
    expect(norm(forOther)).toBe(norm(forGhost));
    expect(firedOf(w.app)).toEqual([]);
  });
});

describe('T12c : Journal d’une exécution d’échéance et lecture partielle (leçon 1)', () => {
  it('compte qui lit une seule carte : voit « une règle automatique a agi » sur elle, sans nom de règle, sans titre caché, sans nombre ni date ; le portefeuille ne cite rien', async () => {
    await app().call('access.selectAccount', { accountId: ownerId });
    await tour(w, { def, ok: await okFor(w.projectId), solo: false });
    await member('Léa', [readObject(openId), readGroup('history'), readGroup('portfolio')]);
    const lines = await app().call('history.list', { projectId: w.projectId, limit: 500 });
    const dump = JSON.stringify(lines);
    for (const secret of [RULE_NAME, SECRET_TITLE, ruleId, secretId]) expect(dump).not.toContain(secret);
    expect(lines.filter((e) => e.action === 'rules.applied' || e.action === 'rules.created')).toEqual([]);
    const onCard = lines.filter((e) => e.entityId === openId && e.action.startsWith('rules.'));
    expect(onCard.map((e) => (e.data as { summary: string }).summary)).toEqual(['Une règle automatique a agi sur cette carte']);
    for (const e of onCard) expect(JSON.stringify(e.data)).not.toMatch(/\d|Règle/);
    const portfolio = JSON.stringify(await app().call('portfolio.overview', { today: TODAY }));
    for (const secret of [RULE_NAME, SECRET_TITLE]) expect(portfolio).not.toContain(secret);
  });

  it('une marque ne sort que par rule.listFired, réservé à qui lit le projet entier : le journal brut n’en porte aucune trace', async () => {
    await tour(w, { def, ok: await okFor(w.projectId), solo: false });
    const all = JSON.stringify(await app().call('history.list', { projectId: w.projectId, limit: 500 }));
    expect(all).not.toContain(`${TODAY}:today`);
    expect(all).not.toContain('rule_fired');
    expect(all).not.toContain('fireKey');
  });
});
