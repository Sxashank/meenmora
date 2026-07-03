import requests
import sqlite3
import time
from datetime import datetime, timedelta

BASE_URL = "http://127.0.0.1:8000"

r1 = requests.post(f"{BASE_URL}/capture", json={
    "title": "TEST_decay_recent",
    "content": "We decided to use Redis for session caching to reduce DB load.",
    "source": "Note"
})
recent_id = r1.json()["id"]

r2 = requests.post(f"{BASE_URL}/capture", json={
    "title": "TEST_decay_old",
    "content": "We decided to use Redis for session caching to reduce DB load.",
    "source": "Note"
})
old_id = r2.json()["id"]

old_date = (datetime.now() - timedelta(days=60)).strftime("%Y-%m-%d %H:%M:%S")
conn = sqlite3.connect("mnemora.db")
conn.execute("UPDATE memories SET created_at=? WHERE id=?", [old_date, old_id])
conn.commit()
time.sleep(0.8)

r = requests.post(f"{BASE_URL}/search", json={
    "query": "Redis session caching decision"
})
import json
print(json.dumps(r.json(), indent=2))
