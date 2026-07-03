"""
ML Module 2: spaCy Named Entity Recognition → Knowledge Graph
=================================================================
Every time you save a memory, spaCy reads the text and extracts:
  - PERSON → "Rahul", "Sarah", "Elon Musk"
  - ORG    → "Stripe", "Google", "YC"
  - GPE    → "San Francisco", "India"
  - PRODUCT, EVENT, LAW, WORK_OF_ART, etc.

These entities become NODES in a graph.
When two entities appear in the same memory, an EDGE is created between them.
The more memories they share, the stronger (heavier) the edge.

This builds a fully personalized knowledge graph over time:
  Rahul ──── UI handoff ──── Friday
  Stripe ─── payments ────── Paddle
  Series A ─ budget ─────── Sarah

The graph powers:
  1. "Related memories" links on each card (memories sharing entities)
  2. The interactive D3 force graph in the UI
"""

import spacy
from database import get_db_connection
import threading


class KnowledgeGraphBuilder:
    _instance = None
    _lock = threading.Lock()

    def __new__(cls):
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    cls._instance = super(KnowledgeGraphBuilder, cls).__new__(cls)
                    print("[Graph] Loading spaCy model: en_core_web_sm ...")
                    try:
                        cls._instance.nlp = spacy.load("en_core_web_sm")
                    except OSError:
                        print("[Graph] Model not found — downloading en_core_web_sm ...")
                        from spacy.cli import download
                        download("en_core_web_sm")
                        cls._instance.nlp = spacy.load("en_core_web_sm")
                    print("[Graph] OK: spaCy model ready.")
        return cls._instance

    def extract_and_link_entities(self, memory_id: str, content: str):
        """
        Step 1: Run NER on the memory content.
        Step 2: Upsert each entity into the entities table.
        Step 3: Create memory↔entity links.
        Step 4: Increment co-occurrence edge weight between entity pairs.
        """
        ALLOWED_LABELS = {"ORG", "PERSON", "GPE", "PRODUCT", "EVENT", "WORK_OF_ART", "LAW"}
        doc = self.nlp(content)

        extracted = set()
        
        # 1. Standard Named Entities (lowercased)
        for ent in doc.ents:
            if ent.label_ in ALLOWED_LABELS and len(ent.text.strip()) > 1:
                extracted.add((ent.text.strip().lower(), ent.label_))
                
        # 2. Noun Chunks (Concepts)
        # Filter out pronouns and generic stop words
        STOP_WORDS = {"i", "me", "my", "myself", "we", "our", "ours", "ourselves", "you", "your", "yours", 
                      "he", "him", "his", "she", "her", "hers", "it", "its", "they", "them", "their", "theirs",
                      "this", "that", "these", "those", "a", "an", "the", "some", "any"}
                      
        for chunk in doc.noun_chunks:
            if chunk.root.pos_ != "PRON":
                # Clean the chunk by removing leading determiners/pronouns
                words = [token.text.lower() for token in chunk if token.text.lower() not in STOP_WORDS]
                cleaned_text = " ".join(words).strip()
                if len(cleaned_text) > 2:
                    extracted.add((cleaned_text, "CONCEPT"))

        extracted = list(extracted)

        if not extracted:
            return

        conn = get_db_connection()
        cursor = conn.cursor()
        entity_ids = []

        for name, label in extracted:
            # Upsert entity
            cursor.execute(
                "INSERT INTO entities (name, label) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET label=excluded.label",
                (name, label)
            )
            cursor.execute("SELECT id FROM entities WHERE name = ?", (name,))
            eid = cursor.fetchone()["id"]
            entity_ids.append(eid)

            # Link this memory to this entity
            cursor.execute(
                "INSERT OR IGNORE INTO memory_entities (memory_id, entity_id) VALUES (?, ?)",
                (memory_id, eid)
            )

        # Build co-occurrence edges (undirected: source_id < target_id always)
        for i in range(len(entity_ids)):
            for j in range(i + 1, len(entity_ids)):
                src, tgt = min(entity_ids[i], entity_ids[j]), max(entity_ids[i], entity_ids[j])
                cursor.execute(
                    """INSERT INTO entity_relations (source_id, target_id, weight)
                       VALUES (?, ?, 1)
                       ON CONFLICT(source_id, target_id) DO UPDATE SET weight = weight + 1""",
                    (src, tgt)
                )

        conn.commit()
        conn.close()

    def remove_memory_from_graph(self, memory_id: str):
        """
        Removes all graph links for a memory (used during edits/deletes).
        To be mathematically pure we should decrement edges, but for speed we just drop memory_entities.
        """
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM memory_entities WHERE memory_id = ?", (memory_id,))
        conn.commit()
        conn.close()

    def get_related_memories(self, memory_id: str, limit: int = 3) -> list:
        """
        Find memories that share the most entities with a given memory.
        Powers the "Related memories" section on every card.
        """
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """SELECT m.id, m.title, m.source, COUNT(me2.entity_id) AS shared
               FROM memory_entities me1
               JOIN memory_entities me2 ON me1.entity_id = me2.entity_id
               JOIN memories m ON me2.memory_id = m.id
               WHERE me1.memory_id = ? AND m.id != ?
               GROUP BY m.id
               ORDER BY shared DESC, m.created_at DESC
               LIMIT ?""",
            (memory_id, memory_id, limit)
        )
        related = [dict(r) for r in cursor.fetchall()]
        conn.close()
        return related

    def build_networkx_graph(self) -> dict:
        """
        Returns the full entity graph as a D3-compatible JSON:
        { nodes: [{id, name, label}], links: [{source, target, weight}] }
        """
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute("SELECT id, name, label FROM entities")
        nodes = [{"id": str(r["id"]), "name": r["name"], "label": r["label"]} for r in cursor.fetchall()]

        cursor.execute(
            """SELECT r.source_id, r.target_id, r.weight,
                      e1.name AS source_name, e2.name AS target_name
               FROM entity_relations r
               JOIN entities e1 ON r.source_id = e1.id
               JOIN entities e2 ON r.target_id = e2.id"""
        )
        links = [
            {"source": str(r["source_id"]), "target": str(r["target_id"]),
             "weight": r["weight"], "sourceName": r["source_name"], "targetName": r["target_name"]}
            for r in cursor.fetchall()
        ]

        conn.close()
        return {"nodes": nodes, "links": links}


# Singleton accessor
_graph_instance = None

def get_graph_builder() -> KnowledgeGraphBuilder:
    global _graph_instance
    if _graph_instance is None:
        _graph_instance = KnowledgeGraphBuilder()
    return _graph_instance
