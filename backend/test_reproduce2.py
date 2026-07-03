import sqlite3

conn = sqlite3.connect("mnemora.db")
c = conn.cursor()
c.execute("SELECT id, title, created_at FROM memories WHERE title LIKE 'TEST_decay_%'")
rows = c.fetchall()
print(rows)

import datetime
from ml.importance import calculate_single_score
now = datetime.datetime.now(datetime.timezone.utc)

for r in rows:
    print(r[1], calculate_single_score(r[2], 0, 0, "Note", now))
