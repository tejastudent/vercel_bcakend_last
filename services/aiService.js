const axios = require('axios');

// Unified AI caller — supports Groq and Gemini
const callAI = async (systemPrompt, messages) => {
  const provider = process.env.AI_PROVIDER || 'groq';

  if (provider === 'groq') {
    return callGroq(systemPrompt, messages);
  } else if (provider === 'gemini') {
    return callGemini(systemPrompt, messages);
  } else {
    throw new Error(`Unknown AI provider: ${provider}`);
  }
};

// Groq API (OpenAI-compatible)
const callGroq = async (systemPrompt, messages) => {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY not configured');

  const response = await axios.post(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages
      ],
      max_tokens: 1500,
      temperature: 0.7
    },
    {
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    }
  );

  return response.data.choices[0]?.message?.content || 'No response generated.';
};

// Google Gemini API
const callGemini = async (systemPrompt, messages) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured');

  const model = process.env.GEMINI_MODEL || 'gemini-1.5-flash';

  // Convert messages to Gemini format
  const geminiContents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }));

  const response = await axios.post(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: geminiContents,
      generationConfig: {
        maxOutputTokens: 1500,
        temperature: 0.7
      }
    },
    {
      headers: { 'Content-Type': 'application/json' },
      timeout: 30000
    }
  );

  const candidate = response.data.candidates?.[0];
  return candidate?.content?.parts?.[0]?.text || 'No response generated.';
};

module.exports = { callAI };
