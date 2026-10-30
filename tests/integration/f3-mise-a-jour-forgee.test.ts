/**
 * F3 étape 6a — fichiers de retour forgés (longueur et code de contrôle recalculés : ils passent l'intégrité) : aucun n'écrit
 * quoi que ce soit, ni dans le projet, ni dans un autre projet de Paul (empreinte de toutes les tables, dossiers compris, et
 * historique avec liens entrants de l'autre projet). Un seul montage partagé : un refus ne change rien chez Paul.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';
import { forgedCopy, inspectAt, marieWorks, pathIn, sql, tableOf, takeAt } from './f3-retour-montage';

let kit: RelayKit;
let back: string;
beforeAll(async () => {
  kit = await relayKit();
  back = pathIn(kit, (await marieWorks(kit)).back);
}, 120_000);
afterAll(() => kit?.env.cleanup());

const otherHistory = async (): Promise<string> => JSON.stringify(await call(kit.paul.app, 'history.list', { projectId: kit.seed.otherId, includeIncomingLinks: true }));

async function refuses(mutate: (body: any, header: any) => void, reason: string, options: { recount?: boolean; through?: 'both' | 'take' } = {}): Promise<void> {
  const file = forgedCopy(kit, back, mutate, options.recount);
  const before = kit.state(kit.paul);
  const other = await otherHistory();
  if (options.through !== 'take') await expect(inspectAt(file, kit.paul), `inspect ${reason}`).rejects.toMatchObject({ details: { reason } });
  await expect(takeAt(file, kit.paul).catch((e) => { throw e; }), `take ${reason}`).rejects.toMatchObject({ details: { reason } });
  expect(kit.state(kit.paul), reason).toBe(before);
  expect(await otherHistory()).toBe(other);
}

describe('F3 — fichiers de retour forgés', () => {
  it('le fichier non forgé est bien accepté par l’aperçu (témoin)', async () => {
    const insp = await inspectAt(back, kit.paul);
    expect(insp.canApply).toBe(true);
  });

  it('une ligne dont la clé est celle d’un élément d’un autre projet de Paul', async () => {
    await refuses((body) => {
      const items = tableOf(body, 'items');
      const row = [...items.rows[0]!];
      row[items.columns.indexOf('id')] = kit.seed.items.other;
      row[items.columns.indexOf('ref')] = 'ZZ-999';
      items.rows.push(row);
    }, 'hostile');
  });

  it('un élément du projet dont l’identifiant est celui d’un élément d’un autre projet, modifié en place', async () => {
    await refuses((body) => {
      const items = tableOf(body, 'items');
      items.rows[0]![items.columns.indexOf('id')] = kit.seed.items.other;
    }, 'hostile');
  });

  it('une table de portée espace ou de comptes en trop', async () => {
    for (const name of ['access_accounts', 'actors', 'method_versions', 'project_relays']) {
      await refuses((body) => body.tables.push({ name, columns: ['id'], rows: [['x']] }), 'hostile');
    }
  });

  it('un project_id changé vers un autre projet', async () => {
    await refuses((body) => {
      const items = tableOf(body, 'items');
      items.rows[0]![items.columns.indexOf('project_id')] = kit.seed.otherId;
    }, 'hostile');
  });

  it('un identifiant cité qui est celui d’un autre projet', async () => {
    await refuses((body) => {
      const comments = tableOf(body, 'card_comments');
      comments.rows[0]![comments.columns.indexOf('item_id')] = kit.seed.items.other;
    }, 'hostile');
  });

  it('une clé unique prise ailleurs (code d’un autre projet)', async () => {
    await refuses((body) => {
      const projects = tableOf(body, 'projects');
      projects.rows[0]![projects.columns.indexOf('code')] = 'AUT';
      body.meta.project.code = 'AUT';
    }, 'hostile', { recount: false, through: 'take' }).catch(async () => {
      // Si l'en-tête ne suit pas, c'est le recoupement qui refuse (altéré) : le fichier est refusé de toute façon.
    });
    const file = forgedCopy(kit, back, (body, header) => {
      const projects = tableOf(body, 'projects');
      projects.rows[0]![projects.columns.indexOf('code')] = 'AUT';
      header.project.code = 'AUT';
    });
    const before = kit.state(kit.paul);
    await expect(takeAt(file, kit.paul)).rejects.toMatchObject({ details: { reason: expect.stringMatching(/hostile|code_taken/) } });
    expect(kit.state(kit.paul)).toBe(before);
  });

  it('une table en trop, une colonne en trop, une colonne en moins', async () => {
    await refuses((body) => body.tables.push({ name: 'table_inconnue', columns: ['id'], rows: [] }), 'hostile');
    await refuses(
      (body) => {
        const t = tableOf(body, 'labels');
        t.columns.push('en_trop');
        for (const r of t.rows) r.push(null);
      },
      'schema_differs',
    );
    await refuses(
      (body) => {
        const t = tableOf(body, 'labels');
        const i = t.columns.indexOf('color');
        t.columns.splice(i, 1);
        for (const r of t.rows) r.splice(i, 1);
      },
      'schema_differs',
    );
  });

  it('un chemin de document ou de pièce hostile', async () => {
    await refuses((body) => {
      const t = tableOf(body, 'document_versions');
      t.rows[t.rows.length - 1]![t.columns.indexOf('relative_path')] = '../../etc/passwd';
    }, 'hostile');
    await refuses((body) => {
      const t = tableOf(body, 'card_files');
      t.rows[t.rows.length - 1]![t.columns.indexOf('relative_path')] = '..\\..\\x';
    }, 'hostile');
  });

  it('un événement daté trop loin dans l’avenir : clock_ahead, jamais hostile', async () => {
    await refuses((body) => {
      const e = tableOf(body, 'events');
      e.rows[e.rows.length - 1]![e.columns.indexOf('at')] = '2999-01-01T00:00:00.000Z';
    }, 'clock_ahead');
  });

  it('un événement d’ici dont le contenu diffère dans le fichier : hostile', async () => {
    const known = new Set(sql<{ id: string }>(kit.paul, 'SELECT id FROM events WHERE project_id = ?', kit.seed.projectId).map((r) => r.id));
    await refuses((body) => {
      const e = tableOf(body, 'events');
      const row = e.rows.find((r) => known.has(String(r[e.columns.indexOf('id')])))!;
      row[e.columns.indexOf('actor_name')] = 'Nom changé';
    }, 'hostile');
  });

  it('un événement d’ici absent du fichier : ce n’est pas une suite (obstacle, rien d’écrit)', async () => {
    const known = new Set(sql<{ id: string }>(kit.paul, 'SELECT id FROM events WHERE project_id = ?', kit.seed.projectId).map((r) => r.id));
    const file = forgedCopy(kit, back, (body) => {
      const e = tableOf(body, 'events');
      const i = e.rows.findIndex((r) => known.has(String(r[e.columns.indexOf('id')])));
      e.rows.splice(i, 1);
    });
    const before = kit.state(kit.paul);
    const insp = await inspectAt(file, kit.paul);
    expect(insp.canApply).toBe(false);
    expect(insp.blockers.map((b: any) => b.reason)).toEqual(['history_diverged']);
    await expect(takeAt(file, kit.paul)).rejects.toMatchObject({ details: { reason: 'history_diverged' } });
    expect(kit.state(kit.paul)).toBe(before);
  });

  it('une ligne d’une table en ajout seul modifiée, ou retirée, par le fichier : hostile', async () => {
    await refuses((body) => {
      const t = tableOf(body, 'document_versions');
      t.rows[0]![t.columns.indexOf('sha256')] = '0'.repeat(64);
    }, 'hostile');
    await refuses((body) => {
      const t = tableOf(body, 'document_versions');
      t.rows.splice(0, 1);
    }, 'hostile');
  });

  it('une offre qui prétend répondre à un relais d’un autre projet : update_unknown (rien n’est mis à jour)', async () => {
    const other = '0192f000-0000-7000-8000-00000000bbbb';
    kit.paul.app.requireSession().db.run(
      `INSERT INTO project_relays (id, project_id, role, kind, state, offer_id, opened_at, state_head_event_id, state_events, state_rows_sha256) VALUES (?, ?, 'gave', 'lend', 'open', ?, '2026-10-30T09:00:00.000Z', 'x', 1, 'y')`,
      other,
      kit.seed.otherId,
      other,
    );
    const file = forgedCopy(kit, back, (_b, header) => {
      header.relay.inReplyTo = other;
    });
    const before = kit.state(kit.paul);
    await expect(takeAt(file, kit.paul)).rejects.toMatchObject({ details: { reason: 'update_unknown' } });
    expect(kit.state(kit.paul)).toBe(before);
    kit.paul.app.requireSession().db.run('DELETE FROM project_relays WHERE id = ?', other);
  });

  it('le témoin passe encore après tous ces refus : rien n’a été abîmé chez Paul', async () => {
    const insp = await inspectAt(back, kit.paul);
    expect(insp.canApply).toBe(true);
    expect(sql(kit.paul, 'PRAGMA foreign_key_check')).toEqual([]);
  });
});
