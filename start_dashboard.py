import functools
import http.server
import os
import socketserver
import sys
import threading
import webbrowser

# Serve the dashboard's own folder, wherever the script is launched from.
ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", 8000))
# Loopback only: the served folder includes .git and other local files.
HOST = os.environ.get("HOST", "127.0.0.1")
OPEN_BROWSER = "--no-browser" not in sys.argv

Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
socketserver.TCPServer.allow_reuse_address = True

for port in range(PORT, PORT + 50):
    try:
        httpd = socketserver.TCPServer((HOST, port), Handler)
    except OSError:
        continue  # port busy — try the next one
    break
else:
    sys.exit(f"No free port between {PORT} and {PORT + 49}.")

with httpd:
    url = f"http://{HOST}:{port}/index.html"
    print(f"Local server started successfully at {url}")
    if OPEN_BROWSER:
        # Open the browser once the server is accepting requests.
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
