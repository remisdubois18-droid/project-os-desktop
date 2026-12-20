/**
 * Rubrique « Partage de projets » (F2, UC-42 partiel, UC-03 partiel, UC-37) : de haut en bas, le dossier partagé, les deux gestes
 * (enregistrer un projet, ouvrir un projet) et « Mon nom ». Rangée dans « Paramètres » (D-348) : une personne qui ne partage
 * rien ne voit aucun mot nouveau ailleurs. En espace d'équipe, les deux gestes sont remplacés par une phrase (les projets s'y partagent par les droits).
 * Le nom est confirmé au premier geste de partage (fenêtre `NameDialog`) ; sa seule modification passe par la même fenêtre.
 */
import { MoreHelp } from '../../components/MoreHelp';
import { useEffect, useRef, useState } from 'react';
import { call, toApiError } from '../../api/client';
import { Spinner } from '../../components/ui';
import { notifyPeopleChanged } from '../../components/people-context';
import { GivePanel } from './GivePanel';
import { NameBlock } from './NameBlock';
import { NameDialog, type NameDialogMode } from './NameDialog';
import { OpenProjectPanel } from './OpenProjectPanel';
import { RelaysPanel } from './RelaysPanel';
import { SaveProjectPanel } from './SaveProjectPanel';
import { SharedFolderBlock } from './SharedFolderBlock';
import { SignersPanel } from './SignersPanel';
import { showSigners } from './signature-messages';
import { useSigners } from './use-signers';
import { FOCUS_IDS, SHARING_TITLE, TEAM_GESTURES, refusalMessage } from './sharing-messages';
import { GIVE_TITLE } from './relay-messages';
import { useRelays } from './use-relays';
import { useSharing } from './use-sharing';
import { ExportProjectSection } from '../../components/ExportProjectPanel';

export function SharingPage() {
  const data = useSharing();
  const relays = useRelays();
  const isTeam = data.team.data === true;
  const people = useSigners(data.team.data === false);
  const reloadList = data.list.reload;
  const reloadPeople = people.reload;
  // Remise à jour automatique (D-88 (2)) : à l'ouverture de la rubrique, les anciens fichiers que CE poste a fabriqués sont refaits et
  // signés, sans geste. Droit lu sans trace ; rien n'est fait en espace d'équipe ni sans droit, et aucun repère n'est créé s'il n'y a rien à refaire.
  useEffect(() => {
    if (data.team.data !== false) return;
    let active = true;
    call('projectfile.refreshOwn', {}).then(
      (r) => {
        if (active && r && r.refreshed > 0) {
          reloadList();
          reloadPeople();
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [data.team.data, reloadList, reloadPeople]);
  const [dialog, setDialog] = useState<NameDialogMode | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const settle = useRef<((ok: boolean) => void) | null>(null);

  if (data.team.data === undefined && data.team.loading) return <Spinner />;
  const team = isTeam;
  const name = data.name.data;

  /** Ouvre la fenêtre de confirmation du nom ; rend vrai si la personne garde son nom (le nom est alors confirmé), faux si elle annule. */
  const confirmName = (): Promise<boolean> =>
    new Promise((resolve) => {
      settle.current = resolve;
      setDialogError(null);
      setDialog({ kind: 'confirm', name: name?.name ?? '' });
    });
  const close = (ok: boolean) => {
    settle.current?.(ok);
    settle.current = null;
    setDialog(null);
  };
  const onDialogConfirm = async (newName: string | null) => {
    setDialogBusy(true);
    setDialogError(null);
    try {
      if (dialog?.kind === 'confirm') await call('profile.confirmName', {});
      else if (newName) await call('profile.update', { name: newName, acknowledged: true });
      data.name.reload();
      // U2 (PAR-04) : le cadre (« Vous êtes », « Moi (…) ») et « Mon travail » se relisent avec le nouveau nom.
      if (newName) notifyPeopleChanged();
      close(true);
    } catch (e) {
      setDialogError(refusalMessage(toApiError(e)));
    } finally {
      setDialogBusy(false);
    }
  };
  const openChange = () => {
    settle.current = null;
    setDialogError(null);
    setDialog({ kind: 'change', name: name?.name ?? '' });
  };

  const folderSet = data.folder.data?.folder != null;
  const hasEntries = (data.list.data?.entries.length ?? 0) > 0;
  const openPanel = (
    <OpenProjectPanel
      list={data.list.data}
      loading={data.list.loading}
      error={data.list.error}
      name={name}
      confirmName={confirmName}
      reload={data.list.reload}
      onCreated={() => {
        data.list.reload();
        data.projects.reload();
        data.name.reload();
        relays.reload();
      }}
      onRecognized={() => {
        data.list.reload();
        people.reload();
      }}
    />
  );

  return (
    <div className="page sharing-page">
      <header>
        <h1 id={FOCUS_IDS.title} tabIndex={-1}>
          {SHARING_TITLE}
        </h1>
        <MoreHelp lead="Passez un projet à une autre personne par un dossier partagé.">
          <p>Vous le donnez ou le prêtez en le rangeant dans le dossier, elle le reprend depuis son poste, puis vous le rend. Un projet à la fois, à la main.</p>
        </MoreHelp>
      </header>
      {team ? (
        <section aria-labelledby="sharing-team-title" className="sharing-block">
          <h2 id="sharing-team-title">Projets</h2>
          <p>{TEAM_GESTURES}</p>
        </section>
      ) : (
        <>
          {/* Audit de simplicité (S4, D-450) : un seul geste en tête, « Donner un projet… » ; le dossier partagé se choisit dans ce geste
              la première fois. Les autres gestes (enregistrer, exporter, mon nom…) sont repliés plus bas. */}
          <details className="sharing-give" data-sharing-give>
            <summary className="btn btn-primary">{GIVE_TITLE}…</summary>
            {!folderSet && <SharedFolderBlock folder={data.folder.data} />}
            <GivePanel
              projects={data.projects.data}
              folderSet={folderSet}
              name={name}
              confirmName={confirmName}
              onGiven={() => {
                data.list.reload();
                data.name.reload();
                relays.reload();
              }}
            />
          </details>
          {/* Prêts et dons : en vue seulement s'il y en a (S4, rien de vide affiché). */}
          {(relays.data?.length ?? 0) > 0 && <RelaysPanel relays={relays.data} loading={relays.loading} name={name} confirmName={confirmName} reload={relays.reload} />}
          {/* Projets reçus dans le dossier partagé : en vue dès qu'il y en a un. */}
          {hasEntries && openPanel}
          {showSigners(people.signers.data, data.list.data?.entries, people.self.data) && <SignersPanel signers={people.signers.data} self={people.self.data} reload={people.reload} />}
          <details className="sharing-more" data-sharing-more>
            <summary>Autres gestes</summary>
            {folderSet && <SharedFolderBlock folder={data.folder.data} />}
            <SaveProjectPanel
              projects={data.projects.data}
              folderSet={folderSet}
              name={name}
              confirmName={confirmName}
              onDeposited={() => {
                data.list.reload();
                data.name.reload();
              }}
            />
            {!hasEntries && openPanel}
            <ExportProjectSection projects={data.projects.data} team={team} />
            <NameBlock status={name} team={team} onChange={openChange} />
          </details>
        </>
      )}
      {team && <ExportProjectSection projects={data.projects.data} team={team} />}
      {team && <NameBlock status={name} team={team} onChange={openChange} />}
      {dialog && <NameDialog mode={dialog} busy={dialogBusy} error={dialogError} onCancel={() => close(false)} onConfirm={(n) => void onDialogConfirm(n)} />}
    </div>
  );
}
