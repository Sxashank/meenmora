"""Lets Claude, or any app that speaks MCP, use Meenmora as its memory.

Start the backend first (uvicorn main:app --port 8000), then add this to the app's MCP settings:
  {"mcpServers": {"meenmora": {"command": "python", "args": ["C:/path/to/backend/mcp_server.py"]}}}

Uses only the standard library. Notes that look private (passwords, codes, card numbers) are never handed over.
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

BASE = os.environ.get("MEENMORA_URL", "http://127.0.0.1:8000").rstrip("/")
PRIVATE = re.compile(r"\b(pass(?:word|code|port)|pin|otp|cvv|card number|account number|aadhaar|pan card|locker|secret|salary|diagnos\w+|medicine)\b", re.I)


def tool(name, description, required, **props):
    return {"name": name, "description": description, "inputSchema": {"type": "object", "properties": {k: {"type": "string", **v} for k, v in props.items()}, "required": required}}


TOOLS = [
    tool("search_memory", "Find what the user has written down about something. Quote the notes and do not add to them.", ["question"], question={"description": "What to look for, in plain words"}),
    tool("recent_memories", "The user's newest notes.", []),
    tool("save_memory", "Save one fact, promise or event the user asked you to remember. If it disagrees with an older note, the result says so: ask the user which is right, then call settle_conflict.", ["title", "content"], title={}, content={"description": "The note, in the user's own words"}),
    tool("settle_conflict", "Finish a save that disagreed with an older note, using the user's answer.", ["draft_id", "keep"], draft_id={}, existing_id={"description": "Needed when keep is new"}, keep={"enum": ["old", "new", "both"]}),
]


def call(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as res:
        return json.loads(res.read() or b"{}")


def listing(notes):
    notes = [n for n in notes if n]
    shown = [n for n in notes if not PRIVATE.search(f"{n.get('title', '')} {n.get('content', '')}")]
    lines = [f"- {(n.get('created_at') or '')[:10]} {n.get('title', '')}: {n.get('content', '')}".replace("- :", "-") for n in shown]
    if len(shown) < len(notes):
        lines.append(f"({len(notes) - len(shown)} private-looking notes were held back. The user can open Meenmora to see them.)")
    return "\n".join(lines) or "Nothing saved about that."


def run(name, a):
    if name == "search_memory":
        # Only the notes themselves: a written answer could repeat a private one
        return listing(call("POST", "/search", {"query": a["question"]}).get("results", []))
    if name == "recent_memories":
        return listing(call("GET", "/memories")[:15])
    if name == "save_memory":
        r = call("POST", "/capture", {"title": a["title"], "content": a["content"], "source": "Note"})
        if r.get("status") != "conflict":
            return "Saved."
        c = r["conflict"]
        old = "a private note" if PRIVATE.search(f"{c['existing_title']} {c['existing_content']}") else f"\"{c['existing_content']}\""
        return f"Not saved yet. It disagrees with {old}, saved {str(c['existing_date'])[:10]}. Ask the user which is right, then call settle_conflict with draft_id {r['draft_id']} and existing_id {c['existing_id']}."
    if name == "settle_conflict":
        d = a["draft_id"]
        if not re.fullmatch(r"[\w-]+", d):
            raise ValueError("That draft_id is not valid")
        if a["keep"] == "new":
            call("POST", "/capture/confirm-update", {"draft_id": d, "existing_id": a["existing_id"]})
        elif a["keep"] == "both":
            call("POST", "/capture/confirm-new", {"draft_id": d})
        else:
            call("DELETE", f"/capture/draft/{d}")
        return "Done."
    raise ValueError(f"Unknown tool {name}")


def handle(msg):
    method, params = msg.get("method"), msg.get("params") or {}
    if "id" not in msg:
        return None  # a notification, nothing to answer
    ok = {"jsonrpc": "2.0", "id": msg["id"]}
    if method == "initialize":
        return {**ok, "result": {"protocolVersion": params.get("protocolVersion", "2025-06-18"), "capabilities": {"tools": {}}, "serverInfo": {"name": "meenmora", "version": "1.0.0"}}}
    if method == "ping":
        return {**ok, "result": {}}
    if method == "tools/list":
        return {**ok, "result": {"tools": TOOLS}}
    if method == "tools/call":
        try:
            text, bad = run(params.get("name"), params.get("arguments") or {}), False
        except urllib.error.HTTPError as e:
            text, bad = f"Meenmora refused that ({e.code}).", True
        except (urllib.error.URLError, OSError):
            text, bad = "Meenmora isn't running. Ask the user to start its backend.", True
        except (KeyError, ValueError) as e:
            text, bad = f"Missing or wrong input: {e}", True
        return {**ok, "result": {"content": [{"type": "text", "text": text}], "isError": bad}}
    return {**ok, "error": {"code": -32601, "message": f"Unknown method {method}"}}


def main():
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    for line in sys.stdin:
        if not line.strip():
            continue
        try:
            reply = handle(json.loads(line))
        except json.JSONDecodeError:
            reply = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Not JSON"}}
        if reply:
            print(json.dumps(reply, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
