/**
 * Action « Exporter en PDF » d'une version de document (mission 4 de L, FMT-4) : fichier dérivé écrit à l'emplacement
 * choisi par le convertisseur facultatif du poste (LibreOffice déjà installé), jamais une nouvelle version. Sans
 * convertisseur, le refus du module est affiché tel quel (« à faire sur ce poste … »).
 */
import { useState } from 'react';
import { portableFileName } from '../../../core/domain/archive-paths';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { LibreOfficeSteps } from '../../components/viewer/LibreOfficeHelp';
import type { MenuEntry } from '../../components/Menu';
import { whileBusy, type VersionTarget } from './common';

/** Extensions que la conversion en PDF prend en charge : celles de `converterFamilyOf` (`backend/modules/documents/converter.ts`, parité éprouvée par `onenote-actions-pdf.test.ts`). */
const PDF_CONVERTIBLE = /\.(docx|dotx|docm|dotm|odt|ott|fodt|doc|dot|rtf|xlsx|xltx|xlsm|xltm|ods|ots|fods|xls|xlt|xlsb|pptx|potx|ppsx|pptm|potm|odp|otp|fodp|ppt|pot|pps|odg|otg|fodg|vsdx|vsd|pub)$/i;

export function pdfConversionSupported(fileName: string): boolean {
  return PDF_CONVERTIBLE.test(fileName);
}

/** « Aperçu fidèle (PDF) », « Exporter en PDF… » et, pour un document Word, « PDF sans LibreOffice… » du menu d'une version. */
export function pdfEntries({ documentId, versionId, version, fileName, title, runner, onConverting }: VersionTarget): MenuEntry[] {
  const { run, busy } = runner;
  const supported = pdfConversionSupported(fileName);
  const why = /\.one$/i.test(fileName) ? 'Une section OneNote ne se convertit pas en PDF : son texte se lit avec « Aperçu du texte ».' : 'Ce format n’est pas pris en charge par la conversion en PDF.';
  const converting = async <T,>(what: string, act: () => Promise<T>): Promise<T> => {
    onConverting?.(what);
    try {
      return await act();
    } finally {
      onConverting?.(null);
    }
  };
  const exportTo = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter en PDF la version ${version}`, defaultPath: `${portableFileName(title, 'Document', 120)} v${version}.pdf`, filters: [{ name: 'PDF (.pdf)', extensions: ['pdf'] }] }),
    );
    if (!target) return;
    await run(() => converting(`Export en PDF de la version ${version}…`, () => call('documents.exportPdf', { documentId, versionId, targetPath: target.path, overwrite: target.replaceConfirmed })), (r) => `Version ${r.version} exportée en PDF par ${r.converter}${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}`);
  };
  // D-288 (Doc-A, ajout) : un document Word du sous-ensemble de Project OS s'imprime en PDF sans LibreOffice (refus expliqué sinon).
  const exportInternal = async () => {
    const target = await run(() =>
      call('shell.chooseSaveTarget', { title: `Exporter en PDF la version ${version}`, defaultPath: `${portableFileName(title, 'Document', 120)} v${version}.pdf`, filters: [{ name: 'PDF (.pdf)', extensions: ['pdf'] }] }),
    );
    if (!target) return;
    await run(() => call('documents.exportNative', { documentId, versionId, format: 'pdf', targetPath: target.path, overwrite: target.replaceConfirmed }), (r) => `Version ${r.version} exportée en PDF par ${r.engine}, sans programme tiers${r.replaced ? ' (fichier existant remplacé)' : ''} — ${r.path}`);
  };
  const preview = async () => {
    const r = await run(() => converting(`Mise en pages de la version ${version}…`, () => call('documents.previewPdf', { documentId, versionId })));
    // L'ouverture directe n'est permise que pour les fichiers de l'espace (EC-32) : le PDF d'aperçu, hors de l'espace, est
    // montré dans son dossier (choix réversible ; demande L-11).
    if (r) await run(() => call('shell.showItemInFolder', { path: r.path }), `Aperçu fidèle de la version ${r.version} prêt (PDF produit par ${r.converter}), montré dans son dossier : ${r.path}`);
  };
  const off = supported ? whileBusy(busy) : { disabled: why };
  return [
    {
      key: 'preview-pdf',
      label: <span title="PDF produit par Word, Excel, PowerPoint ou LibreOffice selon le poste, montré dans son dossier pour être ouvert dans le lecteur de PDF du poste">Aperçu fidèle (PDF)</span>,
      testId: 'document-preview-pdf',
      onSelect: () => void preview(),
      ...off,
    },
    {
      key: 'pdf',
      label: <span title="Fichier PDF écrit par Word, Excel, PowerPoint ou LibreOffice selon le poste ; ce n’est pas une nouvelle version">Exporter en PDF…</span>,
      testId: 'document-export-pdf',
      onSelect: () => void exportTo(),
      ...off,
    },
    ...(/\.docx$/i.test(fileName)
      ? [{
          key: 'pdf-internal',
          label: <span title="PDF imprimé par Project OS, sans LibreOffice : texte, tableaux et images seules sur leur ligne. Une image dans le texte, une mise en forme de Word ou une révision le fait refuser : utilisez alors « Exporter en PDF… »">PDF sans LibreOffice…</span>,
          testId: 'document-export-pdf-internal',
          onSelect: () => void exportInternal(),
          ...whileBusy(busy),
        }]
      : []),
  ];
}

/** État du convertisseur facultatif, affiché dans « Types de fichiers lus » ; « Détecter de nouveau » refait l'essai. */
export function ConverterStatusBlock() {
  const [refresh, setRefresh] = useState(0);
  const status = useQuery(() => call('documents.converterStatus', refresh ? { refresh: true } : {}), [refresh], exceptProjectContent);
  const s = status.data;
  return (
    <div className="documents-block" data-converter-state={s?.state ?? 'pending'}>
      <h3 aria-level={2}>LibreOffice (visionneuse, export PDF, formats binaires anciens)</h3>
      {status.error && <ErrorBanner error={status.error} />}
      {!s && !status.error && <Spinner />}
      {s && (
        <p className="small">
          <Badge tone={s.state === 'available' ? 'success' : s.state === 'incomplete' ? 'warning' : 'neutral'}>{STATE_LABELS[s.state]}</Badge> {s.detail}
        </p>
      )}
      {s && s.state !== 'available' ? (
        <LibreOfficeSteps recheckLabel="Détecter de nouveau" />
      ) : (
        <p className="muted small">LibreOffice est un logiciel libre et gratuit, installé à part : Project OS ne l’installe pas et n’en dépend pas pour ses autres fonctions. Les PDF et les images s’affichent sans lui.</p>
      )}
      <Button size="sm" disabled={status.loading} onClick={() => setRefresh((n) => n + 1)}>
        Détecter de nouveau
      </Button>
    </div>
  );
}

const STATE_LABELS = { available: 'disponible', incomplete: 'incomplet', absent: 'aucun' } as const;
