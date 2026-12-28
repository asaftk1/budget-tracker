import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Dialog, DialogContent, DialogTitle } from './dialog';

beforeEach(() => { global.IS_REACT_ACT_ENVIRONMENT = true; document.body.innerHTML = ''; });

async function render(ui) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(ui); });
}
// One task later: Radix moves focus back after the dialog is gone.
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe('DialogContent', () => {
  test('the close button has a Hebrew accessible name', async () => {
    await render(
      <Dialog open>
        <DialogContent><DialogTitle>t</DialogTitle></DialogContent>
      </Dialog>
    );
    const close = document.body.querySelector('button[aria-label="סגור"]');
    expect(close).not.toBeNull();
  });

  // Rows and keyboard shortcuts open dialogs without a DialogTrigger.
  function Page({ onOpenAutoFocus }) {
    const [open, setOpen] = React.useState(false);
    return (
      <>
        <button id="opener" onClick={() => setOpen(true)}>edit</button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent onOpenAutoFocus={onOpenAutoFocus}>
            <DialogTitle>t</DialogTitle>
            <input id="field" />
          </DialogContent>
        </Dialog>
      </>
    );
  }
  const open = async () => {
    const opener = document.getElementById('opener');
    opener.focus();
    await act(async () => { opener.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
  };
  const close = async () => {
    const button = document.querySelector('button[aria-label="סגור"]');
    await act(async () => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await settle();
  };

  test('closing it returns focus to the element that opened it, without a trigger', async () => {
    await render(<Page />);
    await open();
    expect(document.querySelector('[role=dialog]').contains(document.activeElement)).toBe(true);
    await close();
    expect(document.activeElement.id).toBe('opener');
  });

  test('when something else has taken the focus by then (a page that was opened from the dialog), it stays there', async () => {
    document.body.insertAdjacentHTML('beforeend', '<main tabindex="-1"></main>');
    await render(<Page />);
    await open();
    // Without waiting: the dialog is gone, and the focus has not been given back yet.
    act(() => { document.querySelector('button[aria-label="סגור"]').click(); });
    expect(document.querySelector('[role=dialog]')).toBeNull();
    document.querySelector('main').focus();
    await settle();
    expect(document.activeElement.tagName).toBe('MAIN');
  });

  test('when the opener is gone by then, focus goes to the page content instead of getting lost', async () => {
    await render(<main tabIndex={-1}><Page /></main>);
    await open();
    document.getElementById('opener').remove();
    await close();
    expect(document.activeElement.tagName).toBe('MAIN');
  });

  test('a caller can choose the first field and focus still returns to the opener', async () => {
    const focusField = (e) => { e.preventDefault(); document.getElementById('field').focus(); };
    await render(<Page onOpenAutoFocus={focusField} />);
    await open();
    expect(document.activeElement.id).toBe('field');
    await close();
    expect(document.activeElement.id).toBe('opener');
  });
});
