import { LabIcon } from '@jupyterlab/ui-components';

/**
 * Mirror-symmetric "toggle sidebar" marks in the macOS / VS Code visual
 * language. Hand-authored from basic geometry (no third-party licensing);
 * every stroke/fill uses `currentColor` to follow the top bar's text color.
 */

export const leftSidebarIcon = new LabIcon({
  name: 'xtralab-layout:sidebar-left',
  svgstr: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
  <path d="M9 3H5.5A2.5 2.5 0 0 0 3 5.5V18.5A2.5 2.5 0 0 0 5.5 21H9Z" fill="currentColor" fill-opacity="0.3"/>
  <rect x="3" y="3" width="18" height="18" rx="2.5" stroke="currentColor" stroke-width="1.7"/>
  <line x1="9" y1="3" x2="9" y2="21" stroke="currentColor" stroke-width="1.7"/>
</svg>`
});

export const rightSidebarIcon = new LabIcon({
  name: 'xtralab-layout:sidebar-right',
  svgstr: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
  <path d="M15 3H18.5A2.5 2.5 0 0 1 21 5.5V18.5A2.5 2.5 0 0 1 18.5 21H15Z" fill="currentColor" fill-opacity="0.3"/>
  <rect x="3" y="3" width="18" height="18" rx="2.5" stroke="currentColor" stroke-width="1.7"/>
  <line x1="15" y1="3" x2="15" y2="21" stroke="currentColor" stroke-width="1.7"/>
</svg>`
});

/**
 * Hamburger mark for the collapsed main-menu button, matching the sidebar
 * toggles.
 */
export const mainMenuIcon = new LabIcon({
  name: 'xtralab-layout:main-menu',
  svgstr: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">
  <line x1="4.5" y1="7" x2="19.5" y2="7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  <line x1="4.5" y1="12" x2="19.5" y2="12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
  <line x1="4.5" y1="17" x2="19.5" y2="17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
</svg>`
});
