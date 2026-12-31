// Préparation explicite du lecteur .mpp facultatif (chantier IMP-MPP, UC-06) ; aucun téléchargement lors d'un import.
// MPXJ 16.11.0 (LGPL-2.1 ou ultérieure) est employé **non modifié**, comme composant séparé lancé dans un processus Java
// à part ; ses dépendances retenues sont sous Apache-2.0 (revue : docs/formats/MPP.md). JDK 21+ requis, compilateur et
// outil jar compris ; si ce n'est pas le `java` du PATH, PROJECT_OS_BUILD_JAVA le désigne (comme prepare-access.mjs).
// Node doit utiliser le proxy configuré du poste (NODE_USE_ENV_PROXY=1).
//
//   node scripts/prepare-mpp.mjs                 composant dans build/mpp (Maven Central et le dépôt MPXJ, une fois)
//   node scripts/prepare-mpp.mjs --echantillons  en plus, fichiers d'essai .mpp de MPXJ dans build/mpp-echantillons
//                                                (jamais livrés ; pour les essais seulement, voir docs/formats/MPP.md)
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dest = join(root, 'build', 'mpp');
const samplesDest = join(root, 'build', 'mpp-echantillons');
const ENGINE = '16.11.0';
const MAVEN = 'https://repo1.maven.org/maven2';
/** Révision du tag v16.11.0 du dépôt MPXJ (texte de la licence et fichiers d'essai). */
const MPXJ_COMMIT = '748796d78b689712911c62535947ad970cf20ac0';
const RAW = `https://raw.githubusercontent.com/joniles/mpxj/${MPXJ_COMMIT}`;
/** Chemin de classes minimal de la lecture MPP (POI et ses dépendances déclarées, RTF des notes) ; empreintes épinglées. */
export const MPP_LIBRARIES = [
  { file: 'mpxj-16.11.0.jar', path: 'net/sf/mpxj/mpxj/16.11.0', size: 3_443_527, sha256: '9939a6c4b8f4fd5e7c47e59ab474e86c71b9e559de42bbb41f805ad5da4a765f', license: 'LGPL-2.1-or-later' },
  { file: 'poi-5.5.1.jar', path: 'org/apache/poi/poi/5.5.1', size: 3_006_527, sha256: '6c52e876ca75775a11b56e4b36a7541f682827f56406725fcd87560b792ee3d8', license: 'Apache-2.0' },
  { file: 'commons-io-2.21.0.jar', path: 'commons-io/commons-io/2.21.0', size: 585_274, sha256: '7d643a2afea8b058b762aa6fb90e5b256f6c729739f8b3784c3370ddc609e88d', license: 'Apache-2.0' },
  { file: 'commons-collections4-4.5.0.jar', path: 'org/apache/commons/commons-collections4/4.5.0', size: 898_652, sha256: '00f93263c267be201b8ae521b44a7137271b16688435340bf629db1bac0a5845', license: 'Apache-2.0' },
  { file: 'commons-math3-3.6.1.jar', path: 'org/apache/commons/commons-math3/3.6.1', size: 2_213_560, sha256: '1e56d7b058d28b65abd256b8458e3885b674c1d588fa43cd7d1cbb9c7ef2b308', license: 'Apache-2.0' },
  { file: 'SparseBitSet-1.3.jar', path: 'com/zaxxer/SparseBitSet/1.3', size: 25_843, sha256: 'f76b85adb0c00721ae267b7cfde4da7f71d3121cc2160c9fc00c0c89f8c53c8a', license: 'Apache-2.0' },
  { file: 'log4j-api-2.24.3.jar', path: 'org/apache/logging/log4j/log4j-api/2.24.3', size: 348_513, sha256: '5b4a0a0cd0e751ded431c162442bdbdd53328d1f8bb2bae5fc1bbeee0f66d80f', license: 'Apache-2.0' },
  { file: 'commons-codec-1.20.0.jar', path: 'commons-codec/commons-codec/1.20.0', size: 401_021, sha256: '6af66595f9f6a7bb58ce66518d6888d40b547c366d2262f06676eee19528ff66', license: 'Apache-2.0' },
  { file: 'rtfparserkit-1.16.0.jar', path: 'com/github/joniles/rtfparserkit/1.16.0', size: 100_090, sha256: 'aa13625c4a9fc0234caf5e13a6cc3f44ce0d34c5541bb4b1d8ecaf52cb031237', license: 'Apache-2.0' },
];
/** Source correspondante de MPXJ (LGPL-2.1, § 6), gardée à côté du binaire. */
const SOURCES = { file: 'mpxj-16.11.0-sources.jar', url: `${MAVEN}/net/sf/mpxj/mpxj/16.11.0/mpxj-16.11.0-sources.jar`, size: 2_580_635, sha256: '08a5378dffd6b4df44bc890acfd3042cdb8f836b90b6438ad55861a4deb113e7' };
const LGPL = { file: 'LICENSE-LGPL-2.1.txt', url: `${RAW}/LICENSE`, size: 26_526, sha256: '20c17d8b8c48a600800dfd14f95d5cb9ff47066a9641ddeab48dc54aec96e331' };
/** Fichiers d'essai du dépôt MPXJ (révision épinglée) ; propriétés réelles des fichiers : docs/formats/MPP.md. */
export const MPP_SAMPLES = [
  { file: 'mpp9relations.mpp', from: 'junit/data/mpp9relations.mpp', sha256: '758c6f1e613b4bfde5c67839d9b5847f0c7d80534c5d231f17f5a786909da9fb' },
  { file: 'mpp12relations.mpp', from: 'junit/data/mpp12relations.mpp', sha256: 'e73f7686da477d24a2eac39ff7e0834521b43e7433c5d15b6d8405eeb977684d' },
  { file: 'mpp14relations.mpp', from: 'junit/data/mpp14relations.mpp', sha256: '8f33cdb774aa090b664d90145879acc8a289057ca45a6575884eb0da9fd91f30' },
  { file: 'mpp14splittask.mpp', from: 'junit/data/mpp14splittask.mpp', sha256: '75fbd3626845ea2912cc2d7a1ce1e0b647e1b7dbcb33f7c78f45624eee8d6d31' },
  { file: 'mpp14resource.mpp', from: 'junit/data/mpp14resource.mpp', sha256: '3fc8d51a7e1270c897c0c933abaad05d1df1683b6c1b476b54880708268f6e79' },
  { file: 'sample98.mpp', from: 'junit/data/legacy/sample98.mpp', sha256: 'a87d2c82b5ffcd242c042bc64b72b8768ae7102bbe71d5e263206281ac2b49b2' },
  { file: 'password-protected-mpp9.mpp', from: 'junit/data/password-protected-mpp9.mpp', sha256: '0b534537dfc93b1fac08b0fbc321980031e7cea3d9ec552b51a91283dc2a08db' },
];

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const env = { ...process.env };
for (const key of Object.keys(env)) if (['JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS', '_JAVA_OPTIONS', 'CLASSPATH'].includes(key.toUpperCase())) delete env[key];
const java = process.env['PROJECT_OS_BUILD_JAVA'] || 'java';
const runJava = (args, cwd = root) => execFileSync(java, args, { cwd, env, timeout: 120_000, maxBuffer: 1_048_576, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const remove = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5 });
async function rename(from, to) {
  for (let attempt = 1; ; attempt++) {
    try { return renameSync(from, to); }
    catch (error) {
      if (process.platform !== 'win32' || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || attempt === 5) throw error;
      await new Promise((done) => setTimeout(done, 200 * attempt));
    }
  }
}

