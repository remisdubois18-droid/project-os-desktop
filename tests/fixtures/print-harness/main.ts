/**
 * Harnais Electron de l'imprimeur en PDF réel (demande L-17 ; `src/main/print-host.ts`) : processus principal de test,
 * sans interface, qui imprime des documents HTML (simple, hostile, volumineux, en parallèle) et écrit un compte rendu
 * JSON. Un serveur témoin local reçoit toute requête qui sortirait ; une fenêtre de contrôle ordinaire charge le même
 * document hostile depuis le serveur témoin, pour prouver que le témoin voit bien les requêtes. Données fictives.
 *
 * Variables : `POS_HARNESS_ROOT` (dossier de travail, inscriptible), `POS_HARNESS_OUT` (compte rendu).
 */
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { BrowserWindow, app, session } from 'electron';
import { ElectronHtmlPrinter } from '../../../src/main/print-host';

const root = process.env.POS_HARNESS_ROOT!;
const out = process.env.POS_HARNESS_OUT!;
app.setPath('userData', join(root, 'userData'));
app.on('window-all-closed', () => undefined);

/** Traces d'exécution de script dans les fenêtres d'impression (aucune attendue : JavaScript coupé, MC87-B-1). */
const scriptEvents: string[] = [];
app.on('web-contents-created', (_e, wc) => {
  const isPrint = () => wc.getURL().startsWith('pos-print:');
  // Chromium écrit aussi dans la console les refus de la politique de contenu, même sans JavaScript : seuls comptent
  // les marqueurs écrits par les scripts du document hostile (« …-execute »).
  wc.on('console-message', (event) => {
    const message = (event as unknown as { message?: string }).message ?? '';
    if (isPrint() && message.includes('-execute')) scriptEvents.push(`console: ${message}`);
  });
  wc.on('page-title-updated', (_ev, title) => {
    if (isPrint() && title.includes('execute')) scriptEvents.push(`titre: ${title}`);
  });
});

const A4 = { orientation: 'landscape', pageSize: 'A4' } as const;
const SIMPLE =
  '<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>body{font-family:sans-serif}</style></head>' +
  '<body><h1>Planning de démonstration</h1><table><tr><th>Tâche</th><th>Début</th></tr><tr><td>Préparer</td><td>01/10/2026</td></tr></table></body></html>';

