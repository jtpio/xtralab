// Tests of the sidebar tabs.
import { expect, test } from '@jupyterlab/galata';

test.use({
  resetWorkspace: false,
  mockState: {
    'layout-restorer:data': {
      left: { collapsed: false, current: 'removed', widgets: ['removed'] }
    }
  }
});

test('the file browser replaces a saved tab that is gone', async ({ page }) => {
  await expect(page.locator('.jp-FileTreeBrowserPanel')).toBeVisible();
});
