import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import dayjs from 'dayjs';
import TransactionDialog from './TransactionDialog';
import { ToastProvider } from './ui/toast';
import useTransactions from '../hooks/useTransactions';
import { TYPE, SOURCE } from '../constants';

jest.mock('../hooks/useTransactions', () => ({ __esModule: true, default: jest.fn() }));

const today = dayjs().format('YYYY-MM-DD');
const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
const SAVED = { id: 'new', newCategory: undefined };

let hook;
let onOpenChange;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  hook = {
    transactions: [
      { id: 'a', type: TYPE.EXPENSE, category: 'rent' },
      { id: 'b', type: TYPE.EXPENSE, category: 'rent' },
      { id: 'c', type: TYPE.EXPENSE, category: 'gifts' },
      { id: 'd', type: TYPE.INCOME, category: 'salary' },
    ],
    categories: ['rent', 'gifts', 'salary', 'travel'],
    saveTransaction: jest.fn().mockResolvedValue(SAVED),
    undoAdd: jest.fn().mockResolvedValue(),
    deleteTransaction: jest.fn(),
  };
  useTransactions.mockImplementation(() => hook);
  onOpenChange = jest.fn();
});

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
const dialog = () => document.querySelector('[role=dialog]');
const field = (name) => dialog().querySelector(`input[name=${name}]`);
const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const choice = (text) => [...dialog().querySelectorAll('label')].find((l) => l.textContent.trim() === text && l.querySelector('input[type=radio]'))?.querySelector('input');
const checked = () => [...dialog().querySelectorAll('input[type=radio]:checked')].map((i) => i.closest('label').textContent.trim());
const type = (name, value) => act(async () => {
  const el = field(name);
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
// What Enter does in any field of the form.
const submit = async () => {
  const event = new Event('submit', { bubbles: true, cancelable: true });
  await act(async () => { dialog().querySelector('form').dispatchEvent(event); });
  await flush();
  return event;
};
const errorOf = (name) => {
  const ids = (field(name).getAttribute('aria-describedby') || '').split(' ');
  return document.getElementById(ids.find((id) => id.endsWith('-error')))?.textContent;
};
const toast = () => [...document.querySelectorAll('[role=status]')].find((n) => !dialog()?.contains(n));

// Controlled like in the app: the dialog closes when it asks to.
async function open(props = {}) {
  function Page() {
    const [isOpen, setIsOpen] = React.useState(true);
    return (
      <ToastProvider>
        <TransactionDialog open={isOpen} onOpenChange={(value) => { onOpenChange(value); setIsOpen(value); }} {...props} />
      </ToastProvider>
    );
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<Page />); });
}

describe('a new transaction', () => {
  test('opens as an expense dated today, with the cursor in the amount', async () => {
    await open();
    expect(checked()).toEqual([TYPE.EXPENSE, 'היום']);
    expect(field('date').value).toBe(today);
    expect(document.activeElement).toBe(field('amount'));
  });

  test('the chosen date is spelled out in Hebrew and tied to the date field', async () => {
    await open();
    await type('date', '2026-04-03');
    const text = () => document.getElementById(field('date').getAttribute('aria-describedby').split(' ')[0]).textContent;
    expect(text()).toBe('יום שישי, 3 באפריל 2026');
    await click(choice('אתמול'));
    expect(text()).toContain(String(dayjs(yesterday).date()));
  });

  test('an amount and a category are enough; Enter saves and closes', async () => {
    await open();
    await type('amount', '45');
    await type('category', 'travel');
    const event = await submit();
    expect(event.defaultPrevented).toBe(true);
    expect(hook.saveTransaction).toHaveBeenCalledTimes(1);
    expect(hook.saveTransaction).toHaveBeenCalledWith({
      formData: { date: today, category: 'travel', amount: '45' },
      type: TYPE.EXPENSE,
      editTransaction: null,
    });
    expect(dialog()).toBeNull();
  });

  test('the most used categories of the type are one tap away', async () => {
    await open();
    expect(choice('rent')).toBeTruthy();
    expect(choice('salary')).toBeUndefined();
    await click(choice('gifts'));
    expect(field('category').value).toBe('gifts');

    await click(choice(TYPE.INCOME));
    expect(choice('salary')).toBeTruthy();
    expect(choice('rent')).toBeUndefined();
  });

  test('typing a frequent category by hand marks its chip, whatever the case', async () => {
    await open();
    await type('category', ' RENT ');
    expect(checked()).toContain('rent');
    await type('category', 'something else');
    expect(checked()).toEqual([TYPE.EXPENSE, 'היום']);
  });

  test('the type and the quick date are saved', async () => {
    await open();
    await click(choice(TYPE.INCOME));
    await click(choice('אתמול'));
    await type('amount', '100');
    await type('category', 'salary');
    await submit();
    const [{ formData, type: savedType }] = hook.saveTransaction.mock.calls[0];
    expect(savedType).toBe(TYPE.INCOME);
    expect(formData.date).toBe(yesterday);
  });

  test('a description is optional and saved trimmed, under its own name and never as the merchant', async () => {
    await open();
    await type('amount', '45');
    await type('category', 'gifts');
    await type('description', '  book for Dana ');
    await submit();
    const [{ formData }] = hook.saveTransaction.mock.calls[0];
    expect(formData.description).toBe('book for Dana');
    expect(formData).not.toHaveProperty('merchant');
  });

  test('all of the user\'s categories are suggested while typing', async () => {
    await open();
    const list = document.getElementById(field('category').getAttribute('list'));
    expect([...list.querySelectorAll('option')].map((o) => o.value)).toEqual(['rent', 'gifts', 'salary', 'travel']);
  });
});

