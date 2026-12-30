import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { themes, defaultThemeSlug } from './astryx-themes';
import '@astryxdesign/theme-neutral/fonts.css';
import './cinema.css';
import './guide.js';
import Root from '#root';

createRoot(document.getElementById('root')).render(<Theme theme={themes[defaultThemeSlug]} mode="dark"><Root /></Theme>);