/** Document hostile **sans** politique de contenu propre : le port doit tenir seul (MC86-L-8). */
function hostile(base: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="refresh" content="0;url=${base}/refresh">
<link rel="stylesheet" href="${base}/style.css">
<link rel="prefetch" href="${base}/prefetch">
<style>@import url("${base}/import.css"); @font-face { font-family: x; src: url(${base}/font.woff); } body { background: url(${base}/bg.png); font-family: x; }</style>
<script src="${base}/script.js"></script>
<script>fetch("${base}/fetch"); new Image().src = "${base}/beacon";</script>
<script>console.log('script-execute'); document.title = 'script-execute';</script>
</head><body onload="console.log('onload-execute')"><p>Texte hostile &lt;b&gt;</p>
<img src="${base}/img.png"><img src="x:y" onerror="console.log('onerror-execute'); document.title = 'onerror-execute'"><iframe src="${base}/frame.html"></iframe><object data="${base}/object"></object>
<video src="${base}/video.mp4" autoplay></video><a href="${base}/lien">lien</a>
<form action="${base}/form" method="post"><input name="a" value="b"></form>
</body></html>`;
}

function head(pdf: Uint8Array): string {
  return Buffer.from(pdf.subarray(0, 5)).toString('latin1');
}
function hasEof(pdf: Uint8Array): boolean {
  return Buffer.from(pdf.subarray(Math.max(0, pdf.byteLength - 64))).toString('latin1').includes('%%EOF');
}
async function outcome<T>(p: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; code: string; message: string }> {
  try {
    return { ok: true, value: await p };
  } catch (e) {
    return { ok: false, code: (e as { code?: string }).code ?? 'ERREUR', message: e instanceof Error ? e.message : String(e) };
  }
}
/** D-1515 : marques d'un PDF que lit un lecteur d'écran (structure, langue) et signets de ses titres. */
function marks(pdf: Uint8Array): { tagged: boolean; tree: boolean; french: boolean; outline: boolean } {
  const text = Buffer.from(pdf).toString('latin1');
  return { tagged: /\/MarkInfo\s*<<[^>]*\/Marked\s+true/.test(text), tree: text.includes('/StructTreeRoot'), french: /\/Lang\s*\(fr\)/.test(text), outline: /\/Outlines\s+\d+/.test(text) };
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main(): Promise<Record<string, unknown>> {
  const hits: string[] = [];
  let base = '';
  const server = createServer((req, res) => {
    hits.push(req.url ?? '');
    if (req.url === '/controle.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(hostile(base));
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const report: Record<string, unknown> = { base: 'http://127.0.0.1:<port>' };
  const printer = new ElectronHtmlPrinter();

  // 1. Document simple.
  const simple = await outcome(printer.htmlToPdf(SIMPLE, A4));
  report.simple = simple.ok ? { ok: true, head: head(simple.value), eof: hasEof(simple.value), size: simple.value.byteLength, marks: marks(simple.value) } : simple;

  // 2. Document hostile : PDF produit, rien ne sort.
  const hostilePdf = await outcome(printer.htmlToPdf(hostile(base), { orientation: 'portrait', pageSize: 'A4' }));
  await pause(1500);
  report.hostile = {
    ...(hostilePdf.ok ? { ok: true, head: head(hostilePdf.value), eof: hasEof(hostilePdf.value), size: hostilePdf.value.byteLength } : hostilePdf),
    hits: [...hits],
  };

  // 2 bis. Même document **sans** l'en-tête de politique de contenu : la session dédiée annule (et compte) chaque
  // requête, aucun script n'est exécuté, rien n'arrive au témoin (MC87-B-1).
  const noCsp = new ElectronHtmlPrinter({ contentSecurityPolicy: false });
  const blockedNoCspBefore = noCsp.blockedTotal();
  const noCspPdf = await outcome(noCsp.htmlToPdf(hostile(base), A4));
  await pause(1500);
  report.hostileNoCsp = {
    ...(noCspPdf.ok ? { ok: true, head: head(noCspPdf.value) } : noCspPdf),
    blocked: noCsp.blockedTotal() - blockedNoCspBefore,
    hits: [...hits],
  };

  // 3. Réseau coupé par la session dédiée elle-même (indépendamment de la politique de contenu) : requête directe.
  const blockedBefore = printer.blockedTotal();
  const ses = await printer.isolatedSessionForTests();
  const direct = await outcome(ses.fetch(`${base}/direct`));
  report.direct = { ok: direct.ok, blocked: printer.blockedTotal() - blockedBefore, hits: [...hits] };

  // 4. Contrôle : le même document hostile, chargé depuis le témoin dans une fenêtre ordinaire, est vu par le témoin.
  const control = new BrowserWindow({ show: false, webPreferences: { session: session.fromPartition('controle-temoin'), sandbox: true } });
  await outcome(control.loadURL(`${base}/controle.html`));
  await pause(2000);
  if (!control.isDestroyed()) control.destroy();
  report.control = { hits: hits.filter((h) => h !== '/controle.html') };
  const afterControl = hits.length;

  // 5. Document de près de 5 Mio (au-delà de la limite d'une adresse data:, MC86-L-1).
  const rows = Array.from({ length: 2_000 }, (_, i) => `<tr><td>Ligne ${i}</td><td>${'x'.repeat(2_400)}</td></tr>`).join('');
  const big = `<!doctype html><html><head><meta charset="utf-8"></head><body><table>${rows}</table></body></html>`;
  const bigStart = Date.now();
  const bigPdf = await outcome(printer.htmlToPdf(big, A4));
  report.big = { inputBytes: Buffer.byteLength(big), ms: Date.now() - bigStart, ...(bigPdf.ok ? { ok: true, head: head(bigPdf.value), size: bigPdf.value.byteLength } : bigPdf) };

  // 6. Deux impressions demandées ensemble : toutes deux rendues (une à la fois).
  const both = await Promise.all([outcome(printer.htmlToPdf(SIMPLE, A4)), outcome(printer.htmlToPdf(SIMPLE, { orientation: 'portrait', pageSize: 'A4' }))]);
  report.parallel = both.map((o) => (o.ok ? { ok: true, head: head(o.value) } : o));

  // 7. Entrées refusées par le processus principal lui-même (défense en profondeur).
  const badOrientation = await outcome(printer.htmlToPdf(SIMPLE, { orientation: 'landscape; } </style><img src=x>', pageSize: 'A4' } as never));
  report.badOrientation = badOrientation.ok ? { ok: true } : { ok: false, code: badOrientation.code };

  // 8. Délai dépassé : erreur nommée, fenêtre détruite.
  const slow = new ElectronHtmlPrinter({ timeoutMs: 1 });
  const timeout = await outcome(slow.htmlToPdf(SIMPLE, A4));
  report.timeout = timeout.ok ? { ok: true } : { ok: false, code: timeout.code, message: timeout.message };

  // 9. Aucune fenêtre laissée ouverte ; rien de plus n'est sorti.
  await pause(500);
  report.windowsLeft = BrowserWindow.getAllWindows().length;
  report.pendingDocuments = printer.pendingDocuments();
  report.scriptEvents = [...scriptEvents];
  report.hitsAfterControl = hits.slice(afterControl);
  server.close();
  return report;
}

app
  .whenReady()
  .then(main)
  .then(
    (report) => writeFileSync(out, JSON.stringify(report, null, 2)),
    (e) => writeFileSync(out, JSON.stringify({ fatal: e instanceof Error ? `${e.message}\n${e.stack}` : String(e) })),
  )
  .finally(() => app.exit(0));
