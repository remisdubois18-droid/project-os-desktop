/**
 * T11a (UC-42, F1A, F1B version 2) — les trois tables neuves voyagent dans le **fichier du projet signé** : aller-retour identique, fichier forgé
 * (projet étranger, identifiants hostiles, migration absente) refusé en entier ; un contenu `steps` ou `effects` hostile dans un fichier valide
 * ne bloque pas le tirage et se lit sans exception (bouton « Illisible », bilan masqué) ; une exécution dont la carte est archivée ou supprimée
 * voyage. Modèle : `t5-modeles-fichier`. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId } from '../../src/core/domain/ids';
import { forge, hostileKit, seedTableauLibre, setCell, sql, table, type Kit } from './f1a-montage';

let kit: Kit | undefined;
afterEach(() => {
  kit?.env.cleanup();
  kit = undefined;
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const TABLES = ['automation_buttons', 'automation_settings', 'automation_runs'];
const ROWS = (a: BackendApp) => JSON.stringify(TABLES.map((t) => sql(a, `SELECT * FROM "${t}" ORDER BY 1`)));

async function populate(a: BackendApp) {
  const board = await seedTableauLibre(a);
  const typeKey = (await call(a, 'items.get', { id: board.cardId })).typeKey as string;
  const doomed = await call(a, 'items.create', { projectId: board.projectId, typeKey, title: 'Carte qui disparaît', fields: {} });
  const mk = async (scope: string, title: string, spec: unknown) =>
    (await call(a, 'automation.saveButton', { projectId: board.projectId, viewKey: 'kanban', scope, title, spec })).buttons.find((b: { title: string }) => b.title === title).id as string;
  const cardButton = await mk('card', 'Terminer', { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }, { kind: 'comment', text: 'Fait le jour dit' }] });
  const boardButton = await mk('board', 'Tout déplacer', { target: { kind: 'column', column: board.columnId, doneOnly: false }, steps: [{ kind: 'label', mode: 'add', name: 'Urgent' }] });
  const run = await call(a, 'automation.beginRun', { projectId: board.projectId, sourceKind: 'button', sourceId: cardButton, cardId: doomed.id, occurrenceOn: newId(), today: '2026-03-10', station: 'p' });
  await call(a, 'automation.finishRun', { projectId: board.projectId, runId: run.id, status: 'done', effects: JSON.stringify({ cards: [{ id: doomed.id, changes: [{ kind: 'done', before: false, after: true }] }] }) });
  await call(a, 'items.delete', { id: doomed.id, rev: (await call(a, 'items.get', { id: doomed.id })).rev });
  await call(a, 'automation.setPaused', { projectId: board.projectId, paused: true });
  return { ...board, cardButton, boardButton, runId: run.id as string, doomedId: doomed.id as string };
}
const open = async (k: Kit, a: BackendApp, projectId: string, name = 'tableau.posprojet') => {
  const out = join(k.env.root, 'recus', name);
  await call(a, 'projectfile.build', { projectId, filePath: out, plain: true });
  return { out, good: readFileSync(out) };
};

describe('T11a : fichier du projet signé', () => {
  it('aller-retour : les trois tables sont identiques chez le receveur, les boutons se relisent, l’exécution d’une carte supprimée voyage', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { out, good } = await open(kit, a, p.projectId);
    const body = JSON.parse(good.subarray(good.indexOf(10) + 1).toString('utf8'));
    expect(JSON.parse(good.subarray(0, good.indexOf(10)).toString('utf8')).formatVersion).toBe(2);
    expect(table(body, 'automation_buttons').rows).toHaveLength(2);
    expect(table(body, 'automation_settings').rows).toHaveLength(1);
    expect(table(body, 'automation_runs').rows).toHaveLength(1);
    const insp = await kit.inspectOk(out);
    await call(b, 'projectfile.apply', { filePath: out, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(ROWS(b)).toBe(ROWS(a));
    const read = await call(b, 'automation.list', { projectId: p.projectId });
    expect(read.paused).toBe(true);
    expect(read.buttons.map((x: { title: string; spec: unknown }) => [x.title, x.spec !== null])).toEqual([['Terminer', true], ['Tout déplacer', true]]);
    expect(read.runs[0]).toMatchObject({ status: 'done', cardId: p.doomedId });
    expect(read.runs[0].effects.cards[0].id).toBe(p.doomedId);
  }, 180_000);

  it('fichier forgé : projet étranger, identifiants hostiles, source ou exécution d’un autre projet, migration absente : refusé en entier', async () => {
    kit = await hostileKit();
    const { a } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const with_ = (name: string, mutate: (t: ReturnType<typeof table>) => void) => kit!.put(forge(good, (body) => mutate(table(body, name))));
    for (const name of TABLES) await kit.refused(with_(name, (t) => setCell(t, 0, 'project_id', kit!.bOther.projectId)), 'hostile');
    for (const bad of ['../x', '', 'pas-un-uuid', '__proto__']) {
      await kit.refused(with_('automation_buttons', (t) => setCell(t, 0, 'id', bad)), 'hostile');
      await kit.refused(with_('automation_runs', (t) => setCell(t, 0, 'id', bad)), 'hostile');
    }
    await kit.refused(kit.put(forge(good, (_b, h) => { h.schema.migrations = h.schema.migrations.filter((m: string) => m !== 'automations.0001_buttons'); })), 'schema_differs');
  }, 240_000);

  it('contenu hostile dans un fichier valide : le tirage n’est pas bloqué ; bouton « Illisible » (spec nulle), bilan masqué, jamais d’exception ; ligne d’une carte archivée ou d’une colonne retirée comprise', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const p = await populate(a);
    const { good } = await open(kit, a, p.projectId);
    const forged = kit.put(
      forge(good, (body) => {
        const buttons = table(body, 'automation_buttons');
        const runs = table(body, 'automation_runs');
        setCell(buttons, 0, 'steps', '{"target":{"kind":"card"},"steps":[{"kind":"eval","code":"process.exit(1)"}]}');
        setCell(buttons, 1, 'steps', 'x'.repeat(200_000));
        setCell(runs, 0, 'effects', '{"cards":[{"id":"../../x","changes":[{"kind":"close"}]}]}');
        // Une exécution dont la source ne désigne aucun bouton, et dont la carte est une chaîne quelconque : lue sans exception.
        setCell(runs, 0, 'source_id', 'source-disparue');
        setCell(runs, 0, 'target_card', 'carte-disparue');
      }),
    );
    const insp = await kit.inspectOk(forged);
    await call(b, 'projectfile.apply', { filePath: forged, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    const read = await call(b, 'automation.list', { projectId: p.projectId });
    expect(read.buttons.map((x: { spec: unknown }) => x.spec)).toEqual([null, null]);
    expect(read.runs).toHaveLength(1);
    expect(read.runs[0]).toMatchObject({ effects: null, buttonTitle: '', cardId: 'carte-disparue' });
    // Un bouton illisible ne peut pas être pressé comme un autre : le noyau le dit illisible ; il se met de côté sans exception.
    await call(b, 'automation.archiveButton', { projectId: p.projectId, id: read.buttons[0].id });
  }, 240_000);
});
