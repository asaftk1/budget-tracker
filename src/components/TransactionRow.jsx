import { AlertCircle, Pencil, Trash2, Undo2 } from 'lucide-react';
import { Button } from './ui/button';
import Bidi from './Bidi';
import { TransactionAmount } from './Money';
import { formatDay } from '../lib/formatDate';
import { isRefund, purchaseDay, transactionName } from '../lib/transactions';
import { SOURCE_LABELS, UNCATEGORIZED } from '../constants';

// When a row is deleted the next one takes its place, under the same pointer and with the focus. The second
// press of a double click must not delete that one too.
const DOUBLE_PRESS_MS = 500;
let lastDelete = 0;

// One transaction: a compact row where there is little room (variant "card", inside a list) or a table row
// (variant "table"). Both say the same: what it was, the day it was bought, its category, the card and the signed
// amount. The sign tells an expense from income, so colour is never the only carrier.
//   year: "YYYY"; the year is added to the date only when it is another one (installments can be old)
export default function TransactionRow({ tx, variant, year, onEdit, onDelete }) {
  const name = transactionName(tx);
  const day = formatDay(purchaseDay(tx), year);
  const source = SOURCE_LABELS[tx.source];
  const refund = isRefund(tx) && (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
      <Undo2 size={12} aria-hidden="true" />זיכוי
    </span>
  );
  // An entry named by its category does not repeat it.
  const category = tx.category === name ? null : tx.category;
  const missingCategory = (
    <span className="font-medium text-warning">
      <AlertCircle size={14} className="me-1 inline align-[-2px]" aria-hidden="true" />{UNCATEGORIZED}
    </span>
  );

  if (variant === 'card') {
    // The least important comes last: a long line is cut there.
    const details = [day, tx.category ? category && <Bidi>{category}</Bidi> : missingCategory, source].filter(Boolean);
    return (
      <li>
        <button
          type="button"
          onClick={() => onEdit(tx)}
          className="flex min-h-14 w-full items-center gap-3 px-card py-2 text-start transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <Bidi className="truncate font-medium">{name}</Bidi>
              {refund}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {details.map((detail, i) => <span key={i}>{i > 0 && ' · '}{detail}</span>)}
            </span>
          </span>
          <TransactionAmount tx={tx} className="min-w-[6.5rem] shrink-0 text-end font-semibold" />
        </button>
      </li>
    );
  }

  const handleDelete = (event) => {
    if (Date.now() - lastDelete < DOUBLE_PRESS_MS) return;
    lastDelete = Date.now();
    // The row is about to go. Hand the focus to the next one, so a keyboard user keeps the place.
    const row = event.currentTarget.closest('tr');
    (row.nextElementSibling ?? row.previousElementSibling)?.querySelector('[data-delete]')?.focus();
    onDelete(tx);
  };

  return (
    <tr className="h-11 border-b transition-colors last:border-b-0 hover:bg-muted">
      <td className="whitespace-nowrap px-3 text-muted-foreground">{day}</td>
      <td className="px-3">
        <div className="flex items-center gap-2">
          <Bidi className="truncate font-medium">{name}</Bidi>
          {refund}
        </div>
      </td>
      <td className="truncate px-3">
        {tx.category ? category && <Bidi>{category}</Bidi> : (
          <button
            type="button"
            onClick={() => onEdit(tx)}
            className="rounded-control underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {missingCategory}
          </button>
        )}
      </td>
      <td className="hidden px-3 text-muted-foreground xl:table-cell">{source}</td>
      <td className="px-3"><TransactionAmount tx={tx} className="font-semibold" /></td>
      <td className="px-1">
        <div className="flex justify-end">
          <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={`עריכת ${name}`} onClick={() => onEdit(tx)}>
            <Pencil size={16} aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-danger" data-delete="" aria-label={`מחיקת ${name}`} onClick={handleDelete} onKeyDown={(event) => { if (event.repeat) event.preventDefault(); }}>
            <Trash2 size={16} aria-hidden="true" />
          </Button>
        </div>
      </td>
    </tr>
  );
}
