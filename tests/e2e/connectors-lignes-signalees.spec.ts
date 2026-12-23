/**
 * Tranche CF-E0 (fiche `connecteurs-familles` v11) — lignes signalées et lignes en erreur dans l'application assemblée,
 * en espace individuel (aucun bandeau d'équipe) :
 * 1. une ligne retirée du fichier : l'analyse dit « Rien à écrire. 1 ligne signalée … », jamais « Rien à
 *    synchroniser : Project OS et le fichier sont à jour. » ;
 * 2. application par politique avec une autre ligne modifiée : le compte rendu cite la ligne signalée ;
 * 3. seconde ligne portant une référence « en double » pendant l'application par politique d'une autre ligne modifiée :
 *    le compte rendu cite la ligne en erreur.
 *
 * Attente écrite pour rester vraie avec R2 a de CF-E1a (les deux lignes d'une référence en double deviennent alors en
 * erreur) : l'essai n'affirme pas un nombre fixe ; il affirme que (1) la seconde ligne en double est citée, (2) chaque
 * ligne `signal` ou `error` de l'analyse que la politique applique est citée, et aucune autre, (3) le nombre affiché
 * égale ce compte. L'analyse de référence est lue par `connectors.analyse` juste avant « Appliquer selon la politique »,
 * sur le même fichier : c'est celle que `connectors.run` refait et rend dans `runResult.analysis`.
 */
import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConnectorAnalysis } from '../../src/core/contracts/api/connectors';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { CSV_BOM, csvLines } from '../../src/core/domain/csv';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Désignation d'une ligne comme l'écran la cite : numéro, sinon référence, sinon titre. */
const designation = (r: ConnectorAnalysis['rows'][number]) => (r.line !== null ? `ligne ${r.line}` : r.ref ? r.ref : `« ${r.title} »`);

/** Lit le compte rendu des lignes en attente : nombre affiché et désignations citées. */
function parsePending(text: string): { count: number; cited: string[] } {
  const m = /^(\d+) lignes? signalées? ou en erreur n’(?:ont|a) pas été traitées? \((.*)\) : utilisez « Analyser la synchronisation » pour choisir ou corriger le fichier\.$/.exec(text.trim());
  if (!m) throw new Error(`compte rendu inattendu : ${text}`);
  return { count: Number(m[1]), cited: m[2]!.split(', ') };
}

