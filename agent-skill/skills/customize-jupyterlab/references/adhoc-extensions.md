# Ad-hoc labextensions

When a customization request needs _new runtime behavior_ — a new command, a toolbar button or a menu entry that runs new code, a sidebar panel, a status-bar item, a custom widget — config files cannot do it. You need a **labextension**.

A labextension is just a directory under `<prefix>/share/jupyter/labextensions/<name>/`. JupyterLab discovers it at each page load, loads a JS file out of it via a `<script>` tag, and registers the plugin(s) it exposes. **No build is required for the common case** — you can hand-write a webpack-module-federation container in plain JS.

## When extension vs. config?

| Want to …                                                                                                              | Use                                                                                                                                    |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Hide / show a built-in plugin                                                                                          | **page config** `disabledExtensions`                                                                                                   |
| Change a setting's default                                                                                             | **default setting overrides**                                                                                                          |
| Register an LSP server                                                                                                 | **server config**                                                                                                                      |
| Add a toolbar button or a menu entry for a command that exists                                                         | **default setting overrides**: `toolbar` of `@jupyterlab/notebook-extension:panel`, `menus` of `@jupyterlab/mainmenu-extension:plugin` |
| Add a new command (with its button or menu entry), status-bar item, sidebar panel, custom widget, file type handler, … | **ad-hoc extension** (this reference)                                                                                                  |

