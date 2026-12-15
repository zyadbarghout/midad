"""Serve the site with correct module types even on Windows."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'reading-room'
SimpleHTTPRequestHandler.extensions_map.update({'.js':'text/javascript','.json':'application/json','.ttf':'font/ttf'})
print('http://127.0.0.1:4319',flush=True)
ThreadingHTTPServer(('127.0.0.1',4319),partial(SimpleHTTPRequestHandler,directory=str(root))).serve_forever()
