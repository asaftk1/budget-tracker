import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

import { AuthProvider } from './contexts/AuthContext';
import { DataProvider } from './contexts/DataContext';
import { MonthProvider } from './contexts/MonthContext';
import { ToastProvider } from './components/ui/toast';
import { startTheme } from './lib/theme';

startTheme();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <ToastProvider>
      <AuthProvider>
        <DataProvider>
          <MonthProvider>
            <App />
          </MonthProvider>
        </DataProvider>
      </AuthProvider>
    </ToastProvider>
  </React.StrictMode>
);
