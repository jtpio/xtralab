# jupyterlab-file-tree-browser

A file tree for JupyterLab.

The tree is a tab of the left sidebar. It shows the project with file type
icons, a filter, the Git status of the files, and the file operations of the
default file browser. The default file browser stays in the sidebar.

```bash
pip install jupyterlab-file-tree-browser
jupyter lab
```

The Git status needs
[`jupyterlab-git`](https://github.com/jupyterlab/jupyterlab-git). To also open
the diff of a file from the tree, install
[`jupyterlab-rich-git-diff`](https://jtpio.github.io/xtralab/features/git-diffs/),
which installs `jupyterlab-git`.

[xtralab](https://github.com/jtpio/xtralab) installs this extension together
with the other ones. See the
[documentation](https://jtpio.github.io/xtralab/features/file-browser/) for more.
