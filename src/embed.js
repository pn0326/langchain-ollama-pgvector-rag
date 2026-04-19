import pkg from "pg";
import { OllamaEmbeddings } from "@langchain/community/embeddings/ollama";

const { Client } = pkg;

const client = new Client({
  connectionString: "postgresql://localhost:5432/ragdb",
});

const embeddings = new OllamaEmbeddings({
  model: "nomic-embed-text",
});

// Sample documents — replace with your own content
const documents = [
  "Agentic AI uses tools like search and code execution to perform complex tasks.",
  "pgvector is a PostgreSQL extension that enables vector similarity search.",
  "RAG stands for Retrieval Augmented Generation. It grounds LLM answers in real data.",
  "LangChain is a framework for building applications powered by language models.",
  "Ollama lets you run large language models locally on your own machine.",
];

async function storeDocuments() {
  await client.connect();
  console.log("Connected to PostgreSQL");

  for (const text of documents) {
    const vector = await embeddings.embedQuery(text);
    await client.query(
      "INSERT INTO documents (content, embedding) VALUES ($1, $2)",
      [text, JSON.stringify(vector)]
    );
    console.log("Stored:", text.slice(0, 50) + "...");
  }

  console.log("\nAll documents stored successfully!");
  await client.end();
}

storeDocuments().catch(console.error);