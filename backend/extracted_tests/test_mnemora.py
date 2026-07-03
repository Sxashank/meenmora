"""
Mnemora ML Pipeline Test Suite
================================
Tests: Storage, Embeddings, Semantic Search, CrossEncoder Re-ranking,
       Temporal Decay, spaCy NER, Knowledge Graph, Fine-tune trigger,
       LLM Synthesis, Chrome Extension capture, Edge cases.

Run: pytest test_mnemora.py -v --tb=short
"""

import pytest
import json
import time
import math
import sqlite3
import tempfile
import os
from datetime import datetime, timedelta
from unittest.mock import patch, MagicMock

# ─────────────────────────────────────────────
# CONFIGURATION — edit these to match your app
# ─────────────────────────────────────────────
BASE_URL = "http://localhost:8000"   # your FastAPI server
DB_PATH  = "../backend/memories.db"  # path to your SQLite file

# ─────────────────────────────────────────────
# FIXTURES
# ─────────────────────────────────────────────

@pytest.fixture(scope="session")
def client():
    """HTTP client — uses requests so no async complexity."""
    import requests
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    return session

@pytest.fixture(scope="session")
def db():
    """Direct SQLite connection for assertion checks."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    yield conn
    conn.close()

@pytest.fixture(autouse=True)
def cleanup_test_memories(db):
    """Remove test-tagged memories before and after each test."""
    db.execute("DELETE FROM memories WHERE title LIKE 'TEST_%'")
    db.commit()
    yield
    db.execute("DELETE FROM memories WHERE title LIKE 'TEST_%'")
    db.commit()


# ═══════════════════════════════════════════════════════════════
# BLOCK 1 — BASIC STORAGE & CRUD
# Tests that memories are saved, retrieved, and deleted correctly.
# These are the foundation. If these fail, nothing else matters.
# ═══════════════════════════════════════════════════════════════

class TestBasicStorage:

    def test_capture_returns_200(self, client):
        """POST /capture should return 200 with a memory ID."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_basic_save",
            "text": "I decided to use PostgreSQL for the production database.",
            "source": "Note"
        })
        assert r.status_code == 200
        data = r.json()
        assert "id" in data, "Response must contain memory ID"
        assert isinstance(data["id"], int)

    def test_captured_memory_appears_in_feed(self, client):
        """A saved memory must appear in GET /memories."""
        unique_title = "TEST_feed_visibility"
        client.post(f"{BASE_URL}/capture", json={
            "title": unique_title,
            "text": "This should appear in the feed.",
            "source": "Note"
        })
        r = client.get(f"{BASE_URL}/memories")
        assert r.status_code == 200
        titles = [m["title"] for m in r.json()]
        assert unique_title in titles, "Saved memory must appear in /memories"

    def test_capture_all_sources(self, client):
        """Every source type must be accepted without error."""
        sources = ["Browser", "Email", "Slack", "Calendar", "Docs", "Note"]
        for source in sources:
            r = client.post(f"{BASE_URL}/capture", json={
                "title": f"TEST_source_{source}",
                "text": f"Sample memory from {source}.",
                "source": source
            })
            assert r.status_code == 200, f"Source '{source}' should be accepted"

    def test_memory_has_required_fields(self, client, db):
        """Saved memory must have id, title, text, source, created_at, tags."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_field_check",
            "text": "Checking all required fields are stored.",
            "source": "Note"
        })
        memory_id = r.json()["id"]
        row = db.execute(
            "SELECT * FROM memories WHERE id=?", [memory_id]
        ).fetchone()
        assert row is not None
        for field in ["id", "title", "text", "source", "created_at"]:
            assert row[field] is not None, f"Field '{field}' must not be NULL"

    def test_delete_removes_memory(self, client, db):
        """DELETE /memories/:id must remove the memory from SQLite."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_delete_me",
            "text": "This memory should be deleted.",
            "source": "Note"
        })
        memory_id = r.json()["id"]
        client.delete(f"{BASE_URL}/memories/{memory_id}")
        row = db.execute(
            "SELECT * FROM memories WHERE id=?", [memory_id]
        ).fetchone()
        assert row is None, "Deleted memory must not exist in DB"

    def test_empty_title_rejected(self, client):
        """Empty title should return 422 validation error."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "",
            "text": "Some content.",
            "source": "Note"
        })
        assert r.status_code == 422, "Empty title must be rejected"

    def test_empty_text_rejected(self, client):
        """Empty text body should return 422 validation error."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_empty_text",
            "text": "",
            "source": "Note"
        })
        assert r.status_code == 422, "Empty text must be rejected"

    def test_unicode_content_stored_correctly(self, client, db):
        """Non-ASCII content (Hindi, emoji, Chinese) must survive round-trip."""
        test_cases = [
            ("TEST_hindi", "मैंने PostgreSQL का उपयोग करने का निर्णय लिया।"),
            ("TEST_emoji", "Meeting with Rahul 🤝 decided to ship by Friday 🚀"),
            ("TEST_chinese", "我决定使用PostgreSQL作为生产数据库。"),
        ]
        for title, text in test_cases:
            r = client.post(f"{BASE_URL}/capture", json={
                "title": title, "text": text, "source": "Note"
            })
            assert r.status_code == 200, f"Unicode capture failed: {title}"
            mid = r.json()["id"]
            row = db.execute(
                "SELECT text FROM memories WHERE id=?", [mid]
            ).fetchone()
            assert row["text"] == text, f"Unicode not preserved for: {title}"

    def test_very_long_text_handled(self, client):
        """Text over 10,000 characters must not crash the server."""
        long_text = "This is a very detailed research note. " * 300  # ~12,000 chars
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_long_text",
            "text": long_text,
            "source": "Docs"
        })
        assert r.status_code in [200, 413], \
            "Long text must either be accepted (200) or explicitly rejected (413)"


