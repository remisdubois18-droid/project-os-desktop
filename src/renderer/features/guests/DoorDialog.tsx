/**
 * « Accueil au téléphone… » (D-1406, UC-16) : écrire la liste à tenir à la porte, puis reprendre les arrivées. Ce qui vient du téléphone se relit
 * avant d'entrer dans le projet ; rien n'est noté sans ce geste.
 */
import { useId, useState } from 'react';
import type { ApiResult } from '../../../core/contracts/api';
import type { ArrivalsPreview } from '../../../core/contracts/api/guests';
import { portableFileName } from '../../../core/domain/archive-paths';
import { DOOR_EXTENSION } from '../../../core/guests';
import { call } from '../../api/client';
import { PHONE_ERASE } from '../../components/phone-erase';
import { plural } from '../../components/text';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

interface Received {
  filePath: string;
  preview: ArrivalsPreview;
}
const persons = (n: number): string => plural(n, 'personne', 'personnes');

export function DoorDialog({ projectId, projectName, onClose }: { projectId: string; projectName: string; onClose: () => void }) {
  const [received, setReceived] = useState<Received | null>(null);
  const [done, setDone] = useState<ApiResult<'guests.importArrivals'> | null>(null);
  if (done) {
    return (
      <Modal title="Arrivées notées" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Terminer</Button>}>
        <p role="status">
          {plural(done.arrived, 'arrivée notée', 'arrivées notées', 'Aucune arrivée nouvelle')}
          {done.added.length > 0 && `, ${plural(done.added.length, 'invité ajouté', 'invités ajoutés')} (${done.added.join(', ')})`}
          {done.corrected > 0 && `, accompagnants corrigés pour ${plural(done.corrected, 'invité', 'invités')}`}.
        </p>
        <p className="small muted">La page porte les noms des invités. {PHONE_ERASE}</p>
      </Modal>
    );
  }
  if (received) return <Review projectId={projectId} received={received} onDone={setDone} onBack={() => setReceived(null)} onClose={onClose} />;
  return <Prepare projectId={projectId} projectName={projectName} onRead={setReceived} onClose={onClose} />;
}

function Prepare({ projectId, projectName, onRead, onClose }: { projectId: string; projectName: string; onRead: (r: Received) => void; onClose: () => void }) {
  const id = useId();
  const { run, error, busy } = useRunner({ once: true });
  const save = () =>
    run(
      async () => {
        const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer la liste d’accueil', defaultPath: `${portableFileName(`Accueil ${projectName}`, 'Accueil', 100)}.html`, filters: [{ name: 'Page à remplir', extensions: ['html'] }] });
        return target && (await call('guests.exportDoor', { projectId, targetPath: target.path, overwrite: target.replaceConfirmed }));
      },
      (r) => (r ? `Page enregistrée : ${r.path}${r.left > 0 ? `. ${plural(r.left, 'invité n’y tient pas', 'invités n’y tiennent pas')}.` : ''}` : ''),
    );
  const read = async () => {
    const got = await run(async () => {
      const filePath = await call('shell.chooseFile', { title: 'Choisir les arrivées rapportées du téléphone', filters: [{ name: 'Arrivées', extensions: [DOOR_EXTENSION, 'txt'] }] });
      return filePath ? { filePath, preview: await call('guests.readArrivals', { projectId, filePath }) } : null;
    });
    if (got) onRead(got);
  };
  return (
    <Modal title="Accueil au téléphone" onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <ErrorBanner error={error} />
      <section className="guests-door" aria-labelledby={`${id}-go`}>
        <h3 id={`${id}-go`}>1. Avant l’événement</h3>
        <p>Enregistrez la liste à tenir à la porte, même sans réseau : cocher une arrivée, compter les accompagnants, ajouter une personne.</p>
        <p>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            Enregistrer la page
          </Button>
        </p>
        <details>
          <summary>Comment l’ouvrir sur le téléphone</summary>
          <p>Copiez le fichier sur le téléphone, par câble ou par message.</p>
          <ul>
            <li>Android : dans « Fichiers », touchez longuement le fichier, puis « Ouvrir avec » et « Chrome ».</li>
            <li>iPhone : partagez le fichier, puis choisissez « Microsoft Edge » (application gratuite). Safari ne sait pas ouvrir ce genre de page.</li>
          </ul>
          <p>La page n’est pas protégée : toute personne qui l’a peut lire les noms et les organisations des invités. Elle ne porte pas leurs adresses.</p>
          <p>Une fois les arrivées notées ici : {PHONE_ERASE.charAt(0).toLowerCase() + PHONE_ERASE.slice(1)}</p>
        </details>
      </section>
      <section className="guests-door" aria-labelledby={`${id}-back`}>
        <h3 id={`${id}-back`}>2. Au retour</h3>
        <p>Copiez sur cet ordinateur le fichier que la page a enregistré. Plusieurs téléphones : reprenez leurs fichiers l’un après l’autre.</p>
        <Button disabled={busy} onClick={() => void read()}>
          Reprendre les arrivées…
        </Button>
      </section>
    </Modal>
  );
}

