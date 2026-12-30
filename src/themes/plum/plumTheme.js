import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';
// [on blush blocks, on plum blocks]
export const plumTheme = defineTheme({
  name: 'plum',
  extends: neutralTheme,
  tokens: {
    '--color-accent': ['#d42a5f', '#d42a5f'],
    '--color-accent-muted': ['#d42a5f1f', '#d42a5f3d'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-background-body': ['#faf5f7', '#1c1117'],
    '--color-background-surface': ['#faf5f7', '#24151e'],
    '--color-background-card': ['#ffffff', '#2d1a26'],
    '--color-background-popover': ['#ffffff', '#2d1a26'],
    '--color-background-muted': ['#f0e4ea', '#35202d'],
    '--color-background-gray': ['#ecdfe5', '#3d2734'],
    '--color-background-pink': ['#ffd0df', '#6e1f3c'],
    '--color-background-purple': ['#1c1117', '#faf5f7'], // done
    '--color-text-purple': ['#faf5f7', '#1c1117'],
    '--color-icon-purple': ['#faf5f7', '#1c1117'],
    '--color-text-primary': ['#1c1117', '#faf5f7'],
    '--color-text-secondary': ['#6b5660', '#c9b5be'],
    '--color-icon-primary': ['#1c1117', '#faf5f7'],
    '--color-icon-secondary': ['#6b5660', '#c9b5be'],
    '--color-border': ['#1c111726', '#faf5f726'],
    '--color-border-emphasized': ['#8a7480', '#8a7480'],
    '--color-border-control': ['#8a7480', '#8a7480'],
  },
});
