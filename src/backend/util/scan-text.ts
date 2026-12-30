/**
 * Lecteur de scans (D-1084) installé par la partie locale au démarrage de l'application (`backend/process/service.ts`) : il reçoit des
 * octets et rend un résultat non sûr, vérifié ici. Absent (essais sous Node) : aucun scan n'est lu.
 */
import { checkScanResult, type ScanKind, type ScanResult } from '../../core/documents/scan-text';

export type ScanReader = (input: { kind: ScanKind; bytes: Uint8Array }) => Promise<unknown>;
let scanReader: ScanReader | null = null;

/** `null` le retire. */
export function registerScanReader(reader: ScanReader | null): void {
  scanReader = reader;
}

export const canReadScans = (): boolean => scanReader !== null;

export async function readScan(input: { kind: ScanKind; bytes: Uint8Array }): Promise<ScanResult> {
  if (!scanReader) return { ok: false, error: 'stopped' };
  try {
    return checkScanResult(await scanReader(input)) ?? { ok: false, error: 'unreadable' };
  } catch {
    return { ok: false, error: 'stopped' };
  }
}