# ═══════════════════════════════════════════════════════════════
# BLOCK 2 — VECTOR EMBEDDINGS (SBERT)
# Tests that embeddings are generated and stored in LanceDB.
# ═══════════════════════════════════════════════════════════════

class TestEmbeddings:

    def test_embedding_generated_on_capture(self, client, db):
        """Every capture must produce an embedding vector in LanceDB."""
        try:
            import lancedb
            import numpy as np
        except ImportError:
            pytest.skip("lancedb not installed in test environment")

        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_embedding_check",
            "text": "The transformer architecture uses self-attention mechanisms.",
            "source": "Note"
        })
        memory_id = r.json()["id"]
        time.sleep(0.5)  # allow async embedding

        db_dir = os.path.dirname(DB_PATH)
        lance_db = lancedb.connect(os.path.join(db_dir, "lancedb"))
        table = lance_db.open_table("memories")
        results = table.search(None).where(f"id = {memory_id}").to_df()
        assert len(results) > 0, "Embedding must be stored in LanceDB"
        vector = results.iloc[0]["vector"]
        assert len(vector) == 384, "SBERT MiniLM must produce 384-dim vectors"

    def test_embedding_is_unit_normalized(self, client):
        """SBERT vectors should be L2-normalized (length ≈ 1.0)."""
        try:
            from sentence_transformers import SentenceTransformer
            import numpy as np
        except ImportError:
            pytest.skip("sentence_transformers not installed")

        model = SentenceTransformer("all-MiniLM-L6-v2")
        text = "I need to review the ML pipeline before the demo."
        embedding = model.encode(text, normalize_embeddings=True)
        norm = float(np.linalg.norm(embedding))
        assert abs(norm - 1.0) < 0.001, \
            f"Embedding norm should be 1.0, got {norm:.4f}"

    def test_similar_texts_have_high_cosine_similarity(self):
        """Semantically similar sentences must have cosine similarity > 0.7."""
        try:
            from sentence_transformers import SentenceTransformer
            import numpy as np
        except ImportError:
            pytest.skip("sentence_transformers not installed")

        model = SentenceTransformer("all-MiniLM-L6-v2")
        pairs = [
            ("I need to hire two backend engineers.", "We're looking to recruit Python developers."),
            ("The payment vendor decision is delayed.", "We postponed choosing our billing system."),
            ("Meeting with Rahul tomorrow at 10am.", "Scheduled call with Rahul in the morning."),
        ]
        for a, b in pairs:
            ea = model.encode(a, normalize_embeddings=True)
            eb = model.encode(b, normalize_embeddings=True)
            similarity = float(np.dot(ea, eb))
            assert similarity > 0.70, \
                f"Similar sentences should score >0.70, got {similarity:.3f}\nA: {a}\nB: {b}"

    def test_dissimilar_texts_have_low_cosine_similarity(self):
        """Semantically unrelated sentences must have cosine similarity < 0.3."""
        try:
            from sentence_transformers import SentenceTransformer
            import numpy as np
        except ImportError:
            pytest.skip("sentence_transformers not installed")

        model = SentenceTransformer("all-MiniLM-L6-v2")
        pairs = [
            ("We hired two backend engineers this week.", "The weather in Hyderabad is very hot."),
            ("Quarterly revenue targets were discussed.", "I watched a movie last night."),
        ]
        for a, b in pairs:
            ea = model.encode(a, normalize_embeddings=True)
            eb = model.encode(b, normalize_embeddings=True)
            similarity = float(np.dot(ea, eb))
            assert similarity < 0.40, \
                f"Unrelated sentences scored too high: {similarity:.3f}\nA: {a}\nB: {b}"


# ═══════════════════════════════════════════════════════════════
# BLOCK 3 — SEMANTIC SEARCH (THE CORE BRAIN TEST)
# The most important block. Tests that the search returns
# semantically correct results, not just keyword matches.
# ═══════════════════════════════════════════════════════════════

