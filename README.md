<h1><img src="./packages/xtralab/logo.svg" width="34" align="absmiddle" alt="" /> xtralab</h1>

An opinionated JupyterLab meta-package for coding agents.

xtralab installs JupyterLab with a set of extensions and defaults for work
with terminal coding agents: an agent launcher, side-by-side git diffs for
text files and notebooks, prompts about selected code, and a Model Context
Protocol server that lets agents drive the app. It builds on
[`ajlab`](https://github.com/jtpio/ajlab), the agent-ready JupyterLab base.

![The xtralab workspace: file browser, agent launcher, a side-by-side git diff, and a running Claude Code session](./images/hero.webp)

See the [documentation](https://jtpio.github.io/xtralab/) for the
[installation](https://jtpio.github.io/xtralab/installation/), a
[getting started tutorial](https://jtpio.github.io/xtralab/getting-started/),
the [features](https://jtpio.github.io/xtralab/features/launcher/), and the
[desktop app](https://jtpio.github.io/xtralab/desktop/).

## Install

Install from [PyPI](https://pypi.org/project/xtralab/) with pip:

```bash
pip install xtralab
xtralab
```

Or create an environment with the
[conda-forge package](https://anaconda.org/conda-forge/xtralab):

```bash
conda create -n xtralab -c conda-forge xtralab
conda activate xtralab
xtralab
```

To run xtralab in any folder using a temporary environment, use
[Pixi](https://pixi.sh/):

```bash
pixi exec --channel conda-forge xtralab
```

Or use uv:

```bash
uvx xtralab
```

The [installation docs](https://jtpio.github.io/xtralab/installation/) also
show how to install xtralab as a uv tool, add it to a Pixi or uv project,
and upgrade it.

To add only one feature to JupyterLab, install its extension, for example the
file browser:

```bash
pip install jupyterlab-file-tree-browser
```

See the [list of extensions](https://jtpio.github.io/xtralab/customize/extensions/).

To run xtralab in the browser, with no server, build a
[JupyterLite](https://jupyterlite.readthedocs.io) site with
[`xtralite`](https://pypi.org/project/xtralite/):

```bash
pip install xtralite
jupyter lite build
```

The build needs
[micromamba](https://mamba.readthedocs.io/en/latest/installation/micromamba-installation.html)
and [Node.js](https://nodejs.org). See the
[JupyterLite docs](https://jtpio.github.io/xtralab/jupyterlite/).

The desktop app (DMG on macOS, AppImage on Linux) is on the
[releases page](https://github.com/jtpio/xtralab/releases/latest). It
includes its own Python runtime. See the
[desktop app docs](https://jtpio.github.io/xtralab/desktop/).

## Highlights

### Agent launcher

Start any coding agent installed on your machine, with an optional first
prompt. The **Changes** list opens the diff of each changed file.
[Read more](https://jtpio.github.io/xtralab/features/launcher/).

<img src="./images/launcher.webp" width="720" alt="The launcher: a prompt box, one button per installed agent, the Open section, and the list of changed files" />

### Git diffs

Review changes side by side, for text files and for notebooks, and edit the
working copy in the diff.
[Read more](https://jtpio.github.io/xtralab/features/git-diffs/).

<img src="./images/diff.webp" width="1000" alt="A side-by-side diff of a Python file, with removed lines on the left and added lines on the right" />

### Ask an agent

Select code, type an instruction, and send it to a new or running agent. The
prompt includes the file path, the line range, and the selected code.
[Read more](https://jtpio.github.io/xtralab/features/ask-agent/).

<img src="./images/ask-agent.webp" width="796" alt="The prompt box below a selected function, with an instruction and one button per agent" />

### Omnibox

Search files and commands, or send a prompt to an agent, from one search box
(<kbd>Cmd/Ctrl</kbd>+<kbd>K</kbd>).
[Read more](https://jtpio.github.io/xtralab/features/omnibox/).

<img src="./images/omnibox.webp" width="642" alt="The omnibox with matching commands, a matching file, and one Ask row per agent" />

### Terminals panel

See the agent in each terminal and its latest line of output.
[Read more](https://jtpio.github.io/xtralab/features/terminals/).

<img src="./images/terminals.webp" width="451" alt="The Terminals panel with three agent sessions and their latest output" />

## Connecting agents to JupyterLab (MCP)

xtralab runs a [Model Context Protocol][mcp-spec] server inside JupyterLab,
provided by [`jupyter-server-mcp`][mcp], so an agent can open files, run
cells, and read notebooks. For Claude Code, the xtralab plugin registers the
server and installs the agent skills. It starts the proxy with [uv][uv]:

```bash
claude plugin marketplace add jtpio/xtralab
claude plugin install xtralab@xtralab
```

Without uv, or for another agent, register the bundled proxy from a terminal
inside xtralab:

```bash
claude mcp add jupyter -- jupyter-server-mcp-proxy
```

The launcher shows this command for Claude Code, Codex, and GitHub Copilot. See
the [MCP docs](https://jtpio.github.io/xtralab/agents/mcp/) for the other agents.

[mcp]: https://github.com/jupyter-ai-contrib/jupyter-server-mcp
[uv]: https://docs.astral.sh/uv/
[mcp-spec]: https://modelcontextprotocol.io

## JupyterLite

[`xtralite`](./python/xtralite) brings the xtralab extensions and defaults to
JupyterLite. The launcher, the omnibox, and the ask-agent prompt send a prompt
to [Pi](https://github.com/jupyter-ai-contrib/jupyter-ai-pi-lite) in the
JupyterLite terminal, or to the Pi and Jupyternaut personas of
[Jupyter AI Lite](https://github.com/jupyterlite/ai) in a chat. The ask-agent
prompt can also send to a chat that is open. The features that need a server
(git, language servers, search and replace in files, MCP) are off.
[Try it in your browser](https://jtpio.github.io/xtralab/lite/lab/index.html).

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the development setup, the
layout of the repository, the desktop app architecture, and the documentation
sources in [`docs/`](./docs).

## License

BSD-3-Clause
