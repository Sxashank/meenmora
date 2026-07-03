"""
ML Module 3: Topic Clustering (TF-IDF + K-Means)
==================================================
Every week, Mnemora clusters all your memories into themes.

How it works:
  1. Pull all memory text from SQLite
  2. TF-IDF vectorizer → converts each memory into a bag-of-words frequency vector
     (ignores common words like "the", "is", "and")
  3. K-Means clusters these vectors into N topic groups
  4. For each cluster, extract the top-3 most defining keywords
  5. Build the Digest summary: "This week your brain focused on X, Y, and Z."

This is unsupervised ML — no labels needed, no training data.
The clusters emerge purely from what you wrote.

Powers:
  - The Weekly Digest modal
  - Shareable weekly report cards
"""

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.cluster import KMeans
from database import get_db_connection
import json


def get_weekly_topics() -> dict:
    """
    Run TF-IDF + K-Means on all stored memories and return:
    {
        topics: [ { topic_id, keywords, count, memories: [{id, title, source}] } ],
        summary: "This week your brain focused on X, Y, and Z."
    }
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, title, content, source FROM memories ORDER BY created_at DESC")
    rows = cursor.fetchall()
    conn.close()

    if len(rows) < 3:
        return {
            "topics": [],
            "summary": "Capture at least 3 memories to unlock AI topic clustering."
        }

    # Combine title + content for richer signal
    documents = [f"{r['title']} {r['content']}" for r in rows]

    # TF-IDF: convert text → sparse frequency matrix
    vectorizer = TfidfVectorizer(stop_words="english", max_features=500)
    X = vectorizer.fit_transform(documents)

    # K-Means: cluster into min(3, N) groups
    num_clusters = min(3, len(documents))
    kmeans = KMeans(n_clusters=num_clusters, random_state=42, n_init="auto")
    kmeans.fit(X)

    # Extract top-3 keywords per cluster centroid
    terms = vectorizer.get_feature_names_out()
    order_centroids = kmeans.cluster_centers_.argsort()[:, ::-1]

    cluster_map = {}
    for idx, label in enumerate(kmeans.labels_):
        cluster_map.setdefault(label, []).append(rows[idx])

    topics = []
    all_keywords = []

    for cluster_id, mems in cluster_map.items():
        top_keywords = [terms[i] for i in order_centroids[cluster_id][:3]]
        all_keywords.extend(top_keywords)
        topics.append({
            "topic_id": int(cluster_id),
            "keywords": top_keywords,
            "count": len(mems),
            "memories": [{"id": m["id"], "title": m["title"], "source": m["source"]} for m in mems]
        })

    # Build natural language summary
    unique_kw = list(dict.fromkeys(all_keywords))[:3]  # preserve order, deduplicate
    if len(unique_kw) >= 3:
        summary = f"This week your brain focused on {unique_kw[0]}, {unique_kw[1]}, and {unique_kw[2]}."
    elif len(unique_kw) == 2:
        summary = f"This week your brain focused on {unique_kw[0]} and {unique_kw[1]}."
    elif len(unique_kw) == 1:
        summary = f"This week your brain focused on {unique_kw[0]}."
    else:
        summary = "Keep capturing to unlock topic analysis."

    return {"topics": topics, "summary": summary}
