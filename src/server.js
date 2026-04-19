import express from "express";
import cors from "cors";
import pkg from "pg";
import { OllamaEmbeddings } from "@langchain/community/embeddings/ollama";
import { Ollama } from "@langchain/community/llms/ollama";

import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const { Pool } = pkg;
const app = express();
app.use(cors());
app.use(express.json());

// Serve the UI
app.use(express.static(__dirname));

// Use Pool instead of Client (handles multiple requests)
const pool = new Pool({
  connectionString: "postgresql://localhost:5432/ragdb",
});

const embeddings = new OllamaEmbeddings({
  model: "nomic-embed-text",
});

const model = new Ollama({
  model: "llama3",
});

// ─── GET /health ─────────────────────────────────────────
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", db: "connected", llm: "ollama" });
  } catch (err) {
    res.status(500).json({ status: "error", message: err.message });
  }
});

// ─── POST /ingest ─────────────────────────────────────────
// Body: { "text": "Your document content here" }
app.post("/ingest", async (req, res) => {
  const { text } = req.body;

  if (!text) {
    return res.status(400).json({ error: "text field is required" });
  }

  try {
    const vector = await embeddings.embedQuery(text);
    await pool.query(
      "INSERT INTO documents (content, embedding) VALUES ($1, $2)",
      [text, JSON.stringify(vector)]
    );
    res.json({ success: true, message: "Document ingested successfully" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /ask ────────────────────────────────────────────
// Body: { "question": "What is RAG?" }
app.post("/ask", async (req, res) => {
  const { question } = req.body;

  if (!question) {
    return res.status(400).json({ error: "question field is required" });
  }

  try {
    // Step 1 — Embed the question
    const queryVector = await embeddings.embedQuery(question);

    // Step 2 — Retrieve top 3 relevant chunks from pgvector
    const result = await pool.query(
      `SELECT content, embedding <-> $1 AS distance
       FROM documents
       ORDER BY distance
       LIMIT 3`,
      [JSON.stringify(queryVector)]
    );

    if (result.rows.length === 0) {
      return res.json({ answer: "No relevant documents found.", sources: [] });
    }

    const sources = result.rows.map((r) => ({
      content: r.content,
      distance: parseFloat(r.distance).toFixed(4),
    }));

    // Step 3 — Build prompt and call LLM
    const context = sources.map((s) => s.content).join("\n");
    const prompt = `Answer based only on this context:
${context}

Question: ${question}
Answer:`;

    const answer = await model.invoke(prompt);

    res.json({ answer, sources });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Start server ─────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`RAG API running at http://localhost:${PORT}`);
  console.log(`  GET  /health`);
  console.log(`  POST /ingest`);
  console.log(`  POST /ask`);
});