test('lignes signalées et en erreur citées : analyse sans écriture et compte rendu de la politique (espace individuel)', async () => {
  const s = sandbox();
  const file = join(s.root, 'suivi.csv');
  const write = (rows: string[][]) => writeFileSync(file, CSV_BOM + csvLines([['Référence', 'Titre'], ...rows], ';'));
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace lignes');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Lignes'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace lignes');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const items: { id: string; ref: string; title: string }[] = [];
    for (const title of ['Recenser les besoins', 'Choisir le prestataire', 'Former les équipes']) {
      items.push(await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields: {} }));
    }
    const [a1, a2, a3] = items as [(typeof items)[0], (typeof items)[0], (typeof items)[0]];
    write(items.map((i) => [i.ref, i.title]));
    const c = await api<{ id: string }>(page, 'connectors.create', {
      projectId: project.id,
      kind: 'spreadsheet',
      label: 'Suivi partagé',
      filePath: file,
      spreadsheet: { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'file' }] },
    });
    // Première synchronisation (rapprochement par référence), confirmée.
    const first = await api<ConnectorAnalysis>(page, 'connectors.analyse', { id: c.id });
    expect(first.first).toBe(true);
    await api(page, 'connectors.apply', { id: c.id, fingerprint: first.fingerprint, choices: {} });

    await rubrique(page, 'Connecteurs');
    await page.getByRole('button', { name: 'Synchroniser « Suivi partagé »' }).click();
    await expect(page.getByText('Rien à synchroniser : Project OS et le fichier sont à jour.')).toBeVisible();
    // Espace individuel : aucun bandeau d'équipe, ni dans la synchronisation, ni près de la politique, ni en messagerie.
    await expect(page.locator('[data-team-notice]')).toHaveCount(0);

    // 1. Ligne retirée du fichier : signalée, rien à écrire, jamais « à jour ».
    write([
      [a1.ref, a1.title],
      [a3.ref, a3.title],
    ]);
    await page.getByRole('button', { name: 'Relancer l’analyse' }).click();
    const notice = page.locator('[data-nothing-to-do]');
    await expect(notice).toHaveText(`Rien à écrire. 1 ligne signalée ci-dessous (${a2.ref}) attend votre choix ou une correction du fichier.`);
    await expect(page.getByText('Rien à synchroniser : Project OS et le fichier sont à jour.')).toHaveCount(0);
    await expect(page.locator(`tr[data-row="${a2.ref}"]`)).toHaveAttribute('data-status', 'signal');
    await shot(page, 'cf-e0-01-rien-a-ecrire');

    // Politique : reporter dans le projet et réécrire le fichier, sans création.
    await page.getByRole('radio', { name: 'Appliquer selon une politique' }).check();
    await page.getByRole('button', { name: 'Enregistrer la politique' }).click();
    await expect(page.getByRole('button', { name: 'Appliquer selon la politique' })).toBeVisible();

    const applyByPolicy = async () => {
      const expected = await api<ConnectorAnalysis>(page, 'connectors.analyse', { id: c.id });
      const report = page.locator('[data-policy-run="applied"]');
      // Le compte rendu de l'application précédente peut encore être affiché : attendre le nouveau.
      const before = (await report.count()) > 0 ? await report.innerText() : null;
      await page.getByRole('button', { name: 'Appliquer selon la politique' }).click();
      if (before !== null) await expect(report).not.toHaveText(before);
      await expect(report).toContainText('Synchronisation appliquée selon la politique : 1 ligne reportée dans le projet');
      const pending = expected.rows.filter((r) => r.status === 'signal' || r.status === 'error');
      // D-360 : le compte rendu précédent peut reparaître un instant pendant l'application (essai instable, ~1 fois sur 3) :
      // on attend que le compte rendu affiché porte autant de lignes citées que l'analyse, puis on le compare en détail.
      const lire = async () => parsePending(await report.locator('[data-policy-pending]').innerText());
      await expect.poll(async () => (await lire()).cited.length, { timeout: 10_000 }).toBe(pending.length);
      const shown = await lire();
      return { expected, pending, shown };
    };

    // 2. Une autre ligne modifiée, appliquée par la politique : la ligne signalée est citée.
    write([
      [a1.ref, a1.title],
      [a3.ref, 'Former les équipes (fichier)'],
    ]);
    const second = await applyByPolicy();
    expect(second.pending.map(designation)).toEqual([a2.ref]);
    expect(second.shown).toEqual({ count: 1, cited: [a2.ref] });
    expect((await api<{ title: string }>(page, 'items.get', { id: a3.id })).title).toBe('Former les équipes (fichier)');
    await shot(page, 'cf-e0-02-politique-ligne-signalee');

    // 3. Seconde ligne portant la référence de A-1 (« en double ») pendant l'application d'une autre ligne modifiée.
    write([
      [a1.ref, a1.title],
      [a3.ref, 'Former les équipes (fichier, bis)'],
      [a1.ref, 'Doublon ajouté à la main'],
    ]);
    const third = await applyByPolicy();
    // (1) la seconde ligne en double (ligne 4 du fichier) est en erreur et citée.
    expect(third.expected.rows.find((r) => r.line === 4)?.status).toBe('error');
    expect(third.shown.cited).toContain('ligne 4');
    // (2) chaque ligne `signal` ou `error` de l'analyse est citée, et aucune autre ; (3) le nombre affiché égale ce compte.
    expect([...third.shown.cited].sort()).toEqual(third.pending.map(designation).sort());
    expect(third.shown.count).toBe(third.pending.length);
    expect(third.pending.map(designation)).toContain(a2.ref);
    expect((await api<{ title: string }>(page, 'items.get', { id: a3.id })).title).toBe('Former les équipes (fichier, bis)');
    await shot(page, 'cf-e0-03-politique-ligne-en-double');
  } finally {
    await app.close();
  }
});
