/**
 * BAO-3, relance 1 (I4, passage borné accordé dans `scripts/licences-lib.mjs`) : les paquets `@svar-ui/*` livrés sans fichier de licence
 * reçoivent, dans l'avis livré, le texte MIT de XB Software lu dans `@svar-ui/react-gantt/license.txt`. OPS-R02 (audit du 17/12) : la règle
 * porte sur l'espace `@svar-ui/` et la licence MIT déclarée, plus sur une liste « nom@version » qu'une montée corrective rendait fausse ;
 * tout paquet d'un autre espace, ou d'une autre licence, garde la mention d'absence.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error script JavaScript de la coordination, sans déclaration de types
import { borrowsSvarLicense, noticesText, shippedClosure } from '../../scripts/licences-lib.mjs';

const borrows = borrowsSvarLicense as (name: string, license: string) => boolean;
const gantt = 'node_modules/@svar-ui/react-gantt';
const ganttVersion = (JSON.parse(readFileSync(join(gantt, 'package.json'), 'utf8')) as { version: string }).version;
const mit = readFileSync(join(gantt, 'license.txt'), 'utf8').trim();
const block = (text: string, key: string) => text.split(/\n-{78}\n/).map((b) => b.slice(Math.max(0, b.search(/^\S+@\S+ — /m)))).find((b) => b.startsWith(`${key} — `));
type Entry = { name: string; version: string; license: string; dir: string };
const hasLicenceFile = (dir: string) => readdirSync(dir).some((f) => /^(licen[cs]e|copying|notice)/i.test(f));

describe('avis livré des paquets SVAR sans fichier de licence', () => {
  it('le texte repris est celui lu dans le paquet, empreinte vérifiée', () => {
    expect(createHash('sha256').update(readFileSync(join(gantt, 'license.txt'))).digest('hex')).toBe('fea7a9fb3122f697765242e0e61c9313024b10c82f5cc1ea8d67e7f63de899d6');
    expect(mit).toContain('Copyright (c) 2025 XB Software Sp. z o.o');
  });

  it('reprise permise pour l’espace @svar-ui sous MIT seulement', () => {
    expect(borrows('@svar-ui/lib-state', 'MIT')).toBe(true);
    expect(borrows('@svar-ui/core-locales', 'MIT')).toBe(true);
    expect(borrows('@svar-ui/lib-state', 'GPL-3.0')).toBe(false);
    expect(borrows('@autre/lib-state', 'MIT')).toBe(false);
    expect(borrows('svar-ui-lib', 'MIT')).toBe(false);
  });

  it('un paquet @svar-ui MIT sans fichier reçoit le texte MIT de XB Software ; hors espace ou hors MIT, la mention d’absence reste', () => {
    const empty = mkdtempSync(join(tmpdir(), 'bao3-avis-'));
    writeFileSync(join(empty, 'package.json'), '{}');
    const entries: Entry[] = [
      { name: '@svar-ui/lib-state', version: '9.9.9', license: 'MIT', dir: empty },
      { name: '@svar-ui/core-locales', version: '2.6.3', license: 'MIT', dir: empty },
      { name: '@svar-ui/autre', version: '1.0.0', license: 'Apache-2.0', dir: empty },
      { name: 'paquet-tiers', version: '1.0.0', license: 'MIT', dir: empty },
      { name: '@svar-ui/react-gantt', version: ganttVersion, license: 'MIT', dir: join(process.cwd(), gantt) },
    ];
    const text = noticesText(entries);
    for (const key of ['@svar-ui/lib-state@9.9.9', '@svar-ui/core-locales@2.6.3']) {
      const b = block(text, key)!;
      expect(b, key).toContain(mit);
      expect(b, key).toContain(`texte MIT de XB Software repris de @svar-ui/react-gantt@${ganttVersion}/license.txt`);
    }
    for (const key of ['@svar-ui/autre@1.0.0', 'paquet-tiers@1.0.0']) {
      expect(block(text, key), key).toContain('(aucun fichier de licence dans le paquet)');
      expect(block(text, key), key).not.toContain('Permission is hereby granted');
    }
  });

  it('fermeture livrée : chaque paquet @svar-ui est MIT et l’avis lui donne un texte de licence', () => {
    const closure = [...(shippedClosure() as Map<string, Entry>).values()].filter((e) => e.name.startsWith('@svar-ui/'));
    expect(closure.length).toBeGreaterThan(7);
    const withoutFile = closure.filter((e) => !hasLicenceFile(e.dir));
    expect(withoutFile.length).toBeGreaterThan(0);
    for (const e of closure) expect(e.license, `${e.name}@${e.version}`).toBe('MIT');
    const text = noticesText(closure);
    for (const e of closure) expect(block(text, `${e.name}@${e.version}`), `${e.name}@${e.version}`).toContain('Permission is hereby granted');
  });
});
