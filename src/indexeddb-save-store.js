// IndexedDB is the authoritative browser save store. All writes that update
// current/previous/archived snapshots share one atomic transaction.
const DATABASE_NAME = 'game-company-sim-saves';
const STORE_NAME = 'snapshots';
const VERSION = 1;
let opening = null;
const hasIndexedDB = () => typeof indexedDB !== 'undefined' && indexedDB != null;

function openDatabase() {
  if (!hasIndexedDB()) return Promise.reject(new Error('IndexedDB not supported'));
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    request.onerror = () => reject(request.error || new Error('IndexedDB unavailable'));
    request.onblocked = () => reject(new Error('IndexedDB upgrade blocked'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
  }).catch(error => { opening = null; throw error; });
  return opening;
}

async function readSnapshots() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly'), store = tx.objectStore(STORE_NAME);
    const keys = ['current','previous','unreadable'], results = {};
    for (const key of keys) {
      const req = store.get(key);
      req.onsuccess = () => { results[key] = req.result ?? null; };
    }
    tx.oncomplete = () => resolve(results);
    tx.onabort = () => reject(tx.error || new Error('Reading save snapshots failed'));
    tx.onerror = () => reject(tx.error || new Error('Reading save snapshots failed'));
  });
}

// Migration is non-destructive. If another tab has written a save already,
// never replace it with an older localStorage snapshot.
async function seedSnapshots(snapshots) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite'), store = tx.objectStore(STORE_NAME);
    const primary = store.get('current'), backup = store.get('previous');
    let canSeed = false;
    backup.onsuccess = () => {
      canSeed = primary.result == null && backup.result == null;
      if (!canSeed) return;
      for (const [key, text] of Object.entries(snapshots)) {
        if (text != null && ['current','previous','unreadable'].includes(key)) store.put(text, key);
      }
    };
    tx.oncomplete = () => resolve(canSeed);
    tx.onerror = () => reject(tx.error || new Error('Save migration failed'));
    tx.onabort = () => reject(tx.error || new Error('Save migration aborted'));
  });
}

async function commitSnapshot(text, { replace = false, reset = false, validatePrevious } = {}) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite'), store = tx.objectStore(STORE_NAME);
    const req = store.get('current');
    let previous = null;
    let aborted = null;
    req.onsuccess = () => {
      try {
        previous = req.result ?? null;
        if (reset) {
          store.delete('previous');
        } else if (previous != null && previous !== text) {
          if (replace) store.put(previous, 'unreadable');
          else {
            if (!validatePrevious?.(previous))
              throw new Error('Previous save is unreadable');
            store.put(previous, 'previous');
          }
        }
        store.put(text, 'current');
      } catch (error) {
        aborted = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve({ previous, text, replace, reset });
    tx.onabort = () => reject(aborted || tx.error || new Error('Save transaction failed'));
    tx.onerror = () => reject(aborted || tx.error || new Error('Save transaction failed'));
  });
}

export { DATABASE_NAME, hasIndexedDB, readSnapshots, seedSnapshots, commitSnapshot };