function requireJdk21() {
  const ask = (args) => spawnSync(java, args, { cwd: root, env, timeout: 30_000, maxBuffer: 1_048_576, windowsHide: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const version = ask(['-version']);
  if (version.error) throw new Error(`Java introuvable (${java}) : installez un JDK 21 et désignez son java par PROJECT_OS_BUILD_JAVA.`);
  const found = /(?:openjdk|java) version "(\d+)(?:\.(\d+))?/.exec(`${version.stdout}\n${version.stderr}`);
  const major = found ? Number(found[1] === '1' && found[2] !== undefined ? found[2] : found[1]) : Number.NaN;
  if (!(major >= 21)) throw new Error(`Java 21 minimum requis pour préparer le lecteur .mpp (${java} : ${Number.isNaN(major) ? 'version illisible' : `Java ${major}`}) ; désignez un JDK 21 par PROJECT_OS_BUILD_JAVA.`);
  const modules = ask(['--list-modules']).stdout ?? '';
  if (!/^jdk\.compiler@/m.test(modules) || !/^jdk\.jartool@/m.test(modules)) throw new Error(`${java} n'est pas un JDK complet (compilateur ou outil jar absent) : désignez un JDK 21 par PROJECT_OS_BUILD_JAVA.`);
}

/** Fichier épinglé : repris d'une préparation précédente s'il est intact, sinon téléchargé (taille bornée, empreinte). */
async function pinned(name, url, expected, max, previous) {
  if (previous && existsSync(previous)) {
    const bytes = readFileSync(previous);
    if (sha(bytes) !== expected) throw new Error(`${name} existant altéré (${previous}) : retirer explicitement ce fichier avant de relancer.`);
    return bytes;
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000), redirect: 'error' });
  if (!response.ok || !response.body) throw new Error(`Téléchargement de ${name} refusé : HTTP ${response.status}`);
  const parts = []; let bytes = 0;
  for await (const part of response.body) {
    bytes += part.byteLength;
    if (bytes > max) throw new Error(`Téléchargement de ${name} trop volumineux.`);
    parts.push(Buffer.from(part));
  }
  const body = Buffer.concat(parts);
  if (sha(body) !== expected) throw new Error(`Empreinte du téléchargement de ${name} incorrecte.`);
  return body;
}

