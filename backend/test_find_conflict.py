"""Contradiction check, without the model or a server: the vector search is replaced by a fake."""
import asyncio
import sqlite3
import main


def db(*ids):
    c = sqlite3.connect(":memory:")
    c.row_factory = sqlite3.Row
    c.execute("CREATE TABLE memories (id, title, content, source, url, tags, created_at)")
    for i in ids:
        c.execute("INSERT INTO memories VALUES (?, 'WiFi', 'wifi password is coffee123', 'Note', NULL, '[]', '2026-01-01')", (i,))
    return c


def check(monkeypatch, rows, conn):
    monkeypatch.setattr(main, "search_vector_db", lambda vector, limit=5: rows)
    return asyncio.run(main.find_conflict("wifi passowrd is tea123", [0.0], conn))


def test_same_fact_is_reported(monkeypatch):
    found = check(monkeypatch, [{"id": "a", "text": "wifi password is coffee123", "_distance": 0.12}], db("a"))
    assert found["existing_id"] == "a"
    assert found["vector_sim"] == 0.88
    assert found["new_normalized"] == "wifi password is tea123"


def test_related_but_different_fact_is_saved(monkeypatch):
    assert check(monkeypatch, [{"id": "a", "text": "netflix", "_distance": 0.27}], db("a")) is None


def test_deleted_memory_is_skipped(monkeypatch):
    rows = [{"id": "gone", "text": "x", "_distance": 0.05}, {"id": "a", "text": "y", "_distance": 0.1}]
    assert check(monkeypatch, rows, db("a"))["existing_id"] == "a"


def test_broken_vector_store_does_not_block_saving(monkeypatch):
    def fail(vector, limit=5):
        raise RuntimeError("no table")
    monkeypatch.setattr(main, "search_vector_db", fail)
    assert asyncio.run(main.find_conflict("x", [0.0], db())) is None


def test_only_one_pdf_route():
    assert sum(getattr(r, "path", "") == "/ingest/pdf" for r in main.app.routes) == 1