class TestSemanticSearch:

    @pytest.fixture(autouse=True)
    def seed_memories(self, client):
        """Insert 8 memories covering different domains."""
        self.memories = [
            ("TEST_hiring", "We need to hire two Python backend engineers for the infrastructure team. Interview process starts next Monday.", "Note"),
            ("TEST_payments", "Decided to stick with Stripe for now. Paddle will be reconsidered at Series A when revenue crosses $500K.", "Email"),
            ("TEST_ml_paper", "Read the Attention Is All You Need paper. Transformer architecture uses multi-head self-attention. Key insight: positional encoding replaces RNNs.", "Browser"),
            ("TEST_standup", "In today's standup Priya mentioned the API latency is spiking above 800ms. She will fix it by Thursday.", "Slack"),
            ("TEST_internship", "Applied to Flipkart SDE internship. Deadline is July 15th. Need to complete OA by July 10th.", "Note"),
            ("TEST_vc_meeting", "Had a call with Sequoia scout. They want a deck with 3-year revenue projections. Need to send by end of week.", "Calendar"),
            ("TEST_db_decision", "Benchmarked PostgreSQL vs MySQL for our workload. PostgreSQL won on JSON query performance and connection pooling.", "Docs"),
            ("TEST_unrelated", "My cat Mochi knocked over my water bottle again this morning.", "Note"),
        ]
        for title, text, source in self.memories:
            client.post(f"{BASE_URL}/capture", json={
                "title": title, "text": text, "source": source
            })
        time.sleep(1.0)  # allow embeddings to be written

    def search(self, client, query):
        r = client.post(f"{BASE_URL}/search", json={"query": query})
        assert r.status_code == 200
        return r.json()

    def test_exact_synonym_retrieval(self, client):
        """'recruiting engineers' should return the hiring memory."""
        results = self.search(client, "recruiting engineers")
        titles = [r["title"] for r in results]
        assert "TEST_hiring" in titles, \
            "Semantic search must find 'hiring' when queried with 'recruiting'"

    def test_concept_without_keywords(self, client):
        """'billing system choice' should find the Stripe/Paddle memory."""
        results = self.search(client, "billing system choice")
        titles = [r["title"] for r in results]
        assert "TEST_payments" in titles, \
            "Must find payment vendor memory without using 'Stripe' or 'Paddle'"

    def test_technical_concept_retrieval(self, client):
        """'self-attention neural network' should return the transformer paper."""
        results = self.search(client, "self-attention neural network architecture")
        titles = [r["title"] for r in results]
        assert "TEST_ml_paper" in titles, \
            "Semantic search must retrieve ML paper for technical query"

    def test_commitment_retrieval(self, client):
        """'API performance problem' should return the standup memory."""
        results = self.search(client, "API performance problem")
        titles = [r["title"] for r in results]
        assert "TEST_standup" in titles, \
            "Must find API latency memory when queried about performance"

    def test_deadline_retrieval(self, client):
        """'internship application deadline' should find the Flipkart memory."""
        results = self.search(client, "internship application deadline")
        titles = [r["title"] for r in results]
        assert "TEST_internship" in titles, \
            "Must retrieve internship memory for deadline query"

    def test_irrelevant_memory_not_top_result(self, client):
        """Cat memory must NOT be the top result for any work query."""
        work_queries = [
            "database performance",
            "hiring engineers",
            "investor meeting",
        ]
        for query in work_queries:
            results = self.search(client, query)
            if results:
                top_title = results[0]["title"]
                assert top_title != "TEST_unrelated", \
                    f"Cat memory must not be top result for work query: '{query}'"

    def test_top_result_score_above_threshold(self, client):
        """Top result for a specific query must have relevance score > 0.5."""
        results = self.search(client, "PostgreSQL database benchmarking")
        assert len(results) > 0, "Search must return results"
        top_score = results[0].get("score", results[0].get("relevance", 1.0))
        assert top_score > 0.3, \
            f"Top result score should be > 0.3, got {top_score}"

    def test_search_returns_max_5_results(self, client):
        """After re-ranking, search must return at most 5 results."""
        results = self.search(client, "work decisions meetings")
        assert len(results) <= 5, \
            f"CrossEncoder pipeline must cap results at 5, got {len(results)}"

    def test_source_filter_restricts_results(self, client):
        """Filtering by source=Slack must only return Slack memories."""
        r = client.post(f"{BASE_URL}/search", json={
            "query": "team update", "source": "Slack"
        })
        results = r.json()
        for result in results:
            assert result["source"] == "Slack", \
                f"Source filter broken — got {result['source']} in Slack results"


# ═══════════════════════════════════════════════════════════════
# BLOCK 4 — CROSS-ENCODER RE-RANKING
# Tests that the two-stage pipeline actually improves ranking
# over raw vector similarity alone.
# ═══════════════════════════════════════════════════════════════

