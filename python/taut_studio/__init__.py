"""Starts Taut with the Node.js that comes with this package."""

import os
import sys


def main():
    import nodejs_wheel

    node = os.path.join(os.path.dirname(nodejs_wheel.__file__), "bin", "node")
    os.execv(node, [node, os.path.join(os.path.dirname(__file__), "app", "server", "cli.js"), *sys.argv[1:]])
