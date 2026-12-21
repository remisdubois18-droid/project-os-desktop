/**
 * Constat SAP-13 (audit du 21/12/2026) — secret copié (lien de réunion, `shell.copySecret`) : sous Windows, écrit dans la
 * même écriture que les marques qui le tiennent hors de l'historique du presse-papiers (Windows + V) et de sa
 * synchronisation entre appareils ; ailleurs, texte seul comme avant ; écriture groupée refusée : texte seul. L'effacement
 * après le délai reste celui de P-8. Doubles d'essai, aucune donnée réelle.
 */
import { describe, expect, it } from 'vitest';
import { SecretClipboard, WINDOWS_PRIVATE_FORMATS, windowsSecretRecord, type ClipboardLike, type TimerLike } from '../../src/main/secret-clipboard';

type Written = Record<string, string | Blob>;

function fakeClipboard(opts: { failWrite?: boolean } = {}): ClipboardLike & { text: string; writes: Written[]; textWrites: number } {
  return {
    text: '',
    writes: [],
    textWrites: 0,
    readText() {
      return this.text;
    },
    writeText(t: string) {
      this.text = t;
      this.textWrites++;
    },
    clear() {
      this.text = '';
    },
    async write(items: unknown[]) {
      if (opts.failWrite) throw new Error('format refusé');
      const record = items[0] as Written;
      this.writes.push(record);
      this.text = record['text/plain'] as string;
    },
  };
}

const timers: TimerLike = { setTimeout: () => 1, clearTimeout: () => undefined };
const asItem = (record: Written) => record;

describe('secret copié sous Windows : hors de l’historique et de la synchronisation (SAP-13)', () => {
  it('une seule écriture : le texte et les trois marques, chacune à 0 sur quatre octets', async () => {
    const clip = fakeClipboard();
    const sc = new SecretClipboard(clip, timers, 60, { platform: 'win32', makeItem: asItem });
    await sc.copy('https://visio.exemple/r/abc?pwd=XYZ');
    expect(clip.writes).toHaveLength(1);
    expect(clip.textWrites).toBe(0);
    const record = clip.writes[0]!;
    expect(record['text/plain']).toBe('https://visio.exemple/r/abc?pwd=XYZ');
    expect(Object.keys(record).sort()).toEqual(['text/plain', ...WINDOWS_PRIVATE_FORMATS].sort());
    for (const f of WINDOWS_PRIVATE_FORMATS) expect([...new Uint8Array(await (record[f] as Blob).arrayBuffer())], f).toEqual([0, 0, 0, 0]);
    expect(WINDOWS_PRIVATE_FORMATS).toEqual([
      'electron application/osclipboard;format="ExcludeClipboardContentFromMonitorProcessing"',
      'electron application/osclipboard;format="CanIncludeInClipboardHistory"',
      'electron application/osclipboard;format="CanUploadToCloudClipboard"',
    ]);
    // L'effacement de P-8 reste : le secret est encore là, il est vidé.
    await expect(sc.clearIfOwned()).resolves.toBe(true);
    expect(clip.text).toBe('');
  });

  it('écriture groupée refusée : le texte seul est copié, comme avant', async () => {
    const clip = fakeClipboard({ failWrite: true });
    const sc = new SecretClipboard(clip, timers, 60, { platform: 'win32', makeItem: asItem });
    await sc.copy('lien-secret');
    expect(clip.textWrites).toBe(1);
    expect(clip.text).toBe('lien-secret');
    expect(sc.holdsSecret).toBe(true);
  });

  it('hors de Windows : texte seul, aucune marque', async () => {
    const clip = fakeClipboard();
    const sc = new SecretClipboard(clip, timers, 60, { platform: 'linux', makeItem: asItem });
    await sc.copy('lien-secret');
    expect(clip.writes).toHaveLength(0);
    expect(clip.textWrites).toBe(1);
  });

  it('contenu de l’écriture : sans rien d’autre que le texte et les marques', () => {
    expect(Object.keys(windowsSecretRecord('x'))).toHaveLength(4);
  });
});
