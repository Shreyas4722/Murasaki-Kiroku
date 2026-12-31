import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { themes, defaultThemeSlug } from './astryx-themes';
import '@astryxdesign/theme-neutral/fonts.css';
import '@fontsource/shippori-mincho/latin-700.css';
import './styles.css';
import './guide.js';
import { LOOKS, useLook } from './looks.js';
import Root from '#root';

const Page = () => <Theme theme={themes[defaultThemeSlug]} mode={LOOKS[useLook()].light ? 'light' : 'dark'}><Root /></Theme>;
createRoot(document.getElementById('root')).render(<Page />);
