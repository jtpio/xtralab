# xtralab

An opinionated JupyterLab meta-package for coding agents.

xtralab installs JupyterLab with a set of extensions and defaults for work
with terminal coding agents: an agent launcher, side-by-side git diffs for
text files and notebooks, prompts about selected code, and a Model Context
Protocol server that lets agents drive the app.

```bash
pip install xtralab
xtralab
```

Each extension is also a separate package, for example
`jupyterlab-file-tree-browser`. See the
[list of extensions](https://jtpio.github.io/xtralab/customize/extensions/).

For JupyterLite, in the browser and without a server, see
[`xtralite`](https://pypi.org/project/xtralite/).

See the [documentation](https://jtpio.github.io/xtralab/) and the
[repository](https://github.com/jtpio/xtralab).
