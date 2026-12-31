/**
 * Imprimeur en PDF réel du processus principal (demande L-17, `REP-20261006-1630-L-17.md` ; relecture MC86-L-1, L-6 à
 * L-8) : le harnais `tests/fixtures/print-harness/main.ts` est construit puis lancé dans Electron.
 *
 * - Document simple et document de près de 5 Mio (au-delà de la limite d'une adresse `data:`) : PDF produit.
 * - Document hostile **sans** politique de contenu propre (feuille, police, image, script, `fetch`, cadre, objet,
 *   vidéo, formulaire, `meta refresh`, gestionnaires en ligne) : PDF produit, **aucune requête** reçue par le serveur
 *   témoin ; imprimé aussi **sans** l'en-tête de politique de contenu de l'imprimeur : requêtes annulées et comptées
 *   par la session dédiée, toujours rien au témoin ; aucun script exécuté (console et titre observés) ; requête
 *   directe de la session dédiée annulée ; contrôle : le même document chargé normalement depuis le témoin y produit
 *   bien des requêtes (le témoin les voit).
 * - Deux impressions demandées ensemble : toutes deux rendues ; entrée refusée par le processus principal lui-même ;
 *   délai dépassé : erreur nommée ; aucune fenêtre laissée ouverte, aucun document gardé en mémoire.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';
import { expect, test } from '@playwright/test';

interface PdfOutcome {
  ok: boolean;
  head?: string;
  eof?: boolean;
  size?: number;
  marks?: { tagged: boolean; tree: boolean; french: boolean; outline: boolean };
  code?: string;
  message?: string;
}
interface Report {
  fatal?: string;
  simple: PdfOutcome;
  hostile: PdfOutcome & { hits: string[] };
  hostileNoCsp: PdfOutcome & { blocked: number; hits: string[] };
  pendingDocuments: number;
  scriptEvents: string[];
  direct: { ok: boolean; blocked: number; hits: string[] };
  control: { hits: string[] };
  big: PdfOutcome & { inputBytes: number; ms: number };
  parallel: PdfOutcome[];
  badOrientation: { ok: boolean; code?: string };
  timeout: { ok: boolean; code?: string; message?: string };
  windowsLeft: number;
  hitsAfterControl: string[];
}

const electronBin = resolve(`node_modules/electron/dist/electron${process.platform === 'win32' ? '.exe' : ''}`); // Windows : le binaire se nomme electron.exe

// CH-88 : ce test pilote son propre binaire Electron (`node_modules/electron`) et un harnais d'impression
// dédié — il ne s'exécute jamais contre `PROJECT_OS_E2E_EXECUTABLE`. Ignoré en recette empaquetée.
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'harnais d’impression sur le binaire Electron de développement, hors exécutable empaqueté (CH-88)');

test('impression en PDF : document produit, rien ne sort, entrées et délai contrôlés', async () => {
  test.setTimeout(300_000);
  const dir = mkdtempSync(join(tmpdir(), 'pos-print-'));
  try {
    const bundle = join(dir, 'main.js');
    await build({
      entryPoints: ['tests/fixtures/print-harness/main.ts'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node22',
      external: ['electron'],
      outfile: bundle,
      logLevel: 'warning',
    });
    const out = join(dir, 'report.json');
    const args = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), bundle];
    const r = spawnSync(electronBin, args, { env: { ...process.env, POS_HARNESS_ROOT: dir, POS_HARNESS_OUT: out }, encoding: 'utf8', timeout: 240_000 });
    let report: Report;
    try {
      report = JSON.parse(readFileSync(out, 'utf8')) as Report;
    } catch {
      throw new Error(`Compte rendu absent (statut ${r.status}) :\n${(r.stderr ?? '').slice(-3000)}`);
    }
    expect(report.fatal, report.fatal).toBeUndefined();

    expect(report.simple).toMatchObject({ ok: true, head: '%PDF-', eof: true });
    // D-1515 : un lecteur d'écran y trouve les titres et les tableaux, la langue, et les titres en signets.
    expect(report.simple.marks).toEqual({ tagged: true, tree: true, french: true, outline: true });
    expect(report.hostile).toMatchObject({ ok: true, head: '%PDF-', eof: true });
    expect(report.hostile.hits).toEqual([]);
    // Sans l'en-tête de politique de contenu : la session annule chaque requête et rien n'arrive au témoin.
    expect(report.hostileNoCsp).toMatchObject({ ok: true, head: '%PDF-' });
    expect(report.hostileNoCsp.blocked).toBeGreaterThanOrEqual(3);
    expect(report.hostileNoCsp.hits).toEqual([]);
    // JavaScript coupé : aucun script, aucun gestionnaire en ligne exécuté (avec ou sans politique de contenu).
    expect(report.scriptEvents).toEqual([]);
    expect(report.direct.ok).toBe(false);
    expect(report.direct.blocked).toBeGreaterThanOrEqual(1);
    expect(report.direct.hits).toEqual([]);
    // Contrôle : le témoin voit bien les requêtes du même document chargé normalement.
    expect(report.control.hits).toEqual(expect.arrayContaining(['/style.css', '/img.png', '/script.js', '/fetch']));

    expect(report.big.inputBytes).toBeGreaterThan(4 * 1024 * 1024);
    expect(report.big).toMatchObject({ ok: true, head: '%PDF-' });
    expect(report.parallel).toEqual([
      { ok: true, head: '%PDF-' },
      { ok: true, head: '%PDF-' },
    ]);
    expect(report.badOrientation).toEqual({ ok: false, code: 'VALIDATION' });
    expect(report.timeout).toMatchObject({ ok: false, code: 'INTERNAL' });
    expect(report.timeout.message).toMatch(/délai/);
    expect(report.windowsLeft).toBe(0);
    expect(report.pendingDocuments).toBe(0);
    expect(report.hitsAfterControl).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
