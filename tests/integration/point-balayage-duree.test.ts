/**
 * Lot L8 — délai de grâce du balayage en durée réelle (arbitrage REP-20261009-2100-BALAYAGE-DUREE).
 * `sweepContents` n'est plus « deux redémarrages » : un orphelin est marqué à sa première observation
 * (`sync_state.sweep_orphans`, format `{"v":2,"orphans":{"<empreinte>\0<projet>":"<ISO 8601 UTC>"}}`) et
 * retiré quand `maintenant − première observation ≥ délai` — expiration exacte incluse. Couvert ici :
 * avant/à/après expiration, plusieurs redémarrages, passage périodique sans redémarrage, horloge reculée
 * (marque ramenée à maintenant), reprise de l'ancien format de marques (délai parti de la reprise), couple
 * redevenu désigné, valeur illisible (rien retiré) et réglage `POS_SYNC_SWEEP_GRACE_HOURS`.
 * Horloge et délai injectés dans `PointAuthority` (`{ now, graceMs }`, paramètre facultatif) : les essais
 * décident du temps sans attendre.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContentStore } from '../../src/backend/sync-server/contents';
import { openPointWorkspace, PointAuthority, readSweepGraceMs, SWEEP_GRACE_DEFAULT_MS } from '../../src/backend/sync-server/authority';
import { testEnv, type TestEnv } from '../helpers/backend';

const T0 = Date.parse('2026-10-09T10:00:00Z');
const GRACE_MS = 24 * 3_600_000;
const NUL = String.fromCharCode(0); // séparateur des clés de marque (jamais l'octet brut dans les sources)

let env: TestEnv;
let now: number;
const authorities: PointAuthority[] = [];
const stores: ContentStore[] = [];
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const a of authorities.splice(0)) a.close();
  for (const s of stores.splice(0)) s.close();
  env?.cleanup();
});

/** Espace de A → archive → espace du point ; `open()` (re)crée l'autorité à horloge et délai injectés. */
async function point() {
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
  now = T0;
  const store = new ContentStore(pointDir);
  stores.push(store);
  const open = () => {
    const au = new PointAuthority(p, pointDir, undefined, { now: () => now, graceMs: GRACE_MS });
    authorities.push(au);
    return au;
  };
  const marks = () => {
    const raw = p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'sweep_orphans'`);
    return raw ? (JSON.parse(raw.value) as { v: number; orphans: Record<string, string> }) : null;
  };
  /** Désigne le couple par une ligne de fichier géré réelle (table `meeting_attachments`). */
  const declareManaged = (sha256: string) =>
    p.requireSession().db.run(
      `INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by)
       VALUES (?, ?, ?, 'note.txt', 'meetings/m/note.txt', 1, ?, ?, 'Camille')`,
      `pj-${sha256.slice(0, 8)}`,
      meeting.id,
      alpha.id,
      sha256,
      '2026-10-09T10:00:00Z',
    );
  return { a, p, alpha, pointDir, store, open, marks, declareManaged };
}

/** Contenu orphelin déposé au magasin du point (aucune déclaration ne le désigne). */
function orphan(store: ContentStore, pid: string, label: string): string {
  const sha = ContentStore.digest(new TextEncoder().encode(label));
  store.put(sha, pid, 'acct', new TextEncoder().encode(label));
  return sha;
}

describe('balayage en durée réelle (L8, REP-20261009-2100-BALAYAGE-DUREE)', () => {
  it('avant l’expiration : gardé ; à l’expiration exacte : retiré ; après : retiré', async () => {
    const { alpha, store, open } = await point();
    try {
      const sha = orphan(store, alpha.id, 'orphelin-expiration');
      const a1 = open();
      expect(a1.sweepContents()).toBe(0); // marqué à `now` (T0)
      now = T0 + GRACE_MS - 1;
      expect(a1.sweepContents()).toBe(0); // une milliseconde avant : gardé
      expect(store.get(sha, alpha.id)).not.toBeNull();
      now = T0 + GRACE_MS;
      expect(a1.sweepContents()).toBe(1); // expiration exacte : retiré (règle ≥)
      expect(store.get(sha, alpha.id)).toBeNull();

      const sha2 = orphan(store, alpha.id, 'orphelin-apres');
      now = T0 + GRACE_MS; // première observation déjà « vieille »
      expect(a1.sweepContents()).toBe(0); // marqué à maintenant
      now = T0 + GRACE_MS + 10 * GRACE_MS; // très largement après l'expiration
      expect(a1.sweepContents()).toBe(1);
      expect(store.get(sha2, alpha.id)).toBeNull();
    } finally {
      /* magasin fermé en afterEach (avant le nettoyage du dossier). */
    }
  });

  it('plusieurs redémarrages avant l’expiration : gardé', async () => {
    const { alpha, store, open } = await point();
    try {
      const sha = orphan(store, alpha.id, 'orphelin-redemarrages');
      for (let i = 0; i < 3; i++) {
        const a = open(); // le constructeur balaie au démarrage
        expect(a.sweepContents()).toBe(0);
        expect(store.get(sha, alpha.id)).not.toBeNull();
        a.close();
        authorities.splice(authorities.indexOf(a), 1);
        now += Math.floor(GRACE_MS / 4); // trois redémarrages, restant sous l'expiration
      }
      expect(store.get(sha, alpha.id)).not.toBeNull();
    } finally {
      /* magasin fermé en afterEach (avant le nettoyage du dossier). */
    }
  });

  it('aucun redémarrage : le passage périodique retire l’orphelin une fois le délai écoulé', async () => {
    const { alpha, store, open } = await point();
    try {
      const sha = orphan(store, alpha.id, 'orphelin-periodique');
      const a = open();
      expect(a.sweepContents()).toBe(0); // marqué — même autorité, aucun redémarrage
      now += GRACE_MS; // l'heure passe ; le passage horaire de `main.ts` appellera la même méthode
      expect(a.sweepContents()).toBe(1);
      expect(store.get(sha, alpha.id)).toBeNull();
    } finally {
      /* magasin fermé en afterEach (avant le nettoyage du dossier). */
    }
  });

  it('horloge reculée : marque ramenée à maintenant, délai relancé — jamais de retrait prématuré', async () => {
    const { alpha, store, open, marks } = await point();
    try {
      const sha = orphan(store, alpha.id, 'orphelin-horloge');
      const a = open();
      expect(a.sweepContents()).toBe(0); // marqué à T0
      // L'horloge recule de dix minutes : la marque (dans le futur > 5 min) repart à maintenant.
      now = T0 - 10 * 60_000;
      expect(a.sweepContents()).toBe(0);
      expect(store.get(sha, alpha.id)).not.toBeNull();
      expect(marks()!.orphans[`${sha}${NUL}${alpha.id}`]).toBe(new Date(now).toISOString());
      // Le délai repart de la marque corrigée : gardé jusqu'à son expiration.
      now += GRACE_MS - 1;
      expect(a.sweepContents()).toBe(0);
      expect(store.get(sha, alpha.id)).not.toBeNull();
      now += 1;
      expect(a.sweepContents()).toBe(1);
      expect(store.get(sha, alpha.id)).toBeNull();
    } finally {
      /* magasin fermé en afterEach (avant le nettoyage du dossier). */
    }
  });

  it('ancien format de marques repris : gardé au passage de reprise, retiré après le délai', async () => {
    const { p, alpha, store, open, marks } = await point();
    try {
      const sha = orphan(store, alpha.id, 'orphelin-ancien-format');
      // Marque de l'ancienne version : tableau JSON de clés, sans horodatage.
      p.requireSession().db.run(
        `INSERT INTO sync_state (key, value) VALUES ('sweep_orphans', ?)`,
        JSON.stringify([`${sha}${NUL}${alpha.id}`]),
      );
      const a = open(); // le constructeur balaie : chaque clé reçoit « maintenant »
      expect(store.get(sha, alpha.id)).not.toBeNull(); // gardé : le délai part de la reprise
      expect(marks()).toMatchObject({ v: 2, orphans: { [`${sha}${NUL}${alpha.id}`]: new Date(now).toISOString() } });
      now += GRACE_MS;
      expect(a.sweepContents()).toBe(1);
      expect(store.get(sha, alpha.id)).toBeNull();
    } finally {
      /* magasin fermé en afterEach (avant le nettoyage du dossier). */
    }
  });

  it('couple redevenu désigné entre-temps : démarqué, gardé après le délai', async () => {
    const { alpha, store, open, marks, declareManaged } = await point();
    try {
      const sha = orphan(store, alpha.id, 'orphelin-redeclared');
      const a = open();
      expect(a.sweepContents()).toBe(0); // marqué
      declareManaged(sha); // désigné entre deux passages
      now += 2 * GRACE_MS;
      expect(a.sweepContents()).toBe(0); // référencé : ni retiré, ni marqué
      expect(store.get(sha, alpha.id)).not.toBeNull();
      expect(marks()).toBeNull(); // aucune marque morte
    } finally {
      /* magasin fermé en afterEach (avant le nettoyage du dossier). */
    }
  });

  it('valeur de marque illisible : rien n’est retiré', async () => {
    const { p, alpha, store, open } = await point();
    try {
      const sha = orphan(store, alpha.id, 'orphelin-illisible');
      p.requireSession().db.run(`INSERT INTO sync_state (key, value) VALUES ('sweep_orphans', ?)`, 'pas du json {');
      const a = open();
      expect(a.sweepContents()).toBe(0); // aucune marque lue → orphelin re-marqué, gardé
      expect(store.get(sha, alpha.id)).not.toBeNull();
    } finally {
      /* magasin fermé en afterEach (avant le nettoyage du dossier). */
    }
  });

  it('réglage POS_SYNC_SWEEP_GRACE_HOURS : valide, absent, invalide', () => {
    const warn = vi.fn();
    expect(readSweepGraceMs({}, warn)).toBe(SWEEP_GRACE_DEFAULT_MS); // absent → 168 h
    expect(readSweepGraceMs({ POS_SYNC_SWEEP_GRACE_HOURS: '24' }, warn)).toBe(24 * 3_600_000);
    expect(readSweepGraceMs({ POS_SYNC_SWEEP_GRACE_HOURS: '1' }, warn)).toBe(3_600_000); // borne basse
    expect(readSweepGraceMs({ POS_SYNC_SWEEP_GRACE_HOURS: '8760' }, warn)).toBe(8760 * 3_600_000); // borne haute
    expect(warn).not.toHaveBeenCalled();
    for (const bad of ['0', '8761', 'abc', '1.5', '']) {
      warn.mockClear();
      expect(readSweepGraceMs({ POS_SYNC_SWEEP_GRACE_HOURS: bad }, warn)).toBe(SWEEP_GRACE_DEFAULT_MS);
      if (bad !== '') expect(warn).toHaveBeenCalledOnce(); // invalide : erreur lisible, valeur par défaut
    }
  });

  it('réglage invalide : erreur lisible consignée, le point démarre quand même', async () => {
    const { p, pointDir } = await point();
    vi.stubEnv('POS_SYNC_SWEEP_GRACE_HOURS', 'douze');
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    // Autorité sans injection : le délai est lu dans l'environnement — invalide → 168 h, signalé, démarrage normal.
    const a = new PointAuthority(p, pointDir);
    authorities.push(a);
    expect(err.mock.calls.map((c) => String(c[0])).join('')).toMatch(/POS_SYNC_SWEEP_GRACE_HOURS invalide/);
    expect(a.pointId).toBeTruthy();
    expect(a.sweepContents()).toBe(0);
  });
});
