from ml.rerank import get_ranker

ranker = get_ranker()
query = "Redis session caching decision"

text_recent = "TEST_decay_recent. We decided to use Redis for session caching to reduce DB load."
text_old = "TEST_decay_old. We decided to use Redis for session caching to reduce DB load."

res = ranker.rerank(query, [
    {"id": 1, "content": text_recent},
    {"id": 2, "content": text_old}
])

print("Cross-Encoder Scores:")
for r in res:
    print(r["content"], "->", r["cross_score"])
