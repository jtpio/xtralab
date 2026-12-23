const { expect, test } = require('@playwright/test');

test('xtralite loads the xtralab launcher with the lite agents', async ({
  page
}) => {
  await page.goto('lab/index.html');

  const launcher = page.locator('.jp-AgentLauncher');
  await expect(launcher).toBeVisible({ timeout: 60_000 });

  const agents = launcher.locator('.jp-AgentLauncher-agent-label');
  await expect(agents.filter({ hasText: /^Pi$/ })).toBeVisible();
  await expect(agents.filter({ hasText: 'Pi chat' })).toBeVisible();
  await expect(agents.filter({ hasText: 'Jupyternaut chat' })).toBeVisible();
  await expect(agents.filter({ hasText: 'Claude' })).toHaveCount(0);

  await expect(page.locator('.jp-FileTreeBrowserPanel')).toBeVisible();
  await expect(page.locator('#jp-MainLogo')).toHaveCount(0);
});

/**
 * Click an item of the main menu, for example `Run` then `Run All Cells`.
 */
async function clickMenuItem(page, ...labels) {
  await page.getByRole('button', { name: 'Menu' }).click();
  for (const label of labels) {
    await page.locator('.lm-Menu').getByText(label, { exact: true }).click();
  }
}

/**
 * Open a file with `File > Open from Path…`.
 */
async function openFile(page, path) {
  await clickMenuItem(page, 'File', 'Open from Path…');
  const input = page.getByLabel('Path', { exact: true });
  await input.fill(path);
  await input.press('Enter');
}

/**
 * Close the dialog in which pi asks for a model provider: the test site has
 * none, so a message to pi opens it.
 */
async function closeProviderDialog(page) {
  const dialog = page.locator('dialog.jp-Dialog');
  if (await dialog.count()) {
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
}

/**
 * Select the first two lines of a file and open the ask-agent prompt box.
 */
async function askAboutSelection(page) {
  await openFile(page, 'src/acme/metrics.py');
  const editor = page.locator('.jp-FileEditor .cm-content').first();
  await editor.click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Control+.');
  await expect(page.locator('.jp-AskAgent-popup')).toBeVisible();
}

/**
 * Open the site with `window.jupyterapp`, as Galata does.
 */
async function openWithApp(page) {
  await page.route('**/jupyter-lite.json', async route => {
    const response = await route.fetch();
    const json = await response.json();
    json['jupyter-config-data'] = {
      ...(json['jupyter-config-data'] ?? {}),
      exposeAppInBrowser: true
    };
    await route.fulfill({ response, json });
  });
  await page.goto('lab/index.html');
  await expect(page.locator('.jp-AgentLauncher')).toBeVisible({
    timeout: 60_000
  });
}

test('the ids of xtralab 0.18.0 and older also work', async ({ page }) => {
  await openWithApp(page);
  await expect(page.locator('#jp-MainMenu')).toBeHidden();
  await page.waitForFunction(() =>
    window.jupyterapp.commands.hasCommand('xtralab:start-agent:pi')
  );

  // The settings that an older site saved in the browser.
  await page.evaluate(async () => {
    const { settings } = window.jupyterapp.serviceManager;
    await settings.save('xtralab:menu-bar', '{ "visible": true }');
    await settings.save(
      '@jupyterlab/shortcuts-extension:shortcuts',
      `{ "shortcuts": [{
        "command": "xtralab:rename",
        "keys": ["F4"],
        "selector": ".jp-xtralab-FileBrowser-content"
      }] }`
    );
  });
  await page.reload();
  await expect(page.locator('#jp-MainMenu')).toBeVisible({ timeout: 60_000 });
  await page.locator('[data-item-path="notebooks/"]').click();
  await page.keyboard.press('F4');
  await expect(page.locator('[data-item-rename-input]')).toHaveValue(
    'notebooks'
  );
});

test('the ask-agent prompt box sends to open chats', async ({ page }) => {
  await openWithApp(page);
  const launcher = page.locator('.jp-AgentLauncher');

  // Start a chat with Pi from the launcher.
  await launcher.locator('textarea').fill('Hello Pi');
  await launcher
    .locator('.jp-AgentLauncher-agent-label', { hasText: 'Pi chat' })
    .click();
  await expect(
    page.locator('.lm-TabBar-tab', { hasText: '.chat' })
  ).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(2000);
  await closeProviderDialog(page);

  // The open chat is a target of the prompt box.
  await askAboutSelection(page);
  const targets = page.locator('.jp-AskAgent-targetButton');
  const chatTarget = targets.filter({ hasText: 'Pi chat' });
  await expect(chatTarget).toHaveCount(1);
  await expect(targets.filter({ hasText: 'Jupyternaut' })).toHaveCount(0);
  await chatTarget.click();
  await page
    .locator('.jp-AskAgent-input')
    .fill('Round the result to two decimals');
  await page.keyboard.press('Enter');
  await expect(
    page.locator('.Toastify__toast', { hasText: 'Prompt sent to Pi chat' })
  ).toBeVisible();
  const sent = await page.evaluate(() =>
    [...window.jupyterapp.shell.widgets('main')]
      .filter(widget => widget.model?.name?.endsWith('.chat'))
      .flatMap(widget => widget.model.messages)
      .some(
        message =>
          message.body.includes('Round the result to two decimals') &&
          message.metadata?.to_persona === 'pi-frontend'
      )
  );
  expect(sent).toBe(true);
  await closeProviderDialog(page);
});

test('the example notebook runs', async ({ page }) => {
  await page.goto('lab/index.html');
  await expect(page.locator('.jp-AgentLauncher')).toBeVisible({
    timeout: 60_000
  });

  await openFile(page, 'notebooks/exploration.ipynb');
  await expect(page.getByText(/\(XPython\) \| Idle$/)).toBeVisible({
    timeout: 60_000
  });

  // The notebook has saved outputs: remove them to see only those of this run.
  const outputs = page.locator('.jp-Notebook .jp-OutputArea-output');
  await clickMenuItem(page, 'Edit', 'Clear Outputs of All Cells');
  await expect(outputs).toHaveCount(0);

  await clickMenuItem(page, 'Run', 'Run All Cells');
  await expect(outputs).toHaveText(['8', /'East': 44900\.0/, "'East'"], {
    timeout: 30_000
  });
});
