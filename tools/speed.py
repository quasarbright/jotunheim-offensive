#!/usr/bin/env python3
"""Serves several copies of the game for tools/speed.html and prints what it measured.
python3 tools/speed.py before=/path now=/path [--moments cut-run:0.5,multikill:1] [--rounds 15] [--size 1440x810] [--port 8140]
A copy can carry switches: 'plain=/path?wood=old&lake=old'. off=shadows leaves out drawing the shadow picture, off=glow the glow.
Each time is the 25th, 50th and 75th percentile of milliseconds a frame."""
import argparse, http.server, json, os, sys
a = argparse.ArgumentParser(); a.add_argument('copies', nargs='+'); a.add_argument('--moments', default='cut-run:0.5,cut-run:2.6,multikill:1'); a.add_argument('--fly', default='', help='scenes to really play, with seconds: cut-run:5'); a.add_argument('--rounds', type=int, default=15); a.add_argument('--size', default='1440x810'); a.add_argument('--port', type=int, default=8140)
o = a.parse_args(); pairs = [c.split('=', 1) for c in o.copies]; roots = {k: v.split('?')[0] for k, v in pairs}
pairs_ = lambda t: [[m.split(':')[0], float(m.split(':')[1])] for m in t.split(',') if m]
plan = {'fly': pairs_(o.fly), 'copies': list(roots), 'asks': [v.partition('?')[2] for _, v in pairs], 'moments': pairs_(o.moments), 'rounds': o.rounds, 'size': [int(n) for n in o.size.split('x')]}
class Serve(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        first, _, rest = path.split('?')[0].lstrip('/').partition('/')
        if first not in roots: return os.path.join(os.path.dirname(os.path.abspath(__file__)), 'speed.html')
        return os.path.join(roots[first], os.path.normpath('/' + rest).lstrip('/'))
    def do_GET(self):
        if self.path == '/plan.json': b = json.dumps(plan).encode(); self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
        else: super().do_GET()
    def do_POST(self):
        r = json.loads(self.rfile.read(int(self.headers['Content-Length']))); self.send_response(200); self.end_headers()
        print(r['card'], r['dots'], 'screen dots per dot', r['dpr'])
        for l in r['lines']: print(l['scene'], l['t'], json.dumps(l['ms']))
        sys.stdout.flush(); os._exit(0)
    def log_message(self, *_): pass
print(f'http://localhost:{o.port}/', flush=True); http.server.ThreadingHTTPServer(('127.0.0.1', o.port), Serve).serve_forever()
