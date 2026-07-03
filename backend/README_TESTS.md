# Mnemora Test Suite

## Setup
```bash
pip install pytest requests sentence-transformers lancedb spacy
python -m spacy download en_core_web_sm
```

## Run all 59 tests
```bash
pytest test_mnemora.py -v --tb=short
```

## Run by category
```bash
# Core ML pipeline only
pytest test_mnemora.py -v -k "Embedding or Semantic or CrossEncoder or Decay"

# Basic sanity (no ML models needed, fast)
pytest test_mnemora.py -v -k "Storage or Stats or Streak or Briefing"

# Chrome extension flows
pytest test_mnemora.py -v -k "Chrome"

# Skip slow performance tests
pytest test_mnemora.py -v -m "not slow"

# Edge cases only
pytest test_mnemora.py -v -k "Edge"
```

## What each block tests

| Block | What it proves |
|-------|---------------|
| 1. Storage | SQLite writes/reads work, all sources accepted, Unicode safe |
| 2. Embeddings | SBERT generates 384-dim vectors, similar texts score >0.7 |
| 3. Semantic Search | Finds synonyms, concepts without keywords, returns ≤5 results |
| 4. CrossEncoder | Specific result ranks above vague one, model scores correctly |
| 5. Temporal Decay | Recent beats old, decay function is monotonically decreasing |
| 6. spaCy NER | Extracts persons/orgs/dates, graph has nodes+edges |
| 7. Fine-tuning | Triggers at multiples of 20, training pair format correct |
| 8. Morning Briefing | Endpoint works, handles empty state, doesn't crash |
| 9. Chrome Extension | Extension payload accepted, duplicate URLs skipped, blocked domains rejected |
| 10. LLM Synthesis | RAG returns synthesized answer citing actual captured content |
| 11. Stats & Streak | Counts correct, streak increments on capture |
| 12. Performance | Capture <500ms, search <2s, 10 concurrent requests succeed |
| 13. Edge Cases | SQL injection safe, XSS stored safely, invalid inputs rejected |

## Interpreting failures

- **Block 1 failures** → SQLite schema issue or FastAPI route broken
- **Block 2 failures** → SBERT model not loaded or LanceDB not writing
- **Block 3 failures** → Semantic pipeline broken; falling back to keyword only
- **Block 4 failures** → CrossEncoder not running or being bypassed
- **Block 5 failures** → Temporal decay not applied to final scoring
- **Block 6 failures** → spaCy not running on capture or graph endpoint broken
- **Block 7 failures** → Fine-tune counter logic off or function not called
- **Block 8 failures** → Morning briefing endpoint broken or LLM call failing
- **Block 9 failures** → CORS issue or blocklist not implemented
- **Block 10 failures** → RAG context not being sent to LLM
- **Block 11 failures** → Stats endpoint missing or not querying correctly
- **Block 12 failures** → Embedding is synchronous and blocking the request
- **Block 13 failures** → Input not being sanitized before DB/LLM calls