describe('what is missing is said next to the field', () => {
  test.each([['', 'empty'], ['0', 'zero'], ['-5', 'negative'], ['abc', 'text'], ['12,5', 'a misplaced comma'], ['10000000.01', 'above the bound']])(
    'amount %p (%s) is refused with an error linked to the field',
    async (value) => {
      await open();
      await type('category', 'rent');
      await type('amount', value);
      await submit();
      expect(errorOf('amount')).toBeTruthy();
      expect(field('amount').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(field('amount'));
      expect(hook.saveTransaction).not.toHaveBeenCalled();
    }
  );

  test('an empty, a zero and a huge amount each get their own message', async () => {
    await open();
    const messages = [];
    for (const value of ['', '0', '10000000.01']) {
      await type('amount', value);
      await submit();
      messages.push(errorOf('amount'));
    }
    expect(new Set(messages).size).toBe(3);
  });

  test('the upper bound and an amount with thousands separators are accepted', async () => {
    await open();
    await type('category', 'rent');
    await type('amount', '10,000,000.00');
    await submit();
    expect(hook.saveTransaction.mock.calls[0][0].formData.amount).toBe('10000000.00');
  });

  test('an amount alone is not silently ignored: the category error shows and gets the cursor', async () => {
    await open();
    await type('amount', '45');
    await submit();
    expect(errorOf('amount')).toBeUndefined();
    expect(errorOf('category')).toBeTruthy();
    expect(document.activeElement).toBe(field('category'));
    expect(hook.saveTransaction).not.toHaveBeenCalled();
  });

  test('a cleared date gets its own error', async () => {
    await open();
    await type('amount', '45');
    await type('category', 'rent');
    await type('date', '');
    await submit();
    expect(errorOf('date')).toBeTruthy();
    expect(hook.saveTransaction).not.toHaveBeenCalled();
  });

  // A browser takes "27/12/26" for the year 26 and lets a fifth digit in. Such a transaction is in no month one looks at.
  test.each([['0026-12-27'], ['20266-12-27']])('a year that cannot be meant (%s) is not saved', async (date) => {
    await open();
    await type('amount', '45');
    await type('category', 'rent');
    await type('date', date);
    await submit();
    expect(errorOf('date')).toContain('ארבע ספרות');
    expect(hook.saveTransaction).not.toHaveBeenCalled();
  });

  test('an error goes away as soon as its field changes, also through a chip', async () => {
    await open();
    await submit();
    await type('amount', '5');
    expect(errorOf('amount')).toBeUndefined();
    expect(errorOf('category')).toBeTruthy();
    await click(choice('rent'));
    expect(errorOf('category')).toBeUndefined();
  });
});

describe('saving', () => {
  const fill = async () => { await type('amount', '12.5'); await type('category', 'rent'); };

  test('says what was saved, and undo takes exactly that back', async () => {
    await open();
    await fill();
    await submit();
    expect(toast().textContent).toContain('12.50');
    expect(toast().textContent).toContain('rent');
    await click(button('ביטול'));
    await flush();
    expect(hook.undoAdd).toHaveBeenCalledWith(SAVED);
    expect(toast().textContent).toContain('בוטלה');
  });

  test('undo pressed twice inside the dialog, before the server answers, runs once', async () => {
    hook.undoAdd.mockReturnValue(new Promise(() => {}));
    await open();
    await fill();
    await click(button('שמור והוסף עוד'));
    await flush();
    const undo = dialog().querySelector('[role=status] button');
    await click(undo);
    await click(undo);
    expect(hook.undoAdd).toHaveBeenCalledTimes(1);
    expect(dialog().querySelector('[role=status] button')).toBeNull();
  });

  test('a failed undo says the transaction is still there', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    hook.undoAdd.mockRejectedValue(new Error('offline'));
    await open();
    await fill();
    await submit();
    await click(button('ביטול'));
    await flush();
    expect(toast().textContent).toContain('הביטול נכשל');
  });

  test('"save and add another" stays open for the next one and keeps the date and the type', async () => {
    await open();
    await click(choice('אתמול'));
    await fill();
    await type('description', 'note');
    await click(button('שמור והוסף עוד'));
    await flush();
    expect(hook.saveTransaction).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(['amount', 'category', 'description', 'date'].map((n) => field(n).value)).toEqual(['', '', '', yesterday]);
    expect(checked()).toEqual([TYPE.EXPENSE, 'אתמול']);
    expect(document.activeElement).toBe(field('amount'));

    // The confirmation is inside the dialog, where it can be read and clicked while the dialog is open.
    const status = dialog().querySelector('[role=status]');
    expect(status.textContent).toContain('12.50');
    await click(status.querySelector('button'));
    await flush();
    expect(hook.undoAdd).toHaveBeenCalledWith(SAVED);
  });

  test('pressing save twice before the first one finished saves once', async () => {
    let finish;
    hook.saveTransaction.mockImplementation(() => new Promise((resolve) => { finish = () => resolve(SAVED); }));
    await open();
    await fill();
    await submit();
    await submit();
    expect(hook.saveTransaction).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    expect(dialog()).toBeNull();
  });

  test('a save that gets no answer explains why it is waiting, and a failure replaces the explanation', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    let fail;
    hook.saveTransaction.mockImplementation(() => new Promise((resolve, reject) => { fail = reject; }));
    await open();
    await fill();
    jest.useFakeTimers();
    const notice = () => dialog().querySelector('[role=status]').textContent;
    try {
      await act(async () => { dialog().querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
      expect(button('שומר…').disabled).toBe(true);
      expect(notice()).toBe('');
      await act(async () => { jest.advanceTimersByTime(4000); });
      expect(notice()).toContain('כשהחיבור יחזור');
      await act(async () => { fail(new Error('denied')); });
      expect(notice()).toBe('');
      expect(dialog().querySelector('[role=alert]').textContent).toContain('השמירה נכשלה');
    } finally {
      jest.useRealTimers();
    }
  });

  describe('when the dialog is closed while a slow save is on its way', () => {
    let settle;
    let setOpen;
    async function saveCloseAndReopen() {
      hook.saveTransaction.mockImplementationOnce(() => new Promise((resolve, reject) => { settle = { resolve, reject }; }));
      const Page = () => {
        const [isOpen, set] = React.useState(true);
        setOpen = set;
        return <ToastProvider><TransactionDialog open={isOpen} onOpenChange={set} /></ToastProvider>;
      };
      const container = document.createElement('div');
      document.body.appendChild(container);
      await act(async () => { createRoot(container).render(<Page />); });
      await fill();
      await submit();
      await act(async () => { setOpen(false); });
      await act(async () => { setOpen(true); });
      await type('amount', '99');
    }

    test('finishing it leaves the next one alone and still says what was saved', async () => {
      await saveCloseAndReopen();
      await act(async () => { settle.resolve(SAVED); });
      expect(field('amount').value).toBe('99');
      expect(toast().textContent).toContain('12.50');
    });

    test('failing it is not swallowed', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      await saveCloseAndReopen();
      await act(async () => { settle.reject(new Error('denied')); });
      expect(field('amount').value).toBe('99');
      expect(dialog().querySelector('[role=alert]')).toBeNull();
      expect(toast().textContent).toContain('לא נשמרה');
    });
  });

  test('a failed save keeps the dialog open and the form as typed, and saving again works', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    hook.saveTransaction.mockRejectedValueOnce(new Error('offline'));
    await open();
    await fill();
    await submit();
    expect(dialog().querySelector('[role=alert]').textContent).toContain('השמירה נכשלה');
    expect(field('amount').value).toBe('12.5');
    expect(field('category').value).toBe('rent');
    await submit();
    expect(hook.saveTransaction).toHaveBeenCalledTimes(2);
    expect(dialog()).toBeNull();
  });

  test('nothing is saved or closed when nobody is signed in', async () => {
    hook.saveTransaction.mockResolvedValue(false);
    await open();
    await fill();
    await submit();
    expect(dialog()).not.toBeNull();
    expect(toast().textContent).toBe('');
  });
});

