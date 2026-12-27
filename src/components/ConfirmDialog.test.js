import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ConfirmDialog from './ConfirmDialog';

beforeEach(() => { global.IS_REACT_ACT_ENVIRONMENT = true; document.body.innerHTML = ''; });

async function render(props) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<ConfirmDialog {...props} />); });
  return container;
}
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });

describe('ConfirmDialog', () => {
  test('is announced as a modal alert dialog labelled by its message', async () => {
    await render({ message: 'Delete it?', onConfirm: jest.fn(), onCancel: jest.fn() });
    const dialog = document.querySelector('[role=alertdialog]');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const label = document.getElementById(dialog.getAttribute('aria-labelledby'));
    expect(label.textContent).toBe('Delete it?');
  });

  test('two dialogs get different label ids', async () => {
    await render({ message: 'A', onConfirm: jest.fn(), onCancel: jest.fn() });
    await render({ message: 'B', onConfirm: jest.fn(), onCancel: jest.fn() });
    const [a, b] = document.querySelectorAll('[role=alertdialog]');
    expect(a.getAttribute('aria-labelledby')).not.toBe(b.getAttribute('aria-labelledby'));
  });

  test('confirm and cancel call their handlers and are plain buttons', async () => {
    const props = { message: 'm', onConfirm: jest.fn(), onCancel: jest.fn() };
    await render(props);
    const [cancel, confirm] = document.querySelectorAll('[role=alertdialog] button');
    expect(cancel.getAttribute('type')).toBe('button');
    await click(confirm);
    await click(cancel);
    expect(props.onConfirm).toHaveBeenCalledTimes(1);
    expect(props.onCancel).toHaveBeenCalledTimes(1);
  });

  // The page behind the dialog: a button that opens it, like the delete buttons do.
  async function renderWithOpener(onCancel = jest.fn()) {
    function Page() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button id="opener" onClick={() => setOpen(true)}>delete</button>
          {open && (
            <ConfirmDialog message="Delete it?" onConfirm={jest.fn()} onCancel={() => { onCancel(); setOpen(false); }} />
          )}
        </>
      );
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => { createRoot(container).render(<Page />); });
    const opener = document.getElementById('opener');
    opener.focus();
    await click(opener);
  }
  const pressEscape = async () => {
    await act(async () => {
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    // Radix returns the focus one task after the dialog is gone.
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  };

  test('opening it moves focus to the cancel button, the safe choice', async () => {
    await renderWithOpener();
    expect(document.activeElement.textContent).toBe('ביטול');
  });

  test('Escape cancels, and focus goes back to the button that opened it', async () => {
    const onCancel = jest.fn();
    await renderWithOpener(onCancel);
    await pressEscape();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role=alertdialog]')).toBeNull();
    expect(document.activeElement.id).toBe('opener');
  });

  test('the confirm button says what it does', async () => {
    await render({ message: 'Delete it?', onConfirm: jest.fn(), onCancel: jest.fn() });
    expect(document.querySelector('.confirm').textContent).toBe('מחיקה');
  });
});
