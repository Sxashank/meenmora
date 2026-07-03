"""
ML Module 5: SBERT Personal Fine-Tuning
=========================================
After you've accumulated 20+ memories, Mnemora can fine-tune the
sentence-transformers model on YOUR specific vocabulary.

How it works:
  1. Mine tag-overlapping memory pairs as "positive pairs"
     (two memories with the same tag are semantically similar)
  2. Feed these to the MultipleNegativesRankingLoss trainer
     (in-batch negatives — all other pairs in the batch are treated as negative)
  3. Save the updated model locally → future embeddings are tuned to YOUR language

Result:
  - "burn rate" and "runway" become close in your model (founder vocabulary)
  - "substrate" and "lab protocol" cluster together (researcher vocabulary)
  - Generic models don't know your domain — a fine-tuned one does

Trigger via: POST /finetune (runs in background, non-blocking)
Model saved to: backend/finetuned_model/

Note: Requires at least ~20 memories with overlapping tags to produce
meaningful training pairs. With fewer, the function returns early.
"""

from sentence_transformers import SentenceTransformer, InputExample, losses
from torch.utils.data import DataLoader
from database import get_db_connection
import json
import os
import sys

# Fix Windows cp1252 encoding crash for unicode characters in print()
if sys.stdout.encoding and sys.stdout.encoding.lower() != 'utf-8':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')


FINETUNED_MODEL_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "finetuned_model"
)


def generate_training_pairs() -> list:
    """
    Mine positive pairs from the memory database using tag co-occurrence.
    Two memories sharing ≥1 tag are considered semantically similar.
    Returns a list of InputExample objects for the trainer.
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT id, title, content, tags FROM memories")
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()

    if len(rows) < 10:
        print(f"[Finetune] Only {len(rows)} memories found — need at least 10 to generate pairs.")
        return []

    examples = []
    for i in range(len(rows)):
        tags_i = set(json.loads(rows[i]["tags"] or "[]"))
        text_i = f"{rows[i]['title']}: {rows[i]['content']}"

        for j in range(i + 1, len(rows)):
            tags_j = set(json.loads(rows[j]["tags"] or "[]"))
            shared_tags = tags_i & tags_j

            if shared_tags:
                text_j = f"{rows[j]['title']}: {rows[j]['content']}"
                examples.append(InputExample(texts=[text_i, text_j]))

    print(f"[Finetune] Generated {len(examples)} training pairs from {len(rows)} memories.")
    return examples


def run_local_finetune(epochs: int = 1, batch_size: int = 8) -> dict:
    """
    Fine-tune the local SBERT model on user's personal memory data.
    Saves the updated model to backend/finetuned_model/.

    Args:
        epochs: Number of training passes (1 is usually enough for personalization)
        batch_size: Training batch size (keep low for CPU — 4 or 8)

    Returns:
        {"status": "success" | "skipped" | "error", "message": ..., "model_path": ...}
    """
    pairs = generate_training_pairs()

    if not pairs:
        return {
            "status": "skipped",
            "message": "Not enough training pairs. Capture more memories and add tags."
        }

    try:
        # Load base model (or existing fine-tuned model if available)
        base = FINETUNED_MODEL_PATH if os.path.exists(FINETUNED_MODEL_PATH) else "all-MiniLM-L6-v2"
        print(f"[Finetune] Loading base model from: {base}")
        model = SentenceTransformer(base)

        loader = DataLoader(pairs, shuffle=True, batch_size=batch_size)
        loss_fn = losses.MultipleNegativesRankingLoss(model=model)

        print(f"[Finetune] Starting training — {len(pairs)} pairs, {epochs} epoch(s) ...")
        model.fit(
            train_objectives=[(loader, loss_fn)],
            epochs=epochs,
            warmup_steps=max(1, int(len(loader) * 0.1)),
            show_progress_bar=True,
        )

        os.makedirs(FINETUNED_MODEL_PATH, exist_ok=True)
        model.save(FINETUNED_MODEL_PATH)
        print(f"[Finetune] OK: Model saved to {FINETUNED_MODEL_PATH}")

        return {
            "status": "success",
            "message": f"Fine-tuned on {len(pairs)} pairs.",
            "model_path": FINETUNED_MODEL_PATH,
        }

    except ImportError as e:
        msg = f"[Finetune] SKIP: Missing dependency ({e}). Run: pip install datasets"
        print(msg)
        return {"status": "skipped", "message": msg}
    except Exception as e:
        msg = f"[Finetune] ERROR: {str(e)}"
        try:
            print(msg)
        except Exception:
            print("[Finetune] ERROR: (could not print error due to encoding issue)")
        return {"status": "error", "message": str(e)}


if __name__ == "__main__":
    # Can also run directly: python -m ml.finetune
    result = run_local_finetune()
    print(result)
