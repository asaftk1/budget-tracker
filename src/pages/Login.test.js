import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Login from './Login';
import { useAuth } from '../contexts/AuthContext';

const mockNavigate = jest.fn();
// Virtual: the installed Jest cannot resolve react-router-dom v7 (it only ships an exports map).
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNavigate }), { virtual: true });
jest.mock('../contexts/AuthContext', () => ({ useAuth: jest.fn() }));

let auth;

beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  auth = {
    user: null,
    signInWithGoogle: jest.fn(),
    signInWithEmail: jest.fn().mockResolvedValue({}),
    signUpWithEmail: jest.fn().mockResolvedValue({}),
    sendPasswordReset: jest.fn().mockResolvedValue(),
    resendVerification: jest.fn().mockResolvedValue(true),
  };
  useAuth.mockReturnValue(auth);
});

async function renderLogin() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<Login />); });
  return container;
}
const setInput = (el, value) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
const submit = (form) => act(async () => {
  const event = new Event('submit', { bubbles: true, cancelable: true });
  form.dispatchEvent(event);
  return event;
});
const click = (el) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
const byText = (t) => [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes(t));
const field = (name) => document.querySelector(`input[name=${name}]`);
const form = () => document.querySelector('form');
const submitButton = () => form().querySelector('[type=submit]');
async function fill(email = 'a@b.co', password = 'secret1') {
  await setInput(field('email'), email);
  if (field('password')) await setInput(field('password'), password);
}
const fillAndSubmit = async (...values) => { await fill(...values); await submit(form()); };
const errorOf = (name) => document.getElementById(field(name).getAttribute('aria-describedby'))?.textContent;
const alertText = () => document.querySelector('[role=alert]')?.textContent;
const statusText = () => document.querySelector('[role=status]').textContent;
const reject = (fn, code) => fn.mockRejectedValue(Object.assign(new Error('x'), { code }));

