// Firestore access for transactions: the write operations (live data comes from DataContext).
// UI concerns (dialogs, form state) stay in the components. The one exception is the undo message of a
// delete, because the delete itself waits for it.
import { db } from '../firebase';
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  updateDoc,
  setDoc,
  writeBatch,
  getDocsFromServer,
  query,
  where,
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { useData } from '../contexts/DataContext';
import { useToast } from '../components/ui/toast';
import Bidi from '../components/Bidi';
import Money from '../components/Money';
import { normalizeMerchantName } from '../lib/categorize';
import { chunk, MAX_BATCH_SIZE } from '../lib/transactionId';
import { getAgorot, toAgorot, fromAgorot } from '../lib/money';
import { transactionName } from '../lib/transactions';
import { uncategorizedIds } from '../lib/categorySuggestions';
import { categoryKey, cleanCategoryName, hasCategory, resolveCategory } from '../lib/categories';

// Map<normalizedMerchant, category> of the user's saved merchant categories. It fails when the server cannot
// be reached: an empty map would import a statement over the categories the user has corrected.
export const loadMerchantCategoryMap = async (uid) => {
  const map = new Map();
  const snap = await getDocsFromServer(query(collection(db, 'merchantCategories'), where('uid', '==', uid)));
  snap.forEach((d) => {
    const data = d.data();
    if (data?.merchantNormalized && data?.category) {
      map.set(data.merchantNormalized, data.category);
    }
  });
  return map;
};

// The document that remembers the category of a merchant.
const merchantCategoryRef = (uid, merchantNormalized) =>
  doc(db, 'merchantCategories', `${uid}_${encodeURIComponent(merchantNormalized)}`);

// Remember the user's category choice for a merchant. Only call this for explicit user choices.
export const saveMerchantCategory = async (uid, merchant, category, mapRef) => {
  const merchantNormalized = normalizeMerchantName(merchant);
  if (!uid || !merchantNormalized || !category) return;

  const finalCategory = (category || '').trim();
  if (!finalCategory) return;

  try {
    await setDoc(
      merchantCategoryRef(uid, merchantNormalized),
      {
        uid,
        merchantNormalized,
        merchant: merchant?.trim() || merchantNormalized,
        category: finalCategory,
      },
      { merge: true }
    );

    if (mapRef) mapRef.set(merchantNormalized, finalCategory);
  } catch (e) {
    console.warn('Failed to save merchant-category map', e);
  }
};

// Write imported transactions in batches. pending: [{ id, data }]. Returns how many were written.
// A failed batch is logged and skipped; the rest are still attempted.
export const commitTransactions = async (pending) => {
  let total = 0;
  for (const group of chunk(pending, MAX_BATCH_SIZE)) {
    const batch = writeBatch(db);
    group.forEach(({ id, data }) => batch.set(doc(db, 'transactions', id), data));
    try {
      await batch.commit();
      total += group.length;
    } catch (error) {
      console.error('Firestore batch write failed:', error);
    }
  }
  return total;
};

