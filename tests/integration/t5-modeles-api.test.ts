/**
 * T5b, étape 6 (UC-16, UC-37, UC-42) : `board.saveTemplate`, `board.getTemplates`, `board.archiveTemplate` et `board.restoreTemplate` sur
 * l'API réelle et une base temporaire. Un modèle de carte est un repère du projet : aucune carte, aucune étape, aucun nombre ne change
 * (D-66). Les opérations forgées et le second poste sont dans `t5-modeles-forge` et `t5-modeles-deux-postes`, le fichier du projet dans
 * `t5-modeles-fichier`. Essai écrit dans la même passe que le code (écart à « essais d'abord », dit au journal de la fiche).
 * (Les essais du mode équipe — comptes, rôles, droits, postes, point — ont été retirés avec le mode équipe, D-313.)
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { copyRecipe } from '../../src/core/domain/card-copy';
import { TEMPLATE_ARCHIVED_SUMMARY, TEMPLATE_RESTORED_SUMMARY, TEMPLATE_SAVED_SUMMARY, TEMPLATES_MAX } from '../../src/core/domain/board-templates';
import { PosError } from '../../src/core/contracts/errors';
import { seedTableauLibre } from './f1a-montage';
import { call as rawCall, relayKit, type RelayKit } from './f3-montage';
import { eventsOf, montage, rejected, templateTables, type Montage } from './t5-modeles-montage';

let m: Montage | null = null;
let kit: RelayKit | null = null;
afterEach(() => {
  m?.env.cleanup();
  kit?.env.cleanup();
  kit = null;
});

const draftOf = (over: Record<string, unknown> = {}) => ({ typeKey: 'action', title: 'Modèle de réunion', fields: {}, labelNames: [], entries: [], ...over });

describe('enregistrer, lire, archiver, restaurer', () => {
  it('depuis la recette d’une carte : titre, champs, noms d’étiquettes et cases dans l’ordre ; aucune carte créée, aucune carte modifiée', async () => {
    m = await montage();
    const { app, libre } = m;
    const detail = await app.call('projects.get', { id: libre.id });
    const type = (detail.method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action')!;
    const card = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Carte source', fields: { description: 'Une description' } }))!;
    for (const name of ['Urgent', 'Client']) {
      const l = (await app.call('label.create', { projectId: libre.id, name, color: 'rouge' })).labels.find((x) => x.name === name)!;
      await app.call('label.attach', { itemId: card.id, labelId: l.id });
    }
    for (const text of ['Première', 'Seconde', 'Troisième']) await app.call('checklist.add', { itemId: card.id, text });
    const recipe = copyRecipe(card, type, ['Urgent', 'Client'], ['Première', 'Seconde', 'Troisième']);
    const itemsBefore = JSON.stringify(await app.call('items.list', { projectId: libre.id }));
    const saved = await app.call('board.saveTemplate', { projectId: libre.id, typeKey: recipe.typeKey, title: recipe.title, fields: recipe.fields as never, labelNames: recipe.labelNames, entries: recipe.entries });
    expect(Object.keys(saved)).toEqual(['id']);
    const state = await app.call('board.getTemplates', { projectId: libre.id });
    expect(state.templates).toHaveLength(1);
    expect(state.templates[0]).toMatchObject({ id: saved.id, typeKey: 'action', title: 'Carte source', usable: true, fields: { description: 'Une description' }, entries: ['Première', 'Seconde', 'Troisième'], archivedAt: null });
    expect([...state.templates[0]!.labelNames].sort()).toEqual(['Client', 'Urgent']);
    expect(JSON.stringify(await app.call('items.list', { projectId: libre.id }))).toBe(itemsBefore);
  });

  it('archiver puis restaurer : idempotents, jamais supprimés, une ligne de Journal sans nom, sans titre, sans nombre', async () => {
    m = await montage();
    const { app, libre } = m;
    const { id } = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Titre-secret-du-modèle', labelNames: ['Nom-secret'], entries: ['Case-secrète'] }) });
    expect(await app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: true });
    expect(await app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: false });
    expect((await app.call('board.getTemplates', { projectId: libre.id })).templates[0]!.archivedAt).not.toBeNull();
    expect(await app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: true });
    expect(await app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' })).toEqual({ changed: false });
    const t = (await app.call('board.getTemplates', { projectId: libre.id })).templates[0]!;
    expect(t).toMatchObject({ archivedAt: null, archivedBy: null, title: 'Titre-secret-du-modèle' });
    // Une ligne par geste réel (les appels idempotents n'écrivent rien).
    const summaries = (a: string) => eventsOf(app, a).map((e) => (JSON.parse(e.data) as { summary: string }).summary);
    expect(summaries('board.templateSaved')).toEqual([TEMPLATE_SAVED_SUMMARY]);
    expect(summaries('board.templateArchived')).toEqual([TEMPLATE_ARCHIVED_SUMMARY]);
    expect(summaries('board.templateRestored')).toEqual([TEMPLATE_RESTORED_SUMMARY]);
    const raw = JSON.stringify(app.requireSession().db.all(`SELECT data FROM events WHERE action LIKE 'board.template%'`));
    for (const secret of ['Titre-secret', 'Nom-secret', 'Case-secrète', '1 modèle']) expect(raw).not.toContain(secret);
    expect(Object.keys(JSON.parse(eventsOf(app, 'board.templateSaved')[0]!.data))).toEqual(['summary']);
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_card_templates')!.n).toBe(1);
  });

  it('un modèle archivé reste lisible (avec sa date) et n’est pas compté dans les 50 modèles actifs', async () => {
    m = await montage();
    const { app, libre } = m;
    const first = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Premier' }) });
    await app.call('board.archiveTemplate', { projectId: libre.id, id: first.id, typeKey: 'action' });
    for (let i = 0; i < TEMPLATES_MAX; i++) await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: `M ${i}` }) });
    expect((await app.call('board.getTemplates', { projectId: libre.id })).templates).toHaveLength(TEMPLATES_MAX + 1);
  });
});

describe('bornes et validation', () => {
  it('51e modèle actif, 201 cases, 11 étiquettes, titre de 501 signes, étiquette en double : refusés, rien d’écrit', async () => {
    m = await montage();
    const { app, libre } = m;
    for (let i = 0; i < TEMPLATES_MAX; i++) await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: `M ${i}` }) });
    const frozen = templateTables(app);
    expect((await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf() }), 'VALIDATION')).message).toMatch(/50 modèles/);
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ entries: Array.from({ length: 201 }, (_, i) => `c${i}`) }) }), 'VALIDATION');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ labelNames: Array.from({ length: 11 }, (_, i) => `e${i}`) }) }), 'VALIDATION');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'x'.repeat(501) }) }), 'VALIDATION');
    expect(templateTables(app)).toBe(frozen);
  });

  it('bornes exactes tenues : 200 cases de 500 signes, 10 étiquettes, titre de 500 signes', async () => {
    m = await montage();
    const { app, libre } = m;
    const entries = Array.from({ length: 200 }, (_, i) => `${i}`.padEnd(500, 'x'));
    await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 't'.repeat(500), entries, labelNames: Array.from({ length: 10 }, (_, i) => `e${i}`) }) });
    const t = (await app.call('board.getTemplates', { projectId: libre.id })).templates[0]!;
    expect(t.usable).toBe(true);
    expect(t.entries).toHaveLength(200);
  });

  it('texte hostile : contrôle, bidirectionnel, largeur nulle, blancs aux bouts, étiquette en double, nom réservé : refusés en entier', async () => {
    m = await montage();
    const { app, libre } = m;
    const frozen = templateTables(app);
    const bad: Record<string, unknown>[] = [
      { title: 'a\nb' },
      { title: 'a\u0000b' },
      { title: '‮abc' },
      { title: 'a​b' },
      { title: ' a' },
      { title: 'a\tb' },
      { entries: ['ok', 'b\u0007'] },
      { entries: [' début'] },
      { labelNames: ['a', 'a'] },
      { labelNames: ['ligne\nde nom'] },
      { fields: { constructor: 'x' } },
    ];
    for (const over of bad) {
      const params = { projectId: libre.id, ...draftOf(), ...over };

      await rejected(app.call('board.saveTemplate', params as never), 'VALIDATION');
    }
    expect(templateTables(app)).toBe(frozen);
  });

  it('une clé « __proto__ » dans les champs ne s’enregistre pas et ne pollue rien', async () => {
    m = await montage();
    const { app, libre } = m;
    const params = JSON.parse(`{"projectId":"${libre.id}","typeKey":"action","title":"Hostile","fields":{"__proto__":{"polluted":true}},"labelNames":[],"entries":[]}`);
    await app.call('board.saveTemplate', params).catch(() => undefined);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const stored = app.requireSession().db.all<{ fields: string }>('SELECT fields FROM board_card_templates').map((r) => r.fields);
    for (const f of stored) expect(f).not.toContain('polluted');
  });

  it('type absent de la méthode : refusé ; champs invalides refusés comme items.create les refuse, sans créer de carte', async () => {
    m = await montage();
    const { app, libre } = m;
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ typeKey: 'inexistant' }) }), 'NOT_FOUND');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ fields: { echeance: 'pas une date' } }) }), 'VALIDATION');
    await rejected(app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ fields: { inconnu: 'x' } }) }), 'VALIDATION');
    expect(await app.call('items.list', { projectId: libre.id })).toEqual([]);
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_card_templates')!.n).toBe(0);
  });

  it('projet clos, archivé ou supprimé : enregistrer, archiver et restaurer sont refusés, rien d’écrit', async () => {
    for (const how of ['close', 'archive', 'delete'] as const) {
      m = await montage();
      const { app, libre } = m;
      const { id } = await app.call('board.saveTemplate', { projectId: libre.id, ...draftOf() });
      const frozen = templateTables(app);
      const rev = async () => (await app.call('projects.get', { id: libre.id })).project.rev;
      await app.call('projects.close', { id: libre.id, rev: await rev(), kind: 'approved', comment: 'Projet terminé, bilan fait.' });
      if (how === 'archive') await app.call('projects.archive', { id: libre.id, rev: await rev() });
      else if (how === 'delete') await app.call('projects.delete', { id: libre.id, rev: await rev() });
      for (const run of [
        () => app.call('board.saveTemplate', { projectId: libre.id, ...draftOf({ title: 'Autre' }) }),
        () => app.call('board.archiveTemplate', { projectId: libre.id, id, typeKey: 'action' }),
        () => app.call('board.restoreTemplate', { projectId: libre.id, id, typeKey: 'action' }),
      ]) await expect(run(), how).rejects.toBeDefined();
      expect(templateTables(app), how).toBe(frozen);
      m.env.cleanup();
    }
    m = null;
  });
});

describe('projet prêté ou donné (F3B)', () => {
  it('sans accord : saveTemplate, archiveTemplate et restoreTemplate sont refusés en entier et sans trace de contenu ; avec accord (jeton du refus) ils passent', async () => {
    kit = await relayKit({ seedProject: false });
    const app = kit.paul.app;
    const seed = await seedTableauLibre(app);
    const draft = { projectId: seed.projectId, typeKey: 'carte', title: 'Titre-secret-du-modèle', fields: {}, labelNames: [], entries: ['Case-secrète'] };
    const { id } = await rawCall(app, 'board.saveTemplate', draft);
    await rawCall(app, 'projectfile.give', { projectId: seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const tables = () => JSON.stringify(['board_card_templates', 'board_card_template_labels', 'board_card_template_entries'].map((t) => app.requireSession().db.all(`SELECT * FROM "${t}" ORDER BY rowid`)));
    const before = tables();
    const lent = async (method: string, params: Record<string, unknown>) => {
      const refused = await rawCall(app, method, params).then(() => null, (e: PosError) => e);
      expect(refused?.details, method).toMatchObject({ reason: 'lent_confirmation_required' });
      expect(JSON.stringify(refused), method).not.toMatch(/Titre-secret|Case-secrète/);
      return refused as unknown as { details: { token: string } };
    };
    const refused = await lent('board.saveTemplate', { ...draft, title: 'Autre-titre-secret' });
    await lent('board.archiveTemplate', { projectId: seed.projectId, id, typeKey: 'carte' });
    await lent('board.restoreTemplate', { projectId: seed.projectId, id, typeKey: 'carte' });
    expect(tables()).toBe(before);
    await rawCall(app, 'projectfile.confirmLentWrite', { projectId: seed.projectId, token: refused.details.token });
    expect(await rawCall(app, 'board.archiveTemplate', { projectId: seed.projectId, id, typeKey: 'carte' })).toEqual({ changed: true });
    expect(await rawCall(app, 'board.restoreTemplate', { projectId: seed.projectId, id, typeKey: 'carte' })).toEqual({ changed: true });
    expect(Object.keys(await rawCall(app, 'board.saveTemplate', { ...draft, title: 'Autre-titre-secret' }))).toEqual(['id']);
  });
});