async function prepareComponent() {
  mkdirSync(join(root, 'build'), { recursive: true });
  const stage = mkdtempSync(join(root, 'build', '.mpp-'));
  try {
    const lib = join(stage, 'lib'); mkdirSync(lib);
    for (const l of MPP_LIBRARIES) {
      const bytes = await pinned(l.file, `${MAVEN}/${l.path}/${l.file}`, l.sha256, l.size + 1, join(dest, 'lib', l.file));
      writeFileSync(join(lib, l.file), bytes);
    }
    const sources = join(stage, 'sources'); mkdirSync(sources);
    writeFileSync(join(sources, SOURCES.file), await pinned(SOURCES.file, SOURCES.url, SOURCES.sha256, SOURCES.size + 1, join(dest, 'sources', SOURCES.file)));
    writeFileSync(join(stage, LGPL.file), await pinned(LGPL.file, LGPL.url, LGPL.sha256, LGPL.size + 1, join(dest, LGPL.file)));
    // Texte Apache-2.0 tiré du JAR officiel de POI (META-INF/LICENSE), sans réseau supplémentaire.
    const extract = join(stage, 'extract'); mkdirSync(extract);
    runJava(['sun.tools.jar.Main', 'xf', join(lib, 'poi-5.5.1.jar'), 'META-INF/LICENSE', 'META-INF/NOTICE'], extract);
    copyFileSync(join(extract, 'META-INF', 'LICENSE'), join(stage, 'LICENSE-APACHE-2.0-POI.txt'));
    copyFileSync(join(extract, 'META-INF', 'NOTICE'), join(stage, 'NOTICE-POI.txt'));
    remove(extract);
    // Passerelle : seul code compilé ici ; MPXJ et ses dépendances restent les JAR officiels, non modifiés.
    const src = join(stage, 'src'); mkdirSync(src);
    writeFileSync(join(src, 'ProjectOsMpp.java'), BRIDGE_SOURCE);
    const classes = join(stage, 'classes'); mkdirSync(classes);
    const classpath = MPP_LIBRARIES.map((l) => join(lib, l.file)).join(process.platform === 'win32' ? ';' : ':');
    runJava(['com.sun.tools.javac.Main', '-proc:none', '-encoding', 'UTF-8', '--release', '21', '-cp', classpath, '-d', classes, join(src, 'ProjectOsMpp.java')]);
    const bridge = join(stage, 'project-os-mpp.jar');
    runJava(['sun.tools.jar.Main', '--create', '--file', bridge, '--date=2026-11-18T00:00:00Z', '-C', classes, '.']);
    remove(classes);
    writeFileSync(join(stage, 'THIRD_PARTY_NOTICES.txt'), notices());
    writeFileSync(join(stage, 'component.json'), JSON.stringify({
      protocol: 1, engineVersion: ENGINE, javaMin: 21,
      libraries: MPP_LIBRARIES.map((l) => ({ file: l.file, sha256: l.sha256 })),
      bridgeSha256: sha(readFileSync(bridge)),
    }, null, 2) + '\n');
    // Contrôle réel avant de remplacer un composant déjà préparé.
    const probe = join(stage, 'probe'); mkdirSync(probe);
    const result = join(probe, 'result.json');
    runJava(['-Xmx128m', '-Dlog4j2.StatusLogger.level=OFF', '-cp', [bridge, classpath].join(process.platform === 'win32' ? ';' : ':'), 'ProjectOsMpp', 'probe', probe, result]);
    const tested = JSON.parse(readFileSync(result, 'utf8'));
    if (tested.protocol !== 1 || tested.engineVersion !== ENGINE || tested.probe !== true || tested.javaMajor < 21) throw new Error('Le témoin du lecteur .mpp a échoué.');
    remove(probe);
    const backup = `${dest}.previous`;
    if (existsSync(backup)) throw new Error('build/mpp.previous existe ; conserver ou retirer ce reliquat avant de préparer le composant.');
    if (existsSync(dest)) await rename(dest, backup);
    try { await rename(stage, dest); }
    catch (error) { if (existsSync(backup)) await rename(backup, dest); throw error; }
    remove(backup);
    console.log(`Lecteur .mpp préparé et testé : build/mpp (MPXJ ${ENGINE} non modifié, LGPL-2.1 ; Java 21+ requis sur le poste).`);
  } finally { remove(stage); }
}

