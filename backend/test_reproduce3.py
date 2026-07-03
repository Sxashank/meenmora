import sqlite3
from ml.importance import get_importance_scores
import sys
import lancedb

db = lancedb.connect("data/lancedb")
tbl = db.open_table("memories")
res = tbl.search("Redis session caching decision").limit(2).to_list()
ids = [r["id"] for r in res]
print("LanceDB IDs:", ids)

scores = get_importance_scores(ids)
print("Importance Scores:", scores)

conn = sqlite3.connect("mnemora.db")
c = conn.cursor()
c.execute("SELECT id, created_at FROM memories WHERE id IN (?, ?)", ids)
print("SQLite rows:", c.fetchall())
