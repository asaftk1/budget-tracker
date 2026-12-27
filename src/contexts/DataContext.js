import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';

// One live subscription to the signed-in user's transactions and one to their categories, shared
// by every page. Listeners are opened when a user signs in and cancelled on sign-out, when the user
// changes, and on unmount. Pages read the data with useData() and never open listeners themselves.
//
// Value:
//   transactions  [{ id, ...fields }]
//   categoryDocs  [{ id, ...fields }]   (the category page needs the document ids)
//   categories    [name]                (what the transaction forms need)
//   loading       true until both first snapshots have arrived; false after an error
//   error         Hebrew message or null. A failure after data loaded keeps the data.
//   getTransactions()  the transactions as they are now, hidden ones included, for callbacks that run
//                      after the render that created them (undoing an add a few seconds later)
//   setHidden(id, hidden)  leave a transaction out of transactions while its delete can still be undone,
//                      so every page and total changes at once and comes back on undo
// The user's merchant-category map is not listened to; the import reads it once when it runs.

export const LOAD_ERROR_MESSAGE = 'טעינת הנתונים נכשלה. נסה/י לרענן את הדף.';
export const OFFLINE_MESSAGE = 'אין חיבור לשרת. הנתונים יופיעו כשהחיבור יחזור.';

const DataContext = createContext(null);

const NONE = new Set();
const LOADING = { docs: [], ready: false, error: null };

// The live documents of one collection that belong to the user: { docs, ready, error }. Without a uid
// nothing is read.
function useDocuments(name, uid) {
  const [list, setList] = useState(LOADING);

  useEffect(() => {
    // Start every user, and every sign-out, from a clean slate.
    setList(LOADING);
    if (!uid) return undefined;

    return onSnapshot(
      query(collection(db, name), where('uid', '==', uid)),
      // Without this nothing is reported when the server confirms that there are no documents.
      { includeMetadataChanges: true },
      (snap) => setList((prev) => {
        // Until the server has answered once, what comes from Firestore's own memory says nothing about
        // what the user has. An empty answer from there means that the server cannot be reached.
        if (!prev.ready && snap.metadata.fromCache) return snap.empty ? { ...prev, error: OFFLINE_MESSAGE } : prev;
        // Only the metadata changed: a write has reached the server.
        if (prev.ready && !prev.error && snap.docChanges().length === 0) return prev;
        // A good snapshot after an error means the listener recovered.
        return { docs: snap.docs.map((d) => ({ id: d.id, ...d.data() })), ready: true, error: null };
      }),
      (e) => {
        console.error(`Failed to listen to ${name}`, e);
        setList((prev) => ({ ...prev, error: LOAD_ERROR_MESSAGE }));
      }
    );
  }, [name, uid]);

  return list;
}

export function DataProvider({ children }) {
  const { user } = useAuth();
  // undefined: auth still pending. null: nobody whose data may be read, because the rules ask for a verified
  // address. Otherwise the id of the signed-in user.
  const uid = user === undefined ? undefined : (user?.emailVerified && user.uid) || null;
  const transactions = useDocuments('transactions', uid);
  const categories = useDocuments('categories', uid);
  const latestTransactions = useRef([]);
  latestTransactions.current = transactions.docs;
  const getTransactions = useCallback(() => latestTransactions.current, []);
  const [hiddenIds, setHiddenIds] = useState(NONE);
  useEffect(() => setHiddenIds(NONE), [uid]);
  const setHidden = useCallback((id, hidden) => setHiddenIds((prev) => {
    const next = new Set(prev);
    if (hidden) next.add(id);
    else next.delete(id);
    return next;
  }), []);

  const value = useMemo(() => {
    const error = transactions.error ?? categories.error;
    return {
      transactions: hiddenIds.size > 0 ? transactions.docs.filter((tx) => !hiddenIds.has(tx.id)) : transactions.docs,
      categoryDocs: categories.docs,
      categories: categories.docs.map((c) => c.name),
      loading: !error && (uid === undefined || (uid !== null && !(transactions.ready && categories.ready))),
      error,
      getTransactions,
      setHidden,
    };
  }, [transactions, categories, uid, getTransactions, hiddenIds, setHidden]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useData = () => {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData must be used inside <DataProvider>');
  return value;
};
