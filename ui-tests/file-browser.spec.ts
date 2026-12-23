// Tests of the file browser.
import { expect, test } from '@jupyterlab/galata';
import type { Locator, Page } from '@playwright/test';

const TREE = '.jp-FileTreeBrowser file-tree-container';
const RENAME_INPUT = `${TREE} [data-item-rename-input]`;

/**
 * Find the row of an item from its path. The path of a folder ends with a
 * slash.
 */
function row(page: Page, path: string): Locator {
  return page.locator(`${TREE} [data-type="item"][data-item-path="${path}"]`);
}

/**
 * Find the visible item of the context menu from its label.
 */
function menuItem(page: Page, label: string): Locator {
  return page.locator('.lm-Menu-item:not(.lm-mod-hidden)').filter({
    has: page.locator('.lm-Menu-itemLabel', {
      hasText: new RegExp(`^${label}$`)
    })
  });
}

test.beforeEach(async ({ page }) => {
  // The sidebar can start without a current tab.
  await page.sidebar.openTab('jupyterlab-file-tree-browser');
});

test('creates, renames and deletes a folder', async ({ page, tmpPath }) => {
  await row(page, `${tmpPath}/`).click();
  await page
    .locator(
      '[data-command="jupyterlab-file-tree-browser:create-new-directory"]'
    )
    .click();
  await page.locator(RENAME_INPUT).fill('data');
  await page.keyboard.press('Enter');
  await expect(row(page, `${tmpPath}/data/`)).toBeVisible();
  expect(await page.contents.directoryExists(`${tmpPath}/data`)).toBe(true);

  await page.keyboard.press('F2');
  await page.locator(RENAME_INPUT).fill('results');
  await page.keyboard.press('Enter');
  await expect(row(page, `${tmpPath}/results/`)).toBeVisible();
  expect(await page.contents.directoryExists(`${tmpPath}/results`)).toBe(true);

  await page.keyboard.press('Delete');
  await page.locator('.jp-Dialog .jp-mod-warn').click();
  await expect(row(page, `${tmpPath}/results/`)).toHaveCount(0);
  expect(await page.contents.directoryExists(`${tmpPath}/results`)).toBe(false);
});

test('cuts and pastes a file', async ({ page, tmpPath }) => {
  await page.contents.uploadContent('', 'text', `${tmpPath}/notes.txt`);
  await page.contents.createDirectory(`${tmpPath}/archive`);
  await row(page, `${tmpPath}/`).click();

  await row(page, `${tmpPath}/notes.txt`).click();
  await page.keyboard.press('ControlOrMeta+x');
  await row(page, `${tmpPath}/archive/`).click();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(row(page, `${tmpPath}/archive/notes.txt`)).toBeVisible();
  expect(await page.contents.fileExists(`${tmpPath}/notes.txt`)).toBe(false);
});

test('moves a file into a folder that was never opened', async ({
  page,
  tmpPath
}) => {
  await page.contents.uploadContent('', 'text', `${tmpPath}/notes.txt`);
  await page.contents.createDirectory(`${tmpPath}/archive`);
  await row(page, `${tmpPath}/`).click();

  const archive = row(page, `${tmpPath}/archive/`);
  await row(page, `${tmpPath}/notes.txt`).dragTo(archive);
  await expect
    .poll(() => page.contents.fileExists(`${tmpPath}/archive/notes.txt`))
    .toBe(true);

  // The attribute is set only while the folder loads or after a failure.
  await archive.click();
  await expect(row(page, `${tmpPath}/archive/notes.txt`)).toBeVisible();
  await expect(archive).not.toHaveAttribute('data-item-load-state', /.+/);
});

test('a range selection starts at the row of the context menu', async ({
  page,
  tmpPath
}) => {
  for (const name of ['a.txt', 'b.txt', 'c.txt']) {
    await page.contents.uploadContent('', 'text', `${tmpPath}/${name}`);
  }
  await row(page, `${tmpPath}/`).click();

  await row(page, `${tmpPath}/a.txt`).click();
  await row(page, `${tmpPath}/b.txt`).click({ button: 'right' });
  await page.keyboard.press('Escape');
  await row(page, `${tmpPath}/c.txt`).click({ modifiers: ['Shift'] });

  for (const [name, selected] of [
    ['a.txt', 'false'],
    ['b.txt', 'true'],
    ['c.txt', 'true']
  ]) {
    await expect(row(page, `${tmpPath}/${name}`)).toHaveAttribute(
      'aria-selected',
      selected
    );
  }
});

test('the context menu has the items of the default file browser', async ({
  page,
  tmpPath
}) => {
  await page.contents.uploadContent('', 'text', `${tmpPath}/notes.txt`);
  await row(page, `${tmpPath}/`).click();

  await row(page, `${tmpPath}/notes.txt`).click({ button: 'right' });
  for (const label of [
    'Open',
    'Open With',
    'Open in New Browser Tab',
    'Rename',
    'Cut',
    'Copy',
    'Paste',
    'Duplicate',
    'Download',
    'Copy Path',
    'New File',
    'New Folder'
  ]) {
    await expect(menuItem(page, label)).toBeVisible();
  }
  await page.keyboard.press('Escape');

  // The commands act on the row below the pointer.
  await row(page, `${tmpPath}/notes.txt`).click({ button: 'right' });
  await menuItem(page, 'Duplicate').click();
  await expect(row(page, `${tmpPath}/notes-Copy1.txt`)).toBeVisible();
});
