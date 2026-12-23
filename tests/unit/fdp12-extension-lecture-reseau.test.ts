/**
 * FDP-12 (audit du 21/12/2026) — une extension qui demande « Lire des données » et « Réseau : hôtes déclarés » est signalée
 * par un avertissement fort, adresses nommées, avant l'accord.
 */
import { describe, expect, it } from 'vitest';
import type { ExtensionScope } from '../../src/core/contracts/api/extensions';
import { parseManifest } from '../../src/core/extensions';
import { oneProjectScopes } from '../../src/core/extensions/scope';

const manifest = (permissions: string[], network?: unknown) =>
  JSON.stringify({
    format: 'project-os/extension',
    formatVersion: 1,
    id: 'exemple.envoi',
    name: 'Envoi',
    version: '1.0.0',
    compatibility: { minAppVersion: '0.0.0', formats: {} },
    permissions,
    contributions: [],
    execution: { entry: 'code/main.js', sha256: 'b'.repeat(64), api: 1 },
    ...(network ? { network } : {}),
  });
const readNetwork = (text: string) => parseManifest(text).findings.find((f) => f.code === 'read_network');

describe('lecture des données et réseau ensemble (FDP-12)', () => {
  it('avertissement fort qui nomme les adresses et rappelle l’absence de masquage', () => {
    const f = readNetwork(manifest(['data.read', 'network.hosts'], { hosts: [{ url: 'https://api.exemple.fr' }, { url: 'https://stats.exemple.org' }] }));
    expect(f?.severity).toBe('warning');
    expect(f?.message).toContain('https://api.exemple.fr, https://stats.exemple.org');
    expect(f?.message).toContain('ni masqués ni montrés');
    expect(f?.message).toContain('un seul projet à la fois');
  });
  it('rien de tel pour la lecture seule, ou le réseau seul', () => {
    expect(readNetwork(manifest(['data.read']))).toBeUndefined();
    expect(readNetwork(manifest(['network.hosts'], { hosts: [{ url: 'https://api.exemple.fr' }] }))).toBeUndefined();
  });
});

describe('un seul projet à la fois (FDP-12, choix du 23/12/2026)', () => {
  const lookup = { item: (id: string) => (id === 'a1' ? { projectId: 'A', typeKey: 'action' } : undefined) };
  const A: ExtensionScope = { kind: 'project', projectId: 'A' };
  const usable = (...scopes: ExtensionScope[]) => oneProjectScopes(scopes, lookup);
  it('garde les portées d’un même projet, y compris un type et un objet de ce projet', () => {
    const scopes: ExtensionScope[] = [A, { kind: 'type', typeKey: 'action', projectId: 'A' }, { kind: 'object', objectId: 'a1' }];
    expect(usable(...scopes)).toEqual(scopes);
  });
  it('écarte l’espace, un type sans projet et un objet disparu, sans toucher au projet choisi', () => {
    expect(usable({ kind: 'workspace' })).toEqual([]);
    expect(usable({ kind: 'type', typeKey: 'action' }, A)).toEqual([A]);
    expect(usable({ kind: 'object', objectId: 'absent' })).toEqual([]);
  });
  it('deux projets : rien n’est ouvert', () => {
    expect(usable(A, { kind: 'project', projectId: 'B' })).toEqual([]);
  });
});
