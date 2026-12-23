// Tests of the ids of xtralab 0.18.0 and older.
import { expect, test } from '@jupyterlab/galata';

test('the old and the new command ids exist', async ({ page }) => {
  const missing = await page.evaluate(() => {
    const config = document.getElementById('jupyter-config-data')?.textContent;
    const { xtralabOldIds } = JSON.parse(config ?? '{}');
    // An id that ends with a colon is the start of other ids.
    return Object.entries<string>(xtralabOldIds.commands)
      .flat()
      .filter(id => !id.endsWith(':'))
      .filter(id => !window.jupyterapp.commands.hasCommand(id));
  });
  expect(missing).toEqual([]);
});

test('an old command id runs the new command', async ({ page }) => {
  await expect(page.locator('#jp-MainMenu')).toBeHidden();
  await page.evaluate(() =>
    window.jupyterapp.commands.execute('xtralab:toggle-menu-bar')
  );
  await expect(page.locator('#jp-MainMenu')).toBeVisible();
});

test.describe('a saved workspace', () => {
  const instruction = 'Rename "xtralab:open"';

  test.use({
    resetWorkspace: false,
    mockState: {
      'layout-restorer:data': {
        left: {
          collapsed: false,
          current: 'xtralab-running-terminals',
          widgets: ['xtralab:file-browser', 'xtralab-running-terminals']
        },
        right: {
          collapsed: false,
          current: 'xtralab-ask-agent-queue',
          widgets: ['xtralab-ask-agent-queue']
        }
      },
      'xtralab:ask-agent:queue': [
        {
          context: { path: 'README.md', startLine: 1, endLine: 1, text: '#' },
          instruction,
          target: null
        }
      ]
    }
  });

  test('keeps the sidebar tabs and the prompt queue', async ({ page }) => {
    await expect(page.locator('#jupyterlab-agent-terminals')).toBeVisible();
    const queue = page.locator('#jupyterlab-ask-agent-queue');
    await expect(queue).toBeVisible();
    await expect(queue.locator('textarea')).toHaveValue(instruction);
  });
});
