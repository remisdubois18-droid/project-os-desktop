/**
 * Page de lecture d'une base LibreOffice (D-751), chargée dans une fenêtre cachée **en bac à sable** (`src/main/sealed-page.ts`) :
 * ni Node, ni fichiers, ni réseau. Elle reçoit les données prises dans le fichier et rend une table en JSON, revérifiée en entier
 * par la partie locale (`src/backend/modules/imports/odb-integrated.ts`).
 */
import type { OdbPageResult, SealedPageBridge } from '../../core/documents/sealed-readers';
import { readOdbBytes, type OdbReadInput } from '../../core/imports/odb-reader';

const bridge = (globalThis as { posSealedPage?: SealedPageBridge }).posSealedPage;
if (bridge) {
  bridge.take().then(async (input) => {
    const outcome = await readOdbBytes(input as OdbReadInput);
    const result: OdbPageResult = outcome.ok ? { ok: true, json: new TextEncoder().encode(JSON.stringify(outcome.result)) } : outcome;
    bridge.done(result);
  }).catch(() => bridge.done({ ok: false, error: 'corrupt' } satisfies OdbPageResult));
}
