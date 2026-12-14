import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Frame } from './shipbymorning/Frame';
import { Tool } from './tool/Tool';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root mangler i index.html');

createRoot(root).render(
  <StrictMode>
    <Frame>
      <Tool />
    </Frame>
  </StrictMode>,
);
