"""
Launcher for SocialSatisficing2023 Interactive Web GUI.
Usage:
    python run_gui.py
    python run_gui.py --port 8765 --no-browser
"""

import argparse
import os
import sys

GUI_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gui")
if GUI_DIR not in sys.path:
    sys.path.insert(0, GUI_DIR)

from server import run_server


def main():
    parser = argparse.ArgumentParser(description="SocialSatisficing2023 Interactive Web GUI")
    parser.add_argument("--host", default="127.0.0.1", help="Host address (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="Port number (default: 8765)")
    parser.add_argument("--no-browser", action="store_true", help="Do not open browser automatically")
    args = parser.parse_args()

    run_server(host=args.host, port=args.port, open_browser=not args.no_browser)


if __name__ == "__main__":
    main()
