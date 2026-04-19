import pkg from "pg";
import { OllamaEmbeddings } from "@langchain/community/embeddings/ollama";
import { Ollama } from "@langchain/community/llms/ollama";

const { Client } = pkg;

const client = new Client({
  connectionString: "postgresql://localhost:5432/ragdb",
});

const embeddings = new OllamaEmbeddings({
  model: "nomic-embed-text",
});

const model = new Ollama({
  model: "llama3",
});

async function rag(question) {
  await client.connect();
  console.log("Question:", question);

  // Step 1 — Embed the question
  const queryVector = await embeddings.embedQuery(question);

  // Step 2 — Retrieve relevant context from pgvector
  const result = await client.query(
    `SELECT content
     FROM documents
     ORDER BY embedding <-> $1
     LIMIT 3`,
    [JSON.stringify(queryVector)]
  );

  const context = result.rows.map((r) => r.content).join("\n");
  console.log("\nRetrieved context:\n", context);

  // Step 3 — Build prompt and call LLM
  const prompt = `Answer based only on this context:
${context}

Question: ${question}
Answer:`;

  console.log("\nGenerating answer...\n");
  const response = await model.invoke(prompt);
  console.log("Answer:", response);

  await client.end();
}

rag("How does RAG work?").catch(console.error);