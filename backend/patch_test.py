import os

file_path = "test_mnemora.py"
with open(file_path, "r", encoding="utf-8") as f:
    content = f.read()

content = content.replace('"text":', '"content":')
content = content.replace("'text':", "'content':")
content = content.replace("row[\"text\"]", "row[\"content\"]")
content = content.replace("row['text']", "row['content']")
content = content.replace("../backend/memories.db", "mnemora.db")

with open(file_path, "w", encoding="utf-8") as f:
    f.write(content)

print("Patched test_mnemora.py")
