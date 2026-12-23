# jupyterlab-code-walkthrough

JupyterLab commands for guided code walkthroughs.

The commands highlight lines in an editor, and show Markdown, images and other
rich output, or the steps of a walkthrough, in a sidebar panel.
A coding agent runs them through the MCP tools of
[`jupyterlab-commands-toolkit`](https://github.com/jupyter-ai-contrib/jupyterlab-commands-toolkit).

```bash
pip install jupyterlab-code-walkthrough "jupyterlab-commands-toolkit[mcp]"
jupyter lab
```

| Command                                        | Action                                |
| ---------------------------------------------- | ------------------------------------- |
| `jupyterlab-code-walkthrough:add-step`         | Adds a step to the walkthrough panel  |
| `jupyterlab-code-walkthrough:show-output`      | Shows rich output in a sidebar panel  |
| `jupyterlab-code-walkthrough:highlight-lines`  | Highlights a range of lines in a file |
| `jupyterlab-code-walkthrough:clear-highlights` | Removes the highlights                |

[xtralab](https://github.com/jtpio/xtralab) installs this extension together
with the other ones. See the
[documentation](https://jtpio.github.io/xtralab/agents/skills/) for more.
