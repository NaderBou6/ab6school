import './bootstrap';
import React from 'react';
import { createRoot } from 'react-dom/client';
import AcademyApp from './AcademyApp';

createRoot(document.getElementById('app')).render(
    <React.StrictMode>
        <AcademyApp />
    </React.StrictMode>,
);
