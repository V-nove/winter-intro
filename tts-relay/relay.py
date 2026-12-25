#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Tiny local bridge: lets the static site ask the local Breeze-TTS-2 model for a voice clip.
Breeze listens on 127.0.0.1:3900 and is not exposed directly. This relay only allows fixed voice,
short text and our site origins, and returns WAV bytes with CORS headers.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError
import json, time, threading, re

BREEZE = 'http://127.0.0.1:3900/v1/audio/speech'
HOST, PORT = '127.0.0.1', 3910
ALLOWED_ORIGINS = {
    'https://mid-monkey-d0ghm6an98f9767bf-1564774246.tcloudbaseapp.com',
    'https://v-nove.github.io',
    'http://127.0.0.1:18818',
    'http://localhost:18818',
}
MAX_TEXT = 600
buckets = {}
lock = threading.Lock()

def allow(ip):
    now = time.time()
    with lock:
        hits = [t for t in buckets.get(ip, []) if now - t < 60]
        if len(hits) >= 12:
            buckets[ip] = hits
            return False
        hits.append(now); buckets[ip] = hits
        return True

class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass
    def cors(self):
        origin = self.headers.get('Origin')
        if origin in ALLOWED_ORIGINS:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        self.send_header('Access-Control-Allow-Methods', 'POST, GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()
    def do_GET(self):
        if self.path == '/health':
            body = json.dumps({'ok': True, 'model': 'w_r5', 'upstream': 'breeze-tts-2'}).encode('utf-8')
            self.send_response(200); self.cors(); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
        else:
            self.send_response(404); self.cors(); self.end_headers()
    def do_POST(self):
        if self.path != '/tts':
            self.send_response(404); self.cors(); self.end_headers(); return
        ip = self.headers.get('X-Forwarded-For', self.client_address[0]).split(',')[0].strip()
        if not allow(ip):
            self.reply_json(429, {'error': 'too many voices, wait a minute'}); return
        try:
            n = int(self.headers.get('Content-Length', '0'))
            if n <= 0 or n > 20000: raise ValueError('bad size')
            data = json.loads(self.rfile.read(n).decode('utf-8'))
            text = re.sub(r'[\u0000-\u0008\u000b\u000c\u000e-\u001f]', '', str(data.get('text', ''))).strip()
            if not text or len(text) > MAX_TEXT: raise ValueError('text must be 1..%d characters' % MAX_TEXT)
        except Exception as e:
            self.reply_json(400, {'error': str(e)}); return
        body = json.dumps({
            'model': 'audiocpp', 'input': text, 'voice': 'w_r5',
            'response_format': 'wav', 'speed': 0.92, 'seed': 2024, 'cfg_scale': 1.45,
        }, ensure_ascii=False).encode('utf-8')
        req = Request(BREEZE, data=body, method='POST', headers={'Content-Type': 'application/json'})
        try:
            with urlopen(req, timeout=100) as r:
                audio = r.read()
                if not audio or len(audio) < 1000:
                    raise RuntimeError('empty audio')
        except (HTTPError, URLError, TimeoutError, RuntimeError) as e:
            self.reply_json(502, {'error': 'voice model unavailable: ' + str(e)}); return
        self.send_response(200); self.cors()
        self.send_header('Content-Type', 'audio/wav'); self.send_header('Content-Length', str(len(audio)))
        self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(audio)
    def reply_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code); self.cors(); self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)

if __name__ == '__main__':
    print('tts relay on http://%s:%d -> %s' % (HOST, PORT, BREEZE), flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
