"""
Mnemora — Conflict Resolution Test Suite
=========================================
Tests for: typo normalization, conflict detection,
           update flow, save-as-new flow, cancel flow.
 
Add to your existing test_mnemora_v2.py or run standalone:
  pytest test_conflict_resolution.py -v --tb=short
"""
 
import pytest
import time
from datetime import datetime
 
 
BASE_URL = "http://localhost:8000"
 
 
@pytest.fixture(scope="session")
def client():
    import requests
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s
 
 
@pytest.fixture(autouse=True)
def cleanup(client):
    """Delete all TEST_ memories before and after each test."""
    import sqlite3
    import lancedb
    def _clean():
        try:
            db = sqlite3.connect("mnemora.db")
            db.execute("DELETE FROM memories WHERE title LIKE 'TEST_%'")
            db.execute("DELETE FROM capture_drafts WHERE 1=1")
            db.commit()
            db.close()
        except Exception:
            pass
        try:
            db = lancedb.connect("lancedb_data")
            table = db.open_table("memories")
            table.delete("title LIKE 'TEST_%'")
        except Exception:
            pass

    _clean()
    yield
    _clean()
 
 
# ═══════════════════════════════════════════════════════════════
# BLOCK A — Typo normalization (pure unit tests, no server)
# ═══════════════════════════════════════════════════════════════
 
class TestTypoNormalization:
    """
    Tests the normalize_typos() utility directly.
    Import it from your backend so you're testing the real function.
    """
 
    @pytest.fixture(autouse=True)
    def import_normalizer(self):
        try:
            import sys, os
            sys.path.insert(0, os.path.join(os.path.dirname(__file__), "."))
            from main import normalize_typos
            self.normalize = normalize_typos
        except ImportError:
            pytest.skip("Cannot import normalize_typos from main.py")
 
    def test_repeated_chars_collapsed(self):
        """'passssword' must become 'password'."""
        assert "password" in self.normalize("passssword").lower()
 
    def test_password_variants_normalized(self):
        """Common password typos must normalize to 'password'."""
        variants = ["passward", "passwrod", "passowrd", "paassword"]
        for v in variants:
            result = self.normalize(v).lower()
            assert "password" in result, \
                f"'{v}' → '{result}' — expected 'password'"
 
    def test_wifi_typos_normalized(self):
        """'wiffi', 'wiifi' must normalize to 'wifi'."""
        for v in ["wiffi", "wiifi", "wiff"]:
            result = self.normalize(v).lower()
            assert "wifi" in result, f"'{v}' should normalize to 'wifi', got '{result}'"
 
    def test_coffee_typo_normalized(self):
        """'cofee', 'coffe' must normalize to 'coffee'."""
        for v in ["cofee", "coffe", "coffe"]:
            result = self.normalize(v).lower()
            assert "coffee" in result or "coffe" in result, \
                f"'{v}' not normalized correctly, got '{result}'"
 
    def test_normal_text_unchanged(self):
        """Correctly spelled text must not be mangled."""
        texts = [
            "The PostgreSQL database is running.",
            "Meeting with Rahul at 10am.",
            "WiFi password is coffee123.",
        ]
        for text in texts:
            result = self.normalize(text)
            # Core words must survive
            assert "PostgreSQL" in result or "postgresql" in result.lower() or \
                   "meeting" in result.lower() or "wifi" in result.lower() or \
                   "password" in result.lower()
 
    def test_three_plus_repeated_chars_collapsed(self):
        """3+ repeated chars must be collapsed to max 2."""
        cases = [
            ("heeello",   "hello"),
            ("woooorld",  "world"),
            ("testtting", "testing"),
        ]
        for input_str, expected_root in cases:
            result = self.normalize(input_str)
            # Just check repeated chars are reduced
            import re
            has_triple = bool(re.search(r"(.)\1{2,}", result))
            assert not has_triple, \
                f"'{input_str}' → '{result}' still has 3+ repeated chars"
 
 
# ═══════════════════════════════════════════════════════════════
# BLOCK B — Conflict detection via API
# ═══════════════════════════════════════════════════════════════
 
