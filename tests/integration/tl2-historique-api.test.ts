/**
 * TL2, étape 5 (UC-37, lecture seulement) — `history.list` gagne un paramètre facultatif `kinds` (genres d'événement) filtré **dans la
 * requête, avant la borne** : un commentaire plus ancien que la page est trouvé ; `beforeSeq` enchaîne sans doublon ni trou ; une entrée
 * forgée est refusée en entier ; un compte qui ne lit pas la carte ne reçoit ni l'événement du commentaire, ni son texte, ni son
 * résumé, que le filtre soit actif ou non ; les liens entrants n'apparaissent pas avec `kinds: ['comment']` et restent inchangés
 * sans `kinds` ; tout genre écrit par le code est accepté. La forme du résultat ne change pas.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { HISTORY_KINDS } from '../../src/core/contracts/api/core';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function rejected(p: Promise<unknown>): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe('VALIDATION');
    return e as PosError;
  }
  throw new Error('Refus VALIDATION attendu');
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte 1' });
  const a2 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Carte 2' });
  const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Carte de Bêta' });
  return { app, alpha, beta, a1, a2, b1 };
}

describe('kinds : filtre avant la borne, enchaînement par beforeSeq', () => {
  it('un commentaire plus ancien que la page est trouvé ; sans kinds, la même page ne le voit pas', async () => {
    const { app, alpha, a1 } = await setup();
    await app.call('comment.add', { itemId: a1.id, text: 'Le plus ancien' });
    for (let i = 0; i < 12; i++) await app.call('items.update', { id: a1.id, rev: (await app.call('items.get', { id: a1.id }))!.rev, title: `Titre ${i}` });
    const plain = await app.call('history.list', { projectId: alpha.id, limit: 5 });
    expect(plain.some((e) => e.entityKind === 'comment')).toBe(false);
    const comments = await app.call('history.list', { projectId: alpha.id, limit: 5, kinds: ['comment'] });
    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({ entityKind: 'comment', entityId: a1.id });
  });

  it('beforeSeq enchaîne les pages filtrées sans doublon ni trou', async () => {
    const { app, alpha, a1, a2 } = await setup();
    for (let i = 0; i < 7; i++) {
      await app.call('comment.add', { itemId: i % 2 ? a1.id : a2.id, text: `Commentaire ${i}` });
      await app.call('items.update', { id: a1.id, rev: (await app.call('items.get', { id: a1.id }))!.rev, title: `Bruit ${i}` });
    }
    const all = await app.call('history.list', { projectId: alpha.id, limit: 1000, kinds: ['comment'] });
    expect(all).toHaveLength(7);
    const seen: number[] = [];
    let before: number | undefined;
    for (let guard = 0; guard < 10; guard++) {
      const page = await app.call('history.list', { projectId: alpha.id, limit: 3, kinds: ['comment'], ...(before !== undefined ? { beforeSeq: before } : {}) });
      if (page.length === 0) break;
      seen.push(...page.map((e) => e.seq));
      before = Math.min(...page.map((e) => e.seq));
    }
    expect(seen).toEqual(all.map((e) => e.seq));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('plusieurs genres : le filtre garde exactement ceux-là', async () => {
    const { app, alpha, a1 } = await setup();
    await app.call('comment.add', { itemId: a1.id, text: 'Un mot' });
    const events = await app.call('history.list', { projectId: alpha.id, limit: 1000, kinds: ['comment', 'project'] });
    expect(new Set(events.map((e) => e.entityKind))).toEqual(new Set(['comment', 'project']));
  });
});

describe('kinds : entrée forgée refusée en entier', () => {
  it('liste de 17, doublons, genre inconnu, forme hostile, chaîne d’allure SQL, objet, liste vide, élément non texte : VALIDATION, jamais une liste vide', async () => {
    const { app, alpha } = await setup();
    const hostile: Record<string, unknown> = {
      'dix-sept genres': HISTORY_KINDS.slice(0, 17),
      doublons: ['comment', 'comment'],
      'genre inconnu': ['inconnu'],
      majuscules: ['Comment'],
      'allure SQL': ["comment' OR '1'='1"],
      'point-virgule': ['comment; DROP TABLE events'],
      trop_long: ['a'.repeat(33)],
      'objet au lieu d’un tableau': { 0: 'comment' },
      'texte au lieu d’un tableau': 'comment',
      'liste vide': [],
      'élément non texte': [3],
      'élément nul': [null],
    };
    for (const [name, kinds] of Object.entries(hostile)) {
      const e = await rejected(app.call('history.list', { projectId: alpha.id, kinds } as never));
      expect(e.message, name).not.toMatch(/SQL|syntax/i);
    }
    // l'historique est intact et la lecture sans kinds répond comme avant
    expect((await app.call('history.list', { projectId: alpha.id, limit: 5 })).length).toBeGreaterThan(0);
  });
});

describe('kinds : droits', () => {
  it('un compte qui ne lit pas la carte ne reçoit ni l’événement, ni le texte, ni le résumé du commentaire, filtre actif ou non', async () => {
    const { app, alpha, a1, a2 } = await setup();
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const owner = (await app.call('access.status')).currentAccount!;
    await app.call('comment.add', { itemId: a1.id, text: 'Secret de a1' });
    await app.call('comment.add', { itemId: a2.id, text: 'Secret de a2' });
    const acc = await app.call('access.createAccount', { name: 'Historien' });
    const role = await app.call('access.createRole', {
      name: 'Historien',
      permissions: [
        { grant: { kind: 'capability', method: 'history.list' }, scope: { kind: 'project', projectId: alpha.id } },
        { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: a1.id } },
      ],
    });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: acc.id });
    for (const params of [{ projectId: alpha.id, limit: 300 }, { projectId: alpha.id, limit: 300, kinds: ['comment'] }]) {
      const seen = await app.call('history.list', params as never);
      const text = JSON.stringify(seen);
      expect(text).not.toContain('Secret de a2');
      expect(text).not.toContain(a2.ref);
      expect(seen.filter((e) => e.entityKind === 'comment').every((e) => e.entityId === a1.id)).toBe(true);
    }
    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('compte qui lit tout le projet : page pleine = il en reste, page courte = fin exacte (la borne s’applique à ses événements)', async () => {
    const { app, alpha, a1 } = await setup();
    for (let i = 0; i < 4; i++) await app.call('comment.add', { itemId: a1.id, text: `Mot ${i}` });
    expect(await app.call('history.list', { projectId: alpha.id, limit: 4, kinds: ['comment'] })).toHaveLength(4);
    expect(await app.call('history.list', { projectId: alpha.id, limit: 5, kinds: ['comment'] })).toHaveLength(4);
  });
});

describe('kinds avec includeIncomingLinks et beforeSeq', () => {
  it('les liens entrants n’apparaissent pas avec kinds: [comment] ; sans kinds, comportement inchangé', async () => {
    const { app, alpha, beta, a1, b1 } = await setup();
    await app.call('comment.add', { itemId: a1.id, text: 'Un mot' });
    await app.call('links.create', { projectId: beta.id, fromId: b1.id, toId: a1.id, kind: 'depends_on' });
    const without = await app.call('history.list', { projectId: alpha.id, limit: 300, includeIncomingLinks: true });
    expect(without.some((e) => e.entityKind === 'link' && e.projectId === beta.id)).toBe(true);
    const only = await app.call('history.list', { projectId: alpha.id, limit: 300, includeIncomingLinks: true, kinds: ['comment'] });
    expect(only.length).toBeGreaterThan(0);
    expect(only.every((e) => e.entityKind === 'comment')).toBe(true);
    const older = await app.call('history.list', { projectId: alpha.id, limit: 300, includeIncomingLinks: true, kinds: ['comment'], beforeSeq: only[0]!.seq + 1, entityId: a1.id });
    expect(older.map((e) => e.seq)).toEqual(only.map((e) => e.seq));
    const links = await app.call('history.list', { projectId: alpha.id, limit: 300, includeIncomingLinks: true, kinds: ['link'] });
    expect(links.some((e) => e.projectId === beta.id)).toBe(true); // `link` demandé : le lien entrant reste servi
  });
});

describe('genres écrits', () => {
  /** Tous les genres que le code écrit : chaînes littérales `entityKind: '…'` et constantes nommées `…_ENTITY` ou `…_EVENT_KIND`. */
  function writtenKinds(): Set<string> {
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.ts')) {
          const text = readFileSync(path, 'utf8');
          for (const m of text.matchAll(/entityKind: '([a-z][a-z0-9_]*)'/g)) found.add(m[1]!);
          for (const m of text.matchAll(/const [A-Z_]*(?:ENTITY|EVENT_KIND)\s*=\s*'([a-z][a-z0-9_]*)'/g)) found.add(m[1]!);
        }
      }
    };
    walk(join(process.cwd(), 'src', 'backend'));
    return found;
  }

  it('l’énumération contient chaque genre écrit par le code, et l’essai accepte chacun', async () => {
    const written = writtenKinds();
    expect(written.size).toBeGreaterThan(20);
    for (const kind of written) expect(HISTORY_KINDS as readonly string[], kind).toContain(kind);
    const { app, alpha } = await setup();
    for (const kind of HISTORY_KINDS) await app.call('history.list', { projectId: alpha.id, limit: 1, kinds: [kind] });
    expect(new Set(HISTORY_KINDS).size).toBe(HISTORY_KINDS.length);
  });
});
