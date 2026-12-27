import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RecurringCharges from './RecurringCharges';
import { SOURCE } from '../constants';

const plain = (s) => s.replace(/[‎‏]/g, '').replace(/ /g, ' ');
const sub = (name, agorot, extra) => ({
  name, source: SOURCE.MAX, agorot, previousAgorot: null, yearlyAgorot: agorot * 12, months: 5, lastMonth: '2026-11', isFixedCost: false, ...extra,
});

async function render(charges) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '';
  const container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => { createRoot(container).render(<RecurringCharges charges={charges} />); });
  return container;
}
const section = (c, title) => [...c.querySelectorAll('section')].find((s) => s.querySelector('h3').textContent === title);

describe('RecurringCharges', () => {
  test('subscriptions and fixed costs are in separate lists, each with its own total', async () => {
    const c = await render([sub('Rent', 520000, { isFixedCost: true, source: null }), sub('Gym', 24900), sub('Films', 5490)]);
    const subscriptions = section(c, 'מנויים שאפשר לבטל');
    const fixed = section(c, 'הוצאות קבועות');
    expect([...subscriptions.querySelectorAll('li bdi')].map((n) => n.textContent)).toEqual(['Gym', 'Films']);
    expect([...fixed.querySelectorAll('li bdi')].map((n) => n.textContent)).toEqual(['Rent']);
    expect(plain(subscriptions.textContent)).toContain('304 ₪ בחודש');
    expect(plain(fixed.textContent)).toContain('5,200 ₪ בחודש');
  });

  test('each one shows the numbers behind it, and a price change shows the old price', async () => {
    const c = await render([sub('Films', 6990, { previousAgorot: 5490 })]);
    const text = plain(c.querySelector('li').textContent);
    for (const part of ['69.90 ₪', '839 ₪ בשנה', '5 חודשים ברצף', 'Max', 'המחיר היה 54.90 ₪']) expect(text).toContain(part);
  });

  test('a group without charges is not shown', async () => {
    const c = await render([sub('Gym', 24900)]);
    expect(section(c, 'הוצאות קבועות')).toBeUndefined();
  });

  test('nothing found says what it takes', async () => {
    expect((await render([])).textContent).toContain('שלושה חודשים');
  });
});