async function prepareSamples() {
  mkdirSync(samplesDest, { recursive: true });
  for (const s of MPP_SAMPLES) {
    const target = join(samplesDest, s.file);
    writeFileSync(target, await pinned(s.file, `${RAW}/${s.from}`, s.sha256, 1_000_000, target));
  }
  console.log(`Fichiers d'essai .mpp de MPXJ (révision ${MPXJ_COMMIT.slice(0, 8)}) : build/mpp-echantillons (${MPP_SAMPLES.length} fichiers, jamais livrés).`);
}

/** Bibliothèques Apache dont le JAR officiel contient son propre avis NOTICE (relevé le 2026-12-15). */
const NOTICE_IN_JAR = new Set(['commons-io-2.21.0.jar', 'commons-collections4-4.5.0.jar', 'commons-math3-3.6.1.jar', 'log4j-api-2.24.3.jar', 'commons-codec-1.20.0.jar']);
/** Avis de tiers du lecteur (livré dans l'installateur Windows depuis D-341) ; contrôlé par scripts/check-package.mjs. */
export function notices() {
  return [
    'Lecteur .mpp de Project OS — composants tiers',
    '',
    `MPXJ ${ENGINE} — https://www.mpxj.org — (c) Packwood Software — GNU Lesser General Public License 2.1 ou ultérieure`,
    '  (LICENSE-LGPL-2.1.txt). JAR officiel de Maven Central, non modifié. Source correspondante : sources/mpxj-16.11.0-sources.jar.',
    '  Project OS l\'emploie dans un processus Java séparé par une passerelle (project-os-mpp.jar, source dans src/) ;',
    '  vous pouvez le remplacer par votre propre version de MPXJ : voir REMPLACER-MPXJ.txt.',
    '',
    ...MPP_LIBRARIES.filter((l) => l.license === 'Apache-2.0').map((l) => `${l.file} — Apache License 2.0 (texte : LICENSE-APACHE-2.0-POI.txt ; ${l.file.startsWith('poi-') ? 'avis : NOTICE-POI.txt' : NOTICE_IN_JAR.has(l.file) ? 'avis : fichier NOTICE de META-INF/ dans le JAR' : 'aucun fichier NOTICE publié'}) — sha256 ${l.sha256}`),
    '',
  ].join('\n');
}

