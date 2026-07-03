import lancedb
import os
import pyarrow as pa

LANCE_DB_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lancedb_data")

def get_vector_table():
    db = lancedb.connect(LANCE_DB_DIR)
    
    # Define PyArrow schema for 768-dimension vectors (all-MiniLM-L6-v2)
    schema = pa.schema([
        ("id", pa.string()),
        ("vector", pa.list_(pa.float32(), 384)),
        ("text", pa.string()),
        ("title", pa.string()),
        ("source", pa.string())
    ])
    
    table_name = "memories"
    if table_name in db.table_names():
        return db.open_table(table_name)
    else:
        return db.create_table(table_name, schema=schema)

def add_memory_vector(memory_id: str, vector: list, text: str, title: str, source: str):
    table = get_vector_table()
    
    # Insert or overwrite data
    # LanceDB doesn't have native primary keys, so we search and delete existing if any, then append
    table.delete(f"id = '{memory_id}'")
    
    data = [{
        "id": memory_id,
        "vector": vector,
        "text": text,
        "title": title,
        "source": source
    }]
    table.add(data)

def delete_memory_vector(memory_id: str):
    table = get_vector_table()
    table.delete(f"id = '{memory_id}'")

def search_vector_db(query_vector: list, limit: int = 5):
    table = get_vector_table()
    # Perform vector search
    results = table.search(query_vector).metric("cosine").limit(limit).to_list()
    return results