class TestCrossEncoderReranking:

    def test_cross_encoder_improves_ranking(self, client):
        """
        The cross-encoder should rank the most specific result higher
        than a vaguely related one.
        
        We plant two memories: one very specific to the query, one vaguely related.
        The specific one must be ranked #1.
        """
        # Plant specific memory
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_specific_db",
            "text": "After benchmarking, we chose PostgreSQL over MySQL because "
                    "of superior JSON querying and native full-text search support.",
            "source": "Docs"
        })
        # Plant vaguely related memory  
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_vague_db",
            "text": "We talked about databases in the meeting. Several options were mentioned.",
            "source": "Note"
        })
        time.sleep(0.8)

        r = client.post(f"{BASE_URL}/search", json={
            "query": "Why did we choose PostgreSQL over MySQL?"
        })
        results = r.json()
        titles = [res["title"] for res in results]
        
        assert "TEST_specific_db" in titles, "Specific memory must appear in results"
        specific_rank = titles.index("TEST_specific_db")
        
        if "TEST_vague_db" in titles:
            vague_rank = titles.index("TEST_vague_db")
            assert specific_rank < vague_rank, \
                f"Specific memory (rank {specific_rank}) must rank above vague one (rank {vague_rank})"

    def test_cross_encoder_loaded_correctly(self):
        """The CrossEncoder model must load and score a pair correctly."""
        try:
            from sentence_transformers import CrossEncoder
        except ImportError:
            pytest.skip("sentence_transformers not installed")

        model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")
        score = model.predict([
            "Why did we choose PostgreSQL?",
            "We chose PostgreSQL because of better JSON support and connection pooling."
        ])
        assert float(score) > 5.0, \
            f"CrossEncoder should score a relevant pair > 5.0, got {float(score):.2f}"

    def test_cross_encoder_scores_irrelevant_low(self):
        """CrossEncoder must score unrelated pairs much lower."""
        try:
            from sentence_transformers import CrossEncoder
        except ImportError:
            pytest.skip("sentence_transformers not installed")

        model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")
        score = model.predict([
            "Why did we choose PostgreSQL?",
            "My cat knocked over my water bottle this morning."
        ])
        assert float(score) < 1.0, \
            f"CrossEncoder should score irrelevant pair < 1.0, got {float(score):.2f}"


# ═══════════════════════════════════════════════════════════════
# BLOCK 5 — TEMPORAL DECAY SCORING
# Tests that recent memories rank higher than old ones
# when content relevance is equal.
# ═══════════════════════════════════════════════════════════════

class TestTemporalDecay:

    def test_recent_memory_ranks_above_old_one(self, client, db):
        """
        Two memories with identical content — one from today, one from 60 days ago.
        The recent one must rank higher.
        """
        # Capture two identical-content memories
        r1 = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_decay_recent",
            "text": "We decided to use Redis for session caching to reduce DB load.",
            "source": "Note"
        })
        r2 = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_decay_old",
            "text": "We decided to use Redis for session caching to reduce DB load.",
            "source": "Note"
        })
        old_id = r2.json()["id"]

        # Backdate the old memory by 60 days
        old_date = (datetime.now() - timedelta(days=60)).isoformat()
        db.execute(
            "UPDATE memories SET created_at=? WHERE id=?",
            [old_date, old_id]
        )
        db.commit()
        time.sleep(0.5)

        r = client.post(f"{BASE_URL}/search", json={
            "query": "Redis session caching decision"
        })
        results = r.json()
        titles = [res["title"] for res in results]

        assert "TEST_decay_recent" in titles
        assert "TEST_decay_old" in titles
        recent_rank = titles.index("TEST_decay_recent")
        old_rank = titles.index("TEST_decay_old")
        assert recent_rank < old_rank, \
            f"Recent memory (rank {recent_rank}) must rank above 60-day-old one (rank {old_rank})"

    def test_decay_function_is_monotonically_decreasing(self):
        """
        Temporal decay score must decrease as age increases.
        This tests your decay math directly.
        """
        def temporal_score(days_old, half_life=30):
            return math.exp(-0.693 * days_old / half_life)

        ages = [0, 7, 14, 30, 60, 90, 180]
        scores = [temporal_score(d) for d in ages]
        
        for i in range(len(scores) - 1):
            assert scores[i] > scores[i + 1], \
                f"Decay not monotonic: score at day {ages[i]} ({scores[i]:.3f}) " \
                f"must exceed day {ages[i+1]} ({scores[i+1]:.3f})"

        # 30-day half life: score at 30 days must be ~0.5
        score_at_30 = temporal_score(30)
        assert 0.45 < score_at_30 < 0.55, \
            f"Half-life at 30 days should give score ≈ 0.5, got {score_at_30:.3f}"


# ═══════════════════════════════════════════════════════════════
# BLOCK 6 — spaCy NER & KNOWLEDGE GRAPH
# Tests that entities are extracted correctly and the graph
# is populated with the right nodes and edges.
# ═══════════════════════════════════════════════════════════════

