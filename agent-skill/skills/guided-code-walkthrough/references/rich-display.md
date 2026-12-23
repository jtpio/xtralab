# Rich display: charts, diagrams, tables, explainers

The same rich content described here renders in two places, with no notebook
file and no kernel: as a **step's `body`/`media` in the Walkthrough panel**
(`jupyterlab-code-walkthrough:add-step`, the recommended home during a tour) or
as a **standalone panel** with `jupyterlab-code-walkthrough:show-output`. Both
use the same renderers JupyterLab uses for cell output. This page covers what
renders and how to author it; the MIME types below apply to a walkthrough step's
`media` too.

## `jupyterlab-code-walkthrough:show-output`

```jsonc
execute_command("jupyterlab-code-walkthrough:show-output", {
  "mimeType": "application/vnd.vegalite.v5+json",
  "data": { /* a Vega-Lite spec object */ },
  "label": "Plugin count",
  "id": "chart"   // optional; calls sharing an id reuse one panel
})
```

Arguments (also discoverable via `list_all_commands(query="jupyterlab-code-walkthrough:show-output")`):

- **`mimeType`** (required): what kind of content `data` is.
- **`data`** (required): the content. A string for text and image types (base64
  for `image/png`); an object for JSON types such as a Vega-Lite spec.
- `label`: the panel's tab title (default `"Output"`).
- `id`: a panel identifier. Repeated `jupyterlab-code-walkthrough:show-output`
  calls with the same `id` refresh that one panel in place instead of opening
  new tabs (default `"default"`). Use distinct ids to show several panels at
  once.
- `area`: `"right"` (default) docks it in the side area, so the editor keeps
  full width and never splits. Pass `"main"` (with `mode`: `split-right`,
  `split-bottom`, `tab-after`, ...) only to split the document area instead.

It returns a short confirmation string, or an error if the MIME type has no
renderer. A walkthrough step returns success also when its `media` type has no
renderer: the step then shows no visual.

## What renders

These were verified rendering through `jupyterlab-code-walkthrough:show-output`
in a stock xtralab frontend, with no kernel:

| `mimeType`                         | `data`                | Use it for                                                                                                                                                                                                        |
| ---------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text/markdown`                    | Markdown string       | Explainers. Renders headings, code, lists, math, and **Mermaid** diagrams from a ` ```mermaid ` fenced block.                                                                                                     |
| `application/vnd.vegalite.v5+json` | Vega-Lite spec object | Charts (bars, lines, scatter, ...) with an export menu. The best chart option: you emit a JSON spec, no library needed. For tooltips, set `"mark": { "type": "bar", "tooltip": true }`.                           |
| `text/html`                        | HTML string           | Arbitrary formatted content and simple tables. Scripts in the HTML **run in the JupyterLab page**, also from raw HTML in Markdown, so show only HTML that you wrote, never HTML copied from a file or a web page. |
| `image/svg+xml`                    | SVG string            | Vector diagrams you draw or generate.                                                                                                                                                                             |
| `image/png`                        | base64 PNG string     | A raster image you already have.                                                                                                                                                                                  |

For a chart, prefer **Vega-Lite**: you write the spec as JSON, and it needs
nothing installed in any kernel. For a flow/structure diagram, prefer **Mermaid
inside a `text/markdown` payload**. For prose with emphasis and code, use
`text/markdown`.

Examples: [an explainer with a diagram](recipes.md#4-an-explainer-panel-beside-the-code)
and [a chart](recipes.md#5-a-chart-beside-the-code).

## When you actually need a kernel

`jupyterlab-code-walkthrough:show-output` covers showing content you can
generate as text or a spec. If the content has to be **computed by running
code** (analyzing a real dataframe, producing a matplotlib figure from live
data), that needs a kernel, and the path is to author a notebook and run it:

1. Write a small `.ipynb` to the **Jupyter server's root directory** (paths are
   resolved relative to the server root, not your shell's cwd).
2. Open it with a kernel preference so no dialog blocks the bridge:
   `docmanager:open` `{ "path": "tour.ipynb", "kernelPreference": { "name": "python3", "autoStartDefault": true, "shouldStart": true }, "options": { "mode": "split-right" } }`.
   With `shouldStart` + `autoStartDefault` the kernel starts with no dialog. The
   command returns before the notebook is loaded, so wait two seconds before the
   next step: too early, `notebook:run-all-cells` runs no cell, or only the first
   ones, and still returns `success: true`.
3. `execute_command("notebook:run-all-cells")`.

Caveats that make this the fallback, not the default:

- The **shipped xtralab kernel is minimal** (only `ipykernel` and
  `matplotlib_inline`); matplotlib, pandas, numpy, and altair are **not**
  guaranteed to be installed. A chart attempt can fail with
  `ModuleNotFoundError`. Probe with a `try`/`except` import first. When
  the user agrees, install what you need, together with `ipykernel`, in the
  `.venv` of the root folder of the server, for example with
  `uv pip install --python .venv ipykernel matplotlib` (after `uv venv`, if
  there is no `.venv`). Then run the code in a new notebook: its `python3`
  kernel runs there. A notebook that already had a kernel keeps the old one,
  also after you open it again or restart the kernel.
- matplotlib renders as a static `image/png`, and bokeh renders after
  `output_notebook()`. **plotly renders nothing** when only the `.venv` has it:
  install `nbformat` too, and set `plotly.io.renderers.default = "notebook"`
  before `fig.show()`.
- It leaves a notebook file on disk; delete it afterward with
  `docmanager:delete-file` `{ path }`, unless the user wants to keep it. The
  command also closes the tab and stops the kernel. If you delete only the file,
  the open tab can save it again.

Because of all this, reach for `jupyterlab-code-walkthrough:show-output` first.
Drop to a notebook only when you must run code to get the result.