const BRIDGE_SOURCE = String.raw`import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;
import org.apache.poi.poifs.filesystem.POIFSFileSystem;
import org.mpxj.*;
import org.mpxj.mpp.MPPReader;

/**
 * Passerelle Project OS (IMP-MPP) : lit un .mpp par MPXJ non modifié et écrit un résultat JSON dans un fichier.
 * Aucun accès réseau ; protection par mot de passe respectée (jamais contournée) ; sortie bornée.
 */
public final class ProjectOsMpp {
  static final String ENGINE = "16.11.0";
  static final Set<String> FORMATS = Set.of("MSProject.MPP8", "MSProject.MPP9", "MSProject.MPP12", "MSProject.MPP14");
  static final int MAX_NOTES = 100_001;
  /** Borne du résultat en octets UTF-8, la même que MPP_MAX_OUTPUT_BYTES côté Project OS (src/core/imports/mpp.ts). */
  static final int MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
  static final String TOO_LARGE = "Ce planning produit trop de données pour un import (résultat de plus de 64 Mio).";

  public static void main(String[] args) throws Exception {
    if (args.length < 3) { System.exit(2); return; }
    Path out = Paths.get(args[2]);
    try {
      if (args[0].equals("probe") && args.length == 3) write(out, probe(Paths.get(args[1])));
      else if (args[0].equals("read") && args.length == 4) write(out, bounded(read(Paths.get(args[1]), Integer.parseInt(args[3]))));
      else fail(out, "USAGE", "Commande inconnue.");
    } catch (Refusal r) {
      fail(out, r.code, r.getMessage());
    } catch (OutOfMemoryError e) {
      fail(out, "MEMORY", "Mémoire insuffisante pour lire ce planning.");
    } catch (Throwable e) {
      fail(out, "READ_FAILED", "Le fichier .mpp n'a pas pu être lu (" + e.getClass().getSimpleName() + ").");
    }
  }

  static final class Refusal extends Exception { final String code; Refusal(String c, String m) { super(m); code = c; } }

  static String probe(Path dir) throws Exception {
    // Fichier composé vide écrit par POI puis relu : la chaîne POI + lecteur MPP se charge et ne reconnaît aucun format.
    Path f = dir.resolve("probe.cfb");
    try (POIFSFileSystem fs = new POIFSFileSystem(); OutputStream os = Files.newOutputStream(f, StandardOpenOption.CREATE_NEW)) { fs.writeFilesystem(os); }
    String format;
    try (POIFSFileSystem fs = new POIFSFileSystem(f.toFile(), true)) { format = MPPReader.getFileFormat(fs); }
    for (String c : List.of("org.mpxj.mpp.MPP8Reader", "org.mpxj.mpp.MPP9Reader", "org.mpxj.mpp.MPP12Reader", "org.mpxj.mpp.MPP14Reader", "com.rtfparserkit.parser.IRtfSource")) Class.forName(c);
    return "{\"protocol\":1,\"engineVersion\":\"" + ENGINE + "\",\"javaMajor\":" + Runtime.version().feature() + ",\"probe\":" + format.isEmpty() + "}";
  }

  static String read(Path source, int maxRows) throws Exception {
    POIFSFileSystem opened;
    // Fichier composé illisible (en-tête OLE suivi d'octets quelconques, autre format) : pas un .mpp.
    try { opened = new POIFSFileSystem(source.toFile(), true); }
    catch (IOException | RuntimeException e) {
      throw new Refusal("NOT_MPP", "Ce fichier n'est pas un planning Microsoft Project (.mpp) : ce n'est pas un fichier composé lisible.");
    }
    try (POIFSFileSystem fs = opened) {
      String format;
      try { format = MPPReader.getFileFormat(fs); } catch (Exception e) { format = ""; }
      if (format.isEmpty()) throw new Refusal("NOT_MPP", "Ce fichier n'est pas un planning Microsoft Project (.mpp) : aucune signature de format MS Project.");
      if (!FORMATS.contains(format)) throw new Refusal("UNKNOWN_VERSION", "Version de fichier .mpp inconnue du lecteur (« " + clip(format, 60) + " ») : enregistrez le planning en XML de projet depuis l'outil de planification.");
      MPPReader reader = new MPPReader();
      reader.setRespectPasswordProtection(true);
      ProjectFile p;
      try { p = reader.read(fs); }
      catch (MPXJException e) {
        if (String.valueOf(e.getMessage()).startsWith(MPXJException.PASSWORD_PROTECTED)) throw new Refusal("PASSWORD_PROTECTED", "Ce planning est protégé par un mot de passe : Project OS ne lit pas un fichier protégé. Enregistrez une copie sans mot de passe depuis l'outil de planification.");
        throw e;
      }
      return project(p, format, maxRows);
    }
  }

  static String project(ProjectFile p, String format, int maxRows) throws Refusal {
    ProjectProperties pp = p.getProjectProperties();
    StringBuilder b = new StringBuilder(1 << 16);
    b.append("{\"protocol\":1,\"engineVersion\":\"").append(ENGINE).append("\",\"fileFormat\":");
    str(b, format.substring("MSProject.".length()));
    b.append(",\"application\":"); str(b, clip(nz(pp.getFullApplicationName()), 200));
    b.append(",\"name\":"); str(b, clip(nz(pp.getName()), MAX_NOTES));
    b.append(",\"title\":"); str(b, clip(nz(pp.getProjectTitle()), MAX_NOTES));
    b.append(",\"tasks\":[");
    int n = 0; boolean moreTasks = false;
    for (Task t : p.getTasks()) {
      if (t.getUniqueID() == null || t.getUniqueID() == 0 || t.getNull()) continue;
      if (n == maxRows) { moreTasks = true; break; }
      if (n++ > 0) b.append(',');
      b.append("{\"uid\":"); str(b, s(t.getUniqueID()));
      b.append(",\"id\":"); str(b, s(t.getID()));
      b.append(",\"name\":"); str(b, clip(nz(t.getName()), MAX_NOTES));
      b.append(",\"outlineLevel\":").append(t.getOutlineLevel() == null ? "null" : t.getOutlineLevel().toString());
      b.append(",\"outlineNumber\":"); str(b, clip(nz(t.getOutlineNumber()), 1000));
      b.append(",\"wbs\":"); str(b, clip(nz(t.getWBS()), 1000));
      b.append(",\"start\":"); date(b, t.getStart());
      b.append(",\"finish\":"); date(b, t.getFinish());
      if (t.getStart() != null) { b.append(",\"startTime\":"); str(b, clip(t.getStart().toLocalTime().toString(), 5)); }
      if (t.getFinish() != null) { b.append(",\"finishTime\":"); str(b, clip(t.getFinish().toLocalTime().toString(), 5)); }
      b.append(",\"active\":").append(t.getActive());
      Duration d = t.getDuration();
      b.append(",\"elapsed\":").append(d != null && d.getUnits() != null && d.getUnits().isElapsed());
      b.append(",\"durationHours\":").append(d == null ? "null" : num(d.convertUnits(TimeUnit.HOURS, pp).getDuration()));
      b.append(",\"milestone\":").append(t.getMilestone());
      b.append(",\"summary\":").append(t.getSummary());
      Number pc = t.getPercentageComplete();
      b.append(",\"percentComplete\":").append(pc == null ? "null" : num(pc.doubleValue()));
      b.append(",\"notes\":"); str(b, clip(nz(t.getNotes()), MAX_NOTES));
      b.append(",\"predecessors\":[");
      int k = 0;
      for (Relation r : t.getPredecessors()) {
        Task pred = r.getPredecessorTask();
        if (pred == null || pred.getUniqueID() == null) continue;
        if (k++ > 0) b.append(',');
        b.append("{\"uid\":"); str(b, s(pred.getUniqueID()));
        b.append(",\"type\":"); str(b, type(r.getType()));
        Duration lag = r.getLag();
        b.append(",\"lag\":").append(lag == null ? "0" : num(lag.getDuration()));
        b.append(",\"lagUnit\":"); str(b, lag == null || lag.getUnits() == null ? "d" : lag.getUnits().toString());
        b.append('}');
      }
      b.append("],\"resourceNames\":[");
      k = 0;
      for (ResourceAssignment a : t.getResourceAssignments()) {
        Resource r = a.getResource();
        if (r == null || r.getName() == null) continue;
        if (k++ > 0) b.append(',');
        str(b, clip(r.getName(), 1000));
      }
      b.append("],\"assignments\":[");
      k = 0;
      for (ResourceAssignment a : t.getResourceAssignments()) {
        Resource r = a.getResource();
        if (r == null || r.getName() == null) continue;
        if (k++ > 0) b.append(',');
        Duration w = a.getWork();
        b.append("{\"name\":"); str(b, clip(r.getName(), 1000));
        b.append(",\"thing\":").append(r.getType() != null && r.getType() != ResourceType.WORK);
        b.append(",\"units\":").append(a.getUnits() == null ? "null" : num(a.getUnits().doubleValue()));
        b.append(",\"work\":").append(w == null ? "null" : num(w.convertUnits(TimeUnit.HOURS, pp).getDuration()));
        b.append('}');
      }
      b.append(']');
      List<LocalDateTimeRange> worked = t.getSummary() || t.getMilestone() ? null : t.getWorkSplits();
      if (worked != null && worked.size() > 1) {
        b.append(",\"worked\":[");
        k = 0;
        for (LocalDateTimeRange x : worked) {
          if (x.getStart() == null || x.getEnd() == null) continue;
          if (k++ > 0) b.append(',');
          b.append("{\"from\":"); str(b, clip(x.getStart().toString(), 16));
          b.append(",\"to\":"); str(b, clip(x.getEnd().toString(), 16));
          b.append('}');
        }
        b.append(']');
      }
      b.append('}');
      if (b.length() > MAX_OUTPUT_BYTES) throw new Refusal("TOO_LARGE", TOO_LARGE); // arrêt tôt : un caractère vaut au moins un octet
    }
    b.append("],\"resources\":[");
    n = 0; boolean moreResources = false;
    for (Resource r : p.getResources()) {
      if (r.getUniqueID() == null || r.getUniqueID() == 0 || r.getNull()) continue;
      if (n == maxRows) { moreResources = true; break; }
      if (n++ > 0) b.append(',');
      b.append("{\"uid\":"); str(b, s(r.getUniqueID()));
      b.append(",\"id\":"); str(b, s(r.getID()));
      b.append(",\"name\":"); str(b, clip(nz(r.getName()), MAX_NOTES));
      b.append(",\"initials\":"); str(b, clip(nz(r.getInitials()), 1000));
      b.append(",\"group\":"); str(b, clip(nz(r.getGroup()), 1000));
      b.append(",\"email\":"); str(b, clip(nz(r.getEmailAddress()), 1000));
      b.append('}');
      if (b.length() > MAX_OUTPUT_BYTES) throw new Refusal("TOO_LARGE", TOO_LARGE); // arrêt tôt : un caractère vaut au moins un octet
    }
    b.append("],\"more\":{\"tasks\":").append(moreTasks).append(",\"resources\":").append(moreResources).append("}}");
    return b.toString();
  }

  static String type(RelationType t) {
    if (t == null) return "FS";
    switch (t) { case FINISH_FINISH: return "FF"; case START_FINISH: return "SF"; case START_START: return "SS"; default: return "FS"; }
  }
  static String s(Integer i) { return i == null ? "" : i.toString(); }
  static String nz(String v) { return v == null ? "" : v; }
  static String clip(String v, int max) {
    if (v.length() <= max) return v;
    int end = Character.isHighSurrogate(v.charAt(max - 1)) ? max - 1 : max;
    return v.substring(0, end);
  }
  static String num(double v) {
    if (!Double.isFinite(v)) return "null";
    double r = Math.round(v * 100) / 100.0;
    return r == Math.rint(r) && Math.abs(r) < 1e15 ? Long.toString((long) r) : Double.toString(r);
  }
  static void date(StringBuilder b, LocalDateTime d) { if (d == null) b.append("null"); else str(b, d.toLocalDate().toString()); }
  static void str(StringBuilder b, String v) {
    b.append('"');
    for (int i = 0; i < v.length(); i++) {
      char c = v.charAt(i);
      if (c == '"' || c == '\\') b.append('\\').append(c);
      else if (c < 0x20 || c == 0x2028 || c == 0x2029 || (Character.isSurrogate(c) && !paired(v, i))) b.append(String.format("\\u%04x", (int) c));
      else b.append(c);
    }
    b.append('"');
  }
  static boolean paired(String v, int i) {
    char c = v.charAt(i);
    if (Character.isHighSurrogate(c)) return i + 1 < v.length() && Character.isLowSurrogate(v.charAt(i + 1));
    return i > 0 && Character.isHighSurrogate(v.charAt(i - 1));
  }
  static void fail(Path out, String code, String message) throws IOException {
    StringBuilder b = new StringBuilder("{\"protocol\":1,\"error\":{\"code\":");
    str(b, code); b.append(",\"message\":"); str(b, clip(message, 2000)); b.append("}}");
    write(out, b.toString());
  }
  /** Contrôle exact en octets UTF-8 (un caractère en vaut jusqu'à trois) avant l'écriture du résultat. */
  static String bounded(String json) throws Refusal {
    long bytes = 0;
    for (int i = 0; i < json.length(); i++) {
      char c = json.charAt(i);
      bytes += c < 0x80 ? 1 : c < 0x800 ? 2 : Character.isSurrogate(c) ? 2 : 3; // paire de substitution : 4 octets en tout
      if (bytes > MAX_OUTPUT_BYTES) throw new Refusal("TOO_LARGE", TOO_LARGE);
    }
    return json;
  }
  static void write(Path out, String json) throws IOException {
    Files.write(out, json.getBytes(StandardCharsets.UTF_8), StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
  }
}
`;

// Lancé comme script seulement : importé (essais, scripts/check-package.mjs), le module ne prépare rien.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wantSamples = process.argv.includes('--echantillons');
  const unknown = process.argv.slice(2).filter((a) => a !== '--echantillons');
  if (unknown.length) throw new Error(`Option inconnue : ${unknown.join(' ')} (seule option : --echantillons).`);
  requireJdk21();
  await prepareComponent();
  if (wantSamples) await prepareSamples();
}
