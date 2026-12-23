"""
A compact JupyterLab layout: a menu button, sidebar buttons and quieter styles.
"""

try:
    from ._version import __version__
except ImportError:
    import warnings

    warnings.warn("Importing 'xtralab_layout' outside a proper installation.")
    __version__ = "dev"


def _jupyter_labextension_paths():
    return [{"src": "labextension", "dest": "xtralab-layout"}]
