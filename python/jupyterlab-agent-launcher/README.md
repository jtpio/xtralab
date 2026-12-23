# jupyterlab-agent-launcher

A JupyterLab launcher that starts coding agents and shows the changed files.

It replaces the default launcher. Type a prompt, then select one of the agents
on your machine: the agent starts in a new terminal with the prompt. The
launcher also opens terminals, notebooks and consoles. It does not show the
cards that other extensions add to the default launcher.

```bash
pip install jupyterlab-agent-launcher
jupyter lab
```

For the **Changes** list, which opens the diff of each changed file, also
install
[`jupyterlab-rich-git-diff`](https://jtpio.github.io/xtralab/features/git-diffs/).

[xtralab](https://github.com/jtpio/xtralab) installs this extension together
with the other ones. See the
[documentation](https://jtpio.github.io/xtralab/features/launcher/) for more.
