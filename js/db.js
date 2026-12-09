/* ReceiptSnap IndexedDB layer. Pure local, zero backend, zero network. */
(function () {
  'use strict';
  const DB_NAME = 'receiptsnap';
  const DB_VERSION = 1;
  const STORE = 'receipts';

  let _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
          store.createIndex('date', 'dateISO', { unique: false });
          store.createIndex('category', 'category', { unique: false });
          store.createIndex('amountCents', 'amountCents', { unique: false });
        }
      };
      req.onsuccess = () => { _db = req.result; resolve(_db); };
      req.onerror = () => reject(req.error);
    });
  }

  function add(rec) {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      const s = t.objectStore(STORE);
      const r = s.add(rec);
      r.onsuccess = () => resolve(r.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  function update(id, changes) {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      const s = t.objectStore(STORE);
      const get = s.get(id);
      get.onsuccess = () => {
        const cur = get.result || {};
        const next = Object.assign({}, cur, changes, { updatedAt: Date.now() });
        s.put(next);
        resolve(next);
      };
      get.onerror = () => reject(get.error);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  function remove(id) {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      t.objectStore(STORE).delete(id);
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  function getAll() {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readonly');
      const r = t.objectStore(STORE).getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => reject(r.error);
    }));
  }

  function clear() {
    return open().then((db) => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      t.objectStore(STORE).clear();
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    }));
  }

  window.RSdb = { open, getAll, add, update, remove, clear };
})();
