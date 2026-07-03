import sqlite3
import json
from datetime import datetime
import os

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "mnemora.db")

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Memories Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        source TEXT NOT NULL,
        url TEXT,
        tags TEXT, -- JSON array of strings
        created_at TEXT NOT NULL
    )
    """)
    
    # 2. Entities Table (for spaCy NER)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS entities (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT UNIQUE NOT NULL,
        label TEXT NOT NULL -- e.g. PERSON, ORG, GPE, PRODUCT
    )
    """)
    
    # 3. Memory-Entity Mapping (Many-to-Many)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS memory_entities (
        memory_id TEXT,
        entity_id INTEGER,
        PRIMARY KEY (memory_id, entity_id),
        FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE,
        FOREIGN KEY (entity_id) REFERENCES entities(id) ON DELETE CASCADE
    )
    """)
    
    # 4. Entity Relations (Knowledge Graph edges)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS entity_relations (
        source_id INTEGER,
        target_id INTEGER,
        weight INTEGER DEFAULT 1,
        PRIMARY KEY (source_id, target_id),
        FOREIGN KEY (source_id) REFERENCES entities(id) ON DELETE CASCADE,
        FOREIGN KEY (target_id) REFERENCES entities(id) ON DELETE CASCADE
    )
    """)
    
    # 5. Access Logs (for temporal importance calculations)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS interaction_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        memory_id TEXT,
        interaction_type TEXT NOT NULL, -- e.g., 'create', 'view', 'cite'
        timestamp TEXT NOT NULL,
        FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
    )
    """)
    
    # 6. Settings / User States (e.g., onboarding status, streak status)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    )
    """)
    
    # 7. Conflicts Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS conflicts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        memory_id_1 TEXT,
        memory_id_2 TEXT,
        description TEXT NOT NULL,
        resolved INTEGER DEFAULT 0,
        FOREIGN KEY (memory_id_1) REFERENCES memories(id) ON DELETE CASCADE,
        FOREIGN KEY (memory_id_2) REFERENCES memories(id) ON DELETE CASCADE
    )
    """)

    try:
        cursor.execute("ALTER TABLE memories ADD COLUMN pinned INTEGER DEFAULT 0")
    except sqlite3.OperationalError:
        pass  # Column exists

    try:
        cursor.execute("ALTER TABLE memories ADD COLUMN last_reviewed_at TEXT")
    except sqlite3.OperationalError:
        pass # Column exists
        
    try:
        cursor.execute("ALTER TABLE memories ADD COLUMN review_interval INTEGER DEFAULT 7")
    except sqlite3.OperationalError:
        pass # Column exists

    cursor.executescript("""
        CREATE TABLE IF NOT EXISTS capture_drafts (
            draft_id       TEXT PRIMARY KEY,
            title          TEXT NOT NULL,
            content        TEXT NOT NULL,
            source         TEXT NOT NULL,
            url            TEXT,
            tags           TEXT DEFAULT '[]',
            embedding_json TEXT NOT NULL,
            created_at     TEXT NOT NULL
        );

        -- Auto-cleanup: delete drafts older than 24 hours
        DELETE FROM capture_drafts
        WHERE created_at < datetime('now', '-1 day');
    """)

    # 9. Reminders Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS reminders (
        id TEXT PRIMARY KEY,
        memory_id TEXT NOT NULL,
        label TEXT NOT NULL,
        due_date TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
    )
    """)

    conn.commit()
    conn.close()

if __name__ == "__main__":
    init_db()
    print("Database initialized successfully at:", DB_PATH)