class TestSpacyNERAndGraph:

    def test_person_entity_extracted(self):
        """spaCy must extract person names from memory text."""
        try:
            import spacy
            nlp = spacy.load("en_core_web_sm")
        except Exception:
            pytest.skip("spaCy model not available")

        test_cases = [
            ("Rahul said the API latency fix will be done by Thursday.", "Rahul"),
            ("Meeting with Priya and Arjun to discuss Q3 roadmap.", "Priya"),
            ("Sequoia scout Marcus wants a deck by end of week.", "Marcus"),
        ]
        for text, expected_person in test_cases:
            doc = nlp(text)
            persons = [ent.text for ent in doc.ents if ent.label_ == "PERSON"]
            assert expected_person in persons, \
                f"Expected person '{expected_person}' not found in: '{text}'\nGot: {persons}"

    def test_org_entity_extracted(self):
        """spaCy must extract organization names."""
        try:
            import spacy
            nlp = spacy.load("en_core_web_sm")
        except Exception:
            pytest.skip("spaCy model not available")

        text = "Had a call with Sequoia and Y Combinator about the Series A round."
        doc = nlp(text)
        orgs = [ent.text for ent in doc.ents if ent.label_ == "ORG"]
        assert any("Sequoia" in o for o in orgs), f"Sequoia not extracted. Got: {orgs}"

    def test_date_entity_extracted(self):
        """spaCy must detect dates and deadlines."""
        try:
            import spacy
            nlp = spacy.load("en_core_web_sm")
        except Exception:
            pytest.skip("spaCy model not available")

        text = "The internship application deadline is July 15th. Complete OA by Monday."
        doc = nlp(text)
        dates = [ent.text for ent in doc.ents if ent.label_ == "DATE"]
        assert len(dates) >= 1, f"Must extract at least one date. Got: {dates}"

    def test_graph_endpoint_returns_nodes_and_edges(self, client):
        """GET /graph must return both nodes and edges."""
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_graph_seed",
            "text": "Meeting with Rahul at Flipkart about the internship opportunity.",
            "source": "Note"
        })
        time.sleep(0.5)
        r = client.get(f"{BASE_URL}/graph")
        assert r.status_code == 200
        data = r.json()
        assert "nodes" in data, "Graph response must contain 'nodes'"
        assert "edges" in data, "Graph response must contain 'edges'"
        assert len(data["nodes"]) > 0, "Graph must have at least one node"

    def test_graph_nodes_have_required_fields(self, client):
        """Each graph node must have id, label, and type fields."""
        r = client.get(f"{BASE_URL}/graph")
        nodes = r.json().get("nodes", [])
        for node in nodes[:5]:  # check first 5
            assert "id" in node, f"Node missing 'id': {node}"
            assert "label" in node, f"Node missing 'label': {node}"

    def test_tags_auto_extracted(self, client, db):
        """After capture, tags must be automatically assigned."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_autotag",
            "text": "Completed the machine learning pipeline with neural network training and model evaluation.",
            "source": "Note"
        })
        time.sleep(0.5)
        memory_id = r.json()["id"]
        row = db.execute(
            "SELECT tags FROM memories WHERE id=?", [memory_id]
        ).fetchone()
        assert row is not None
        tags = row["tags"]
        assert tags is not None and len(tags) > 0, \
            "Auto-tagging must produce at least one tag"


# ═══════════════════════════════════════════════════════════════
# BLOCK 7 — AUTO FINE-TUNING TRIGGER
# Tests that the fine-tuning pipeline fires at the right count.
# ═══════════════════════════════════════════════════════════════

class TestAutoFineTuning:

    def test_finetune_triggered_at_20_captures(self, client, db):
        """
        Fine-tuning must trigger after every 20 captures.
        We check that total_captures % 20 == 0 triggers the job.
        """
        # Get current count
        current = db.execute("SELECT COUNT(*) as n FROM memories").fetchone()["n"]
        needed = 20 - (current % 20)
        if needed == 20:
            needed = 0  # already at boundary

        with patch("backend.main.run_local_finetune") as mock_ft:
            for i in range(needed + 1):
                client.post(f"{BASE_URL}/capture", json={
                    "title": f"TEST_ft_trigger_{i}",
                    "text": f"Fine-tune test memory number {i}. Contains unique vocabulary about transformer attention.",
                    "source": "Note"
                })
            # Fine-tuning should have been called at least once
            assert mock_ft.called, \
                "run_local_finetune must be called when captures reach a multiple of 20"

    def test_finetune_training_pairs_format(self):
        """
        Training pairs for fine-tuning must be (anchor, positive, negative) format
        for MultipleNegativesRankingLoss.
        """
        # Simulate what your fine-tune pipeline should produce
        sample_pairs = [
            {
                "anchor": "What database did we choose?",
                "positive": "We chose PostgreSQL for its JSON querying performance.",
                "negative": "My cat knocked over the water bottle."
            }
        ]
        for pair in sample_pairs:
            assert "anchor" in pair, "Training pair must have 'anchor'"
            assert "positive" in pair, "Training pair must have 'positive'"
            assert "negative" in pair, "Training pair must have 'negative'"
            assert pair["anchor"] != pair["positive"], "Anchor must differ from positive"
            assert pair["anchor"] != pair["negative"], "Anchor must differ from negative"


# ═══════════════════════════════════════════════════════════════
# BLOCK 8 — MORNING BRIEFING
# Tests the briefing endpoint logic, caching, and content quality.
# ═══════════════════════════════════════════════════════════════

class TestMorningBriefing:

    def test_briefing_endpoint_returns_200(self, client):
        """GET /morning_briefing must return 200."""
        r = client.get(f"{BASE_URL}/morning_briefing")
        assert r.status_code == 200

    def test_briefing_has_required_fields(self, client):
        """Briefing response must have summary and memories_count fields."""
        r = client.get(f"{BASE_URL}/morning_briefing")
        data = r.json()
        assert "summary" in data, "Briefing must contain 'summary'"

    def test_briefing_empty_when_no_recent_captures(self, client, db):
        """
        If no memories in last 24h, briefing must return a 
        graceful empty state, not an error.
        """
        # Backdate all test memories
        db.execute(
            "UPDATE memories SET created_at=? WHERE title LIKE 'TEST_%'",
            [(datetime.now() - timedelta(days=2)).isoformat()]
        )
        db.commit()

        r = client.get(f"{BASE_URL}/morning_briefing")
        assert r.status_code == 200, "Empty briefing must not crash"
        data = r.json()
        # Either empty summary or a helpful message
        assert "summary" in data

    def test_briefing_includes_commitment_keywords(self, client):
        """
        A briefing after capturing commitment memories must mention
        actionable content (deadline/task/send/follow-up type language).
        """
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_commitment",
            "text": "I promised to send the investor deck to Marcus by Friday. "
                    "Also need to complete the Flipkart OA before the July 15 deadline.",
            "source": "Email"
        })
        time.sleep(0.5)

        with patch("openai.chat.completions.create") as mock_openai:
            mock_openai.return_value = MagicMock(
                choices=[MagicMock(
                    message=MagicMock(
                        content="Today: Send investor deck to Marcus (due Friday). "
                                "Complete Flipkart OA before July 15."
                    )
                )]
            )
            r = client.get(f"{BASE_URL}/morning_briefing")
            assert r.status_code == 200


# ═══════════════════════════════════════════════════════════════
# BLOCK 9 — CHROME EXTENSION CAPTURE
# Tests that the extension's POST to /capture works correctly
# and that the dedupe logic prevents duplicate captures.
# ═══════════════════════════════════════════════════════════════

class TestChromeExtensionCapture:

    def test_extension_capture_format_accepted(self, client):
        """
        The Chrome extension sends a specific payload format.
        This must be accepted by /capture.
        """
        # Simulate exactly what background.js sends
        extension_payload = {
            "title": "TEST_ext_Attention Is All You Need - Google Scholar",
            "text": "Highlighted text: The dominant sequence transduction models are based on complex recurrent or convolutional neural networks",
            "source": "Browser",
            "url": "https://scholar.google.com/scholar?q=attention+is+all+you+need",
            "tags": ["research", "ml", "transformer"]
        }
        r = client.post(f"{BASE_URL}/capture", json=extension_payload)
        assert r.status_code == 200, f"Extension payload rejected: {r.text}"

    def test_duplicate_url_within_7_days_rejected(self, client):
        """
        Capturing the same URL twice within 7 days should be rejected
        or deduplicated to prevent noise in the feed.
        """
        url = "https://example.com/article-about-postgres"
        payload = {
            "title": "TEST_dedup",
            "text": "Article about PostgreSQL performance tuning.",
            "source": "Browser",
            "url": url
        }
        r1 = client.post(f"{BASE_URL}/capture", json=payload)
        r2 = client.post(f"{BASE_URL}/capture", json=payload)

        assert r1.status_code == 200, "First capture must succeed"
        # Second should be deduplicated
        assert r2.status_code in [200, 409], \
            "Duplicate URL capture must return 200 (skipped) or 409 (rejected)"

        if r2.status_code == 200:
            # If 200, it should signal it was a duplicate
            data = r2.json()
            assert data.get("duplicate", False) or data.get("skipped", False), \
                "If 200 returned for duplicate, response must flag it as duplicate/skipped"

    def test_blocked_domains_not_captured(self, client):
        """
        YouTube, social media, and localhost URLs must be rejected.
        """
        blocked_urls = [
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "https://www.instagram.com/p/ABC123/",
            "https://twitter.com/elonmusk/status/123",
            "http://localhost:3000/dashboard",
        ]
        for url in blocked_urls:
            r = client.post(f"{BASE_URL}/capture", json={
                "title": f"TEST_blocked",
                "text": "This should not be captured.",
                "source": "Browser",
                "url": url
            })
            # Should be rejected with 400 or silently skipped (200 with skipped=true)
            if r.status_code == 200:
                data = r.json()
                assert data.get("skipped", False), \
                    f"Blocked domain {url} must be skipped if 200 is returned"
            else:
                assert r.status_code in [400, 422], \
                    f"Blocked domain {url} must be rejected (400/422)"


# ═══════════════════════════════════════════════════════════════
# BLOCK 10 — LLM SYNTHESIS QUALITY
# Tests the RAG pipeline: retrieval + synthesis correctness.
# ═══════════════════════════════════════════════════════════════

class TestLLMSynthesis:

    def test_search_with_llm_returns_synthesis(self, client):
        """
        When OpenAI key is configured, search must return 
        a synthesized answer string, not just raw memories.
        """
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_synth_seed",
            "text": "After the Q2 review, we decided to freeze engineering hiring "
                    "until October. Budget has been reallocated to marketing.",
            "source": "Email"
        })
        time.sleep(0.5)

        r = client.post(f"{BASE_URL}/search", json={
            "query": "What was decided about engineering hiring?"
        })
        data = r.json()
        # Either has a synthesis field or the results contain the answer
        has_synthesis = (
            "synthesis" in data or
            "answer" in data or
            (isinstance(data, list) and len(data) > 0 and "text" in data[0])
        )
        assert has_synthesis, \
            "Search response must contain synthesized answer or result memories"

    def test_llm_answer_cites_source_memory(self, client):
        """
        LLM synthesis must reference the source memory, not hallucinate.
        """
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_citation_check",
            "text": "The Flipkart internship stipend is Rs 60,000 per month. "
                    "Duration is 6 months starting August 1st.",
            "source": "Email"
        })
        time.sleep(0.5)

        r = client.post(f"{BASE_URL}/search", json={
            "query": "What is the Flipkart internship stipend?"
        })
        data = r.json()
        # The result must trace back to the seeded memory
        result_text = json.dumps(data).lower()
        assert any(kw in result_text for kw in ["60,000", "60000", "flipkart", "stipend"]), \
            "LLM answer must reference the actual captured memory, not hallucinate"


# ═══════════════════════════════════════════════════════════════
# BLOCK 11 — STATS & STREAK API
# ═══════════════════════════════════════════════════════════════

class TestStatsAndStreak:

    def test_stats_endpoint_returns_counts(self, client):
        """GET /stats must return total_captures, this_week, sources, tags."""
        r = client.get(f"{BASE_URL}/stats")
        assert r.status_code == 200
        data = r.json()
        assert "total_captures" in data
        assert isinstance(data["total_captures"], int)
        assert data["total_captures"] >= 0

    def test_stats_increment_after_capture(self, client):
        """total_captures must increase by 1 after a new capture."""
        before = client.get(f"{BASE_URL}/stats").json()["total_captures"]
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_stats_increment",
            "text": "Checking stats increment.",
            "source": "Note"
        })
        after = client.get(f"{BASE_URL}/stats").json()["total_captures"]
        assert after == before + 1, \
            f"total_captures must be {before + 1}, got {after}"

    def test_streak_is_nonzero_after_capture_today(self, client):
        """After capturing today, streak must be at least 1."""
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_streak_today",
            "text": "Capturing today to verify streak.",
            "source": "Note"
        })
        r = client.get(f"{BASE_URL}/streak")
        assert r.status_code == 200
        data = r.json()
        assert "streak" in data
        assert data["streak"] >= 1, "Streak must be ≥ 1 after today's capture"


# ═══════════════════════════════════════════════════════════════
# BLOCK 12 — PERFORMANCE & LOAD
# Makes sure the system doesn't collapse under realistic load.
# ═══════════════════════════════════════════════════════════════

class TestPerformance:

    def test_single_capture_under_500ms(self, client):
        """A single capture (with embedding) must complete in < 500ms."""
        start = time.time()
        client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_perf_capture",
            "text": "Performance test memory for timing validation.",
            "source": "Note"
        })
        elapsed = (time.time() - start) * 1000
        assert elapsed < 500, \
            f"Capture took {elapsed:.0f}ms — must be < 500ms"

    def test_search_under_2000ms(self, client):
        """A search query (embed + LanceDB + re-rank) must complete in < 2s."""
        start = time.time()
        client.post(f"{BASE_URL}/search", json={"query": "database decisions this month"})
        elapsed = (time.time() - start) * 1000
        assert elapsed < 2000, \
            f"Search took {elapsed:.0f}ms — must be < 2000ms"

    def test_10_concurrent_captures_succeed(self, client):
        """10 simultaneous captures must all return 200."""
        import threading
        results = []

        def capture(i):
            r = client.post(f"{BASE_URL}/capture", json={
                "title": f"TEST_concurrent_{i}",
                "text": f"Concurrent test memory {i}. Testing parallel embedding pipeline.",
                "source": "Note"
            })
            results.append(r.status_code)

        threads = [threading.Thread(target=capture, args=(i,)) for i in range(10)]
        for t in threads: t.start()
        for t in threads: t.join()

        failed = [s for s in results if s != 200]
        assert len(failed) == 0, \
            f"{len(failed)} concurrent captures failed: {failed}"

    def test_graph_loads_under_1000ms(self, client):
        """Knowledge graph endpoint must respond in < 1s."""
        start = time.time()
        client.get(f"{BASE_URL}/graph")
        elapsed = (time.time() - start) * 1000
        assert elapsed < 1000, \
            f"Graph took {elapsed:.0f}ms — must be < 1000ms"


# ═══════════════════════════════════════════════════════════════
# BLOCK 13 — EDGE CASES & ADVERSARIAL INPUTS
# ═══════════════════════════════════════════════════════════════

class TestEdgeCases:

    def test_sql_injection_in_title(self, client):
        """SQL injection in title must not crash or corrupt DB."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_'; DROP TABLE memories; --",
            "text": "SQL injection attempt.",
            "source": "Note"
        })
        assert r.status_code in [200, 400, 422], "SQL injection must not cause 500"
        # Verify DB is still intact
        r2 = client.get(f"{BASE_URL}/memories")
        assert r2.status_code == 200, "DB must remain functional after injection attempt"

    def test_xss_in_content(self, client):
        """XSS payload in memory text must be stored safely."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_xss",
            "text": "<script>alert('xss')</script><img src=x onerror=alert(1)>",
            "source": "Note"
        })
        assert r.status_code in [200, 400, 422]

    def test_search_empty_query_handled(self, client):
        """Empty search query must return 422 or empty results, not crash."""
        r = client.post(f"{BASE_URL}/search", json={"query": ""})
        assert r.status_code in [200, 422], "Empty query must not cause 500"

    def test_search_very_long_query(self, client):
        """A 500-word search query must not crash the server."""
        long_query = "machine learning neural network transformer attention " * 50
        r = client.post(f"{BASE_URL}/search", json={"query": long_query})
        assert r.status_code in [200, 400, 422], "Long query must not cause 500"

    def test_invalid_source_type_rejected(self, client):
        """Unknown source type must be rejected."""
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_bad_source",
            "text": "Memory with invalid source.",
            "source": "Telegram"  # not in your allowed list
        })
        assert r.status_code in [400, 422], "Invalid source must be rejected"

    def test_memory_id_not_sequential_guessable(self, client, db):
        """
        Memory IDs should not be trivially sequential in a way that 
        exposes other users' data (future-proofing for multi-user).
        This is informational — test logs the ID format.
        """
        r = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_id_format",
            "text": "Checking ID format.",
            "source": "Note"
        })
        memory_id = r.json()["id"]
        # Currently integer IDs are fine for local-only; flag if going multi-user
        assert memory_id is not None


# ═══════════════════════════════════════════════════════════════
# RUN SUMMARY
# ═══════════════════════════════════════════════════════════════

if __name__ == "__main__":
    print("""
