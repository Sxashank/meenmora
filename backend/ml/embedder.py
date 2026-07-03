"""
ML Module 1: Local Sentence Embeddings
=======================================================
Uses sentence-transformers (all-MiniLM-L6-v2) to convert
any text into a 384-dimensional semantic vector locally.

This means:
  - "vendor payment decision" and "switching from Stripe" → CLOSE in vector space
  - "pizza recipe" → FAR from both
  - No keywords needed. Pure semantic understanding.

Model: all-MiniLM-L6-v2
- Size: ~90MB (downloads once, cached forever)
- Speed: ~60ms per embedding on CPU
- Dimensions: 384
- Works 100% offline — no API needed
"""

import os
from sentence_transformers import SentenceTransformer

FINETUNED_MODEL_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "finetuned_model"
)

class LocalEmbedder:
    _instance = None  # Singleton — model loads once per server lifecycle

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(LocalEmbedder, cls).__new__(cls)
            base = "all-MiniLM-L6-v2"
            if os.path.exists(FINETUNED_MODEL_PATH):
                base = FINETUNED_MODEL_PATH
                print(f"[Embedder] Loading local fine-tuned model from: {base} ...")
            else:
                print(f"[Embedder] Loading local base model: {base} ...")
            cls._instance.model = SentenceTransformer(base)
            print("[Embedder] OK: Model ready.")
        return cls._instance

    def get_embedding(self, text: str) -> list:
        """
        Convert raw text → 384-dim float32 vector.
        Used for both indexing captures and encoding search queries.
        """
        embedding = self.model.encode(text, normalize_embeddings=True)
        return embedding.tolist()

    def get_batch_embeddings(self, texts: list) -> list:
        """
        Batch encode multiple texts at once (faster than one-by-one).
        Used by the fine-tuning pipeline.
        """
        embeddings = self.model.encode(texts, normalize_embeddings=True, batch_size=32)
        return [e.tolist() for e in embeddings]


# Singleton accessor
_embedder_instance = None

def get_embedder() -> LocalEmbedder:
    global _embedder_instance
    if _embedder_instance is None:
        _embedder_instance = LocalEmbedder()
    return _embedder_instance
