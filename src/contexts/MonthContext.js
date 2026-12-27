import { createContext, useContext, useMemo, useState } from 'react';
import { currentMonth } from '../lib/months';

// The month being looked at, shared by the home screen and the transactions list, so that going from one
// to the other keeps it. Value: { month: "YYYY-MM", setMonth }.
const MonthContext = createContext(null);

export function MonthProvider({ children }) {
  const [month, setMonth] = useState(currentMonth);
  const value = useMemo(() => ({ month, setMonth }), [month]);
  return <MonthContext.Provider value={value}>{children}</MonthContext.Provider>;
}

export const useMonth = () => {
  const value = useContext(MonthContext);
  if (!value) throw new Error('useMonth must be used inside <MonthProvider>');
  return value;
};
