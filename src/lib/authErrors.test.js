import { authErrorMessage } from './authErrors';

const msg = (code) => authErrorMessage({ code });

describe('authErrorMessage', () => {
  test('a closed popup shows nothing', () => {
    expect(msg('auth/popup-closed-by-user')).toBeNull();
    expect(msg('auth/cancelled-popup-request')).toBeNull();
  });

  test.each([
    'auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found',
  ])('%s is reported as wrong credentials', (code) => {
    expect(msg(code)).toBe('אימייל או סיסמה שגויים.');
  });

  test('what can be told apart has its own message', () => {
    const codes = ['invalid-credential', 'invalid-email', 'too-many-requests', 'email-not-verified', 'popup-blocked', 'user-disabled', 'email-already-in-use', 'weak-password', 'network-request-failed', 'some-new-code'];
    expect(new Set(codes.map((code) => msg(`auth/${code}`))).size).toBe(codes.length);
  });

  test('a failure that is not known goes by what was being done', () => {
    expect(authErrorMessage({ code: 'auth/some-new-code' }, 'ההרשמה נכשלה.')).toBe('ההרשמה נכשלה.');
    expect(authErrorMessage({ code: 'auth/network-request-failed' }, 'ההרשמה נכשלה.')).toContain('חיבור');
  });

  test('anything unknown, or a non-Firebase error, gets the generic message', () => {
    expect(msg('auth/some-new-code')).toBe('ההתחברות נכשלה. נסה/י שוב.');
    expect(authErrorMessage(new Error('boom'))).toBe('ההתחברות נכשלה. נסה/י שוב.');
    expect(authErrorMessage(undefined)).toBe('ההתחברות נכשלה. נסה/י שוב.');
  });

  test('every message is Hebrew', () => {
    ['auth/popup-blocked', 'auth/too-many-requests', 'auth/email-not-verified', 'x'].forEach((c) => {
      expect(msg(c)).toMatch(/[֐-׿]/);
    });
  });
});
