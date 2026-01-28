

# Project Name: NeuralDrive (Placeholder)

**Vision:** An open-source, AI-native workspace where data is not just stored, but *alive*. Documents are self-organizing, self-updating, and actionable agents.

---

## 1. Core Concepts & Pillars

### A. The "Liquid" File System

Unlike Google Drive, where a file is a static object, in NeuralDrive, every file is immediately **chunked, embedded, and indexed** into a Vector Database.

* **Universal Ingestion:** Supports PDF, DOCX, CSV/XLSX, Markdown, Audio (transcribed), and connected APIs (Notion, Slack dumps).
* **Visual Structure:** Standard folder hierarchies exist for human comfort, but the AI sees the data as a graph (connecting a client brief in Folder A to a budget sheet in Folder B automatically).

### B. Context-Aware Generation (The "Writer")

The creation engine is not just a text box; it is a context-aware editor.

* **Dynamic Context:** You don't just prompt "Write a post." You select specific source folders or data connectors.
* **Template Engine:** Users upload structural templates (e.g., "SaaS Sales Deck," "Quarterly Report"). The AI maps raw data (Excel/JSON) into these templates.

### C. Agentic Workflows (The "Doer")

This is the "better Google Cloud" aspect. You move from *passive* storage to *active* management.

* **Triggers:** "On File Upload," "On Schedule (Every Monday)," "On Data Change."
* **Actions:** Reorganize files, generate summaries, create new assets, send emails.

---

## 2. Feature Specification

### Module 1: The Knowledge Graph (Storage & Retrieval)

* **Instant RAG:** As soon as a file hits the server, a background worker processes it.
* **"Talk to your Drive":** A global search bar that answers questions across all files.
* *User Query:* "What was the revenue for Client X last year?"
* *System:* Scans `Client_X_Invoices.xlsx` and `Contract.pdf` to give a synthesized answer.


* **Source Citation:** Every AI claim links back to the specific file and page number.

### Module 2: The Document Factory (Creation)

* **Canvas Interface:** A block-based editor (like Notion) but with a "Magic Sidebar."
* **Data-to-Doc:**
* *Input:* Upload a CSV of sales data.
* *Command:* "Create a Q3 report using the 'Executive Summary' template."
* *Output:* A formatted document with charts (using a charting library) and text analysis.


* **Web Browsing:** The AI can browse the web to fact-check or enrich documents (e.g., "Add a section on competitor pricing" -> AI scrapes competitor sites).

### Module 3: Automation & Agents

* **The Janitor Agent:** An agent that runs weekly. It analyzes the "Unsorted" folder and moves files to the correct client folders based on content analysis, tagging them automatically.
* **The Brief-to-Deck Agent:**
1. User uploads `brief.docx`.
2. Trigger fires.
3. AI extracts key points.
4. AI generates slide content.
5. AI outputs a `.pptx` or a web-based presentation.



---

## 3. Technical Architecture (The Stack)

Since this is Open Source, the stack should be modern, containerized, and accessible.

### Backend

* **Language:** Python (FastAPI or Django Ninja) - Essential for AI libraries.
* **Orchestration:** **LangChain** or **LlamaIndex** (for RAG and Agent management).
* **Task Queue:** **Celery + Redis** (Crucial for handling heavy file parsing and scheduled agents without freezing the UI).

### Database Layer

* **Relational:** PostgreSQL (User data, file metadata, permissions).
* **Vector Store:** **pgvector** (Keep it simple by using Postgres for vectors too) or **Qdrant** (for high performance).
* **Blob Storage:** S3 / MinIO (for storing the actual files).

### Frontend

* **Framework:** Next.js (React) + TypeScript.
* **Editor:** **Tiptap** or **ProseMirror** (headless editors that allow AI to inject content easily).
* **State Management:** TanStack Query.

### AI Model Support (LLM Agnostic)

To be truly Open Source, it must support:

* **Ollama / LocalAI:** For running Llama 3 or Mistral locally (privacy focused).
* **OpenAI / Anthropic API:** For users who want cloud performance.

---

## 4. User Experience: A "Day in the Life"

1. **Ingestion:** You drag and drop a chaotic folder of 50 PDFs and 10 Excel sheets regarding a "Project Alpha" into the platform.
2. **Processing:** You see a status bar: *Reading... Indexing... Understanding...*
3. **Organization:** You click "Auto-Organize." The AI creates subfolders: *Legal*, *Financials*, *Creative*. It moves the files accordingly.
4. **Creation:** You type `/generate` in a new doc. You select the "Project Alpha" folder as context. You ask: "Draft a kickoff email to the team based on the timelines in the legal contracts and the budget in the excel sheets."
5. **Result:** The AI writes the email, citing the specific PDF clause for the deadline and the specific cell in Excel for the budget cap.

---

## 5. Potential Challenges to Solve

1. **Hallucinations:** When generating documents from Excel, the AI must be rigorous. You may need a "Code Interpreter" (Python sandbox) to do actual math rather than letting the LLM guess the numbers.
2. **Permissions:** If I share a generated doc with a coworker, but they don't have access to the source Excel file, how does the RAG handle that? (The system must respect permissions at the chunk level).
3. **Latency:** RAG over large datasets is slow. You will need aggressive caching and speculative pre-fetching.

---