For a button or a menu entry for a command that exists, see [recipes.md](recipes.md#add-a-notebook-toolbar-button-for-an-existing-command).

## Where to install

Drop the directory under `<prefix>/share/jupyter/labextensions/<name>/`, where `<prefix>` is one of (in priority order from `jupyter --paths`'s **data** section):

1. **Data dir of the project env that JupyterLab runs from** — `.venv/share/jupyter/labextensions/`, `$CONDA_PREFIX/share/jupyter/labextensions/`, etc. Scopes to env; wiped on env rebuild.
2. **User data dir** — `~/Library/Jupyter/labextensions/` (macOS), `~/.local/share/jupyter/labextensions/` (Linux). Survives env rebuilds.
3. **`$JUPYTER_DATA_DIR/labextensions/`** if `JUPYTER_DATA_DIR` is set: it takes the place of (2). The xtralab desktop app sets it to its own per-app data dir, so use this one there.

## Directory contract

Minimum layout:

```
labextensions/<name>/
├── package.json          ← read by jupyter-server at each page load
├── install.json          ← optional, cosmetic for `jupyter labextension list`
└── remoteEntry.js        ← the federation container (not in `static/`, see Gotchas)
```

`package.json`:

```json
{
  "name": "<name>",
  "version": "0.1.0",
  "description": "...",
  "jupyterlab": {
    "extension": true,
    "_build": {
      "load": "remoteEntry.js",
      "extension": "./extension"
    }
  }
}
```

Fields under `jupyterlab`:

- `extension`: `true` for a plugin extension. If this package only contributes CSS / a mime renderer, set it to `false` and remove `_build.extension`: JupyterLab loads each module that `_build` names.
- `_build.load`: relative path (from the extension dir) to the federation container JS. Webpack output uses a hash (`remoteEntry.5cbb9d2323598fbda535.js`); for hand-written ones use a stable name.
- `_build.extension`: the module name passed to `container.get()` to retrieve the plugin module. Conventionally `"./extension"`.
- `_build.style`: optional module name for a CSS entry.
- `_build.mimeExtension`: set for mime-renderer extensions (e.g. a custom output renderer).

`install.json` (cosmetic — affects only how `jupyter labextension list` labels it):

```json
{
  "packageManager": "ad-hoc",
  "packageName": "<name>",
  "uninstallInstructions": "Remove the directory at <prefix>/share/jupyter/labextensions/<name>"
}
```

JupyterLab's server reads `package.json` directly and serves the directory at `/<base_url>lab/extensions/<name>/...`. There is no `node_modules`, no `package-lock.json`, no install step. A malformed `package.json` breaks the whole page (error 500).

## The federation container

JupyterLab loads the container via (`jupyterlab/staging/bootstrap.js`):

```js
await loadScript(`${labExtensionsUrl}/${name}/${load}`);
const container = window._JUPYTERLAB[name];
await container.init(__webpack_share_scopes__.default);
const factory = await container.get(extension); // extension = "./extension"
const instance = factory(); // sync — instance.default is the plugin or array of plugins
```

So `remoteEntry.js` must:

1. Register `window._JUPYTERLAB[<name>]` = `{ init, get }`.
2. `init(scope)` is async; it receives the host's webpack shared scope. Save it for later.
3. `get(moduleName)` is async; it returns a **synchronous** factory function. The factory returns `{ __esModule: true, default: <plugin or [plugins]> }`.

### Skeleton (hand-written, no build)

```js
(function () {
  const NAME = 'my-extension';
  let sharedScope = null;

  async function consumeShared(pkg) {
    const versions = sharedScope && sharedScope[pkg];
    if (!versions) throw new Error('shared module not in scope: ' + pkg);
    // Takes the first version. To get the highest, compare the keys as semver.
    const factory = await versions[Object.keys(versions)[0]].get();
    return factory();
  }

  const moduleMap = {
    './extension': async function () {
      // Load every host package you need, here.
      const apputils = await consumeShared('@jupyterlab/apputils');
      const { showDialog, Dialog, ToolbarButton } = apputils;

      const plugin = {
        id: 'my-extension:plugin',
        description: '...',
        autoStart: true,
        activate: function (app) {
          // your code
        }
      };
      return { __esModule: true, default: plugin };
    }
  };

  const container = {
    init: async function (scope) {
      sharedScope = scope;
    },
    get: async function (moduleName) {
      const loader = moduleMap[moduleName];
      if (!loader) throw new Error('unknown module: ' + moduleName);
      const exports = await loader();
      return function factory() {
        return exports;
      };
    }
  };

  const root = typeof window !== 'undefined' ? window : self;
  root._JUPYTERLAB = root._JUPYTERLAB || {};
  root._JUPYTERLAB[NAME] = container;
})();
```

### Shared scope: what is available

JupyterLab shares every package in `jupyterlab/staging/package.json`'s `resolutions` block. In practice: everything in `@jupyterlab/*` and `@lumino/*` is consumable from your container.

To enumerate on a given install:

```bash
node -e "const r=require('<venv>/lib/python<X>/site-packages/jupyterlab/staging/package.json').resolutions; \
  console.log(Object.keys(r).filter(k=>k.startsWith('@jupyterlab/')||k.startsWith('@lumino/')).sort().join('\n'))"
```

If you need an npm package JupyterLab does _not_ ship (e.g. `lodash`, `d3`), you cannot consume it from the shared scope — you must bundle it. At that point, drop the hand-written approach and use `jupyter-builder build` (see "Three build approaches" below).

## The plugin object

```js
{
  id: 'my-extension:plugin',  // required, conventionally '<pkg>:<name>'
  description: '...',         // optional, shown in Settings → Settings Editor → Plugin Manager
  autoStart: true,            // start without explicit activation
  requires: [Token1, ...],    // hard deps — passed in order to activate
  optional: [Token2, ...],    // optional deps — null if not present
  provides: ITokenIExpose,    // optional, what this plugin contributes
  activate: (app, dep1, dep2) => {
    // do stuff. Return value satisfies `provides`.
  }
}
```

The module's `default` can be a single plugin or an array — JupyterLab handles both.

`app` is a `JupyterFrontEnd`. The most-used handles:

- `app.commands` — register / execute commands (`CommandRegistry`).
- `app.shell` — add widgets to areas (`'top' | 'left' | 'right' | 'bottom' | 'main' | 'down' | 'header' | 'menu'`).
- `app.docRegistry` — register widget extensions, file types, document factories.
- `app.serviceManager` — kernels, sessions, settings, etc.
- `app.restored` — Promise that resolves when the layout is ready.

## Common patterns

Put each `await consumeShared(...)` line of a pattern below the comment `Load every host package you need, here.` of the skeleton. In `activate`, which is not async, `await` is a `SyntaxError`.

### Notebook toolbar button — preferred (no token needed)

```js
activate: app => {
  app.docRegistry.addWidgetExtension('Notebook', {
    createNew(panel /* NotebookPanel */) {
      const button = new ToolbarButton({
        label: 'X',
        tooltip: '…',
        onClick: () => {
          /* … */
        }
      });
      panel.toolbar.insertItem(10, 'myButton', button);
      return button; // IDisposable — called when the notebook closes
    }
  });
};
```

### Notebook toolbar button — via tracker (when you need to react to other widget state)

`requires: [INotebookTracker]` from `@jupyterlab/notebook`:

```js
activate: (app, tracker) => {
  const add = panel => {
    /* same as createNew body */
  };
  tracker.widgetAdded.connect((_, panel) => add(panel));
  tracker.forEach(add);
};
```

Prefer `addWidgetExtension` when you just want a button per notebook — no extra dependency.

### Command + palette + keybinding

`requires: [ICommandPalette]` from `@jupyterlab/apputils`:

```js
activate: (app, palette) => {
  const id = 'my-extension:do-thing';
  app.commands.addCommand(id, {
    label: 'Do thing',
    execute: () => {
      /* … */
    }
  });
  palette.addItem({ command: id, category: 'My category' });
  app.commands.addKeyBinding({
    command: id,
    keys: ['Alt Shift X'],
    selector: 'body'
  });
};
```

### Menu entry

`requires: [IMainMenu]` from `@jupyterlab/mainmenu`:

```js
activate: (app, mainMenu) => {
  mainMenu.fileMenu.addItem({
    type: 'command',
    command: 'my-extension:do-thing'
  });
};
```

### Status-bar item

`requires: [IStatusBar]` from `@jupyterlab/statusbar`. Note the status bar plugin may be disabled; use `optional: [IStatusBar]` if you want to degrade gracefully.

```js
const { Widget } = await consumeShared('@lumino/widgets');
const widget = new Widget();
widget.addClass('jp-StatusBar-TextItem');
widget.node.textContent = 'hi';
statusBar?.registerStatusItem('my-extension:item', {
  item: widget,
  align: 'right'
});
```

### Sidebar panel

```js
const { Widget } = await consumeShared('@lumino/widgets');
const { extensionIcon } = await consumeShared('@jupyterlab/ui-components');
const w = new Widget();
w.id = 'my-extension-sidebar';
w.title.icon = extensionIcon; // or another `*Icon` export; not `label`: xtralab cuts it
w.title.caption = 'My Panel';
app.shell.add(w, 'left'); // or 'right'
```

For a React panel, consume `ReactWidget` from `@jupyterlab/ui-components` and `react`, and pass an element, not a function: `ReactWidget.create(React.createElement(MyPanel))`.

### Launcher item

`optional: [ILauncher]` from `@jupyterlab/launcher`. Do not use `requires`: xtralab has its own launcher and provides no `ILauncher`, so a plugin that requires it does not start there. Add the command to the palette, too.

```js
launcher?.add({
  command: 'my-extension:do-thing',
  category: 'Other',
  rank: 1
});
```

### File type / handler

```js
app.docRegistry.addFileType({
  name: 'my-type',
  displayName: 'My File',
  extensions: ['.myx'],
  mimeTypes: ['application/x-my'],
  contentType: 'file'
});
```

Pair with `app.docRegistry.addWidgetFactory(...)` to open it in a custom widget.

### Mime renderer (custom output for a MIME type)

Set `jupyterlab._build.mimeExtension` to `"./mimeExtension"` and export from that module:

```js
const mimeRenderer = {
  id: 'my-extension:mime',
  rendererFactory: {
    safe: true,
    mimeTypes: ['application/x-my'],
    createRenderer: options => new MyRenderer(options)
  },
  rank: 0,
  dataType: 'string'
};
```

## Three build approaches

| Approach                                      | When                                                                               | Cost                                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Hand-written, no build**                    | Plugin only consumes `@jupyterlab/*` / `@lumino/*`; small JS; no TypeScript needed | Zero — write JS, drop into `labextensions/`, reload the page                                          |
| **`jupyter-builder build` from a source dir** | Want TypeScript, modest external deps, still ad-hoc (no pip package)               | Need a source dir with `package.json` declaring `@jupyter/builder` as devDep; one-time `jlpm install` |
| **Full pip-packaged extension**               | Distributing to others, want `pip install` to wire everything                      | Copier template (command below), TS + Python wrapper                                                  |

**Default to (1).** Drop to (2) only when TS or a non-JupyterLab npm dep is genuinely needed. Reserve (3) for shippable extensions.

For (2), write the plugin in `src/index.ts` as the default export. The source dir also needs these three files.

`package.json`, with an `outputDir` that is relative to the source dir (an absolute path does not work):

```json
{
  "name": "my-extension",
  "version": "0.1.0",
  "main": "lib/index.js",
  "types": "lib/index.d.ts",
  "scripts": {
    "build": "tsc && jupyter-builder build ."
  },
  "dependencies": { "@jupyterlab/application": "^4.0.0" },
  "devDependencies": {
    "@jupyter/builder": "^1.0.0",
    "typescript": "~5.0.0"
  },
  "jupyterlab": {
    "extension": true,
    "outputDir": "../.venv/share/jupyter/labextensions/my-extension"
  }
}
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2018",
    "module": "esnext",
    "moduleResolution": "node",
    "rootDir": "src",
    "outDir": "lib",
    "declaration": true,
    "strict": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

`.yarnrc.yml`, because the builder needs a `node_modules` dir:

```yaml
nodeLinker: node-modules
```

Then `jlpm install && jlpm build`, with the env active, writes the federation bundle directly into the install path; reload the page to load it. If a parent dir has a `package.json`, first make an empty `yarn.lock` in the source dir. JupyterLab 4.5 and earlier have no `jupyter-builder` command: use `jupyter labextension build .` and `"@jupyterlab/builder": "^4.0.0"` there.

For (3), install `copier` and `jinja2-time` with `pip`, then:

```bash
copier copy --trust --defaults -d author_name=<name> -d labextension_name=my-ext -d repository=<url> \
  https://github.com/jupyterlab/extension-template my-ext
```

At a terminal, leave out `--defaults` and the `-d` options to answer the questions of the template.

## Verify

```bash
jupyter labextension list
# expect: <name> vX.Y.Z enabled OK (...)
```

If listed but does nothing:

- Open browser DevTools → Console. Look for `Failed to create module: package: <name>; module: ./extension` (an error in your `get()`) or `Plugin '<id>' failed to activate` (an error in `activate`, or no provider for a token in `requires`).
- Confirm `window._JUPYTERLAB['<name>']` exists and has `init` + `get`.
- Visit `http://<host>:<port>/lab/extensions/<name>/remoteEntry.js` to confirm the file is served.
- Check `Settings → Settings Editor → Plugin Manager` — the extension's plugins show up by ID.

If listed but **disabled**: run `jupyter labextension enable <name>` (with `--level=user` if the `disabledExtensions` entry is in the user-config dir) and reload the page. The Plugin Manager disables by plugin ID: the list then shows `enabled`, with the ID under `Disabled extensions`, and only `enable <plugin-id>` works.

## Gotchas

- **The server looks for extensions at each page load.** A new extension dir, a changed `package.json` and an edit of the JS need only a browser reload, no Lab restart. Only a move to another data dir needs a restart: the server keeps the old path of the JS file (404).
- **Keep a hand-written JS file out of `static/`.** At startup, the server marks each `static/` dir as `immutable`, and the browser then keeps its files for one year: after an edit, only a hard reload (`Ctrl+Shift+R`) gets the new code. The build approaches are safe, because each build gives the files new names.
- **`window._JUPYTERLAB[name]` key must match `package.json:name` exactly.** Scoped packages (`@you/foo`) keep the slash in the key.
- **The factory returned by `get()` must be sync.** Resolve all shared modules _before_ returning it. With an async factory, JupyterLab does not know the package of the plugin, and an error in the factory does not show as `Failed to create module`.
- **Don't `import` anything in `remoteEntry.js`.** It is loaded as a plain `<script>` tag, not as an ES module. Use globals or consume from `sharedScope`.
- **CSS:** the easiest hack for ad-hoc extensions is to inject a `<style>` element from `activate`. For a "real" entry, set `jupyterlab._build.style` to a module name and serve CSS through it (the build approach handles this for you).
- **Tokens must come from the host.** Importing `INotebookTracker` from a bundled copy of `@jupyterlab/notebook` gives you a _different_ token object than the host's — `requires: [INotebookTracker]` then fails to match. Always consume the token from the shared scope, never bundle the package.
- **Two extensions cannot share `_JUPYTERLAB[name]`.** The name in `package.json` must be unique per install.
- **`jupyter-builder develop . --overwrite`** (the standard dev workflow for built extensions) symlinks _into_ `share/jupyter/labextensions/`. It does not apply to hand-written ad-hoc extensions — just create the directory directly.

## Upstream documentation

- Extension developer overview: https://jupyterlab.readthedocs.io/en/latest/extension/extension_dev.html
- Federated extension internals (the contract this reference codifies): https://jupyterlab.readthedocs.io/en/latest/extension/extension_dev.html#prebuilt-extensions
- Plugin / tokens: https://jupyterlab.readthedocs.io/en/latest/extension/extension_points.html
- The copier template for full-build extensions: https://github.com/jupyterlab/extension-template
- Module federation (webpack docs the contract follows): https://webpack.js.org/concepts/module-federation/
