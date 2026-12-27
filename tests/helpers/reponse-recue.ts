/** Réponses à un formulaire comme une personne sans Project OS les renvoie : classeur rempli, ou fichier de la page. */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { itemSlots, starterForm } from '../../src/core/forms';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { escapeXml } from '../../src/core/documents/xml';

/** Refait l'archive, une partie changée ou ajoutée. */
export function withParts(bytes: Uint8Array, change: Record<string, (xml: string) => string>): Buffer {
  const from = ZipReader.fromBytes(bytes);
  const to = ZipWriter.inMemory();
  const names = new Set([...from.entries.map((e) => e.name), ...Object.keys(change)]);
  for (const name of names) {
    const entry = from.find(name);
    const text = entry ? from.read(entry).toString('utf8') : '';
    to.add(name, Buffer.from(change[name] ? change[name](text) : text, 'utf8'));
  }
  to.finish();
  return to.bytes();
}

/** Remplit les cases du classeur : clé de ligne (colonne A) → réponse. Un nombre est écrit comme Excel l'écrit. */
export function filledWorkbook(bytes: Uint8Array, answers: Record<string, string | number>): Buffer {
  return withParts(bytes, {
    'xl/worksheets/sheet1.xml': (xml) =>
      Object.entries(answers).reduce((text, [id, value]) => {
        const at = text.indexOf(`>${escapeXml(id)}</t>`);
        if (at < 0) throw new Error(`Ligne absente du classeur : ${id}`);
        const start = text.indexOf('<c r="C', at);
        const end = text.indexOf('/>', start);
        const attrs = text.slice(start, end);
        const cell = typeof value === 'number' ? `${attrs}><v>${value}</v></c>` : `${attrs} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
        return text.slice(0, start) + cell + text.slice(end + 2);
      }, xml),
  });
}

export function fillWorkbookFile(path: string, to: string, answers: Record<string, string | number>): string {
  writeFileSync(to, filledWorkbook(readFileSync(path), answers));
  return to;
}

/** Un formulaire du projet, rempli par cette personne puis classé, par l'API réelle. */
export async function fileAnswer(app: BackendApp, projectId: string, typeKey: string, respondentName: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'reponse-'));
  const { method } = await app.call('projects.get', { id: projectId });
  const definition = starterForm({ kind: 'item', typeKey }, itemSlots(method.definition.objectTypes.find((t) => t.key === typeKey)!));
  const form = await app.call('form.save', { projectId, definition });
  const { path } = await app.call('form.exportFile', { id: form.id, kind: 'page', targetPath: join(dir, 'f') });
  const filePath = join(dir, 'r.posreponse');
  writeFileSync(filePath, pageResponse(readFileSync(path, 'utf8'), respondentName, { [definition.questionnaire.questions[0]!.field.key]: 'Prévenir' }));
  const p = await app.call('form.readResponse', { projectId, filePath });
  await app.call('form.acceptResponse', { formId: form.id, filePath, digest: p.digest, title: p.title, fields: p.fields });
  return form.id;
}

/** Clé écrite dans la page, et fichier que son script enregistre. */
export function pageResponse(page: string, respondentName: string, answers: Record<string, unknown>, more: Record<string, unknown> = {}): string {
  const formKey = /data-form="([0-9a-f-]+)"/.exec(page)![1]!;
  return JSON.stringify({ format: 'project-os/sondage-reponse', version: 1, formKey, nonce: '0123456789abcdef0123456789abcdef', respondentName, answers, ...more });
}
