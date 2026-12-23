/**
 * Page de lecture d'une section OneNote (SAP-06), chargée dans une fenêtre cachée **en bac à sable** (`src/main/sealed-page.ts`) :
 * ni Node, ni fichiers, ni réseau. Le module WebAssembly n'a aucun import ; c'est revérifié ici avant de l'instancier. Mêmes codes
 * que le programme lancé sous Node (`src/backend/util/one-wasm-host.ts`) : 0 (succès ou capacités), 2 (refus structuré), 64 (appel
 * inconnu), 70 (piège, erreur du moteur), 71 (module refusé), 72 (réservation impossible).
 */
import type { OnePageInput, OnePageResult, SealedPageBridge } from '../../core/documents/sealed-readers';

interface OneExports {
  memory: WebAssembly.Memory;
  po_alloc(size: number): number;
  po_read_section(): number;
  po_capabilities(): number;
  po_out_ptr(): number;
}
const FUNCTIONS = ['po_alloc', 'po_read_section', 'po_capabilities', 'po_out_ptr'] as const;

const failed = (code: number): OnePageResult => ({ code, output: new Uint8Array(0) });

async function read({ module: bytes, mode, input }: OnePageInput): Promise<OnePageResult> {
  if (mode !== '--capabilities' && mode !== '--read-section') return failed(64);
  const module = await WebAssembly.compile(new Uint8Array(bytes));
  const kinds = new Map(WebAssembly.Module.exports(module).map((e) => [e.name, e.kind]));
  if (WebAssembly.Module.imports(module).length !== 0 || kinds.get('memory') !== 'memory' || FUNCTIONS.some((name) => kinds.get(name) !== 'function')) return failed(71);
  const engine = (await WebAssembly.instantiate(module, {})).exports as unknown as OneExports;
  let length: number;
  if (mode === '--capabilities') length = engine.po_capabilities();
  else {
    const at = engine.po_alloc(input.length);
    if (!at) return failed(72);
    new Uint8Array(engine.memory.buffer, at, input.length).set(input);
    length = engine.po_read_section();
  }
  // La mémoire est relue après l'appel : `memory.buffer` peut avoir été remplacé par une croissance.
  const output = new Uint8Array(engine.memory.buffer, engine.po_out_ptr(), length).slice();
  const ok = (JSON.parse(new TextDecoder().decode(output)) as { ok?: unknown }).ok === true;
  return { code: mode === '--capabilities' || ok ? 0 : 2, output };
}

const bridge = (globalThis as { posSealedPage?: SealedPageBridge }).posSealedPage;
if (bridge) {
  bridge
    .take()
    .then((input) => read(input as OnePageInput))
    .then(
      (result) => bridge.done(result),
      () => bridge.done(failed(70)),
    );
}
