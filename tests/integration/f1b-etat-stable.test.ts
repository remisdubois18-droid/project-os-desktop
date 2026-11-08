/**
 * F1B étape 3 — l'état stable de F3 n'est pas touché par la signature : la signature est dans l'en-tête, pas dans les lignes ;
 * l'empreinte des lignes inscrite avec le don est celle des lignes collectées. Écrit dans la même passe que le code.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectProject, commonStateTables } from '../../src/backend/modules/projectfile/select';
import { canonicalRows } from '../../src/core/domain/project-relay';
import { call, headerOf, signKit, type SignKit } from './f1b-montage';

let kit: SignKit;
beforeAll(async () => {
  kit = await signKit();
}, 240_000);
afterAll(() => kit?.env.cleanup());

describe('F1B — état commun du relais', () => {
  it('l’empreinte des lignes d’un don signé est celle des lignes du projet, signature non comprise', async () => {
    const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
    const row = kit.paul.app.requireSession().db.get<{ state_rows_sha256: string; state_head_event_id: string }>('SELECT state_rows_sha256, state_head_event_id FROM project_relays WHERE project_id = ?', kit.seed.projectId)!;
    const tables = collectProject(kit.paul.app.requireSession().db, kit.paul.app.modules, kit.seed.projectId).tables;
    expect(row.state_rows_sha256).toBe(createHash('sha256').update(canonicalRows(commonStateTables(tables)), 'utf8').digest('hex'));
    const header = headerOf(join(kit.reserved, g.fileName));
    expect(header.relay.headEventId).toBe(row.state_head_event_id);
    expect(header.signature).toBeDefined();
    expect(JSON.stringify(tables)).not.toContain(header.signature.signature);
  });
});
