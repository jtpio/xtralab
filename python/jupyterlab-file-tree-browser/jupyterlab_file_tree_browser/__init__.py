"""
A path-first file tree for JupyterLab, with Git status, a filter and file type icons.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'jupyterlab_file_tree_browser' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-file-tree-browser"}]
