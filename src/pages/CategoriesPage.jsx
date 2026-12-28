import { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { Plus, Trash2 } from 'lucide-react';
import { db } from '../firebase';
import { Button } from '../components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { useToast } from '../components/ui/toast';
import Bidi from '../components/Bidi';
import ConfirmDialog from '../components/ConfirmDialog';
import Money from '../components/Money';
import PageState from '../components/PageState';
import { useData } from '../contexts/DataContext';
import usePageTitle from '../hooks/usePageTitle';
import { categoryKey, cleanCategoryName, hasCategory } from '../lib/categories';
import { categoryTotals } from '../lib/summaries';
import { cn } from '../lib/utils';

// Every category that has transactions, with its total, whether it was typed here or came with a card
// statement. Saved categories without transactions come apart. Only those can be deleted: a category goes on
// existing as long as a transaction has it.
export default function CategoriesPage() {
  usePageTitle('קטגוריות');
  const { transactions, categoryDocs, loading, error } = useData();
  const showToast = useToast();
  const [newCategory, setNewCategory] = useState('');
  const [addError, setAddError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const user = getAuth().currentUser;

  const { spending, income, unused } = useMemo(() => {
    const totals = categoryTotals(transactions);
    const used = new Set([...totals.spending, ...totals.income].map(({ name }) => categoryKey(name)));
    return { ...totals, unused: categoryDocs.filter(({ name }) => !used.has(categoryKey(name))) };
  }, [transactions, categoryDocs]);

  const addCategory = async (event) => {
    event.preventDefault();
    const name = cleanCategoryName(newCategory);
    if (!name || !user) return;
    if (hasCategory(categoryDocs.map((category) => category.name), name)) {
      setAddError('הקטגוריה כבר קיימת');
      return;
    }

    // The new category is in the list at once, also without a connection, so the field is free at once too.
    setAddError('');
    setNewCategory('');
    try {
      await addDoc(collection(db, 'categories'), { name, uid: user.uid });
      showToast({ message: <>נוספה קטגוריה: <Bidi>{name}</Bidi></> });
    } catch (e) {
      console.error('Failed to add category', e);
      setAddError('הוספת הקטגוריה נכשלה. נסה/י שוב.');
      // The name comes back to be tried again, unless another one was typed meanwhile.
      setNewCategory((typed) => typed || name);
    }
  };

  const handleConfirmDelete = async () => {
    const { id } = pendingDelete;
    setPendingDelete(null);
    setDeleteError('');
    try {
      await deleteDoc(doc(db, 'categories', id));
    } catch (e) {
      console.error('Failed to delete category', e);
      setDeleteError('מחיקת הקטגוריה נכשלה. נסה/י שוב.');
    }
  };

  return (
    <div className="space-y-section">
      <div className="space-y-4">
        <h1 className="text-title">קטגוריות</h1>
        <form onSubmit={addCategory} noValidate className="sm:max-w-md">
          <div className="flex gap-2">
            <Input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="שם קטגוריה חדשה"
              aria-label="שם קטגוריה חדשה"
              autoComplete="off"
            />
            {/* Without the saved categories it cannot be told whether the name is a new one. */}
            <Button type="submit" disabled={loading || Boolean(error)} className="shrink-0"><Plus size={18} aria-hidden="true" />הוספה</Button>
          </div>
          {addError && <p role="alert" className="mt-2 text-sm text-danger">{addError}</p>}
        </form>
      </div>

      <PageState
        loading={loading}
        error={error}
        hasData={transactions.length + categoryDocs.length > 0}
        isEmpty={transactions.length + categoryDocs.length === 0}
        emptyMessage="אין עדיין קטגוריות. הן נוספות לבד עם הפעולות, ואפשר גם להוסיף אחת כאן למעלה."
      >
        <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
          <CategoryGroup title="הוצאות" note="סך הכול מכל החודשים, אחרי זיכויים" rows={spending} color="text-expense" />
          <div className="space-y-4 sm:space-y-6">
            <CategoryGroup title="הכנסות" note="סך הכול מכל החודשים" rows={income} color="text-income" />
            {unused.length > 0 && (
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>בלי פעולות</CardTitle>
                  <CardDescription>קטגוריות שמורות שאין בהן פעולות. רק אותן אפשר למחוק.</CardDescription>
                  {deleteError && <p role="alert" className="text-sm text-danger">{deleteError}</p>}
                </CardHeader>
                <ul className="divide-y border-t">
                  {unused.map((category) => (
                    <li key={category.id} className="flex items-center justify-between gap-3 py-1 pe-1 ps-card">
                      <Bidi className="truncate">{category.name}</Bidi>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-muted-foreground hover:text-danger"
                        aria-label={`מחיקת הקטגוריה ${category.name}`}
                        onClick={() => setPendingDelete(category)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        </div>
      </PageState>

      {pendingDelete && (
        <ConfirmDialog
          message={`למחוק את הקטגוריה "${pendingDelete.name}"?`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  );
}

// rows: what categoryTotals returns for spending or for income
function CategoryGroup({ title, note, rows, color }) {
  if (rows.length === 0) return null;
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{note}</CardDescription>
      </CardHeader>
      <ul className="divide-y border-t">
        {rows.map(({ name, count, agorot }) => (
          <li key={name} className="flex items-center justify-between gap-3 px-card py-2.5">
            <span className="flex min-w-0 flex-col items-start">
              <Bidi className="max-w-full truncate font-medium">{name}</Bidi>
              <span className="text-xs text-muted-foreground">{count === 1 ? 'פעולה אחת' : `${count} פעולות`}</span>
            </span>
            {agorot < 0 ? (
              <span className="shrink-0 text-sm text-muted-foreground">זיכוי נטו <Money agorot={-agorot} prefix="+" fractionDigits={0} className="min-w-[5.5rem] text-end" /></span>
            ) : (
              <Money agorot={agorot} fractionDigits={0} className={cn('min-w-[5.5rem] shrink-0 text-end font-semibold', color)} />
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
