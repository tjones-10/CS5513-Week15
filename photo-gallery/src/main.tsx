import { defineCustomElements } from '@ionic/pwa-elements/loader';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

// Register PWA Elements so browser builds can provide native-like controls such as the camera picker.
defineCustomElements(window);

// Resolve the mount element and initialize React's DOM root before rendering the application tree.
const container = document.getElementById('root');
const root = createRoot(container!);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
