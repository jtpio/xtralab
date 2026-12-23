# Contributing

## Repository layout

The repository is a monorepo. All the packages have the same version and are
released together.

| Folder                     | Content                                                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/<name>`          | The TypeScript of an extension. The npm package of `packages/rich-git-diff` is `jupyterlab-rich-git-diff`, and so on.                                      |
| `packages/agent-common`    | `jupyterlab-agent-common`: the tokens and the helpers that the extensions share.                                                                           |
| `packages/layout`          | The TypeScript of `xtralab-layout`, the look of xtralab.                                                                                                   |
| `packages/xtralab`         | The `xtralab` labextension: the About dialog, and the shortcut for search and replace.                                                                     |
| `packages/xtralite`        | The `xtralite` labextension: the chat personas as agents of the launcher.                                                                                  |
| `python/jupyterlab-<name>` | The Python package of an extension, with the built labextension. `jupyterlab-coding-agents` and `jupyterlab-agent-terminals` also have a server extension. |
| `python/xtralab-layout`    | The Python package of `xtralab-layout`.                                                                                                                    |
| `python/xtralab`           | The `xtralab` meta-package: it installs all the extensions, and has the Jupyter configuration and the `xtralab` command.                                   |
| `python/xtralite`          | The `xtralite` Python package: the labextension, and the JupyterLite addon that configures `jupyter lite build`.                                           |
| `lite`                     | The JupyterLite demo site, built and deployed with the docs.                                                                                               |
| `desktop`                  | The Electron desktop app.                                                                                                                                  |
| `docs`                     | The documentation site.                                                                                                                                    |
| `ui-tests`                 | The Galata suite: the screenshots of the docs, and the UI tests.                                                                                           |

The [list of extensions](https://jtpio.github.io/xtralab/customize/extensions/)
says what each one adds to JupyterLab.

`desktop`, `docs` and `ui-tests` are separate pnpm projects, with their own
`pnpm-workspace.yaml` and lockfile. The pnpm workspace at the root has the
packages under `packages/`.

## Development

Local development requires Python (with [uv](https://docs.astral.sh/uv/)) and
Node with [pnpm](https://pnpm.io/). The repo pins pnpm via the
`packageManager` field in `package.json`; the easiest way to get a matching
pnpm is `corepack enable && corepack prepare --activate`, or install it
manually with `npm install -g pnpm`.

```bash
uv venv
source .venv/bin/activate
uv pip install "jupyterlab>=4.7.0"
pnpm install
pnpm build
uv pip install -e python/xtralab -e python/xtralite
jupyter-builder develop --overwrite python/*
```

`uv pip install` also installs the extensions in development mode. Then start
JupyterLab the usual way to pick up the dev build.

To work on one extension, for example `packages/rich-git-diff`, watch it and
its dependencies, and reload the page after each build:

```bash
pnpm --filter "jupyterlab-rich-git-diff..." --parallel run watch
```

### Extensions that work alone

Each extension must also work without the other ones:

- An extension does not import another extension, only `jupyterlab-agent-common`.
- The token of another extension is `optional` in a plugin. The exception is
  a package that the extension installs, such as `jupyterlab-coding-agents`.
- `commands.hasCommand()` comes before the use of a command of another
  extension.
- The styles of an extension apply only to its own widgets. `xtralab-layout`
  has the styles of the JupyterLab interface.

The extensions that use `jupyterlab-agent-common` bundle it as a shared
singleton, and JupyterLab loads the highest version that is installed. The
extensions of a user can have different versions, so keep
`jupyterlab-agent-common` backward compatible.

To test an extension alone, see [`ui-tests`](./ui-tests/README.md#ui-tests).

### Add an extension

1. Copy the folders of a small extension, such as
   `packages/editor-breadcrumbs` and `python/jupyterlab-editor-breadcrumbs`,
   and change the names and the descriptions. The npm package, the Python
   package and the labextension have the same name. Use a `jupyterlab-` name
   for an extension that is also useful without xtralab.
2. In `python/xtralab/pyproject.toml`, add the package to `dependencies` and
   to `[tool.uv.sources]`.
3. Run `pnpm install`, `pixi lock` in `lite`, and `uv lock` in `desktop`.
4. Add the package to `python_packages` in `pyproject.toml`, to the lists in
   `.github/workflows/build.yml`, and to two pages in
   `docs/src/content/docs`: `customize/extensions.mdx` and `installation.mdx`
   (the `pip uninstall` command).
5. Before the next release, make the project on PyPI: see
   [New packages](#new-packages).

### JupyterLite

[pixi](https://pixi.sh) manages the dependencies of the demo site, in
`lite/pixi.toml`. To build and serve the site:

```bash
cd lite
pixi run build
pixi run serve
```

`pixi run build` builds the labextensions, then the site. `npx playwright test`
in `lite` runs the smoke test of the site.

The notebooks run with the
[xeus-python](https://github.com/jupyter-xeus/xeus-python) kernel.
`lite/environment.yml` lists the packages of the kernel. It also installs the
demo project, so that the example notebook can import it.
`lite/jupyter-lite.json` starts a kernel when a notebook opens.

Run `pixi lock` in `lite` after a change to the dependencies of a Python
package: the lock records them.

Without a server, an extension must not call a server endpoint: check
`hasServer()` or `hasGit()` (in `packages/agent-common/src/server.ts`) first. A
server extension sets a flag in the page config: `xtralabServer`,
`codingAgentsServer` or `agentTerminalsServer`.

### Releases

The [Jupyter Releaser](https://github.com/jupyter-server/jupyter_releaser)
publishes the Python packages to PyPI, and `jupyterlab-agent-common`,
`xtralab` and `xtralite` to npm. The npm packages of the other extensions are
private, since the Python packages have the built labextensions. The
`scripts/bump_version.py` script bumps every version at once, including the
exact pins between the packages.

If the upload of a package fails, run the second step of the release again
with the same draft release: it skips the files that are already on PyPI and
npm.

#### New packages

The release workflow uses trusted publishing, so each package must exist and
trust the workflow before its first release:

1. Upload a placeholder with the version `0.0.0` by hand, to PyPI, or to npm
   for a public npm package. PyPI also has pending publishers for this, but
   accepts only one at a time for the same workflow.
2. In the settings of the project, add a trusted publisher: the
   `jtpio/xtralab` repository, the `publish-release.yml` workflow and the
   `release` environment. Use the same values in all the projects: PyPI gives
   the workflow a token for the projects of one publisher only.

After the release, add an output for a new Python package to the recipe of the
[conda-forge feedstock](https://github.com/conda-forge/xtralab-feedstock), and
require it in `xtralab`. The automatic update of the feedstock changes only the
version, and its tests pass without the new package.

## Electron desktop app

The Electron app lives in `desktop/`. It opens a lightweight launcher window,
lets you pick a local folder, starts a JupyterLab server for that folder from
an app-managed Python environment, waits for the ready URL, and loads it into
a hardened Electron `BrowserWindow`. Each opened folder gets its own Jupyter
server and window, and loads its own named JupyterLab workspace
(`/lab/workspaces/<folder>`) so its open tabs and panel layout stay scoped to
that folder instead of leaking through the shared `default` workspace. On macOS
the per-folder windows share a `tabbingIdentifier`,
so they follow the system "Prefer tabs when opening documents" setting: they
open as native tabs when that is set to Always, and otherwise as separate
windows that can still be combined from the Window menu (Merge All Windows) or
split back out with Move Tab to New Window. On Linux each folder stays a
separate window.

The server finds the project environments (`.venv`, `venv`, `env`, `.conda`,
and pixi environments), for the desktop app and for the `xtralab` command.
`xtralab/kernelspecs.py` adds the kernel folder (`share/jupyter/kernels`) of
each environment to the kernel search path, so their kernels of all languages
are available, with no file on disk. The JupyterLab server continues to run
from the isolated xtralab environment. The supervisor of the desktop app
points the `ty` language server at the environment of the Python 3 kernel.
When xtralab is installed in an environment of the folder, this logic is off,
and the kernel list is the one of JupyterLab.

The companion `xtralab-desktop` package (under `desktop/`, not published to
PyPI) exposes `xtralab serve` as the small server helper used by Electron. It
is useful for debugging the bundled server path directly, but it does not
launch a browser by itself. The base `xtralab` package on PyPI stays a minimal
meta package and does not include this helper.

### Running and building

`desktop/` uses pnpm with `node-linker=hoisted` (set in `desktop/.npmrc`)
because Electron Forge requires a flat `node_modules` layout. Native modules
needed by the DMG maker (`fs-xattr`, `macos-alias`) are allow-listed in
`desktop/package.json` under `pnpm.onlyBuiltDependencies` so their postinstall
scripts run; pnpm 10 blocks dependency install scripts by default.

```bash
cd desktop
pnpm install
pnpm dev
```

To produce a distributable installer (DMG on macOS, AppImage on Linux) using
[Electron Forge](https://www.electronforge.io/):

```bash
cd desktop
pnpm make
```

The output is written under `desktop/out/make/`. To produce an unpacked
`.app` folder without an installer wrapper, use `pnpm package` instead.

Local builds are unsigned by default. On macOS, set `XTRALAB_MACOS_SIGN=1` to
sign the app and the DMG with the Developer ID Application identity from your
keychain, and provide `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and
`APPLE_TEAM_ID` as well to also notarize them. When an unsigned build is downloaded onto another
machine, macOS Gatekeeper blocks the first launch with "Apple cannot check it
for malicious software"; right-click the app and choose **Open** (or run
`xattr -d com.apple.quarantine /path/to/xtralab.app`) to dismiss the warning
once.

### Bundled Python runtime

`pnpm dev`, `pnpm package`, and `pnpm make` all build a locked,
offline Python bundle before launching or packaging Electron:

- `pnpm build:lock` exports the resolved Python dependencies from
  `desktop/uv.lock` to `desktop/python/wheels/requirements.txt` with hashes.
- `pnpm build:wheelhouse` downloads the matching wheels into
  `desktop/python/wheels/`.
- `pnpm build:python` builds the wheels of the local packages, `xtralab`, its
  extensions and `xtralab-desktop`, into that wheelhouse.
- `pnpm build:runtime` prepares `desktop/python/runtime/` and installs the
  wheelhouse into it with `--no-index`.

Electron Forge copies `desktop/python/runtime/` into the packaged app's
resources directory. At runtime the desktop app starts `xtralab serve` from
that bundled runtime directly; it does not create a Python environment under
app data and does not require `uv`, `pip`, or network access on the user's
machine.

The Electron app does not run from the repo `.venv` or require the repo
checkout at runtime. It clears inherited Python environment variables before
starting the server, points Jupyter state at xtralab's app data directory, and
prepends the bundled runtime's `bin/` directory to `PATH`. External agent CLIs
are discovered from the inherited non-Python `PATH`, `XTRALAB_EXTRA_PATH` when
that environment variable is present, and common user/system tool locations
such as `~/.local/bin`, `/opt/homebrew/bin`, and `/usr/local/bin`.

### Dev vs release variants

Local builds — both `pnpm dev` and `pnpm make` — are tagged as
**xtralab dev** (bundle id `io.github.jtpio.xtralab.dev`, app data under
`~/Library/Application Support/xtralab dev/`) so they coexist with a CI-built
`xtralab.app` (bundle id `io.github.jtpio.xtralab`) without sharing dock
entries, app data, or kernels. The toggle is controlled by `process.env.CI`
in `desktop/forge.config.ts`; GitHub Actions sets that to `true` automatically,
so CI builds come out as the release variant.

To produce a release-tagged build locally (e.g. to test exactly what CI would
ship), set the variant explicitly:

```bash
cd desktop
XTRALAB_BUILD_VARIANT=release pnpm make
```

### Continuous integration builds

Every push to `main` and every pull request also runs the desktop build on
GitHub Actions for macOS (Apple Silicon) and Linux (x64). The resulting DMG
and AppImage are uploaded as workflow artifacts and can be downloaded from
the run page on the repository's Actions tab. macOS builds are signed and
notarized with the repository's Developer ID secrets, except on pull
requests, which build unsigned because GitHub withholds secrets there.

When the Jupyter Releaser publishes a new GitHub Release (Step 2 of the
release workflow), the same desktop-build job runs once more against the
release tag and uploads renamed installers
(`xtralab-<version>-darwin-arm64.dmg`, `xtralab-<version>-darwin-arm64.zip`,
`xtralab-<version>-x86_64.AppImage`) directly to that release's assets,
alongside the Python wheel/sdist that Jupyter Releaser pushes for PyPI. The
zip is what installed apps consume to update themselves through
[update.electronjs.org](https://update.electronjs.org). The DMG and AppImage
are uploaded a second time under fixed names (`xtralab-darwin-arm64.dmg`,
`xtralab-x86_64.AppImage`) so the documentation's download buttons can
point at the latest release through `releases/latest/download` URLs.

## Documentation

The documentation site lives in [`docs/`](./docs) and is built with
[Starlight](https://starlight.astro.build). `pnpm install && pnpm dev` inside
`docs/` starts a local preview; the `docs` GitHub Actions workflow builds
every pull request that touches it and deploys to GitHub Pages when the
change lands on `main`.

Screenshots in the docs are generated with the Galata suite in
[`ui-tests/`](./ui-tests); see its [README](./ui-tests/README.md) for how to
regenerate them after a UI change.