describe('the form', () => {
  test('every field has a visible label, and hints for the password manager', async () => {
    await renderLogin();
    for (const [name, label, hint] of [['email', 'אימייל', 'email'], ['password', 'סיסמה', 'current-password']]) {
      expect(document.querySelector(`label[for="${field(name).id}"]`).textContent).toBe(label);
      expect(field(name).getAttribute('autocomplete')).toBe(hint);
    }
  });

  test('submitting signs in with what was typed, without reloading the page', async () => {
    await renderLogin();
    await fill('a@b.co', 'secret1');
    const event = new Event('submit', { bubbles: true, cancelable: true });
    await act(async () => { form().dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    expect(auth.signInWithEmail).toHaveBeenCalledWith('a@b.co', 'secret1');
    expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
  });

  test('only one button submits it, and Enter does the same', async () => {
    await renderLogin();
    expect(form().querySelectorAll('[type=submit]')).toHaveLength(1);
    for (const button of document.querySelectorAll('button')) if (button !== submitButton()) expect(button.type).toBe('button');
  });

  test('the browser tab says what the page is for', async () => {
    await renderLogin();
    expect(document.title).toBe('התחברות · מעקב תקציב');
    await click(byText('להרשמה'));
    expect(document.title).toBe('הרשמה · מעקב תקציב');
    await click(byText('להתחברות'));
    await click(byText('שכחתי סיסמה'));
    expect(document.title).toBe('איפוס סיסמה · מעקב תקציב');
  });

  test('while the server is asked the button is locked, so nothing is sent twice', async () => {
    let finish;
    auth.signInWithEmail.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    await renderLogin();
    await fillAndSubmit();
    expect(submitButton().disabled).toBe(true);
    await submit(form());
    expect(auth.signInWithEmail).toHaveBeenCalledTimes(1);
    await act(async () => { finish({}); });
    expect(submitButton().disabled).toBe(false);
  });
});

describe('what is wrong is said next to the field', () => {
  test('empty fields: nothing is sent, and the cursor goes to the first one', async () => {
    await renderLogin();
    await submit(form());
    expect(errorOf('email')).toContain('יש להזין אימייל');
    expect(errorOf('password')).toContain('יש להזין סיסמה');
    expect(field('email').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field('email'));
    expect(auth.signInWithEmail).not.toHaveBeenCalled();
  });

  test('typing takes the message of that field away', async () => {
    await renderLogin();
    await submit(form());
    await setInput(field('email'), 'a@b.co');
    expect(errorOf('email')).toBeUndefined();
    expect(errorOf('password')).toBeTruthy();
  });

  test('something that is not an address is not called a wrong password', async () => {
    await renderLogin();
    await fillAndSubmit('not an address');
    expect(errorOf('email')).toContain('לא תקינה');
    expect(auth.signInWithEmail).not.toHaveBeenCalled();
  });

  test('a new password that is too short is refused before it is sent; an old one is not judged', async () => {
    await renderLogin();
    await fillAndSubmit('a@b.co', '12345');
    expect(auth.signInWithEmail).toHaveBeenCalledTimes(1);
    await click(byText('להרשמה'));
    await submit(form());
    expect(errorOf('password')).toContain('6 תווים');
    expect(auth.signUpWithEmail).not.toHaveBeenCalled();
  });
});

describe('what the server refuses', () => {
  test('wrong credentials', async () => {
    reject(auth.signInWithEmail, 'auth/invalid-credential');
    await renderLogin();
    await fillAndSubmit();
    expect(alertText()).toBe('אימייל או סיסמה שגויים.');
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test('too many requests has its own message', async () => {
    reject(auth.signInWithEmail, 'auth/too-many-requests');
    await renderLogin();
    await fillAndSubmit();
    expect(alertText()).toContain('יותר מדי ניסיונות');
  });

  test('a failed sign-up is not called a failed sign-in', async () => {
    reject(auth.signUpWithEmail, 'auth/some-new-code');
    await renderLogin();
    await click(byText('להרשמה'));
    await fillAndSubmit();
    expect(alertText()).toContain('ההרשמה נכשלה');
  });

  test('an unverified account can ask for the email again', async () => {
    reject(auth.signInWithEmail, 'auth/email-not-verified');
    await renderLogin();
    await fillAndSubmit();
    expect(alertText()).toContain('טרם אומת');
    await click(byText('שליחת מייל האימות שוב'));
    expect(auth.resendVerification).toHaveBeenCalledTimes(1);
    expect(statusText()).toContain('נשלח');
    expect(alertText()).toBeUndefined();
  });

  test('a failed Google sign-in is shown, a closed window is not a failure', async () => {
    reject(auth.signInWithGoogle, 'auth/popup-blocked');
    await renderLogin();
    await click(byText('Google'));
    expect(alertText()).toContain('Google');
    reject(auth.signInWithGoogle, 'auth/popup-closed-by-user');
    await click(byText('Google'));
    expect(alertText()).toBeUndefined();
  });
});

test('a Google window that was left open does not lock the form: Firebase reports a closed one only seconds later', async () => {
  auth.signInWithGoogle.mockReturnValue(new Promise(() => {}));
  await renderLogin();
  await click(byText('Google'));
  expect(submitButton().disabled).toBe(false);
  await fillAndSubmit();
  expect(auth.signInWithEmail).toHaveBeenCalledTimes(1);
});

test('another use of the form starts in its first field', async () => {
  await renderLogin();
  for (const name of ['שכחתי סיסמה', 'להתחברות', 'להרשמה']) {
    await click(byText(name));
    expect(document.activeElement.id).toBe('login-email');
  }
});

describe('signing up', () => {
  test('creates the account, then goes back to signing in and says to look for the email', async () => {
    await renderLogin();
    await click(byText('להרשמה'));
    expect(field('password').getAttribute('autocomplete')).toBe('new-password');
    await fillAndSubmit('n@b.co', 'secret1');
    expect(auth.signUpWithEmail).toHaveBeenCalledWith('n@b.co', 'secret1');
    expect(auth.signInWithEmail).not.toHaveBeenCalled();
    expect(document.title).toContain('התחברות');
    expect(statusText()).toContain('מייל');
    expect([field('email').value, field('password').value]).toEqual(['n@b.co', '']);
  });

  test('going from one to the other keeps the address and drops old messages', async () => {
    reject(auth.signInWithEmail, 'auth/invalid-credential');
    await renderLogin();
    await fillAndSubmit();
    await click(byText('להרשמה'));
    expect(alertText()).toBeUndefined();
    expect(field('email').value).toBe('a@b.co');
  });
});

describe('forgotten password', () => {
  const open = async () => { await renderLogin(); await fill('a@b.co', 'x'); await click(byText('שכחתי סיסמה')); };

  test('asks only for the address, which is already there, and sends a link', async () => {
    await open();
    expect(field('password')).toBeNull();
    expect(byText('Google')).toBeUndefined();
    expect(field('email').value).toBe('a@b.co');
    await submit(form());
    expect(auth.sendPasswordReset).toHaveBeenCalledWith('a@b.co');
    // Not "we sent": whether the address has an account stays unsaid.
    expect(statusText()).toMatch(/^אם יש חשבון/);
  });

  test('an empty address is not sent, and a failure is about the link', async () => {
    await open();
    await setInput(field('email'), '');
    await submit(form());
    expect(errorOf('email')).toContain('יש להזין אימייל');
    expect(auth.sendPasswordReset).not.toHaveBeenCalled();

    reject(auth.sendPasswordReset, 'auth/some-new-code');
    await fillAndSubmit('a@b.co');
    expect(alertText()).toContain('שליחת הקישור נכשלה');
  });

  test('back to signing in', async () => {
    await open();
    await click(byText('להתחברות'));
    expect(field('password')).not.toBeNull();
    expect(document.title).toContain('התחברות');
  });
});
