/**
 * Balayage des contenus du point (lot L5-3b — arbitrage REP-20261009-1330 §3 ; M114-1 ; délai de grâce en
 * durée réelle au lot L8 — REP-20261009-2100-BALAYAGE-DUREE) : les couples (empreinte, projet) du magasin
 * qu'**aucune** déclaration ne désigne — ni partage `active`, ni ligne `managedFiles` — sont des orphelins.
 * `sweepContents` les **marque** à leur première observation et les **retire** une fois le délai de grâce
 * écoulé (le dépôt d'un contenu précède l'opération qui le déclare — un balayage trop tôt le retirerait
 * sous la ligne) ; un couple déclaré entre-temps est démarqué et gardé, et un couple retiré ne garde jamais
 * de marque morte (`sync_state.sweep_orphans` réécrite après retrait). Horloge et délai injectés
 * (`now`, `graceMs`) pour décider du temps sans attendre.
 * Couvert par le harnais réel : poste A (espace, réunion) → archive → espace du point →
 * `PointAuthority.sweepContents`, magasin `ContentStore` et table gérée `meeting_attachments`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ContentStore } from '../../src/backend/sync-server/contents';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
const authorities: PointAuthority[] = [];
afterEach(() => {
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
});

const T = '2026-10-09T10:00:00Z';
/** Horloge injectée au balayage : `now` piloté par l'essai, délai de grâce fixe. */
let now = Date.parse(T);
const GRACE_MS = 24 * 3_600_000;

describe('balayage des contenus orphelins au point (L5-3b, durée réelle au lot L8)', () => {
  it('contenu géré gardé, orphelin marqué puis retiré au délai écoulé ; redéclaration entre-temps démarque', async () => {
    env = testEnv();
    const root = env.root;
    const a = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille' });
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' }); // le point exige un espace d'équipe
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });

    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = env.makeApp({ settingsDir: join(root, 'reglages-p'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point' });
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    const authority = new PointAuthority(p, pointDir, undefined, { now: () => now, graceMs: GRACE_MS });
    authorities.push(authority);
    const db = p.requireSession().db;
    const store = new ContentStore(pointDir);
    try {
      // Trois couples au magasin : déclaré géré (pièce jointe de la réunion), déclaré plus tard, jamais déclaré.
      const managed = ContentStore.digest(new TextEncoder().encode('contenu géré'));
      const late = ContentStore.digest(new TextEncoder().encode('déclaré plus tard'));
      const orphan = ContentStore.digest(new TextEncoder().encode('orphelin'));
      store.put(managed, alpha.id, 'acct', new TextEncoder().encode('contenu géré'));
      store.put(late, alpha.id, 'acct', new TextEncoder().encode('déclaré plus tard'));
      store.put(orphan, alpha.id, 'acct', new TextEncoder().encode('orphelin'));
      db.run(
        `INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by)
         VALUES ('pj-1', ?, ?, 'note.txt', 'meetings/m/note.txt', 11, ?, ?, 'Camille')`,
        meeting.id,
        alpha.id,
        managed,
        T,
      );

      // Premier passage : les orphelins sont marqués à leur première observation, rien n'est retiré.
      expect(authority.sweepContents()).toBe(0);
      expect(store.get(orphan, alpha.id)).not.toBeNull();
      expect(store.get(late, alpha.id)).not.toBeNull();
      // Format v2 horodaté (lot L8) : `{v:2, orphans:{clé:"<ISO 8601 UTC>"}}`, valeur = première observation.
      const marksV2 = JSON.parse(db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'sweep_orphans'`)!.value) as { v: number; orphans: Record<string, string> };
      expect(marksV2.v).toBe(2);
      expect(Object.values(marksV2.orphans)).toEqual([new Date(now).toISOString(), new Date(now).toISOString()]);
      const marks = Object.keys(marksV2.orphans).sort();
      // Clés de marque `${empreinte}\u0000${projet}` (séparateur NUL — voir `sweepContents`).
      expect(marks).toEqual([`${orphan}\u0000${alpha.id}`, `${late}\u0000${alpha.id}`].sort());

      // Le couple « déclaré plus tard » reçoit sa ligne gérée entre deux passages : démarqué, gardé.
      db.run(
        `INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by)
         VALUES ('pj-2', ?, ?, 'autre.txt', 'meetings/m/autre.txt', 15, ?, ?, 'Camille')`,
        meeting.id,
        alpha.id,
        late,
        T,
      );

      // Délai écoulé : l'orphelin non référencé est retiré ; les déclarés restent ; aucune
      // marque morte — le couple retiré est ôté des marques réécrites.
      now += GRACE_MS;
      expect(authority.sweepContents()).toBe(1);
      expect(store.get(orphan, alpha.id)).toBeNull();
      expect(store.get(managed, alpha.id)).not.toBeNull();
      expect(store.get(late, alpha.id)).not.toBeNull();
      expect(db.get(`SELECT 1 AS x FROM sync_state WHERE key = 'sweep_orphans'`)).toBeUndefined();

      // Troisième passage : plus rien à balayer.
      expect(authority.sweepContents()).toBe(0);
      expect(store.get(managed, alpha.id)).not.toBeNull();
    } finally {
      store.close();
    }
  });
});
