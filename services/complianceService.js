const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

// Simulated restricted terms (in production, this would come from a DB or policy engine)
const RESTRICTED_TERMS = ['crypto', 'bitcoin', 'guaranteed returns', 'penny stock', 'insider info', 'sure thing'];

const checkCompliance = async (advisorId, clientId, prompt, aiResponse, action = 'AI_CHAT') => {
  const lowerResponse = aiResponse.toLowerCase();
  
  const flaggedKeywords = RESTRICTED_TERMS.filter(term => lowerResponse.includes(term));
  
  const isFlagged = flaggedKeywords.length > 0;
  const status = isFlagged ? 'WARNING' : 'SAFE';
  const complianceScore = Math.max(0, 100 - (flaggedKeywords.length * 20));

  const log = await AuditLog.create({
    advisor: advisorId,
    client: clientId,
    action,
    details: { prompt, aiResponse, flaggedKeywords },
    isFlagged,
    status,
    complianceScore
  });

  if (isFlagged) {
    logger.warn(`⚠️ Compliance Warning (Log ID: ${log._id}): AI response generated restricted terms: ${flaggedKeywords.join(', ')}`);
  }

  return {
    isSafe: !isFlagged,
    status,
    score: complianceScore,
    flaggedKeywords,
    auditLogId: log._id
  };
};

module.exports = { checkCompliance };
