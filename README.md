# 🧠 Mnemora: Engineering Collective Intelligence

Mnemora is a passive-capture, local-first memory graph system designed to serve as your digital second brain. It effortlessly captures information from various sources (browser, notes, Slack, emails), builds a localized vector-embedded knowledge graph, and retrieves intelligent, context-aware insights.

---

## 🌟 Key Features

### 1. **Passive Capture & Multi-Source Ingestion**
- **Manual Capture**: Quickly add memories through the sleek React UI via the global `+` button or <kbd>Cmd</kbd> + <kbd>N</kbd>.
- **Chrome Extension**: A custom extension (`chrome-ext/`) passively records browser history, articles, and research after you've engaged with a page for more than 30 seconds.
- **Source Agnostic**: Tag and categorize data natively by source (Browser, Email, Slack, Calendar, Docs, Notes).

### 2. **Local-First Knowledge Graph & AI Processing**
- **Vector Database (LanceDB)**: All captured memories are locally embedded (using `all-MiniLM-L6-v2` via `sentence-transformers`) and stored in a lightweight LanceDB instance for ultra-fast, local semantic search.
- **Entity Extraction (spaCy)**: Each memory runs through NLP pipelines to extract key entities (people, organizations, concepts) and automatically constructs a dynamic knowledge graph.
- **Zero Cloud Lock-in**: Everything from SQLite databases to vector embeddings runs strictly on your machine. You own your data.

### 3. **Intelligent Retrieval (RAG)**
- Mnemora's `Spotlight Search` isn't just keyword-based. It uses **Retrieval-Augmented Generation (RAG)**.
- Query your brain (e.g., *"What was the WiFi password?"*), and Mnemora will semantically search your LanceDB, fetch the nearest context vectors, and utilize an LLM to synthesize a precise answer complete with citations.

### 4. **Morning Briefings & Auto-Tagging**
- **LLM Agnostic**: Plug in any API key (Groq, OpenAI, Gemini) via LiteLLM to unlock advanced features.
- **Morning Briefing**: A daily digest that summarizes your commitments, deadlines, and key research from the last 24 hours.
- **Auto-Tagging**: Mnemora automatically assigns relevant tags to new memories based on their content, ensuring your knowledge base remains perfectly categorized without manual effort.

---

## 🏗️ Architecture Stack

### Backend (`/backend`)
- **Framework**: FastAPI (Python)
- **Primary Database**: SQLite (`memories.db`) for robust, offline-first tabular data storage and relationship mapping.
- **Vector Database**: LanceDB for local similarity search and embedding storage.
- **NLP & Embeddings**: `spaCy` for NER (Named Entity Recognition), `sentence-transformers` for dense embeddings.
- **AI Integration**: `litellm` allows seamless switching between LLM providers (OpenAI, Gemini, Groq, xAI).

### Frontend (`/frontend`)
- **Framework**: React.js built with Vite.
- **Design System**: Glassmorphism aesthetics, custom CSS (`index.css`), Lucide icons, and modern micro-animations.
- **State & Data Fetching**: Decoupled, asynchronous `fetch` calls to ensure the UI remains instantly responsive, even if third-party LLMs hang or rate-limit requests.

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18+)
- Python 3.10+
- (Optional) An API key for Groq, OpenAI, or Gemini for LLM features.

### 1. Start the Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python -m spacy download en_core_web_sm
uvicorn main:app --reload --port 8000
```

### 2. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```
Navigate to `http://localhost:5173/` in your browser.

### 3. Install the Chrome Extension
1. Open Google Chrome and navigate to `chrome://extensions/`
2. Enable **Developer Mode** in the top right.
3. Click **Load unpacked** and select the `chrome-ext/` directory in this repository.

---

## 🛠️ Recent Optimizations
- **Decoupled Architecture**: Frontend data fetching is now highly parallelized. The memory feed renders instantly upon DB retrieval without waiting for external AI endpoints (like the Morning Briefing) to respond.
- **Cache Busting**: Integrated timestamp-based cache busting (`?_t=Date.now()`) to bypass aggressive browser caching and ensure the memory grid updates live.
- **Smart Fallbacks**: If you're offline or your API key expires, Mnemora elegantly degrades to a pure local search experience without crashing.

---

*Designed and engineered by Antigravity & Sai Shashank.*
