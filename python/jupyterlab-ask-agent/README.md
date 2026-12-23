# jupyterlab-ask-agent

Send selected code with an instruction to a coding agent from JupyterLab.

Select code in a text editor or in a notebook cell, select **Ask agent** and
type an instruction. The agent starts in a new terminal with a prompt that has
the instruction, the file path, the line range and the selected code. Prompts
can also go to a queue and be sent together.

```bash
pip install jupyterlab-ask-agent
jupyter lab
```

To send a prompt to an agent that already runs in a terminal, also install
[`jupyterlab-agent-terminals`](https://jtpio.github.io/xtralab/features/terminals/).
To ask about the lines of a diff, also install
[`jupyterlab-rich-git-diff`](https://jtpio.github.io/xtralab/features/git-diffs/).

[xtralab](https://github.com/jtpio/xtralab) installs this extension together
with the other ones. See the
[documentation](https://jtpio.github.io/xtralab/features/ask-agent/) for more.
