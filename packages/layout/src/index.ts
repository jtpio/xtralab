import type { JupyterFrontEndPlugin } from '@jupyterlab/application';

import customPanelPlugin from './customPanel';
import menuBarPlugin from './menuBar';
import menusPlugin from './menus';
import sidebarPlugin from './sidebar';
import topBarPlugin from './topBar';

const plugins: JupyterFrontEndPlugin<unknown>[] = [
  customPanelPlugin,
  menuBarPlugin,
  menusPlugin,
  sidebarPlugin,
  topBarPlugin
];

export default plugins;
