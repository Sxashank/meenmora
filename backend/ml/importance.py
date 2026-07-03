import math
from datetime import datetime, timezone
from database import get_db_connection

SOURCE_WEIGHTS = {
    "Calendar": 1.3,
    "Slack": 1.2,
    "Email": 1.1,
    "Docs": 1.0,
    "Note": 1.0,
    "Browser": 0.9,
}

DECAY_LAMBDA = math.log(2) / 48.0  # Half-life of 48 hours

def calculate_single_score(created_at: str, view_count: int, cite_count: int, source: str, now: datetime) -> float:
    try:
        created = datetime.fromisoformat(created_at.replace("Z", "+00:00"))
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
    except ValueError:
        created = now
    age_hours = (now - created).total_seconds() / 3600.0
    recency_score = math.exp(-DECAY_LAMBDA * max(0, age_hours))

    interactions = view_count + (cite_count * 2.0)
    freq_score = min(1.0, math.log1p(interactions) / 5.0)

    src_weight = SOURCE_WEIGHTS.get(source, 1.0)
    return round((0.6 * recency_score + 0.4 * freq_score) * src_weight, 4)

def calculate_importance_scores() -> list:
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute(
        """SELECT m.id, m.title, m.content, m.source, m.created_at, m.tags,
                  (SELECT COUNT(*) FROM interaction_logs l
                   WHERE l.memory_id = m.id AND l.interaction_type = 'view') AS view_count,
                  (SELECT COUNT(*) FROM interaction_logs l
                   WHERE l.memory_id = m.id AND l.interaction_type = 'cite') AS cite_count
           FROM memories m"""
    )
    memories = [dict(r) for r in cursor.fetchall()]
    conn.close()

    if not memories:
        return []

    now = datetime.now(timezone.utc)
    scored = []

    for m in memories:
        m["importance_score"] = calculate_single_score(m["created_at"], m["view_count"], m["cite_count"], m["source"], now)
        scored.append(m)

    scored.sort(key=lambda x: x["importance_score"], reverse=True)
    return scored

def get_importance_scores(memory_ids: list) -> dict:
    if not memory_ids:
        return {}
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    placeholders = ",".join(["?"] * len(memory_ids))
    query = f"""
        SELECT m.id, m.source, m.created_at,
               (SELECT COUNT(*) FROM interaction_logs l
                WHERE l.memory_id = m.id AND l.interaction_type = 'view') AS view_count,
               (SELECT COUNT(*) FROM interaction_logs l
                WHERE l.memory_id = m.id AND l.interaction_type = 'cite') AS cite_count
        FROM memories m WHERE m.id IN ({placeholders})
    """
    cursor.execute(query, memory_ids)
    rows = cursor.fetchall()
    conn.close()
    
    now = datetime.now(timezone.utc)
    scores = {}
    for r in rows:
        scores[r["id"]] = calculate_single_score(r["created_at"], r["view_count"], r["cite_count"], r["source"], now)
        
    return scores
