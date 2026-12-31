"""Starts Taut with the Node.js that comes with this package."""

import os
import subprocess
import sys


def main():
    import nodejs_wheel

    base = os.path.dirname(nodejs_wheel.__file__)
    windows = os.name == "nt"
    node = os.path.join(base, "node.exe") if windows else os.path.join(base, "bin", "node")
    args = [node, os.path.join(os.path.dirname(__file__), "app", "server", "cli.js"), *sys.argv[1:]]
    if not windows:
        os.execv(node, args)
    try:
        sys.exit(subprocess.call(args))
    except KeyboardInterrupt:
        sys.exit(0)
