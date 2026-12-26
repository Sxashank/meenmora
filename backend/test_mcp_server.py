"""Runs the MCP server as a real process against a small stand-in for the backend."""
import json
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mcp_server.py")
SEEN = []


class Fake(BaseHTTPRequestHandler):
    def reply(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n)) if n else None
        SEEN.append((self.command, self.path, body))
        out = {"status": "updated"}
        if self.path == "/search":
            out = {"answer": "The wifi password is hunter2", "results": [{"title": "Launch", "content": "Planned for April ☕", "created_at": "2026-12-01T00:00"}, {"title": "Wifi", "content": "The wifi password is hunter2"}]}
        elif self.path == "/capture":
            out = {"status": "conflict", "draft_id": "d1", "conflict": {"existing_id": "m1", "existing_title": "Launch", "existing_content": "Planned for March", "existing_date": "2026-11-01T00:00"}} if "Launch" in body["title"] else {"status": "success"}
        data = json.dumps(out).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = do_DELETE = reply

    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def url():
    s = HTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{s.server_port}"
    s.shutdown()


def talk(url, *messages):
    p = subprocess.run([sys.executable, SCRIPT], input="\n".join(json.dumps(m) for m in messages) + "\n", capture_output=True, text=True, encoding="utf-8", timeout=30, env={**os.environ, "MEENMORA_URL": url})
    return [json.loads(x) for x in p.stdout.splitlines()]


def use(name, **args):
    return {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": args}}


def text(r):
    return r["result"]["content"][0]["text"]


def test_handshake_and_tools(url):
    r = talk(url, {"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}}, {"jsonrpc": "2.0", "method": "notifications/initialized"}, {"jsonrpc": "2.0", "id": 2, "method": "tools/list"})
    assert len(r) == 2 and r[0]["result"]["serverInfo"]["name"] == "meenmora"
    assert [t["name"] for t in r[1]["result"]["tools"]] == ["search_memory", "recent_memories", "save_memory", "settle_conflict"]


def test_private_notes_never_leave(url):
    t = text(talk(url, use("search_memory", question="launch"))[0])
    assert "April ☕" in t and "hunter2" not in t and "held back" in t


def test_conflict_is_asked_then_settled(url):
    t = text(talk(url, use("save_memory", title="Launch", content="Planned for June"))[0])
    assert "Not saved yet" in t and "March" in t and "d1" in t
    talk(url, use("settle_conflict", draft_id="d1", existing_id="m1", keep="new"))
    assert SEEN[-1] == ("POST", "/capture/confirm-update", {"draft_id": "d1", "existing_id": "m1"})


def test_problems_are_explained(url):
    r = talk("http://127.0.0.1:9", use("recent_memories"))[0]
    assert r["result"]["isError"] and "isn't running" in text(r)
    assert talk(url, use("settle_conflict", draft_id="../x", keep="old"))[0]["result"]["isError"]