function Review({ projectId, received: { filePath, preview: p }, onDone, onBack, onClose }: { projectId: string; received: Received; onDone: (d: ApiResult<'guests.importArrivals'>) => void; onBack: () => void; onClose: () => void }) {
  const [skip, setSkip] = useState<readonly string[]>([]);
  const differ = p.arrived.filter((a) => a.companions !== a.was);
  const [companions, setCompanions] = useState(true);
  const { run, error, busy } = useRunner({ once: true });
  const fresh = p.arrived.filter((a) => !a.already);
  const known = p.arrived.length - fresh.length + p.known;
  const wanted = p.added.filter((a) => !skip.includes(a.id));
  const blocked = wanted.length > 0 && p.problems.length > 0;
  const nothing = fresh.length + wanted.length + (companions ? differ.length : 0) === 0;
  const add = async () => {
    const got = await run(() => call('guests.importArrivals', { projectId, filePath, digest: p.digest, companions, skip: [...skip] }));
    if (got) onDone(got);
  };
  return (
    <Modal
      title="Relire les arrivées"
      unsaved
      onClose={onClose}
      footer={
        <>
          <Button disabled={busy} onClick={onBack}>
            Retour
          </Button>
          <Button variant="primary" disabled={busy || nothing || blocked} onClick={() => void add()}>
            {busy ? 'En cours…' : 'Noter ces arrivées'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="Les arrivées n’ont pas été notées." />
      {blocked && (
        <div className="banner banner-warning" role="alert">
          {p.problems.join(' ')}
        </div>
      )}
      <p role="status">
        {nothing ? 'Ces arrivées sont déjà dans le projet : il n’y a rien à ajouter.' : `${plural(fresh.length, 'invité arrivé', 'invités arrivés', 'Aucun nouvel invité arrivé')}${known > 0 ? `, ${known} déjà ${known > 1 ? 'notés' : 'noté'}` : ''}.`}
      </p>
      {p.gone > 0 && <p className="small muted">{plural(p.gone, 'invité de la page n’est plus dans ce projet : il est laissé de côté', 'invités de la page ne sont plus dans ce projet : ils sont laissés de côté')}.</p>}
      {fresh.length > 0 && (
        <details className="guests-door">
          <summary>Voir les noms</summary>
          <ul>
            {fresh.map((a) => (
              <li key={a.guestId}>
                {a.name}
                {a.organisation && `, ${a.organisation}`}
              </li>
            ))}
          </ul>
        </details>
      )}
      {differ.length > 0 && (
        <section className="guests-door" aria-label="Accompagnants comptés à la porte">
          <label>
            <input type="checkbox" checked={companions} disabled={busy} onChange={(e) => setCompanions(e.target.checked)} /> Corriger le nombre d’accompagnants, compté à la porte
          </label>
          <ul>
            {differ.map((a) => (
              <li key={a.guestId}>
                {a.name} : {persons(a.companions)} au lieu de {a.was}
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.added.length > 0 && (
        <section className="guests-door" aria-labelledby="door-added">
          <h3 id="door-added">Pas sur la liste : à ajouter aux invités</h3>
          <ul className="guests-door-added">
            {p.added.map((a) => (
              <li key={a.id}>
                <label>
                  <input type="checkbox" checked={!skip.includes(a.id)} disabled={busy} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== a.id) : [...skip, a.id])} /> {a.name}
                  {a.organisation && `, ${a.organisation}`}
                  {a.companions > 0 && ` (avec ${persons(a.companions)})`}
                </label>
                {a.twin && <div className="small muted">Un invité de ce nom est déjà arrivé. Si c’est la même personne, décochez-la.</div>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Modal>
  );
}
