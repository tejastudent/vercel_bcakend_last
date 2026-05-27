const Client = require('../models/Client');
const Portfolio = require('../models/Portfolio');
const { callAI } = require('../services/aiService');
const { checkCompliance } = require('../services/complianceService');
const logger = require('../utils/logger');

exports.generateRecommendations = async (req, res) => {
  try {
    const { clientId } = req.params;
    
    if (!clientId) {
      return res.status(400).json({ error: 'Client ID is required.' });
    }

    const [client, portfolio] = await Promise.all([
      Client.findOne({ _id: clientId, advisor: req.advisor.id }),
      Portfolio.findOne({ client: clientId, advisor: req.advisor.id })
    ]);

    if (!client) {
      return res.status(404).json({ error: 'Client not found.' });
    }

    // Prepare context
    const totalInvested = portfolio?.holdings.reduce((s, h) => s + h.quantity * h.purchasePrice, 0) || 0;
    const totalCurrent = portfolio?.holdings.reduce((s, h) => s + h.quantity * h.currentPrice, 0) || 0;
    
    // Rule-based insights
    const ruleBasedInsights = [];
    if (client.riskTolerance === 'HIGH' && totalInvested > 5000000) {
      ruleBasedInsights.push('Client is High Risk and has high AUM. Consider alternative investments.');
    }
    if (totalCurrent < totalInvested * 0.9) {
      ruleBasedInsights.push('Portfolio is down >10%. Consider tax-loss harvesting or rebalancing.');
    }

    // Prompt AI for Next-Best-Action
    const prompt = `You are an expert AI recommendation engine for a financial advisor. 
Generate 3 specific "Next-Best-Action" recommendations for this client based on their profile and portfolio.

Client: ${client.name} (Risk: ${client.riskTolerance}, Goal: ${client.investmentGoal})
Portfolio Value: ${totalCurrent}
Rule-based triggers: ${ruleBasedInsights.join(' | ')}

Format the output strictly as a JSON array of objects with keys: "title", "description", "actionType" (Upsell, Rebalance, RiskAlert, CrossSell).`;

    let aiResponse = await callAI(prompt, [{ role: 'user', content: 'Generate recommendations' }]);
    
    // Clean up response if AI included markdown blocks
    aiResponse = aiResponse.replace(/```json/g, '').replace(/```/g, '').trim();
    
    let recommendations = [];
    try {
      recommendations = JSON.parse(aiResponse);
    } catch (parseError) {
      logger.warn(`Failed to parse AI recommendation output as JSON. Raw: ${aiResponse}`);
      // Fallback
      recommendations = [{
        title: 'Review Portfolio',
        description: aiResponse,
        actionType: 'Review'
      }];
    }

    // Run compliance on the descriptions
    for (const rec of recommendations) {
      const compResult = await checkCompliance(req.advisor.id, clientId, 'Generate recommendation', rec.description, 'RECOMMENDATION_GENERATED');
      rec.isSafe = compResult.isSafe;
      rec.complianceScore = compResult.score;
      if (!rec.isSafe) {
        rec.warning = `Flagged keywords: ${compResult.flaggedKeywords.join(', ')}`;
      }
    }

    res.json({
      clientId,
      recommendations
    });
  } catch (error) {
    logger.error(`Error generating recommendations: ${error.message}`);
    res.status(500).json({ error: 'Failed to generate recommendations.' });
  }
};
