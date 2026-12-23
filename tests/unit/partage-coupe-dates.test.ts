/**
 * Dates rendues par la vue d'un dossier partagé (D-490) : au chiffre près celles de Node. Sous Windows, une ouverture « sans suivre de lien »
 * compare la date du relevé à celle du fichier ouvert : un arrondi différent faisait dire illisible, une fois sur quatre, un fichier sain.
 */
import { lstatSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync, type Stats } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { ShareView } from '../../src/backend/shared/view';
import { NO_FOLLOW_OPEN, openNoFollowSync, READ_NONBLOCK } from '../../src/backend/util/bounded-file';
import { closeSync, underView } from '../../src/backend/util/fs';

let root: string;
let file: string;
const flag = NO_FOLLOW_OPEN.flag;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-vue-dates-'));
  mkdirSync(join(root, 'passage'));
  file = join(root, 'version.odt');
  writeFileSync(file, 'contenu');
});
afterEach(() => {
  NO_FOLLOW_OPEN.flag = flag;
  rmSync(root, { recursive: true, force: true });
});

it('un fichier de l’Espace de travail garde sa date exacte dans la vue, et s’ouvre là où le système ne sait pas refuser un lien', () => {
  NO_FOLLOW_OPEN.flag = 0;
  const view = new ShareView([], root, [], join(root, 'passage'), new Date());
  for (let i = 0; i < 300; i++) {
    const seconds = 1_797_992_194 + i * 1.234567;
    utimesSync(file, seconds, seconds);
    const [seen, real] = [view.lstat(file) as Stats, lstatSync(file)];
    expect([seen.mtimeMs, seen.ctimeMs, seen.atimeMs, seen.birthtimeMs]).toEqual([real.mtimeMs, real.ctimeMs, real.atimeMs, real.birthtimeMs]);
    underView(view, () => closeSync(openNoFollowSync(file, READ_NONBLOCK)));
  }
});
