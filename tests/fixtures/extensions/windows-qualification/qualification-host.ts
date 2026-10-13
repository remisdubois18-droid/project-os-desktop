/** Deliberately test-only admission. No production file imports this fixture. */
import { app } from 'electron';
import type { IsolationStatus } from '../../../../src/core/contracts/api/extensions';
import type { HostCall, HostReply, HostRunRequest, RunClock } from '../../../../src/backend/modules/extensions/host-port';
import { ElectronExtensionHost } from '../../../../src/main/extension-host/host';
import { MECHANISM, PLATFORM_ACTIVATION, WEAKENING_SWITCHES } from '../../../../src/main/extension-host/probe';
import type { NativeToken } from './report';

export class QualificationHost extends ElectronExtensionHost {
  private stopped = false;
  readonly observed: { request: HostRunRequest; broker: (call: HostCall, clock: RunClock) => Promise<HostReply>; calls: HostCall[] }[] = [];
  onCall: ((call: HostCall) => void) | null = null;
  constructor(private readonly account: NativeToken) { super(); }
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
      return broker(call, clock);
    });
  }
  override dispose(): void { this.stopped = true; super.dispose(); }
}
