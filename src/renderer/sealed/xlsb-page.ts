/**
 * Page de conversion d'un classeur en XLSB (SAP-06), chargée dans une fenêtre cachée **en bac à sable** (`src/main/sealed-page.ts`) :
 * ni Node, ni fichiers, ni réseau. `worker.mjs` (`scripts/sheetjs/`) et le moteur SheetJS qu'il importe ne sont pas regroupés ici :
 * ils viennent du composant livré, contrôlé par empreinte, et sont servis depuis la mémoire à côté de cette page.
 */
import { convert, errorCode } from './worker.mjs';
import type { SealedPageBridge, XlsbPageResult } from '../../core/documents/sealed-readers';

const bridge = (globalThis as { posSealedPage?: SealedPageBridge }).posSealedPage;
if (bridge) {
  bridge.take().then((source) => {
    let result: XlsbPageResult;
    try {
      result = { ok: true, ...convert(source as Uint8Array) };
    } catch (error) {
      result = { ok: false, error: errorCode(error) };
    }
    bridge.done(result);
  }, () => undefined);
}
