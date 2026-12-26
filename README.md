# Meenmora

Notes you can ask questions. Write something down once, ask for it later in your own words, and get the sentence that answers you, with the note it came from. When a new note contradicts an old one, Meenmora stops and asks which is right.

## Two ways to run it

**In the browser (default build).** No server and no account. Notes sit in IndexedDB, a small language model (`all-MiniLM-L6-v2`, about 23 MB, downloaded once) runs in a worker, and PDFs are read on the device. Answers are quoted from your notes, never written by a model.

**With the backend.** FastAPI, SQLite and LanceDB on your own machine. This adds the Chrome extension, voice notes, reading text from photos, a morning briefing, and written answers through your own Groq, OpenAI, Gemini or xAI key. With a key, the notes used for an answer are sent to that provider.

## What it does

- A board of sticky notes: drag, pan and pinch. Notes on the same subject are tied together.
- Ask a question and the notes that answer it light up.
- "Which one is right?" shows both versions side by side with the changed words marked.
- PDFs are split into parts and stay together as one stack on the board.
- Tags are suggested from notes you already have. Pin, edit, delete, filter, export to Markdown or JSON.

## Run it

Browser only:

```bash
cd frontend
npm install
npm run build
npm run preview
```

With the backend (`npm run dev` talks to it through `/api`):

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python -m spacy download en_core_web_sm
uvicorn main:app --port 8000
```

```bash
cd frontend
npm install
npm run dev
```

For the extension, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `chrome-ext/`.

## How contradictions are found

Each new note is compared by meaning with the closest saved one. In a small check with this model, the same fact with a changed detail scored 0.82 to 0.98, and different facts scored 0.12 to 0.73, so the line is at 0.78. It can still ask about two notes that are both true, which is why "keep both" is always there.

## Tests

```bash
cd frontend && npm test
cd backend && pytest test_find_conflict.py test_conflict_resolution.py
```

## Deploy

Import the repository in Vercel and set the root directory to `frontend`. No environment variables are needed for the browser version.

Made by Sai Shashank.