export default function useTransactions() {
  // Live data comes from the shared provider; this hook adds the write operations.
  const { transactions, categories, loading, error, getTransactions, setHidden } = useData();
  const showToast = useToast();

  // Create or update a transaction from the add/edit form. Adds the category to the user's
  // category list if it is new. Returns false when nobody is signed in (nothing is written),
  // otherwise { id, newCategory }, where newCategory ({ id, name }) is set only if this save created one.
  // The caller validates the amount first; an invalid amount here throws.
  const saveTransaction = async ({ formData, type, editTransaction }) => {
    const auth = getAuth();
    const user = auth.currentUser;
    if (!user) return false;

    const amountAgorot = toAgorot(formData.amount);
    if (amountAgorot === null) throw new Error('Invalid amount');

    const transactionData = {
      ...formData,
      // Store the spelling of an existing category if there is one (case-insensitive match).
      category: resolveCategory(categories, formData.category),
      // amount (shekels) is derived from amountAgorot for older readers; amountAgorot is the source of truth.
      amount: fromAgorot(amountAgorot),
      amountAgorot,
      type,
      uid: user.uid
    };

    let newCategory;
    if (!hasCategory(categories, formData.category)) {
      const created = await addDoc(collection(db, 'categories'), {
        name: cleanCategoryName(formData.category),
        uid: user.uid
      });
      newCategory = { id: created.id, name: transactionData.category };
    }

    if (editTransaction) {
      const docRef = doc(db, 'transactions', editTransaction.id);
      await updateDoc(docRef, transactionData);
      if (editTransaction.merchant && transactionData.category) {
        await saveMerchantCategory(user.uid, editTransaction.merchant, transactionData.category, null);
      }
      return { id: editTransaction.id, newCategory };
    }

    const added = await addDoc(collection(db, 'transactions'), transactionData);
    return { id: added.id, newCategory };
  };

  // Take back an add: the transaction, and the category if adding it created one that nothing else
  // uses by now. The argument is what saveTransaction returned.
  const undoAdd = async ({ id, newCategory }) => {
    await deleteDoc(doc(db, 'transactions', id));
    if (!newCategory) return;
    const key = categoryKey(newCategory.name);
    const inUse = getTransactions().some((tx) => tx.id !== id && categoryKey(tx.category) === key);
    if (!inUse) await deleteDoc(doc(db, 'categories', newCategory.id));
  };

  // Give merchants a category: [{ merchant, category }]. It goes to all their transactions that have none, and
  // is remembered for the next imports. Transactions that have a category are not touched. It throws when a
  // write fails, and doing it again is safe.
  const categorizeMerchants = async (choices) => {
    const user = getAuth().currentUser;
    if (!user) throw new Error('Not signed in');

    const names = [...categories];
    const writes = []; // each one takes the batch it goes into
    for (const { merchant, category: typed } of choices) {
      const category = resolveCategory(names, typed);
      if (!category) continue;
      if (!hasCategory(names, category)) {
        names.push(category);
        const ref = doc(collection(db, 'categories'));
        writes.push((batch) => batch.set(ref, { name: category, uid: user.uid }));
      }
      const merchantNormalized = normalizeMerchantName(merchant);
      writes.push((batch) => batch.set(
        merchantCategoryRef(user.uid, merchantNormalized),
        { uid: user.uid, merchantNormalized, merchant: merchant.trim(), category },
        { merge: true }
      ));
      // As they are now: some may have been deleted or given a category since the list was shown.
      for (const id of uncategorizedIds(getTransactions(), merchant)) {
        writes.push((batch) => batch.update(doc(db, 'transactions', id), { category }));
      }
    }
    for (const group of chunk(writes, MAX_BATCH_SIZE)) {
      const batch = writeBatch(db);
      group.forEach((write) => write(batch));
      await batch.commit();
    }
  };

  // Delete a transaction with time to change your mind. It disappears from every page and total at once,
  // and the document is deleted when the undo message closes. This keeps working when the page that asked
  // for it is gone; closing the tab before that leaves the transaction as it was.
  const deleteTransaction = (tx) => {
    const label = <><Bidi>{transactionName(tx)}</Bidi> · <Money agorot={getAgorot(tx)} /></>;
    setHidden(tx.id, true);
    showToast({
      message: <>נמחקה: {label}</>,
      actionLabel: 'ביטול',
      onAction: () => setHidden(tx.id, false),
      onTimeout: async () => {
        try {
          // It may be gone already, deleted on another device or by undoing the add that created it.
          const exists = getTransactions().some(({ id }) => id === tx.id);
          if (exists) await deleteDoc(doc(db, 'transactions', tx.id));
        } catch (e) {
          console.error('Failed to delete transaction', e);
          showToast({ message: <>המחיקה נכשלה והפעולה חזרה לרשימה: {label}</> });
        }
        setHidden(tx.id, false);
      },
    });
  };

  return {
    transactions,
    categories,
    loading,
    error,
    saveTransaction,
    undoAdd,
    categorizeMerchants,
    deleteTransaction,
  };
}
