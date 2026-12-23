// Tests of one extension on its own: the environment has no other extension of
// this repository, except the ones that the extension requires.
import { expect, test } from '@jupyterlab/galata';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as path from 'node:path';

const PACKAGES = path.resolve(__dirname, '..', 'packages');
const NAMES: string[] = readdirSync(PACKAGES)
  .map(folder => path.join(PACKAGES, folder, 'package.json'))
  .filter(file => existsSync(file))
  .map(file => JSON.parse(readFileSync(file, 'utf-8')).name);

test('all the plugins of the extension activate', async ({ page }) => {
  const { extensions, plugins } = await page.evaluate(names => {
    const config = document.getElementById('jupyter-config-data')!;
    const federated: { name: string }[] = JSON.parse(
      config.textContent!
    ).federated_extensions;
    const app = window.jupyterapp;
    return {
      extensions: federated
        .map(({ name }) => name)
        .filter(name => names.includes(name)),
      plugins: app
        .listPlugins()
        .filter(id => names.includes(id.split(':')[0]))
        .map(id => ({ id, active: app.isPluginActivated(id) }))
    };
  }, NAMES);

  expect(extensions).not.toEqual([]);
  // An extension that does not load has no plugins.
  expect(new Set(plugins.map(({ id }) => id.split(':')[0]))).toEqual(
    new Set(extensions)
  );
  expect(plugins.filter(({ active }) => !active)).toEqual([]);
});
