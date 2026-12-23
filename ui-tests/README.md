# Screenshot suite

This folder regenerates the documentation screenshots with
[Galata](https://github.com/jupyterlab/jupyterlab/tree/main/galata),
JupyterLab's Playwright harness. It boots a real xtralab session against a
seeded demo workspace and writes the captures to
`../docs/src/assets/screenshots/`.

The seed script copies `fixtures/demo-project/` into
`~/.cache/xtralab-screenshots/` (outside the repository, so the absolute path
that shows up in captured terminal output reads the same on every machine and
checkout), commits the baseline versions from `fixtures/baseline/` with a
fixed author and date, then restores the working-tree edits on top. Every run
therefore starts from the same repository state: a modified `README.md`,
`metrics.py`, and `exploration.ipynb`, plus an untracked `forecast.py`.

## Run it

Set up the development environment first (see `../CONTRIBUTING.md`), so that
`.venv` exists and the labextensions are built. Then:

```bash
cd ui-tests
pnpm install
pnpm install:browsers
pnpm screenshots
```

Playwright starts the server itself (port 8899) with an isolated Jupyter
config, forces the Pierre Dark theme in memory, and shuts everything down
afterwards. It also turns off Galata's fonts plugin, which swaps in DejaVu
fonts and turns off font smoothing for regression tests, so the captures show
the real fonts of the app.

Except for `hero.png`, each capture is cropped to one feature (the launcher,
a diff, the prompt box, a panel) instead of the whole window, so that it stays
readable at the size of the documentation column.

## The agent captures

`hero.png` (the landing page) and `terminals.png` (the terminals panel) run
live coding-agent sessions through the launcher's own commands: the hero
launches Claude Code, and the terminals capture launches Codex, Claude Code,
and GitHub Copilot side by side. These tests need the `claude`, `codex`, and
`copilot` CLIs installed and are skipped when one is missing. On a machine
that has never run an agent in the seeded workspace, the tests accept the
agents' one-time trust prompts on their own. The agent buttons in the
launcher and hero captures reflect the agent CLIs installed on the machine
running the suite.

## The desktop restore capture

`restore.png` (the desktop launcher restoring a session) comes from a
separate script, since it drives the real Electron app rather than a browser:

```bash
pnpm screenshots:restore
```

It needs the desktop development setup on top of the regular one: the bundled
Python runtime must exist at `../desktop/python/runtime`, built once with
`pnpm -C ../desktop build:all` (the TypeScript build itself reruns on every
capture). The script seeds the demo workspace plus two sibling projects,
writes a three-window session into an isolated profile under
`~/.cache/xtralab-screenshots/desktop-userdata/`, and boots the app through a
generated shim entry so the capture never touches a real xtralab profile. It
screenshots the launcher while the first project window is open and the other
two are still starting, then quits the app. The app's windows briefly appear
on screen while it runs.

## UI tests

`menu.spec.ts` tests the main menu with touch input, `file-browser.spec.ts`
tests the file browser, and `old-ids.spec.ts` tests the ids of xtralab 0.18.0
and older. They use the same server and demo workspace as the screenshots:

```bash
pnpm test
```

`standalone.spec.ts` tests one extension on its own, for example
`jupyterlab-rich-git-diff`. Install only that extension in `.venv`, then run:

```bash
pnpm test:standalone
```

The `Build` workflow runs these tests on each pull request, and
`standalone.spec.ts` once for each extension.

## README images

The images referenced by the repository README are lossless WebP copies of
the captures (lossy WebP blurs the text):

```bash
cd ../docs/src/assets/screenshots
cwebp -lossless -resize 2400 0 hero.png -o ../../../../images/hero.webp
for name in launcher diff ask-agent omnibox terminals; do
  cwebp -lossless $name.png -o ../../../../images/$name.webp
done
```

The README shows them with a `width` of half their pixel width, the size they
have in the app.

## Editable diff regressions

Run `pnpm exec playwright test editable-diffs.spec.ts` to exercise typing,
autosave, undo/redo, hunk discard, external file conflicts, save failures,
layout and theme changes, and Unicode/line-ending handling. The suite uses the
same disposable seeded project and isolated server as the screenshots. It
restores the fixture file and its Git index entry after each case and does not
write documentation screenshots.
