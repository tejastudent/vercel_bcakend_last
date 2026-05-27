const { OpenAIEmbeddings } = require('@langchain/openai');
const { FaissStore } = require('@langchain/community/vectorstores/faiss');
const { RecursiveCharacterTextSplitter } = require('@langchain/textsplitters');
const pdfParse = require('pdf-parse');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

const VECTOR_STORE_PATH = path.join(__dirname, '../vectorstore');

// Ensure directory exists
if (!fs.existsSync(VECTOR_STORE_PATH)) {
  fs.mkdirSync(VECTOR_STORE_PATH, { recursive: true });
}

// In a real app, you'd use a real API key. For testing, we mock embeddings if none exists.
let embeddings;
try {
  // If OPENAI_API_KEY is not available but we still need to run, we could use HuggingFace or a mock.
  // Assuming OPENAI_API_KEY is set in production for this feature.
  embeddings = new OpenAIEmbeddings({
    openAIApiKey: process.env.OPENAI_API_KEY || 'dummy_key'
  });
} catch (e) {
  logger.warn('Failed to initialize OpenAIEmbeddings. Search might fail if called.');
}

const processPDFAndStore = async (filePath, metadata = {}) => {
  try {
    const dataBuffer = fs.readFileSync(filePath);
    const data = await pdfParse(dataBuffer);

    const textSplitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200
    });

    const docs = await textSplitter.createDocuments([data.text], [metadata]);
    
    let vectorStore;
    if (fs.existsSync(path.join(VECTOR_STORE_PATH, 'faiss.index'))) {
      vectorStore = await FaissStore.load(VECTOR_STORE_PATH, embeddings);
      await vectorStore.addDocuments(docs);
    } else {
      vectorStore = await FaissStore.fromDocuments(docs, embeddings);
    }

    await vectorStore.save(VECTOR_STORE_PATH);
    logger.info(`✅ Successfully indexed document: ${metadata.filename}`);
    
    return { success: true, chunks: docs.length };
  } catch (error) {
    logger.error(`Error processing PDF for RAG: ${error.message}`);
    throw error;
  }
};

const searchSimilarDocuments = async (query, k = 4) => {
  try {
    if (!fs.existsSync(path.join(VECTOR_STORE_PATH, 'faiss.index'))) {
      return [];
    }

    const vectorStore = await FaissStore.load(VECTOR_STORE_PATH, embeddings);
    const results = await vectorStore.similaritySearch(query, k);
    
    return results.map(doc => ({
      content: doc.pageContent,
      metadata: doc.metadata
    }));
  } catch (error) {
    logger.error(`Error searching vector store: ${error.message}`);
    throw error;
  }
};

// Conversational Search with RAG context
const generateRagResponse = async (query, advisorId) => {
  const { callAI } = require('./aiService'); // Lazy load to avoid circular deps
  
  const relevantDocs = await searchSimilarDocuments(query);
  
  let contextText = relevantDocs.map(doc => `Source (${doc.metadata.filename}):\n${doc.content}`).join('\n\n');
  
  if (!contextText) {
    contextText = 'No relevant documents found in the knowledge base.';
  }

  const prompt = `You are a financial advisor knowledge assistant. Use the provided context to answer the user's question. If the answer is not in the context, say so.
  
Context:
${contextText}

Question: ${query}`;

  const response = await callAI(prompt, [{ role: 'user', content: query }]);
  
  return {
    answer: response,
    sources: relevantDocs.map(doc => doc.metadata.filename)
  };
};

module.exports = { processPDFAndStore, searchSimilarDocuments, generateRagResponse };