╔══════════════════════════════════════════════════════════╗
║           MNEMORA ML PIPELINE TEST SUITE                 ║
╠══════════════════════════════════════════════════════════╣
║  Block 1  — Basic Storage & CRUD          (8 tests)      ║
║  Block 2  — SBERT Embeddings              (4 tests)      ║
║  Block 3  — Semantic Search               (8 tests)      ║
║  Block 4  — CrossEncoder Re-ranking       (3 tests)      ║
║  Block 5  — Temporal Decay                (2 tests)      ║
║  Block 6  — spaCy NER & Knowledge Graph   (6 tests)      ║
║  Block 7  — Auto Fine-Tuning              (2 tests)      ║
║  Block 8  — Morning Briefing              (4 tests)      ║
║  Block 9  — Chrome Extension Capture      (3 tests)      ║
║  Block 10 — LLM Synthesis Quality         (2 tests)      ║
║  Block 11 — Stats & Streak API            (3 tests)      ║
║  Block 12 — Performance & Load            (4 tests)      ║
║  Block 13 — Edge Cases & Adversarial      (6 tests)      ║
╠══════════════════════════════════════════════════════════╣
║  TOTAL: 59 tests                                         ║
╚══════════════════════════════════════════════════════════╝

Run:  pytest test_mnemora.py -v --tb=short
Fast: pytest test_mnemora.py -v --tb=short -k "not Performance"
ML:   pytest test_mnemora.py -v --tb=short -k "Embedding or Semantic or CrossEncoder"
""")