describe('editing', () => {
  const manual = { id: 't9', type: TYPE.INCOME, date: '2025-03-05', category: 'salary', amountAgorot: 1999, description: 'bonus' };
  const imported = {
    id: 't8', type: TYPE.EXPENSE, date: '2025-03-31', originalDate: '2025-03-04', category: 'food', amountAgorot: 4200, merchant: 'Shop', source: SOURCE.MAX,
  };

  test('shows the stored values, including the type, and saves them back to the same transaction', async () => {
    await open({ transaction: manual });
    expect(['amount', 'category', 'date', 'description'].map((n) => field(n).value)).toEqual(['19.99', 'salary', '2025-03-05', 'bonus']);
    expect(checked()).toEqual([TYPE.INCOME, 'salary']);
    await type('amount', '20');
    await submit();
    expect(hook.saveTransaction).toHaveBeenCalledWith({
      formData: { date: '2025-03-05', category: 'salary', amount: '20', description: 'bonus' },
      type: TYPE.INCOME,
      editTransaction: manual,
    });
    expect(dialog()).toBeNull();
  });

  test('the amount is written the way one would type it', async () => {
    await open({ transaction: { ...manual, amountAgorot: 14990 } });
    expect(field('amount').value).toBe('149.90');
  });

  test('clearing the description is saved, so the old text does not stay behind', async () => {
    await open({ transaction: manual });
    await type('description', '');
    await submit();
    expect(hook.saveTransaction.mock.calls[0][0].formData.description).toBe('');
  });

  test('an imported transaction shows its merchant and has no description field', async () => {
    await open({ transaction: imported });
    expect(dialog().textContent).toContain('Shop');
    expect(field('description')).toBeNull();
    await submit();
    expect(hook.saveTransaction.mock.calls[0][0].formData).toEqual({ date: '2025-03-31', category: 'food', amount: '42' });
  });

  test('an imported transaction says when and with which card it was bought, apart from the date it counts in', async () => {
    await open({ transaction: imported });
    expect(dialog().textContent).toContain('4 במרץ 2025');
    expect(dialog().textContent).toContain('Max');
    expect(field('date').value).toBe('2025-03-31');
    // "Today" makes no sense for a statement row.
    expect(choice('היום')).toBeUndefined();
  });

  test('delete closes the dialog and hands the transaction over; a new one has nothing to delete', async () => {
    await open({ transaction: manual });
    await click(button('מחיקה'));
    expect(hook.deleteTransaction).toHaveBeenCalledWith(manual);
    expect(dialog()).toBeNull();
    document.body.innerHTML = '';
    await open();
    expect(button('מחיקה')).toBeUndefined();
  });

  test('for an imported transaction the other type is a refund', async () => {
    await open({ transaction: { ...imported, type: TYPE.INCOME } });
    expect(checked()).toContain('זיכוי');
    expect(choice(TYPE.INCOME)).toBeUndefined();
    // What was given back is something that was bought: the categories on offer are those of spending.
    expect(choice('gifts')).toBeDefined();
    expect(choice('salary')).toBeUndefined();
    await submit();
    expect(hook.saveTransaction.mock.calls[0][0].type).toBe(TYPE.INCOME);
  });

  test('an edit offers neither "add another" nor undo', async () => {
    await open({ transaction: manual });
    expect(button('שמור והוסף עוד')).toBeUndefined();
    await submit();
    expect(toast().textContent).toBe('השינויים נשמרו');
    expect(button('ביטול')).toBeUndefined();
  });
});

describe('labels', () => {
  test('every field and every group of choices has an accessible name', async () => {
    await open();
    for (const input of dialog().querySelectorAll('input:not([type=radio])')) {
      expect(dialog().querySelector(`label[for="${input.id}"]`)).not.toBeNull();
    }
    const groups = [...dialog().querySelectorAll('[role=radiogroup]')];
    expect(groups).toHaveLength(3);
    for (const group of groups) expect(group.getAttribute('aria-label')).toBeTruthy();
  });

  test('the amount opens the number keypad on phones', async () => {
    await open();
    expect(field('amount').getAttribute('inputmode')).toBe('decimal');
  });
});