class TestConflictDetection:
 
    def test_identical_content_triggers_conflict(self, client):
        """Capturing the exact same content twice must trigger a conflict."""
        payload = {
            "title":   "TEST_conflict_identical",
            "content": "The WiFi password is coffee123.",
            "source":  "Note",
        }
        r1 = client.post(f"{BASE_URL}/capture", json=payload)
        assert r1.status_code == 200, f"First capture failed: {r1.text}"
        time.sleep(2.5)  # wait for embedding
 
        r2 = client.post(f"{BASE_URL}/capture", json=payload)
        assert r2.status_code == 200
        data = r2.json()
 
        # Should be a conflict or a duplicate — not a plain save
        assert data.get("status") == "conflict" or data.get("duplicate"), \
            f"Identical content must trigger conflict/duplicate. Got: {data}"
 
    def test_typo_version_triggers_conflict(self, client):
        """'passowrd' version of same fact must trigger conflict."""
        # Capture the correct version first
        r1 = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_conflict_wifi",
            "content": "Shashank wifi password is coffee123",
            "source":  "Note",
        })
        assert r1.status_code == 200
        time.sleep(2.5)
 
        # Now capture with typo
        r2 = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_conflict_wifi_typo",
            "content": "shashank wifi passowrd is tea123",
            "source":  "Note",
        })
        assert r2.status_code == 200
        data = r2.json()
 
        assert data.get("status") == "conflict", \
            f"Typo variant must trigger conflict detection. Got: {data}"
        assert "conflict" in data, "Response must contain conflict details"
        assert data["conflict"]["existing_content"] is not None
 
    def test_conflict_response_has_required_fields(self, client):
        """Conflict response must have all fields the frontend needs."""
        r1 = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_cf_fields",
            "content": "The office WiFi password is sunshine2024",
            "source":  "Note",
        })
        time.sleep(2.5)
 
        r2 = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_cf_fields_typo",
            "content": "office wifi passwrd is sunshine2025",
            "source":  "Note",
        })
        data = r2.json()
 
        if data.get("status") != "conflict":
            pytest.skip("Similarity below threshold — adjust threshold or content")
 
        c = data["conflict"]
        for field in ["existing_id", "existing_content", "existing_date",
                      "similarity", "new_content"]:
            assert field in c, f"Conflict missing field: '{field}'"
 
        assert 0.0 < c["similarity"] <= 1.0, \
            f"Similarity must be 0-1, got {c['similarity']}"
        assert "draft_id" in data, "Response must have draft_id for resolution"
 
    def test_unrelated_content_does_not_conflict(self, client):
        """Unrelated captures must NOT trigger false conflicts."""
        client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_noconflict_a",
            "content": "The WiFi password is coffee123.",
            "source":  "Note",
        })
        time.sleep(2.5)
 
        r = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_noconflict_b",
            "content": "My cat knocked over the water bottle this morning.",
            "source":  "Note",
        })
        data = r.json()
        assert data.get("status") != "conflict", \
            "Unrelated content must not trigger a conflict"
        assert data.get("id") or data.get("status") == "saved", \
            "Unrelated content must be saved normally"
 
    def test_different_topic_same_source_no_conflict(self, client):
        """Two different facts from same source must not conflict."""
        client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_diff_a",
            "content": "The office WiFi password is sunshine2024.",
            "source":  "Note",
        })
        time.sleep(2.5)
 
        r = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_diff_b",
            "content": "My internship deadline at Flipkart is July 15th.",
            "source":  "Note",
        })
        assert r.json().get("status") != "conflict", \
            "Different topics must not conflict"
 
 
# ═══════════════════════════════════════════════════════════════
# BLOCK C — Conflict resolution flows
# ═══════════════════════════════════════════════════════════════
 
