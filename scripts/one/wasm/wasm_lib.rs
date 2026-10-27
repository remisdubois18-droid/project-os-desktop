//! Module WebAssembly du lecteur ONE : bibliothèque sans aucun import. L'hôte écrit la section dans la mémoire du module
//! (`po_alloc`), appelle `po_read_section`, relit le JSON de sortie (`po_out_ptr`) puis jette l'instance. Aucune fonction
//! hôte n'est déclarée : le module ne peut appeler ni fichier, ni réseau, ni horloge, ni processus. Le plafond de mémoire
//! (512 Mio) est écrit dans le module au lien (`--max-memory`) ; la panique ou l'échec d'allocation arrête le module (piège).
mod reader;
use reader::{LIMITS, PROTOCOL, REVISION, failure, read_section};
use serde_json::{Value, json};
use std::sync::{Mutex, MutexGuard};

/// Doit rester égal à `--max-memory` de build.mjs et au plafond vérifié par l'hôte dans l'en-tête du module.
const MEMORY_BYTES: usize = 512 * 1024 * 1024;

static INPUT: Mutex<Vec<u8>> = Mutex::new(Vec::new());
static OUTPUT: Mutex<Vec<u8>> = Mutex::new(Vec::new());

fn lock(cell: &Mutex<Vec<u8>>) -> MutexGuard<'_, Vec<u8>> {
    cell.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn publish(value: &Value) -> usize {
    let mut bytes = serde_json::to_vec(value).unwrap_or_default();
    // Même règle que le binaire natif : la ligne finale ajoutée par l'hôte compte dans le plafond de sortie.
    if bytes.len() + 1 > LIMITS.output {
        bytes = serde_json::to_vec(&failure("OUTPUT_LIMIT", vec![])).unwrap_or_default();
    }
    let mut out = lock(&OUTPUT);
    *out = bytes;
    out.len()
}

/// Réserve `len` octets pour la section et rend leur adresse (0 si la réservation échoue). Remplace la précédente.
#[unsafe(no_mangle)]
pub extern "C" fn po_alloc(len: usize) -> *mut u8 {
    let mut input = lock(&INPUT);
    *input = Vec::new();
    if input.try_reserve_exact(len).is_err() { return std::ptr::null_mut(); }
    input.resize(len, 0);
    input.as_mut_ptr()
}

/// Lit la section écrite par l'hôte ; rend la longueur du JSON de sortie (protocole `project-os-one/1`, sans fin de ligne).
#[unsafe(no_mangle)]
pub extern "C" fn po_read_section() -> usize {
    let input = lock(&INPUT);
    let value = read_section(&input, LIMITS).unwrap_or_else(|code| failure(code, vec![]));
    drop(input);
    publish(&value)
}

/// Capacités déclarées, au même format que `--capabilities` du binaire natif. Pas de quota de CPU dans le module : le
/// délai est tenu par l'hôte (processus tué), ce que `kind: "wasm-memory"` déclare.
#[unsafe(no_mangle)]
pub extern "C" fn po_capabilities() -> usize {
    publish(&json!({"protocol":PROTOCOL,"ok":true,
        "engine":{"name":"onenote_parser","version":"2.0.0","revision":REVISION},
        "formats":["one"],"operations":["read-section"],
        "limits":{"inputBytes":LIMITS.input,"outputBytes":LIMITS.output,"pages":LIMITS.pages,
            "blocks":LIMITS.blocks,"textBytes":LIMITS.text,"depth":LIMITS.depth,"nodes":LIMITS.nodes},
        "osLimits":{"installed":true,"kind":"wasm-memory","memoryBytes":MEMORY_BYTES}}))
}

#[unsafe(no_mangle)]
pub extern "C" fn po_out_ptr() -> *const u8 { lock(&OUTPUT).as_ptr() }
