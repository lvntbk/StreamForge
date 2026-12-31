// Store a single draft, including the source files, using the browser's storage.
function mixDraftTransaction(mode, operation) {
 return new Promise((resolve, reject) => {
  const opening = indexedDB.open('streamforge-montage', 1);
  opening.onupgradeneeded = () => opening.result.createObjectStore('drafts');
  opening.onerror = () => reject(opening.error);
  opening.onsuccess = () => {
   const db = opening.result;
   db.onversionchange = () => db.close();
   try {
    const transaction = db.transaction('drafts', mode);
    const request = operation(transaction.objectStore('drafts'));
    transaction.oncomplete = () => { db.close(); resolve(request.result); };
    transaction.onabort = () => { db.close(); reject(transaction.error); };
   } catch (error) {
    db.close();
    reject(error);
   }
  };
 });
}

const mixDraft = {
 exists: () => mixDraftTransaction('readonly', store => store.count('current')),
 read: () => mixDraftTransaction('readonly', store => store.get('current')),
 write: draft => mixDraftTransaction('readwrite', store => store.put(draft, 'current')),
 remove: () => mixDraftTransaction('readwrite', store => store.delete('current'))
};
