import { formatMoney, getAgorot } from '../lib/money';
import { isRefund } from '../lib/transactions';
import { TYPE } from '../constants';
import { cn } from '../lib/utils';

// Display text for an amount in agorot. It is formatMoney's output with the invisible
// direction marks removed: inside the left-to-right isolate below those marks would pull a
// leading minus to the wrong side of the number. The digits and rounding are formatMoney's.
export function displayMoney(agorot, options) {
  return formatMoney(agorot, options).replace(/[‎‏]/g, '');
}

// An amount as one left-to-right unit inside right-to-left text, so "-19.99 ₪" and "+120.00 ₪"
// keep their sign in front of the number instead of flipping to "19.99-".
//   prefix:         optional sign text shown before the amount (the amount itself stays unsigned)
//   fractionDigits: 2 for a single transaction, 0 for totals
export default function Money({ agorot, prefix = '', fractionDigits, className, ...rest }) {
  return (
    <span dir="ltr" className={cn('inline-block whitespace-nowrap tabular-nums', className)} {...rest}>
      {prefix}{displayMoney(agorot, { fractionDigits })}
    </span>
  );
}

// The amount of a transaction with its sign. An expense is red with a minus and income is blue with
// a plus. A refund has a plus too, but it is not income, so it stays ink.
export function TransactionAmount({ tx, className }) {
  const credit = tx.type === TYPE.INCOME;
  return (
    <Money
      agorot={getAgorot(tx)}
      prefix={credit ? '+' : '−'}
      className={cn(credit ? !isRefund(tx) && 'text-income' : 'text-expense', className)}
    />
  );
}
