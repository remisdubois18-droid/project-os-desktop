/**
 * Chantier Q — vérification Linux du mode équipe (UC-42, `UC42.verif-deux-instances`, LIV-20260930-1540-Q) :
 * un point de synchronisation **réel** (processus séparé construit depuis `src/backend/sync-server/main.ts`, sources
 * jamais modifiées ; boucle locale, dossier temporaire) et **deux instances** de l'application Electron (deux dossiers
 * de données distincts ; la seconde rejoint l'équipe par `sync.join`, jamais par une copie de dossier, LK6-1).
 *
 * Exige un coffre du poste disponible : lancer par `sh tests/qualite/avec-trousseau.sh equipe-deux-instances`
 * (trousseau réel et jetable). Sans trousseau, le test est ignoré avec son motif (rien n'est simulé). Les instances
 * sont lancées sans le chargeur Electron de Playwright, qui impose `--password-store=basic` (voir `launchAvecCoffre`).
 *
 * `sync.join`, l'émission et la révocation des jetons n'ont pas encore d'écran (assistant « Rejoindre une équipe » du
 * chantier P) : appelés par le pont de l'interface, comme le ferait l'écran. Le reste passe par l'interface quand elle
 * existe (création d'objets, « Synchroniser maintenant », listes).
 */
import { expect, test, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { api, apiRaw, createWorkspace, launchAvecCoffre, nav, sandbox } from './aides';

const BOOT = 'jeton-amorcage-qualite-0123456789-abcdef-jetable';

async function startPoint(dir: string, archive: string): Promise<{ proc: ChildProcess; url: string; log: string[] }> {
  const entry = join(dir, 'point.cjs');
  await build({
    entryPoints: [resolve('src/backend/sync-server/main.ts')],
    outfile: entry,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
    logLevel: 'error',
  });
  const log: string[] = [];
  const proc = spawn(process.execPath, [entry], {
    env: { ...process.env, POS_SYNC_TOKEN: BOOT, POS_SYNC_HOST: '127.0.0.1', POS_SYNC_PORT: '0', POS_SYNC_DATA: join(dir, 'donnees'), POS_SYNC_ARCHIVE: archive },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const port = await new Promise<number>((res, rej) => {
    const t = setTimeout(() => rej(new Error(`point non démarré : ${log.join('')}`)), 30_000);
    proc.stdout!.on('data', (b: Buffer) => {
      log.push(b.toString());
      const m = /LISTENING (\d+)/.exec(log.join(''));
      if (m) {
        clearTimeout(t);
        res(Number(m[1]));
      }
    });
    proc.stderr!.on('data', (b: Buffer) => log.push(b.toString()));
    proc.on('exit', (code) => rej(new Error(`point arrêté (${code}) : ${log.join('')}`)));
  });
  return { proc, url: `http://127.0.0.1:${port}`, log };
}

/** « Synchroniser maintenant » depuis l'écran du point ; rend le message affiché. */
async function syncUi(page: Page): Promise<string> {
  await nav(page).getByRole('button', { name: 'Point de synchronisation', exact: true }).click();
  const shown = page.locator('p.banner[role="status"]').filter({ hasNotText: /horloge/i });
  const before = await shown.count();
  await page.getByRole('button', { name: 'Synchroniser maintenant' }).click();
  await expect(shown).toHaveCount(before === 0 ? 1 : before);
  return (await shown.last().textContent()) ?? '';
}

async function openActions(page: Page, project: string): Promise<void> {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: project }).first().click();
  await page.getByRole('tab', { name: 'Actions' }).click();
}

test('deux instances et un point réel : inscription, envoi, réception, concurrence, droits, révocation', async () => {
  test.setTimeout(300_000);
  const sA = sandbox();
  const sB = sandbox();
  const pointDir = join(sA.root, '..', `${sA.root.split('/').pop()}-point`);
  mkdirSync(pointDir, { recursive: true });
  let point: Awaited<ReturnType<typeof startPoint>> | null = null;
  const A = await launchAvecCoffre(sA);
  const B = await launchAvecCoffre(sB);
  try {
    const pa = A.page;
    const pb = B.page;
    await createWorkspace(pa, sA, 'Équipe Q', 'Camille');

    // 1. Poste A : espace d'équipe, projet, comptes Lou (lecture et écriture sur Alpha) et Obs (observateur).
    const alpha = await api<{ id: string }>(pa, 'projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await api<{ currentAccount: { id: string } }>(pa, 'access.enableTeam', { confirm: true })).currentAccount;
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const obs = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Obs' });
    const rw = await api<{ id: string }>(pa, 'access.createRole', { name: 'Lecture et écriture', fromPreset: 'responsable-projet' });
    const ro = await api<{ id: string }>(pa, 'access.createRole', { name: 'Lecture', fromPreset: 'observateur' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'project', projectId: alpha.id } });
    await api(pa, 'access.assign', { accountId: obs.id, roleId: ro.id, scope: { kind: 'project', projectId: alpha.id } });

    // 2. Point réel : état initial = sauvegarde de l'espace de A.
    const archive = join(pointDir, 'etat-initial.zip');
    await api(pa, 'backup.create', { destination: archive });
    point = await startPoint(pointDir, archive);

    // 3. A s'inscrit avec le jeton de son compte (émis par le premier administrateur avec le jeton d'amorçage).
    await api(pa, 'sync.configure', { url: point.url, profile: 'poste' });
    const tokA = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    const stored = await apiRaw(pa, 'sync.setToken', { token: tokA.token });
    test.skip(!stored.ok && stored.code === 'UNSUPPORTED', `coffre du poste indisponible (${stored.message}) : lancer par tests/qualite/avec-trousseau.sh`);
    expect(stored.ok).toBe(true);
    const regA = await api<{ node: { state: string } }>(pa, 'sync.register', undefined);
    expect(regA.node.state).toBe('registered');
    const tokLou = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });

    // 4. B rejoint l'équipe par l'état du point (dossier neuf, jamais une copie), puis choisit Lou.
    const joined = await api<{ node: string }>(pb, 'sync.join', { url: point.url, profile: 'poste', token: tokLou.token, directory: join(sB.workspaces, 'Équipe Q') });
    expect(joined.node).toBeTruthy();
    await api(pb, 'access.selectAccount', { accountId: lou.id });
    await pb.reload();
    await expect(pb.locator('.sidebar-ws-name')).toHaveText('Équipe Q');

    // 5. Modification sur A (interface) → visible sur B après synchronisation (interface).
    await openActions(pa, 'Alpha');
    await pa.getByRole('button', { name: '+ Action' }).click();
    await pa.getByRole('dialog').getByLabel('Titre').fill('Action de Camille');
    await pa.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
    await expect(pa.getByRole('dialog')).toBeHidden();
    console.log('Synchronisation A (écran) :', await syncUi(pa));
    console.log('Synchronisation B (écran) :', await syncUi(pb));
    await openActions(pb, 'Alpha');
    await expect(pb.locator('.view-list')).toContainText('Action de Camille');

    // 6. Modification sur B → visible sur A, écrite au nom de Lou.
    await pb.getByRole('button', { name: '+ Action' }).click();
    await pb.getByRole('dialog').getByLabel('Titre').fill('Action de Lou');
    await pb.getByRole('dialog').getByRole('button', { name: 'Créer' }).click();
    await expect(pb.getByRole('dialog')).toBeHidden();
    const runB = await api<{ ok: boolean; sent: number }>(pb, 'sync.syncNow', undefined);
    expect(runB).toMatchObject({ ok: true, sent: 1 });
    expect(await api<{ ok: boolean; received: number }>(pa, 'sync.syncNow', undefined)).toMatchObject({ ok: true, received: 1 });
    const itemsA = await api<{ id: string; title: string; rev: number }[]>(pa, 'items.list', { projectId: alpha.id });
    const louItem = itemsA.find((i) => i.title === 'Action de Lou')!;
    expect(louItem).toBeTruthy();
    const hist = await api<{ actorName: string }[]>(pa, 'history.list', { entityId: louItem.id, limit: 10 });
    expect(hist.every((e) => e.actorName === 'Lou')).toBe(true);

    // 7. Modification concurrente du même champ, hors synchronisation, puis A synchronise d'abord, B ensuite.
    const target = itemsA.find((i) => i.title === 'Action de Camille')!;
    const onB = await api<{ rev: number }>(pb, 'items.get', { id: target.id });
    await api(pa, 'items.update', { id: target.id, rev: target.rev, title: 'Titre de Camille (A)' });
    await api(pb, 'items.update', { id: target.id, rev: onB.rev, title: 'Titre de Lou (B)' });
    const c1 = await api<Record<string, unknown>>(pa, 'sync.syncNow', undefined);
    const c2 = await api<Record<string, unknown>>(pb, 'sync.syncNow', undefined);
    const c3 = await api<Record<string, unknown>>(pa, 'sync.syncNow', undefined);
    const titleA = (await api<{ title: string }>(pa, 'items.get', { id: target.id })).title;
    const titleB = (await api<{ title: string }>(pb, 'items.get', { id: target.id })).title;
    const journalB = await api<{ entries: { method: string; state: string; error?: { code: string } }[] }>(pb, 'sync.journal', {});
    type Conflict = { id: string; kind: string; state: string; fields: { key: string; base: unknown; mine: unknown; theirs: unknown }[] };
    const conflictsB = await api<Conflict[]>(pb, 'sync.conflicts', {});
    const histB = await api<{ actorName: string; changes?: unknown }[]>(pb, 'history.list', { entityId: target.id, limit: 20 });
    console.log('Concurrence :', JSON.stringify({ c1, c2, c3, titleA, titleB, conflictsB }, null, 1));
    // C4 (intégré dans `c893e7b`) : le point refuse l'opération de B (CONFLICT) ; B reçoit la valeur de A et garde un
    // conflit ouvert « même champ » avec les deux valeurs ; l'historique de B garde les deux. Aucune perte.
    expect(titleA).toBe('Titre de Camille (A)');
    expect(journalB.entries.some((e) => e.method === 'items.update' && e.state === 'refused' && e.error?.code === 'CONFLICT')).toBe(true);
    const conflict = conflictsB.find((x) => x.state === 'open' && x.kind === 'same-field')!;
    expect(conflict.fields).toEqual([{ key: 'title', base: 'Action de Camille', mine: 'Titre de Lou (B)', theirs: 'Titre de Camille (A)' }]);
    expect(JSON.stringify(histB)).toContain('Titre de Lou (B)');
    // Arbitrage sur B (par le pont : aucun écran d'arbitrage dans cet assemblage) : garder la valeur de B, puis
    // synchroniser : les deux postes convergent.
    await api(pb, 'sync.resolveConflict', { id: conflict.id, choice: 'mine' });
    expect(await api<{ ok: boolean; sent: number }>(pb, 'sync.syncNow', undefined)).toMatchObject({ ok: true, sent: 1 });
    expect(await api<{ ok: boolean; received: number }>(pa, 'sync.syncNow', undefined)).toMatchObject({ ok: true, received: 1 });
    expect((await api<{ title: string }>(pa, 'items.get', { id: target.id })).title).toBe('Titre de Lou (B)');
    expect((await api<{ title: string }>(pb, 'items.get', { id: target.id })).title).toBe('Titre de Lou (B)');
    expect((await api<Conflict[]>(pb, 'sync.conflicts', {})).filter((x) => x.state === 'open')).toEqual([]);

    // 8. Droits : sur B, le compte Obs (lecture) ne peut pas écrire.
    await api(pb, 'access.selectAccount', { accountId: obs.id });
    const denied = await apiRaw(pb, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Écrit par Obs' });
    expect(denied).toMatchObject({ ok: false, code: 'FORBIDDEN' });
    await api(pb, 'access.selectAccount', { accountId: lou.id });

    // 9. Révocation du jeton de Lou (premier administrateur, depuis A) : B est refusé par le point ; rien n'est perdu.
    await api(pb, 'items.create', { projectId: alpha.id, typeKey: 'action', title: 'Après révocation' });
    expect(await api<{ revoked: boolean }>(pa, 'sync.revokeAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).toMatchObject({ revoked: true });
    const refused = await api<{ ok: boolean; message: string }>(pb, 'sync.syncNow', undefined);
    expect(refused.ok).toBe(false);
    expect(refused.message).toMatch(/Jeton refusé/);
    expect((await api<{ counts: { pending: number } }>(pb, 'sync.journal', {})).counts.pending).toBeGreaterThanOrEqual(1);
    expect((await api<{ title: string }[]>(pb, 'items.list', { projectId: alpha.id })).map((i) => i.title)).toContain('Après révocation');
  } finally {
    await A.close();
    await B.close();
    point?.proc.kill();
  }
});
