/** Factures électroniques d'essai (D-1330) : données CII, et PDF qui les porte comme Factur-X. Entreprises inventées. */

export interface FactureEssai {
  number?: string;
  type?: string;
  date?: string;
  due?: string;
  currency?: string;
  seller?: string;
  brand?: string;
  order?: string;
  contract?: string;
  previous?: string;
  /** Taux, base HT, TVA. */
  taxes?: [number, number, number][];
  net?: number | null;
  tax?: number | null;
  gross?: number;
  prepaid?: number;
  toPay?: number;
  /** IBAN d'essai, rangé partout où la norme le permet. */
  iban?: string;
  /** Préfixes d'un autre logiciel. */
  prefixes?: { rsm: string; ram: string; udt: string };
}

const tag = (name: string, value: string | number | undefined | null, attrs = '') => (value === undefined || value === null ? '' : `<ram:${name}${attrs}>${value}</ram:${name}>`);
const date = (name: string, value: string | undefined) => (value ? `<ram:${name}><udt:DateTimeString format="102">${value.replaceAll('-', '')}</udt:DateTimeString></ram:${name}>` : '');
const sum = (values: number[]) => Math.round(values.reduce((n, v) => n + v, 0) * 100) / 100;
const ref = (name: string, value: string | undefined) => (value ? `<ram:${name}><ram:IssuerAssignedID>${value}</ram:IssuerAssignedID></ram:${name}>` : '');

