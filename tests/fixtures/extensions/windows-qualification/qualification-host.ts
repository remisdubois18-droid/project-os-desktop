/** Deliberately test-only admission. No production file imports this fixture. */
import { app } from 'electron';
import type { IsolationStatus } from '../../../../src/core/contracts/api/extensions';
import type { HostCall, HostReply, HostRunRequest, RunClock } from '../../../../src/backend/modules/extensions/host-port';
import { declareQualificationHost } from '../../../../src/backend/modules/extensions/code-rule';
import { ElectronExtensionHost } from '../../../../src/main/extension-host/host';
import { MECHANISM, PLATFORM_ACTIVATION, WEAKENING_SWITCHES } from '../../../../src/main/extension-host/probe';
import type { NativeToken } from './report';

export class QualificationHost extends ElectronExtensionHost {
  private stopped = false;
  readonly observed: { request: HostRunRequest; broker: (call: HostCall, clock: RunClock) => Promise<HostReply>; calls: HostCall[] }[] = [];
  onCall: ((call: HostCall) => void) | null = null;
  /** Retard des réponses du courtier (cas rate_limit seulement) : éprouve le plafond d'appels en attente de l'hôte réel. */
  brokerDelayMs = 0;
  constructor(private readonly account: NativeToken) {
    super();
    // Reprise SEC-2d (C-2) : l'hôte se DÉCLARE hôte de qualification (processus de la recette, jamais le produit) ; seule
    // cette déclaration lève la règle « code refusé sous Windows », et seulement quand son statut se dit disponible.
    declareQualificationHost(this);
  }
  override status(): IsolationStatus {
    const ordinary = super.status();
    if (this.stopped || process.platform !== 'win32' || process.arch !== 'x64' || this.account.elevated || this.account.admin || this.account.integrity !== 8192 ||
      WEAKENING_SWITCHES.some((s) => app.commandLine.hasSwitch(s)) ||
      ordinary.reason !== PLATFORM_ACTIVATION.win32!.reason || PLATFORM_ACTIVATION.win32!.active) return ordinary.available ? { ...ordinary, available: false, mechanism: null, reason: 'Qualification refusée.' } : ordinary;
    return { available: true, platform: 'win32', mechanism: MECHANISM, reason: 'Qualification Windows uniquement ; produit non activé.' };
  }
  override run(request: HostRunRequest, broker: (call: HostCall, clock: RunClock) => Promise<HostReply>) {
    const observed = { request, broker, calls: [] as HostCall[] };
    this.observed.push(observed);
    return super.run(request, (call, clock) => {
      observed.calls.push(structuredClone(call));
      this.onCall?.(call);
      if (this.brokerDelayMs <= 0) return broker(call, clock);
      const delay = this.brokerDelayMs;
      return new Promise<void>((done) => setTimeout(done, delay)).then(() => broker(call, clock));
    });
  }
  override dispose(): void { this.stopped = true; super.dispose(); }
}
