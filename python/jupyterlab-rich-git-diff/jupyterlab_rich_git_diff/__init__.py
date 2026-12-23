"""
Text, notebook and image diffs for jupyterlab-git.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'jupyterlab_rich_git_diff' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "jupyterlab-rich-git-diff"}]
