/**
 * « Noter avec un téléphone… » (D-1131, UC-16) : écrire la page à emporter, puis reprendre les notes au retour. Ce qui vient du téléphone se relit
 * avant d'entrer dans le projet ; rien n'est créé sans ce geste.
 */
import { useId, useState } from 'react';
import type { FieldNotesImported, FieldNotesPreview } from '../../../core/contracts/api/visits';
import type { MethodDefinition } from '../../../core/contracts/method';
import { portableFileName } from '../../../core/domain/archive-paths';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { isDirectTransition } from '../../../core/domain/workflow';
import { FIELD_NOTES_EXTENSION, POINT_WORDS, type VisitLine } from '../../../core/visits';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDate } from '../../components/dates';
import { PHONE_ERASE } from '../../components/phone-erase';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';

const NOTES_FILTER = [{ name: 'Notes de visite', extensions: [FIELD_NOTES_EXTENSION, 'txt'] }];
interface Received {
  filePath: string;
  preview: FieldNotesPreview;
}

export function PhoneDialog({ projectId, projectName, definition, openItem, visits, pending, onClose }: { projectId: string; projectName: string; definition: MethodDefinition; openItem: (id: string) => void; visits: readonly VisitLine[]; pending: number; onClose: () => void }) {
  const [received, setReceived] = useState<Received | null>(null);
  const [done, setDone] = useState<FieldNotesImported | null>(null);
  if (done) return <Done done={done} definition={definition} openItem={openItem} onClose={onClose} />;
  if (received) return <Review projectId={projectId} received={received} onDone={setDone} onBack={() => setReceived(null)} onClose={onClose} />;
  return <Prepare projectId={projectId} projectName={projectName} visits={visits} pending={pending} onRead={setReceived} onClose={onClose} />;
}

function Prepare({ projectId, projectName, visits, pending, onRead, onClose }: { projectId: string; projectName: string; visits: readonly VisitLine[]; pending: number; onRead: (r: Received) => void; onClose: () => void }) {
  const id = useId();
  const [visitId, setVisitId] = useState('');
  const [withOpen, setWithOpen] = useState(true);
  const { run, error, busy } = useRunner({ once: true });
  const save = () =>
    run(async () => {
      const visit = visits.find((v) => v.id === visitId);
      const name = portableFileName(visit ? `${visit.ref} ${visit.title}` : `Nouvelle visite ${projectName}`, 'Visite', 100);
      const target = await call('shell.chooseSaveTarget', { title: 'Enregistrer la page à emporter', defaultPath: `${name}.html`, filters: [{ name: 'Page à remplir', extensions: ['html'] }] });
      return target && (await call('visits.exportSheet', { projectId, visitId: visitId || null, withOpen, targetPath: target.path, overwrite: target.replaceConfirmed })).path;
    }, (path) => (path ? `Page enregistrée : ${path}` : ''));
  const read = async () => {
    const got = await run(async () => {
      const filePath = await call('shell.chooseFile', { title: 'Choisir les notes rapportées du téléphone', filters: NOTES_FILTER });
      return filePath ? { filePath, preview: await call('visits.readNotes', { projectId, filePath }) } : null;
    });
    if (got) onRead(got);
  };
  return (
    <Modal title="Noter avec un téléphone" wide onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      <ErrorBanner error={error} />
      <section className="visits-phone" aria-labelledby={`${id}-go`}>
        <h3 id={`${id}-go`}>1. Avant de partir</h3>
        <p>Enregistrez une page à remplir sur place, photos comprises, même sans réseau.</p>
        <FormField label="Visite" htmlFor={`${id}-visit`}>
          <select id={`${id}-visit`} value={visitId} onChange={(e) => setVisitId(e.target.value)}>
            <option value="">Une nouvelle visite, à nommer sur place</option>
            {visits.map((v) => (
              <option key={v.id} value={v.id}>
                {v.ref} {v.title}
                {v.date && ` (${formatDate(v.date)})`}
              </option>
            ))}
          </select>
        </FormField>
        {pending > 0 && (
          <label>
            <input type="checkbox" checked={withOpen} onChange={(e) => setWithOpen(e.target.checked)} /> Emporter aussi la liste des réserves encore à lever ({pending})
          </label>
        )}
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
          <p>Ouvrez-la une fois avant de partir. La page n’est pas protégée : toute personne qui l’a peut lire ce qu’elle montre (nom du projet, visite, points à contrôler, lieux, entreprises et réserves emportées).</p>
          <p>Une fois les notes ajoutées ici : {PHONE_ERASE.charAt(0).toLowerCase() + PHONE_ERASE.slice(1)}</p>
        </details>
      </section>
      <section className="visits-phone" aria-labelledby={`${id}-back`}>
        <h3 id={`${id}-back`}>2. Au retour</h3>
        <p>Copiez sur cet ordinateur le fichier que la page a enregistré. Vous le relirez avant qu’il entre dans le projet.</p>
        <Button disabled={busy} onClick={() => void read()}>
          Reprendre les notes…
        </Button>
      </section>
    </Modal>
  );
}

