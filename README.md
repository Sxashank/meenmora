# Meenmora

A memory for your life, not another chat. Write down what happened, the way you'd say it. Meenmora picks out the promises, people and dates, tells you when a fact has changed, and lets you go back to what you knew on any day.

## How is this different from ChatGPT or Claude?

They remember things too. But their memory exists to make *their* answers better, it stays inside each app, and you mostly get it back by asking. Meenmora is the memory itself, and it sits underneath whichever assistant you use.

| | Chat assistants | Meenmora |
|---|---|---|
| What it's for | Answering you | Keeping your life straight |
| Starts with | An empty chat box | Today: what you owe, what's coming to you, where to be |
| When a fact changes | Usually keeps the latest | Asks which is right, and keeps the old one with its dates |
| The past | Old conversations | A slider: your notes as they stood on that day |
| Answers | Written by a model | Your own sentence, quoted, with the note it came from |
| Where it lives | The company's servers | This browser, or your own computer |
| Other AIs | Separate memories | One memory you can hand to any of them, note by note |

It is not smarter than they are. It won't write an essay or reason about your notes. That's what the hand-over is for.

## Two ways to run it

**In the browser (default build).** No server and no account. Notes sit in IndexedDB, a small language model (`all-MiniLM-L6-v2`, about 23 MB, downloaded once) runs in a worker, and PDFs are read on the device. Answers are quoted from your notes, never written by a model.

**With the backend.** FastAPI, SQLite and LanceDB on your own machine. This adds the Chrome extension, voice notes, reading text from photos, a morning briefing, and written answers through your own Groq, OpenAI, Gemini or xAI key. With a key, the notes used for an answer are sent to that provider.

## What it does

- **Today:** promises you made, promises made to you, and dates, found in plain sentences. Tick them off.
- **Still true?** Old notes about things that change, like prices and plans, come back for a check.
- **Do you remember?** Three small cards a day, spaced further apart each time you get one right, so you remember it yourself.
- **Board:** sticky notes you can drag, pan and pinch. Related notes are tied together.
- **Time slider:** move the board to a past day, and ask questions as of that day.
- **People:** everyone your notes mention, what you know, and what is open between you.
- **Which one is right?** Both versions side by side with the changed words marked.
- **Hand it to an AI:** pick the notes, see the exact text, copy. Notes that look private start unticked.
- **Personal assistant:** connect a model running on your own computer through [Ollama](https://ollama.com). It answers from your notes, names the note behind each fact, and says so when you haven't written something down. Promises it leaves out are listed anyway, because those are found by rule.
- **From your meetings:** my [AI Meeting Assistant](https://github.com/Sxashank/ai-meeting-assistantt) sends promises and decisions straight here. You choose which to keep.
- **Two devices, no account:** move everything in one file locked with your passphrase. The newer version wins, and the older text stays in the note's past.
- PDFs, tags, search, and a full JSON backup you can bring back.

Promises, dates and people are found with written rules in English, so unusual phrasing can be missed. The time slider and restoring a backup are in the browser version only.

## Use it from Claude and other AI apps

With the backend running, `backend/mcp_server.py` lets any app that supports MCP search and save memories. Add this to that app's MCP settings:

```json
{"mcpServers": {"meenmora": {"command": "python", "args": ["C:/path/to/meenmora/backend/mcp_server.py"]}}}
```

It has no extra dependencies. Notes that look private are held back. What it does return goes to that AI app.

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

## How well does it find things?

Tested on [LongMemEval-S](https://github.com/xiaowu0162/LongMemEval) (ICLR 2025). Each question has one or more answers hidden in about 48 past conversations. On 109 questions, spread over all six types:

| Search | Right conversation first | In the top five | Every part in the top five |
|---|---|---|---|
| **Meenmora** | **89.9%** | **98.2%** | **92.7%** |
| Meaning only | 85.3% | 97.2% | 87.2% |
| Words only | 74.3% | 86.2% | 74.3% |

This measures finding the right notes, not the written answer, so it can't be compared with the answer scores other memory tools publish. With 109 questions, a gap of a few points could be chance. A cleverer ranking I tried did no better, so I left it out. To repeat it, see `frontend/bench`.

## The assistant and your privacy

The model runs on your computer and reads only the notes found for your question. To use it from a hosted copy of Meenmora, start Ollama with `OLLAMA_ORIGINS` set to that site's address. Small models still make mistakes, so check the note shown under the answer.

## How contradictions are found

Each new note is compared by meaning with the closest saved one. In a small check with this model, the same fact with a changed detail scored 0.82 to 0.98, and different facts scored 0.12 to 0.73, so the line is at 0.78. It can still ask about two notes that are both true, which is why "keep both" is always there.

## Tests

```bash
cd frontend && npm test
cd backend && pytest test_find_conflict.py test_conflict_resolution.py test_mcp_server.py
```

## Deploy

Import the repository in Vercel and set the root directory to `frontend`. No environment variables are needed for the browser version.

Made by Sai Shashank.
