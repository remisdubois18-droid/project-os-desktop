/** D-1330 — une facture électronique choisie est lue par l'application, PDF ou XML, sans rien enregistrer ; puis ajoutée, elle se paie au centime. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ProcurementConfig } from '../../src/core/contracts/api/procurement';
import { E_INVOICE_REFUSALS, eInvoiceFields, eInvoiceTitle } from '../../src/core/procurement';
import { PROJECT_VAT, vatOf } from '../../src/core/vat';
import { cii, pdfWithFiles } from '../fixtures/facture-electronique';
import { makePdf, makeTruncatedPdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Factures' });
});
afterEach(() => env.cleanup());

const file = (name: string, content: string | Buffer): string => {
  const path = join(env.root, name);
  writeFileSync(path, content);
  return path;
};
const read = (sourcePath: string) => app.call('procurement.readInvoice', { sourcePath });

it('le PDF Factur-X et son fichier XML disent la même chose ; les autres fichiers sont refusés avec la raison', async () => {
  const xml = cii({ due: '2026-12-20', order: 'BC-4' });
  const fromPdf = await read(file('facture.pdf', pdfWithFiles([{ name: 'conditions.xml', content: '<conditions/>' }, { name: 'factur-x.xml', content: xml }])));
  expect(fromPdf).toMatchObject({ number: 'F-2026-118', gross: 1200, order: 'BC-4' });
  expect(await read(file('facture.xml', xml))).toEqual(fromPdf);

  const refused = (path: string, message: string) => expect(read(path)).rejects.toMatchObject({ code: 'VALIDATION', message });
  await refused(file('ordinaire.pdf', makePdf(1)), E_INVOICE_REFUSALS.none);
  await refused(file('note.pdf', pdfWithFiles([{ name: 'factur-x.txt', content: xml }])), E_INVOICE_REFUSALS.none);
  await refused(file('coupe.pdf', makeTruncatedPdf().subarray(0, 60)), E_INVOICE_REFUSALS.unreadable);
  await refused(file('ubl.xml', '<Invoice/>'), E_INVOICE_REFUSALS.ubl);
  await expect(read(join(env.root, 'absente.pdf'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
});

it('D-1333 : l’IBAN d’une facture n’est ni rendu à l’écran, ni écrit dans l’espace, journal compris ; le fichier joint reste tel que reçu', async () => {
  const iban = 'FR1420041010050500013M02606';
  const pdf = pdfWithFiles([{ name: 'factur-x.xml', content: cii({ iban, seller: `Lumen ${iban}` }) }]);
  const sourcePath = file('iban.pdf', pdf);
  const inv = await read(sourcePath);
  expect(JSON.stringify(inv)).not.toContain(iban);
  const p = await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' });
  const { definition: def } = await app.call('methods.get', { key: 'builtin.phases', version: '1.16.0' });
  const cfg = (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.kind === 'invoice')!;
  const supplier = await app.call('items.create', { projectId: p.id, typeKey: 'fournisseur', title: inv.seller! });
  const fields = eInvoiceFields(def, cfg, null, inv, { supplier: supplier.id, orderId: null, contractId: null, budgetLineId: null, basis: 'ttc', amounts: true, deposit: false });
  const made = await app.call('items.create', { projectId: p.id, typeKey: cfg.typeKey, title: eInvoiceTitle(inv), fields });
  const { files } = await app.call('cardfile.add', { itemId: made.id, sourcePath });

  const db = app.requireSession().db;
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
  const written = tables.map((t) => JSON.stringify(db.all(`SELECT * FROM "${t.name}"`).map((row) => Object.values(row as object).map((v: unknown) => (v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : String(v)))))).join('\n');
  expect(written).toContain('F-2026-118');
  expect(written).not.toContain(iban);
  expect(readFileSync(files[0]!.absolutePath!).equals(pdf)).toBe(true);
});

it('ajoutée à un projet suivi en HT, elle se paie du montant exact de la facture', async () => {
  const p = await app.call('projects.create', { name: 'Écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0' });
  const project = await app.call('projects.update', { id: p.id, rev: p.rev, fields: { [PROJECT_VAT.tracked]: 'ht', [PROJECT_VAT.entered]: 'ht', [PROJECT_VAT.rate]: 20 } });
  const { definition: def } = await app.call('methods.get', { key: 'builtin.phases', version: '1.16.0' });
  const cfg = (def.modules!.procurement as ProcurementConfig).pieces!.find((c) => c.kind === 'invoice')!;
  const inv = await read(file('f.xml', cii({ taxes: [[20, 833.33, 166.67], [5.5, 10.01, 0.55]], prepaid: 100.05, due: '2026-12-20' })));
  const fields = eInvoiceFields(def, cfg, vatOf(project.fields), inv, { supplier: null, orderId: null, contractId: null, budgetLineId: null, basis: 'ttc', amounts: true, deposit: true });
  await app.call('items.create', { projectId: p.id, typeKey: cfg.typeKey, title: 'Facture', fields });
  const s = await app.call('procurement.summary', { projectId: p.id });
  expect(s.pieces[0]).toMatchObject({ amount: 843.34, date: '2026-11-20' });
  expect(s.invoices[0]).toMatchObject({ due: '2026-12-20', pay: { deposit: 100.05, toPay: 910.51 } });
});