function Review({ projectId, received: { filePath, preview: p }, onDone, onBack, onClose }: { projectId: string; received: Received; onDone: (d: FieldNotesImported) => void; onBack: () => void; onClose: () => void }) {
  const [skip, setSkip] = useState<readonly string[]>([]);
  const { run, error, busy } = useRunner({ once: true });
  const kept = p.reserves.filter((r) => !skip.includes(r.id) && !r.known?.gone);
  const fresh = kept.filter((r) => !r.known);
  const twins = p.reserves.filter((r) => r.twin).length;
  const photos = kept.reduce((n, r) => n + r.photos, p.visitPhotos);
  const changed = p.reserves.some((r) => r.known?.changed && !r.known.gone);
  const nothing = fresh.length + photos === 0 && p.written === null && p.visit.id !== null;
  const add = async () => {
    const got = await run(() => call('visits.importNotes', { projectId, filePath, digest: p.digest, skip: [...skip] }));
    if (got) onDone(got);
  };
  return (
    <Modal
      title="Relire les notes de la visite"
      wide
      unsaved
      onClose={onClose}
      footer={
        <>
          <Button disabled={busy} onClick={onBack}>
            Retour
          </Button>
          <Button variant="primary" disabled={busy || nothing || p.problems.length > 0} onClick={() => void add()}>
            {busy ? 'Ajout en cours…' : 'Ajouter au projet'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} title="Les notes n’ont pas été ajoutées." />
      {p.problems.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <strong>Ces notes ne peuvent pas entrer telles quelles.</strong>
          <ul>
            {p.problems.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {nothing && p.problems.length === 0 && <p role="status">{changed ? 'Rien de nouveau à ajouter, mais une réserve a été corrigée sur le téléphone : reportez la correction dans sa fiche.' : 'Ces notes sont déjà dans le projet : il n’y a rien à ajouter.'}</p>}
      {p.renamed !== null && (
        <div className="banner banner-warning" role="alert">
          <strong>Sur le téléphone, cette visite a changé d’objet ou de date{p.renamed && ` : ${p.renamed}`}.</strong> Ces notes iront pourtant dans {p.visit.ref}, créée par leur premier import. Pour une autre visite, enregistrez une nouvelle page, ou touchez « Tout effacer » sur le téléphone avant de commencer.
        </div>
      )}
      <p>
        {p.visit.id ? 'Visite' : 'Visite à créer'} : <strong>{[p.visit.ref, p.visit.title].filter(Boolean).join(' ')}</strong>
        {p.visit.date && `, ${formatDate(p.visit.date)}`}
      </p>
      {p.reserves.length > 0 && (
        <section className="visits-phone" aria-label="Réserves notées">
          <h3>
            {plural(p.reserves.length, 'réserve notée', 'réserves notées')}
            {twins > 0 && `, dont ${twins} peut-être déjà dans le projet`}
          </h3>
          <ul className="visits-grid">
            {p.reserves.map((r) => (
              <li key={r.id}>
                {r.known ? (
                  <strong>
                    {r.known.ref} {r.title}
                  </strong>
                ) : (
                  <label>
                    <input type="checkbox" checked={!skip.includes(r.id)} disabled={busy} onChange={(e) => setSkip(e.target.checked ? skip.filter((x) => x !== r.id) : [...skip, r.id])} /> <strong>{r.title}</strong>
                  </label>
                )}
                <div className="visits-note">
                  {[r.place, r.company, r.photos > 0 && plural(r.photos, 'photo', 'photos')].filter(Boolean).join(' · ')}
                  {r.known && (r.known.gone ? ' Déjà importée, puis supprimée : elle ne revient pas.' : r.photos > 0 ? ' Déjà importée : ses photos manquantes seront ajoutées.' : ' Déjà importée.')}
                  {r.known?.changed && !r.known.gone && ' Corrigée depuis sur le téléphone : reportez la correction dans la fiche.'}
                </div>
                {r.twin && (
                  <div className="visits-note visits-late">
                    Ressemble à {r.twin.ref} « {r.twin.title} », encore à lever. Si c’est la même, décochez-la.{r.photos > 0 && ' Ses photos resteront dans le fichier du téléphone.'}
                  </div>
                )}
                {r.unmatched.length > 0 && !r.known?.gone && <div className="visits-note visits-late">Pas trouvé dans le projet, à choisir ensuite dans la fiche. {r.unmatched.join(' ; ')}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.points.length > 0 && (
        <section className="visits-phone" aria-label="Points contrôlés">
          <h3>{plural(p.points.length, 'point contrôlé', 'points contrôlés')}</h3>
          <ul>
            {p.points.map((x) => (
              <li key={x.text}>
                {x.text} : <strong>{POINT_WORDS[x.to]}</strong>
                {x.from && x.from !== 'todo' && ` (était « ${POINT_WORDS[x.from]} »)`}
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.notes && (
        <section className="visits-phone" aria-label="Constats">
          <h3>Constats à ajouter</h3>
          <p className="visits-phone-notes">{p.notes}</p>
        </section>
      )}
      {p.visitPhotos > 0 && <p>{plural(p.visitPhotos, 'photo de la visite', 'photos de la visite')}.</p>}
    </Modal>
  );
}

/** Notée sur place, la visite a eu lieu : la passer à « faite » se propose, rien ne change sans ce geste (D-1259). */
function MarkDone({ visitId, definition, openItem, onClose }: { visitId: string; definition: MethodDefinition; openItem: (id: string) => void; onClose: () => void }) {
  const { run, error, busy } = useRunner({ once: true });
  const [marked, setMarked] = useState(false);
  const read = useQuery(async () => ({ item: await call('items.get', { id: visitId }), moves: await call('items.availableTransitions', { id: visitId }) }), [visitId]);
  if (marked) return <p role="status">La visite est marquée comme faite.</p>;
  if (!read.data) return null;
  const { item, moves } = read.data;
  const workflow = findWorkflow(definition, item.typeKey);
  const category = (key: string | null) => (key === null ? undefined : findState(workflow, key)?.category);
  const targets = moves.filter((m) => category(m.to) === 'done');
  if (category(item.state) === 'done' || category(item.state) === 'cancelled' || targets.length === 0) return null;
  const direct = targets.length === 1 && isDirectTransition(targets[0]!) ? targets[0]! : null;
  const mark = async () => {
    // Plusieurs statuts, un commentaire ou une condition : la fiche le demande.
    if (!direct) {
      onClose();
      return openItem(item.id);
    }
    if (await run(() => call('items.transition', { id: item.id, rev: item.rev, to: direct.to }), `${item.ref} est faite.`)) setMarked(true);
  };
  return (
    <div className="visits-phone" data-visit-done>
      <p>
        {item.ref} est encore « {(item.state && findState(workflow, item.state)?.label) || 'à faire'} ».
      </p>
      <Button disabled={busy} onClick={() => void mark()}>
        {direct ? 'Marquer la visite comme faite' : 'Ouvrir sa fiche pour changer le statut'}
      </Button>
      <ErrorBanner error={error} title="Le statut n’a pas changé." />
    </div>
  );
}

function Done({ done, definition, openItem, onClose }: { done: FieldNotesImported; definition: MethodDefinition; openItem: (id: string) => void; onClose: () => void }) {
  return (
    <Modal title="Notes ajoutées" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Terminer</Button>}>
      <p role="status">
        {done.visit.created ? 'Visite créée' : 'Visite complétée'} : {done.visit.ref}. {plural(done.reserves.length, 'réserve créée', 'réserves créées', 'Aucune réserve créée')}
        {done.reserves.length > 0 && ` (${done.reserves.join(', ')})`}, {plural(done.photos, 'photo ajoutée', 'photos ajoutées', 'aucune photo ajoutée')}.
      </p>
      <MarkDone visitId={done.visit.id} definition={definition} openItem={openItem} onClose={onClose} />
      {done.failed.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <strong>Des photos n’ont pas été ajoutées.</strong> Reprenez le même fichier pour réessayer : ce qui est déjà entré ne sera pas doublé.
          <ul>
            {done.failed.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}
      {done.unmatched.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <strong>À choisir dans les fiches : le projet ne connaît pas ces noms.</strong>
          <ul>
            {done.unmatched.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
        </div>
      )}
      {done.changed.length > 0 && (
        <div className="banner banner-warning" role="alert">
          <strong>À reporter dans les fiches : ces réserves ont été corrigées sur le téléphone après leur import.</strong>
          <ul>
            {done.changed.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
      {/* Une photo refusée se reprend du même fichier : rien n'est à effacer avant. */}
      {done.failed.length === 0 && <p className="small muted">{PHONE_ERASE}</p>}
    </Modal>
  );
}
