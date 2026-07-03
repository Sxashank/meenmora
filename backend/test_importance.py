import sqlite3
import datetime
from ml.importance import calculate_single_score

now = datetime.datetime.now(datetime.timezone.utc)
recent = calculate_single_score(now.isoformat(), 0, 0, "Note", now)
old_date = (now - datetime.timedelta(days=60)).strftime("%Y-%m-%d %H:%M:%S")
old = calculate_single_score(old_date, 0, 0, "Note", now)

print("Recent:", recent)
print("Old:", old)