export function cii(f: FactureEssai = {}): string {
  const taxes = f.taxes ?? [[20, 1000, 200]];
  const net = f.net === undefined ? sum(taxes.map((t) => t[1])) : f.net;
  const tax = f.tax === undefined ? sum(taxes.map((t) => t[2])) : f.tax;
  const gross = f.gross ?? sum([net ?? 0, tax ?? 0]);
  const currency = f.currency ?? 'EUR';
  const account = f.iban ? `<ram:IBANID>${f.iban}</ram:IBANID><ram:AccountName>Compte ${f.iban}</ram:AccountName><ram:ProprietaryID>${f.iban}</ram:ProprietaryID>` : '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
<rsm:ExchangedDocumentContext><ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>urn:cen.eu:en16931:2017</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter></rsm:ExchangedDocumentContext>
<rsm:ExchangedDocument><ram:ID>${f.number ?? 'F-2026-118'}</ram:ID><ram:TypeCode>${f.type ?? '380'}</ram:TypeCode>${date('IssueDateTime', f.date ?? '2026-11-20')}${f.iban ? `<ram:IncludedNote><ram:Content>Virement sur ${f.iban}</ram:Content></ram:IncludedNote>` : ''}</rsm:ExchangedDocument>
<rsm:SupplyChainTradeTransaction>
<ram:ApplicableHeaderTradeAgreement>
<ram:SellerTradeParty><ram:Name>${f.seller ?? 'Lumen &amp; Fils'}</ram:Name><ram:SpecifiedLegalOrganization><ram:ID schemeID="0002">123456782</ram:ID>${tag('TradingBusinessName', f.brand)}</ram:SpecifiedLegalOrganization></ram:SellerTradeParty>
<ram:BuyerTradeParty><ram:Name>Organisation d’essai</ram:Name></ram:BuyerTradeParty>
${ref('BuyerOrderReferencedDocument', f.order)}${ref('ContractReferencedDocument', f.contract)}
</ram:ApplicableHeaderTradeAgreement>
<ram:ApplicableHeaderTradeDelivery/>
<ram:ApplicableHeaderTradeSettlement>
${f.iban ? `<ram:CreditorReferenceID>${f.iban}</ram:CreditorReferenceID><ram:PaymentReference>${f.iban}</ram:PaymentReference>` : ''}<ram:InvoiceCurrencyCode>${currency}</ram:InvoiceCurrencyCode>
${f.iban ? `<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>58</ram:TypeCode><ram:PayerPartyDebtorFinancialAccount>${account}</ram:PayerPartyDebtorFinancialAccount><ram:PayeePartyCreditorFinancialAccount>${account}</ram:PayeePartyCreditorFinancialAccount><ram:PayeeSpecifiedCreditorFinancialInstitution><ram:BICID>ESSAIFRPPXXX</ram:BICID></ram:PayeeSpecifiedCreditorFinancialInstitution></ram:SpecifiedTradeSettlementPaymentMeans>` : ''}
${taxes.map(([rate, base, vat]) => `<ram:ApplicableTradeTax>${tag('CalculatedAmount', vat)}<ram:TypeCode>VAT</ram:TypeCode>${tag('BasisAmount', base)}<ram:CategoryCode>S</ram:CategoryCode>${tag('RateApplicablePercent', rate)}</ram:ApplicableTradeTax>`).join('')}
${f.due ? `<ram:SpecifiedTradePaymentTerms>${date('DueDateDateTime', f.due)}</ram:SpecifiedTradePaymentTerms>` : ''}
<ram:SpecifiedTradeSettlementHeaderMonetarySummation>${tag('TaxBasisTotalAmount', net)}${tag('TaxTotalAmount', tax, ` currencyID="${currency}"`)}${tag('GrandTotalAmount', gross)}${tag('TotalPrepaidAmount', f.prepaid)}${tag('DuePayableAmount', f.toPay ?? sum([gross, -(f.prepaid ?? 0)]))}</ram:SpecifiedTradeSettlementHeaderMonetarySummation>
${ref('InvoiceReferencedDocument', f.previous)}
</ram:ApplicableHeaderTradeSettlement>
</rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`;
  const p = f.prefixes;
  return p ? xml.replace(/(<\/?|xmlns:)(rsm|ram|udt)\b/g, (_, start: string, name: 'rsm' | 'ram' | 'udt') => `${start}${p[name]}`) : xml;
}

/** PDF d'une page, avec ces fichiers joints dans l'ordre donné. */
export function pdfWithFiles(files: readonly { name: string; content: string | Buffer }[], line = 'Facture'): Buffer {
  const objects: (string | Buffer)[] = [];
  const add = (body: string | Buffer): number => objects.push(body);
  const stream = (dict: string, data: Buffer) => Buffer.concat([Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, 'latin1'), data, Buffer.from('\nendstream', 'latin1')]);
  const first = 6;
  const names = files.map((f, i) => ({ f, spec: first + 2 * i + 1 })).sort((a, b) => (a.f.name < b.f.name ? -1 : 1));
  add(`<< /Type /Catalog /Pages 2 0 R${files.length > 0 ? ` /Names << /EmbeddedFiles << /Names [${names.map((n) => `(${n.f.name}) ${n.spec} 0 R`).join(' ')}] >> >> /AF [${names.map((n) => `${n.spec} 0 R`).join(' ')}]` : ''} >>`);
  add('<< /Type /Pages /Kids [4 0 R] /Count 1 >>');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>');
  add(stream('', Buffer.from(`BT /F1 14 Tf 40 780 Td (${line}) Tj ET`, 'latin1')));
  for (const [i, f] of files.entries()) {
    add(stream('/Type /EmbeddedFile /Subtype /text#2Fxml', Buffer.from(f.content)));
    add(`<< /Type /Filespec /F (${f.name}) /UF (${f.name}) /AFRelationship /Data /EF << /F ${first + 2 * i} 0 R >> >>`);
  }
  let out = Buffer.from('%PDF-1.7\n', 'latin1');
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out = Buffer.concat([out, Buffer.from(`${i + 1} 0 obj\n`, 'latin1'), Buffer.from(body as string, 'latin1'), Buffer.from('\nendobj\n', 'latin1')]);
  });
  const xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  return Buffer.concat([out, Buffer.from(`${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${out.length}\n%%EOF\n`, 'latin1')]);
}
