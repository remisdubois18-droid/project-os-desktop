/**
 * Hôte isolé des extensions à code — responsable : chantier N (R-17, lot X2). Création et confinement du processus
 * isolé ; branchement dans le processus principal : `registerExtensionHost(backend, createExtensionHost())` (demande
 * N-1 à la coordination).
 */
import { ElectronExtensionHost, type ExtensionHostOptions } from './host';

export { ElectronExtensionHost } from './host';
export { PLATFORM_ACTIVATION, platformStatus } from './probe';

export function createExtensionHost(opts: ExtensionHostOptions = {}): ElectronExtensionHost {
  return new ElectronExtensionHost(opts);
}
