import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';
import { savedUser, setSessionExpiryRedirect } from '../../js/api.js';
import { initializeLanguage, setLanguage, startDomTranslation } from '../../js/i18n.js';

// React uses its own login route; the shared API client defaults to login.html for the legacy app.\nsetSessionExpiryRedirect('/login');\n\nconst currentUser = savedUser();
if (['en', 'ar'].includes(currentUser?.preferredLanguage)) setLanguage(currentUser.preferredLanguage);
else initializeLanguage();
if (typeof document !== 'undefined') document.documentElement.dataset.theme = localStorage.getItem('ss_theme') === 'dark' ? 'dark' : 'light';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);

// Reuse the existing English/Arabic translation catalogue and RTL direction rules.
startDomTranslation(document.body);
