import React from 'react';
import { createRoot } from 'react-dom/client';
import WidgetApp from './WidgetApp';
import './widget.css';

createRoot(document.getElementById('widget-root')).render(
  <React.StrictMode>
    <WidgetApp />
  </React.StrictMode>
);