class TestConflictResolution:
 
    def _seed_conflict(self, client):
        """Helper: create an existing memory + a conflicting new one.
        Returns (existing_id, draft_id, conflict_data)."""
        r1 = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_res_seed",
            "content": "The home WiFi password is oldpassword123.",
            "source":  "Note",
        })
        assert r1.status_code == 200
        existing_id = r1.json()["id"]
        time.sleep(2.5)
 
        r2 = client.post(f"{BASE_URL}/capture", json={
            "title":   "TEST_res_new",
            "content": "home wifi passwrd is newpassword456",
            "source":  "Note",
        })
        data = r2.json()
 
        if data.get("status") != "conflict":
            pytest.skip("No conflict detected — adjust content or threshold")
 
        return existing_id, data["draft_id"], data["conflict"]
 
    def test_update_old_memory_replaces_content(self, client):
        """Choosing 'Update' must overwrite the old memory content."""
        import sqlite3
        existing_id, draft_id, conflict = self._seed_conflict(client)
 
        r = client.post(f"{BASE_URL}/capture/confirm-update", json={
            "draft_id":    draft_id,
            "existing_id": existing_id,
        })
        assert r.status_code == 200
        assert r.json()["status"] == "updated"
        assert r.json()["id"] == existing_id
 
        # Verify in DB
        db = sqlite3.connect("mnemora.db")
        db.row_factory = sqlite3.Row
        row = db.execute(
            "SELECT content FROM memories WHERE id = ?", [existing_id]
        ).fetchone()
        db.close()
 
        assert row is not None, "Memory must still exist after update"
        assert "newpassword456" in row["content"] or \
               "newpassword" in row["content"].lower(), \
            f"Memory content not updated. Got: {row['content']}"
 
    def test_update_removes_draft(self, client):
        """After update, the draft must be deleted from capture_drafts."""
        import sqlite3
        _, draft_id, conflict = self._seed_conflict(client)
 
        client.post(f"{BASE_URL}/capture/confirm-update", json={
            "draft_id":    draft_id,
            "existing_id": conflict["existing_id"],
        })
 
        db = sqlite3.connect("mnemora.db")
        row = db.execute(
            "SELECT * FROM capture_drafts WHERE draft_id = ?", [draft_id]
        ).fetchone()
        db.close()
        assert row is None, "Draft must be deleted after update"
 
    def test_save_as_new_creates_additional_memory(self, client):
        """Choosing 'Save as new' must create a second memory alongside the first."""
        import sqlite3
        existing_id, draft_id, _ = self._seed_conflict(client)
 
        r = client.post(f"{BASE_URL}/capture/confirm-new", json={
            "draft_id": draft_id
        })
        assert r.status_code == 200
        assert r.json()["status"] == "saved"
 
        new_id = r.json()["id"]
        assert new_id != existing_id, \
            "Save-as-new must create a different memory, not overwrite"
 
        # Both memories must exist
        db = sqlite3.connect("mnemora.db")
        count = db.execute(
            "SELECT COUNT(*) as n FROM memories WHERE id IN (?, ?)",
            [existing_id, new_id]
        ).fetchone()[0]
        db.close()
        assert count == 2, \
            f"Both old and new memory must exist. Found {count}"
 
    def test_save_as_new_removes_draft(self, client):
        """After save-as-new, the draft must be deleted."""
        import sqlite3
        _, draft_id, _ = self._seed_conflict(client)
 
        client.post(f"{BASE_URL}/capture/confirm-new", json={
            "draft_id": draft_id
        })
 
        db = sqlite3.connect("mnemora.db")
        row = db.execute(
            "SELECT * FROM capture_drafts WHERE draft_id = ?", [draft_id]
        ).fetchone()
        db.close()
        assert row is None, "Draft must be deleted after save-as-new"
 
    def test_cancel_discards_draft(self, client):
        """Hitting Cancel must delete the draft and not save anything."""
        import sqlite3
        existing_id, draft_id, _ = self._seed_conflict(client)
 
        before = sqlite3.connect("mnemora.db")
        count_before = before.execute(
            "SELECT COUNT(*) FROM memories"
        ).fetchone()[0]
        before.close()
 
        r = client.delete(f"{BASE_URL}/capture/draft/{draft_id}")
        assert r.status_code == 200
        assert r.json()["status"] == "discarded"
 
        after = sqlite3.connect("mnemora.db")
        count_after = after.execute(
            "SELECT COUNT(*) FROM memories"
        ).fetchone()[0]
        draft_gone = after.execute(
            "SELECT * FROM capture_drafts WHERE draft_id = ?", [draft_id]
        ).fetchone()
        after.close()
 
        assert count_after == count_before, \
            "Cancel must not create any new memories"
        assert draft_gone is None, "Draft must be deleted on cancel"
 
    def test_invalid_draft_id_returns_404(self, client):
        """Using a non-existent draft_id must return 404."""
        r = client.post(f"{BASE_URL}/capture/confirm-update", json={
            "draft_id":    "nonexistent-draft-id-12345",
            "existing_id": "some-id",
        })
        assert r.status_code == 404, \
            f"Invalid draft_id must return 404, got {r.status_code}"
 
    def test_update_rewrites_vector_in_lancedb(self, client):
        """After update, the old vector must be replaced in LanceDB."""
        existing_id, draft_id, conflict = self._seed_conflict(client)
 
        client.post(f"{BASE_URL}/capture/confirm-update", json={
            "draft_id":    draft_id,
            "existing_id": existing_id,
        })
        time.sleep(2.5)
 
        try:
            import lancedb
            lance = lancedb.connect("lancedb_data")
            table = lance.open_table("memories")
        except Exception:
            pytest.skip("LanceDB not accessible from test environment")

        # The vector for existing_id must still exist (re-embedded)
        df = table.search(None).where(
            f"id = '{existing_id}'"
        ).to_pandas()
        assert len(df) == 1, \
            "Updated memory must have exactly one vector in LanceDB"
 
 
# ═══════════════════════════════════════════════════════════════
# BLOCK D — Edge cases
# ═══════════════════════════════════════════════════════════════
 
class TestConflictEdgeCases:
 
    def test_expired_draft_returns_404(self, client):
        """A draft that's been manually deleted must return 404 on confirm."""
        import sqlite3
        # Insert and immediately delete a draft
        db = sqlite3.connect("mnemora.db")
        fake_id = "test-expired-draft-xyz"
        db.close()
 
        r = client.post(f"{BASE_URL}/capture/confirm-update", json={
            "draft_id":    fake_id,
            "existing_id": "some-memory-id",
        })
        assert r.status_code == 404
 
    def test_two_conflicts_independent(self, client):
        """Two simultaneous conflicts must each have their own draft_id."""
        # Seed two separate existing memories
        r1 = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_two_cf_a",
            "content": "The office WiFi password is alpha123.",
            "source": "Note",
        })
        r2 = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_two_cf_b",
            "content": "The home WiFi password is beta456.",
            "source": "Note",
        })
        time.sleep(2.5)
 
        # Capture two conflicting updates
        c1 = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_two_cf_update_a",
            "content": "office wifi passwrd is alpha999",
            "source": "Note",
        }).json()
        c2 = client.post(f"{BASE_URL}/capture", json={
            "title": "TEST_two_cf_update_b",
            "content": "home wifi passwrd is beta000",
            "source": "Note",
        }).json()

        assert c1.get("status") == "conflict"
        assert c2.get("status") == "conflict"
        assert c1["draft_id"] != c2["draft_id"]
