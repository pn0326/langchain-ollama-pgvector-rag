import pkg from "pg";
import { OllamaEmbeddings } from "@langchain/community/embeddings/ollama";

const { Client } = pkg;

const client = new Client({
  connectionString: "postgresql://localhost:5432/ragdb",
});

const embeddings = new OllamaEmbeddings({
  model: "nomic-embed-text",
});

async function search(query) {
  await client.connect();

  console.log("Searching for:", query);

  const queryVector = await embeddings.embedQuery(query);

  const result = await client.query(
    `SELECT content, embedding <-> $1 AS distance
     FROM documents
     ORDER BY distance
     LIMIT 3`,
    [JSON.stringify(queryVector)]
  );

  console.log("\nTop matches:");
  result.rows.forEach((row, i) => {
    console.log(`\n${i + 1}. [distance: ${row.distance.toFixed(4)}]`);
    console.log(`   ${row.content}`);
  });

  await client.end();
}

search("What is retrieval augmented generation?").catch(console.error);