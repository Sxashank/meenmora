"""
ML Module 5: Cross-Encoder Re-Ranking
=========================================
Uses a Cross-Encoder to highly accurately re-rank top-k vector results.
"""

from sentence_transformers import CrossEncoder

class LocalRanker:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(LocalRanker, cls).__new__(cls)
            print("[Ranker] Loading local cross-encoder: cross-encoder/ms-marco-MiniLM-L-6-v2 ...")
            cls._instance.model = CrossEncoder('cross-encoder/ms-marco-MiniLM-L-6-v2', max_length=512)
            print("[Ranker] OK: Model ready.")
        return cls._instance

    def rerank(self, query: str, documents: list) -> list:
        """
        documents is a list of dicts containing at least 'id' and 'text'.
        Returns documents sorted by cross-encoder score.
        """
        if not documents:
            return []
        
        pairs = [[query, doc["text"]] for doc in documents]
        scores = self.model.predict(pairs)
        
        for idx, doc in enumerate(documents):
            doc["cross_score"] = float(scores[idx])
            
        return sorted(documents, key=lambda x: x["cross_score"], reverse=True)

_ranker_instance = None

def get_ranker() -> LocalRanker:
    global _ranker_instance
    if _ranker_instance is None:
        _ranker_instance = LocalRanker()
    return _ranker_instance
