/**
 * T9b (UC-42, F1A/F1B) : le fichier du projet (signé) d'une copie de tableau se rend identique chez un receveur ; le tableau d'origine et sa copie
 * coexistent dans l'espace (la copie ne passe jamais par le fichier, qui refuse un projet déjà présent) ; le fichier de l'origine ne contient rien de
 * la copie ; le fichier de la copie ne contient ni code, ni droit, ni texte de l'origine hors du nom saisi. Modèle : `t6-copie-fichier`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { compareFreeColumns } from '../../src/core/domain/board';
import { hostileKit, sql, type Kit } from './f1a-montage';
import { copyLikeTheScreen } from './t9-copie-montage';

let kit: Kit | undefined;
afterEach(() => {
  kit?.env.cleanup();
  kit = undefined;
});
const call = (a: BackendApp, m: string, p?: unknown): Promise<any> => (a.call as (m: string, p?: unknown) => Promise<any>).call(a, m, p);
const structure = (a: BackendApp, projectId: string) => ({
  columns: sql<{ id: string; label: string; rank: string }>(a, 'SELECT id, label, rank FROM board_columns WHERE project_id = ?', projectId).sort(compareFreeColumns).map((c) => `${c.label}:${c.rank}`),
  items: sql<{ title: string }>(a, 'SELECT title FROM items WHERE project_id = ? ORDER BY title', projectId).map((i) => i.title),
  limits: sql<{ max_cards: number }>(a, 'SELECT max_cards FROM board_limits WHERE project_id = ?', projectId).map((l) => l.max_cards),
  labels: sql<{ name: string }>(a, 'SELECT name FROM labels WHERE project_id = ? ORDER BY name', projectId).map((l) => l.name),
});

describe('fichier du projet d’une copie de tableau', () => {
  it('signé, rendu identique chez le receveur ; l’origine et la copie coexistent ; le fichier de l’origine ne cite pas la copie', async () => {
    kit = await hostileKit();
    const { a, b } = kit;
    const source = await call(a, 'projects.create', { name: 'Origine-fichier', code: 'ORIG-9', methodKey: 'builtin.board' });
    const cols = (await call(a, 'board.createColumns', { projectId: source.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    await call(a, 'board.setLimit', { projectId: source.id, viewKey: 'kanban', columnKey: cols[0].id, limit: 4 });
    await call(a, 'label.create', { projectId: source.id, name: 'Urgent', color: 'rouge' });
    const card = await call(a, 'items.create', { projectId: source.id, typeKey: 'carte', title: 'Alice' });
    await call(a, 'board.placeCard', { itemId: card.id, viewKey: 'kanban', columnId: cols[0].id, rank: 'a' });

    const out = join(kit.env.root, 'recus', 'origine-avant.posprojet');
    await call(a, 'projectfile.build', { projectId: source.id, filePath: out, plain: true });
    const before = readFileSync(out, 'utf8');

    const { result } = await copyLikeTheScreen(a, source.id, { withCards: true, name: 'Copie de Origine-fichier' });
    const copy = result.project!;
    expect(result.complete).toBe(true);
    expect(sql(a, 'SELECT 1 FROM projects WHERE id IN (?, ?)', source.id, copy.id)).toHaveLength(2);

    const outSource = join(kit.env.root, 'recus', 'origine-apres.posprojet');
    await call(a, 'projectfile.build', { projectId: source.id, filePath: outSource, plain: true });
    const afterText = readFileSync(outSource, 'utf8');
    expect(afterText).not.toContain(copy.id);
    expect(afterText).not.toContain('Copie de Origine-fichier');
    // Le corps de l'origine est identique aux octets près (hors horodatage et signature de l'en-tête).
    const body = (t: string) => t.slice(t.indexOf('\n') + 1);
    expect(body(afterText)).toBe(body(before));

    const outCopy = join(kit.env.root, 'recus', 'copie.posprojet');
    await call(a, 'projectfile.build', { projectId: copy.id, filePath: outCopy, plain: true });
    const copyText = readFileSync(outCopy, 'utf8');
    expect(copyText).not.toContain(source.id);
    expect(copyText).not.toContain('ORIG-9');
    const insp = await kit.inspectOk(outCopy);
    expect(insp.signature.fingerprint).toBeTruthy();
    await call(b, 'projectfile.apply', { filePath: outCopy, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(structure(b, copy.id)).toEqual(structure(a, copy.id));
    expect(structure(b, copy.id).items).toEqual(['Alice']);
    expect(sql(b, 'SELECT code FROM projects WHERE id = ?', copy.id)).toEqual([{ code: null }]);
  }, 180_000);
});
