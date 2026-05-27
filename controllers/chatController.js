const { ChatHistory } = require('../models/AlertAndChat');
const Client = require('../models/Client');
const Portfolio = require('../models/Portfolio');
const { getMarketOverview } = require('../services/marketService');
const { callAI } = require('../services/aiService');
const { checkCompliance } = require('../services/complianceService');
const { v4: uuidv4 } = require('crypto');

const SYSTEM_PROMPT = `You are Advisor AI, an expert financial advisor assistant. You help financial advisors analyze client portfolios, understand risks, and make data-driven recommendations.

Your capabilities:
- Analyze client portfolios and provide actionable insights
- Assess and explain risk exposure
- Suggest portfolio rebalancing strategies
- Interpret market data and its impact on client portfolios
- Provide regulatory and compliance considerations (always recommend professional legal advice)
- Generate clear, structured financial summaries

Communication style:
- Be precise, professional, and data-driven
- Use bullet points and structured formatting when helpful
- Always reference specific numbers when available
- Flag risks clearly with severity levels
- Never give absolute predictions; always include uncertainty qualifiers

Important: You are an assistant to human advisors, not a replacement. Always recommend professional review for major decisions.`;

// Build structured prompt with client + market context
const buildContextPrompt = async (question, clientId, advisorId) => {
  let contextParts = [];

  if (clientId) {
    try {
      const [client, portfolio] = await Promise.all([
        Client.findOne({ _id: clientId, advisor: advisorId }),
        Portfolio.findOne({ client: clientId, advisor: advisorId })
      ]);

      if (client) {
        contextParts.push(`
## Client Profile
Name: ${client.name}
Age: ${client.age}
Annual Income: ₹${client.income?.toLocaleString('en-IN') || 'N/A'}
Investment Goal: ${client.investmentGoal?.replace(/_/g, ' ') || 'N/A'}
Investment Duration: ${client.investmentDuration} years
Risk Tolerance: ${client.riskTolerance?.toUpperCase()}
Risk Score: ${client.riskScore || 'Not assessed'}/100`);
      }

      if (portfolio && portfolio.holdings.length > 0) {
        const totalInvested = portfolio.holdings.reduce((s, h) => s + h.quantity * h.purchasePrice, 0);
        const totalCurrent = portfolio.holdings.reduce((s, h) => s + h.quantity * h.currentPrice, 0);
        const pnl = totalCurrent - totalInvested;
        const pnlPct = totalInvested > 0 ? ((pnl / totalInvested) * 100).toFixed(2) : 0;

        const holdingsList = portfolio.holdings.map(h => {
          const invested = h.quantity * h.purchasePrice;
          const current = h.quantity * h.currentPrice;
          const pl = current - invested;
          const plPct = invested > 0 ? ((pl / invested) * 100).toFixed(2) : 0;
          return `  - ${h.symbol} (${h.name}): ${h.quantity} shares @ ₹${h.purchasePrice} | Current: ₹${h.currentPrice} | P&L: ₹${pl.toFixed(0)} (${plPct}%)`;
        }).join('\n');

        contextParts.push(`
## Portfolio Summary
Total Invested: ₹${totalInvested.toLocaleString('en-IN')}
Current Value: ₹${totalCurrent.toLocaleString('en-IN')}
Overall P&L: ₹${pnl.toFixed(0)} (${pnlPct}%)
Holdings (${portfolio.holdings.length} positions):
${holdingsList}`);
      }
    } catch (err) {
      console.warn('Context fetch error:', err.message);
    }
  }

  // Market context
  try {
    const market = await getMarketOverview();
    if (market && market.indices) {
      const indicesText = market.indices.map(i =>
        `  - ${i.name}: ${i.value} (${i.change >= 0 ? '+' : ''}${i.changePercent}%)`
      ).join('\n');

      contextParts.push(`
## Current Market Context
${indicesText}
Market sentiment: ${market.sentiment || 'Neutral'}`);
    }
  } catch (err) {
    console.warn('Market context fetch failed:', err.message);
  }

  const context = contextParts.length > 0
    ? `${contextParts.join('\n\n')}\n\n---\n\n`
    : '';

  return `${context}## Advisor Question\n${question}`;
};

// POST /api/chat/message
exports.sendMessage = async (req, res) => {
  try {
    const { message, sessionId, clientId } = req.body;

    if (!message?.trim()) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const sid = sessionId || `session_${Date.now()}`;

    // Load or create chat session
    let chatHistory = await ChatHistory.findOne({
      advisor: req.advisor.id,
      sessionId: sid
    });

    if (!chatHistory) {
      chatHistory = new ChatHistory({
        advisor: req.advisor.id,
        sessionId: sid,
        title: message.slice(0, 50),
        messages: [],
        activeClient: clientId || null
      });
    }

    // Build context-rich prompt
    const contextualPrompt = await buildContextPrompt(message, clientId || chatHistory.activeClient, req.advisor.id);

    // Prepare conversation history for AI (last 10 exchanges for context)
    const recentMessages = chatHistory.messages.slice(-20).map(m => ({
      role: m.role,
      content: m.content
    }));

    recentMessages.push({ role: 'user', content: contextualPrompt });

    // Call AI
    const aiResponse = await callAI(SYSTEM_PROMPT, recentMessages);

    // Run compliance check
    const complianceResult = await checkCompliance(req.advisor.id, clientId || chatHistory.activeClient, message, aiResponse);

    // Store messages
    chatHistory.messages.push(
      { role: 'user', content: message, contextSnapshot: { clientId, clientName: null } },
      { role: 'assistant', content: aiResponse }
    );

    if (clientId) chatHistory.activeClient = clientId;
    await chatHistory.save();

    res.json({
      sessionId: sid,
      response: aiResponse,
      compliance: complianceResult,
      messageCount: chatHistory.messages.length
    });
  } catch (error) {
    console.error('Chat error:', error);
    res.status(500).json({ error: 'AI service unavailable. Please try again.' });
  }
};

// GET /api/chat/sessions
exports.getSessions = async (req, res) => {
  try {
    const sessions = await ChatHistory.find({ advisor: req.advisor.id })
      .select('sessionId title createdAt messages activeClient')
      .sort({ updatedAt: -1 })
      .limit(20)
      .populate('activeClient', 'name');

    res.json(sessions.map(s => ({
      sessionId: s.sessionId,
      title: s.title,
      messageCount: s.messages.length,
      lastMessage: s.messages[s.messages.length - 1]?.content?.slice(0, 80),
      activeClient: s.activeClient,
      createdAt: s.createdAt
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// GET /api/chat/sessions/:sessionId
exports.getSession = async (req, res) => {
  try {
    const session = await ChatHistory.findOne({
      advisor: req.advisor.id,
      sessionId: req.params.sessionId
    }).populate('activeClient', 'name');

    if (!session) return res.status(404).json({ error: 'Session not found.' });
    res.json(session);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// DELETE /api/chat/sessions/:sessionId
exports.deleteSession = async (req, res) => {
  try {
    await ChatHistory.findOneAndDelete({
      advisor: req.advisor.id,
      sessionId: req.params.sessionId
    });
    res.json({ message: 'Session deleted.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
