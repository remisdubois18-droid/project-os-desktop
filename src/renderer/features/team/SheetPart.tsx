/** Feuille de secours d'un administrateur (D-547) : la sienne, sous son nom ; l'imprimer, l'annuler, ou annuler celle d'un collègue. */
import { useId, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import type { TeamExchangeView, TeamMemberView, TeamSheetDraft, TeamSheetView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { SheetDialog } from '../../components/recovery/SheetDialog';
import { sheetDay } from '../../components/recovery/texts';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { cancelSheetText, SHEET_HOW_TO, SHEET_PDF_WARNING, SHEET_PURPOSE, sheetLine, sheetSaid, sheetUnderstand } from './sheet-texts';
import { notifyTeamChanged, stay, useTeamRunner } from './use-team';

type Place = TeamExchangeView['place'];

/** L'Espace de travail a-t-il un mot de passe ? `undefined` : pas encore lu. Dans le doute, il est demandé. */
function useAsksPassword(): boolean | undefined {
  const key = useQuery(() => call('workspace.keyStatus'), [], () => false);
  return key.data?.passwordSet ?? (key.failed || undefined);
}

/**
 * L'endroit des échanges, sur le papier : le chemin d'un dossier s'y écrit. L'adresse d'un serveur, trop longue pour se recopier sans faute, n'y est pas :
 * une ligne attend le nom de qui la donnera.
 */
function SheetPlace({ place }: { place: Place }) {
  if (place?.kind === 'folder') return <p>Il faut aussi le dossier de l’équipe, écrit en haut. S’il a changé de place, demandez-le à un collègue.</p>;
  return (
    <>
      <p>Il faut aussi {place === null ? 'l’endroit où l’équipe échange' : 'l’adresse du serveur de l’équipe'}. Un collègue la trouve en bas de sa page « Équipe ». Notez ici à qui la demander :</p>
      <p className="team-sheet-blank" aria-hidden="true" />
    </>
  );
}

export function PrintSheetDialog({ place, replacing, onClose }: { place: Place; replacing: boolean; onClose: () => void }) {
  const toast = useToast();
  const asksPassword = useAsksPassword();
  // Lecture locale, très courte : la fenêtre s'ouvre avec le bon premier temps.
  if (asksPassword === undefined) return null;
  // Montée à la racine : ni les marges ni la grille de la page Équipe ne changent la feuille, à l'écran comme sur le papier.
  return createPortal(
    <SheetDialog<TeamSheetDraft>
      title={replacing ? 'Imprimer une autre feuille de secours de l’équipe' : 'Imprimer une feuille de secours de l’équipe'}
      understand={sheetUnderstand(replacing)}
      asksPassword={asksPassword}
      prepare={(password) => call('team.sheetPrepare', password === '' ? {} : { password })}
      pdfWarning={SHEET_PDF_WARNING}
      printRoot="feuille-equipe"
      sheetTitle="Feuille de secours de l’équipe"
      facts={(sheet) => [
        ['Équipe', sheet.teamName],
        ['Personne', sheet.memberName],
        ['Date', sheetDay(sheet.printedAt)],
        ['Repère', sheet.mark],
        ...(place?.kind === 'folder' ? [['Dossier de l’équipe', place.folderPath] as const] : []),
      ]}
      howTo={
        <>
          <p>{SHEET_HOW_TO[0]}</p>
          <SheetPlace place={place} />
          <p>{SHEET_HOW_TO[1]}</p>
          <p>{SHEET_HOW_TO[2]}</p>
        </>
      }
      checkNote="Recopiez ces trois mots depuis la feuille que vous tenez. Elle ne servira qu’une fois cette étape finie."
      confirmLabel="Garder cette feuille"
      confirm={async ({ mark }) => {
        await call('team.sheetConfirm', { mark }).finally(notifyTeamChanged);
        toast.success(sheetSaid(mark, replacing));
      }}
      abandoned={replacing ? 'Feuille non enregistrée : l’ancienne reste valable. Si vous avez imprimé la nouvelle, jetez-la.' : 'Feuille non enregistrée. Si vous l’avez imprimée, jetez-la.'}
      onClose={onClose}
    />,
    document.body,
  );
}

/** `colleague` : nom de la personne, quand ce n'est pas la sienne. */
export function CancelSheetDialog({ sheet, colleague, onClose }: { sheet: TeamSheetView; colleague: string | null; onClose: () => void }) {
  const id = useId();
  const runner = useTeamRunner();
  const asksPassword = useAsksPassword();
  const [password, setPassword] = useState('');
  if (asksPassword === undefined) return null;
  const { title, lines } = cancelSheetText(sheet, colleague);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const done = await runner.run(() => call('team.sheetCancel', { sheetId: sheet.id, ...(password === '' ? {} : { password }) }), `Feuille de secours ${sheet.mark} annulée`);
    if (done) onClose();
  };
  return createPortal(
    <Modal
      title={title}
      onClose={runner.busy ? stay : onClose}
      footer={
        <>
          <Button disabled={runner.busy} onClick={onClose} data-autofocus={asksPassword ? undefined : true}>
            Garder la feuille
          </Button>
          <Button variant="danger" type="submit" form={id} disabled={runner.busy || (asksPassword && password === '')}>
            Annuler la feuille
          </Button>
        </>
      }
    >
      <form id={id} onSubmit={(e) => void submit(e)} data-typing-ignored>
        <ErrorBanner error={runner.error} />
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {asksPassword && (
          <FormField label="Mot de passe de l’Espace de travail" htmlFor={`${id}-password`} required>
            <input id={`${id}-password`} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </FormField>
        )}
      </form>
    </Modal>,
    document.body,
  );
}

export function MySheet({ me, place }: { me: TeamMemberView; place: Place }) {
  const [open, setOpen] = useState<'print' | 'cancel' | null>(null);
  const { sheet } = me;
  const close = () => setOpen(null);
  return (
    <div className="team-sheet" data-testid="team-sheet">
      <p className="muted small">{sheet === null ? SHEET_PURPOSE : sheetLine(sheet)}</p>
      <div className="team-request-actions">
        <Button size="sm" onClick={() => setOpen('print')}>
          {sheet === null ? 'Imprimer une feuille de secours…' : 'En imprimer une autre…'}
        </Button>
        {sheet !== null && (
          <Button size="sm" variant="ghost" onClick={() => setOpen('cancel')}>
            Annuler cette feuille…
          </Button>
        )}
      </div>
      {open === 'print' && <PrintSheetDialog place={place} replacing={sheet !== null} onClose={close} />}
      {open === 'cancel' && sheet !== null && <CancelSheetDialog sheet={sheet} colleague={null} onClose={close} />}
    </div>
  );
}
