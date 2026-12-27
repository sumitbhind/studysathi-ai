import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './style.css';
import './study-features.css';

createRoot(document.getElementById('app')).render(
  <StrictMode><App /></StrictMode>,
);
