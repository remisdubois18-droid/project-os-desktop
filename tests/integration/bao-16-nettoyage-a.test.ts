/**
 * BAO-16, lot A (D-274, CH-247 ; UC-16, UC-42) : un modèle de carte et la règle du rejeu (B2, B3 ; correction 1 du moment A). À
 * l'origine, U+00AD est refusé ; une opération créée avec U+00AD sur un poste ancien est rejouée sans refus, au point comme sur
 * l'autre poste, et gardée telle quelle ; un modèle gardé avec U+00AD reste utilisable. Échappements seuls (B1).
 */
import { describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { failedHere, opsOf, refusedHere, settle, VIEW, world, type World } from './t5-modeles-postes';

const draft = (over: Record<string, unknown> = {}) => ({ typeKey: 'action', title: 'Modèle', fields: {}, labelNames: ['Urgent'], entries: ['Première'], ...over });
const titles = (x: BackendApp) => x.requireSession().db.all<{ title: string }>('SELECT title FROM board_card_templates ORDER BY rowid').map((r) => r.title);

async function project(w: World) {
  const libre = await w.a.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  await w.a.call('access.shareProject', { projectId: libre.id, accountId: w.nina.id, level: 'write' });
  await w.a.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] });
  await settle(w);
  return libre;
}

describe('BAO-16, lot A : modèles de carte, origine et rejeu', () => {
  it('à l’origine, un titre, une étiquette ou une case qui porte U+00AD est refusé (phrases inchangées) ; une famille est admise', async () => {
    const w = await world();
    const libre = await project(w);
    await expect(w.a.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: 'Mo\u00addèle' }) })).rejects.toMatchObject({ code: 'VALIDATION', message: 'Le titre du modèle est obligatoire et ne contient ni saut de ligne ni caractère de contrôle.' });
    await expect(w.a.call('board.saveTemplate', { projectId: libre.id, ...draft({ entries: ['a\u00adb'] }) })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(w.a.call('board.saveTemplate', { projectId: libre.id, ...draft({ labelNames: ['a\u061cb'] }) })).rejects.toMatchObject({ code: 'VALIDATION' });
    const family = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
    await w.a.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: `Équipe ${family}` }) });
    expect(titles(w.a)).toEqual([`Équipe ${family}`]);
  }, 300_000);

  it('opération créée avec U+00AD (poste ancien), rejouée sans refus au point et sur A, gardée telle quelle ; un U+202E reçu reste refusé', async () => {
    const w = await world();
    const libre = await project(w);
    // Poste ancien simulé : N enregistre un modèle propre, puis l'opération en attente et ses lignes portent U+00AD (ce qu'un
    // poste d'avant le lot A, qui admettait U+00AD, aurait écrit). Identifiants créés : ceux de l'opération réelle.
    const old = (await w.n.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: 'Modèle ancien', labelNames: ['Urgent'], entries: ['Case'] }) })).id;
    const op = opsOf(w.n, 'board.saveTemplate').at(-1)!;
    const db = w.n.requireSession().db;
    db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify({ projectId: libre.id, ...draft({ title: 'Mo\u00addèle ancien', labelNames: ['Ur\u00adgent'], entries: ['Ca\u00adse'] }) }), op.id);
    db.run('UPDATE board_card_templates SET title = ? WHERE id = ?', 'Mo\u00addèle ancien', old);
    db.run('UPDATE board_card_template_labels SET label_name = ? WHERE card_template_id = ?', 'Ur\u00adgent', old);
    db.run('UPDATE board_card_template_entries SET text = ? WHERE card_template_id = ?', 'Ca\u00adse', old);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(titles(x)).toEqual(['Mo\u00addèle ancien']);
      expect(x.requireSession().db.all('SELECT label_name FROM board_card_template_labels')).toEqual([{ label_name: 'Ur\u00adgent' }]);
      expect(x.requireSession().db.all('SELECT text FROM board_card_template_entries')).toEqual([{ text: 'Ca\u00adse' }]);
    }
    for (const x of [w.a, w.n]) expect(refusedHere(x)).toEqual([]);
    // Lu pour l'écran : utilisable, nettoyé pour l'affichage.
    const read = (await w.a.call('board.getTemplates', { projectId: libre.id })).templates;
    expect(read).toHaveLength(1);
    expect(read[0]).toMatchObject({ id: old, usable: true, title: 'Modèle ancien', labelNames: ['Urgent'], entries: ['Case'] });
    // Un U+202E reçu (même procédé) reste refusé au rejeu : rien n'arrive au point ni sur A.
    await w.n.call('board.saveTemplate', { projectId: libre.id, ...draft({ title: 'Déguisé' }) });
    const bad = opsOf(w.n, 'board.saveTemplate').at(-1)!;
    db.run('UPDATE sync_ops SET params = ? WHERE id = ?', JSON.stringify({ projectId: libre.id, ...draft({ title: 'a\u202eb' }) }), bad.id);
    await settle(w);
    for (const x of [w.a, w.p]) expect(titles(x)).toEqual(['Mo\u00addèle ancien']);
    expect(refusedHere(w.n).map((r) => r.id)).toEqual([bad.id]);
  }, 300_000);
});
