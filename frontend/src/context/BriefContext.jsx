import { createContext, useContext, useState, useCallback } from 'react';
import { BRIEF_SECTIONS } from '../constants/sampleData';

const BriefContext = createContext(null);

function cloneRequirements(reqs = []) {
  if (!Array.isArray(reqs)) return [];
  if (typeof structuredClone === 'function') {
    return structuredClone(reqs);
  }
  return JSON.parse(JSON.stringify(reqs));
}

function buildInitialBrief(requirements = []) {
  const confirmedItems = requirements
    .filter((r) => r.status === 'confirmed' && r.quote_verified === true)
    .map((r) => r.name);

  const initial = {};
  BRIEF_SECTIONS.forEach(({ key }) => {
    initial[key] = {
      value: 'To be confirmed',
      source: 'pending',
    };
  });

  if (confirmedItems.length > 0) {
    initial.overview = {
      value: `Confirmed scope items: ${confirmedItems.join(', ')}.`,
      source: 'analysis',
    };
  }

  return initial;
}

export function BriefProvider({ children }) {
  const [originalMessage, setOriginalMessage] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [proofToken, setProofToken] = useState(null);
  const [signedRequirements, setSignedRequirements] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [briefFields, setBriefFields] = useState(() => buildInitialBrief([]));
  const [customItems, setCustomItems] = useState([]);
  const [replyResolutions, setReplyResolutions] = useState([]);

  const loadAnalysisResult = useCallback((message, result) => {
    const rawReqs = Array.isArray(result?.requirements) ? result.requirements : [];
    const immutableSnapshot = cloneRequirements(rawReqs);
    const mutableCopy = cloneRequirements(rawReqs);

    setOriginalMessage(message);
    setAnalysis(result);
    setProofToken(result?.proofToken || null);
    setSignedRequirements(immutableSnapshot);
    setRequirements(mutableCopy);
    setBriefFields(buildInitialBrief(mutableCopy));
    setCustomItems([]);
    setReplyResolutions([]);
  }, []);

  const clearWorkspace = useCallback(() => {
    setOriginalMessage('');
    setAnalysis(null);
    setProofToken(null);
    setSignedRequirements([]);
    setRequirements([]);
    setBriefFields(buildInitialBrief([]));
    setCustomItems([]);
    setReplyResolutions([]);
  }, []);

  /**
   * Allows the user to downgrade or correct a requirement status (never upgrades to Confirmed without backend verification).
   * Local edits only update mutable `requirements` and never mutate `signedRequirements`.
   */
  const updateRequirementStatus = useCallback((reqId, nextStatus) => {
    setRequirements((prev) =>
      prev.map((req) => {
        if (req.id !== reqId) return req;
        if (nextStatus === 'confirmed' && req.quote_verified !== true) {
          return req;
        }
        return {
          ...req,
          status: nextStatus,
          user_reviewed: true,
        };
      })
    );
  }, []);

  const updateBriefField = useCallback((key, value) => {
    setBriefFields((prev) => ({
      ...prev,
      [key]: {
        value,
        source: value.trim() === '' || value === 'To be confirmed' ? 'pending' : 'added_by_you',
      },
    }));
  }, []);

  const addCustomRequirement = useCallback((name, notes = '') => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCustomItems((prev) => [
      ...prev,
      {
        id: `user_${Date.now()}`,
        name: trimmed,
        notes: notes.trim(),
        status: 'added_by_you',
        source: 'added_by_you',
      },
    ]);
  }, []);

  const applyReplyResolution = useCallback((resolutionItem) => {
    setRequirements((prev) =>
      prev.map((req) => {
        if (req.id !== resolutionItem.requirement_id) return req;
        const nextStatus =
          resolutionItem.proposed_status === 'confirmed' && resolutionItem.quote_verified === true
            ? 'confirmed'
            : resolutionItem.proposed_status || 'unclear';
        return {
          ...req,
          status: nextStatus,
          quote: resolutionItem.new_quote || req.quote,
          quote_verified: resolutionItem.quote_verified ?? req.quote_verified,
          previous_quote: req.quote || null,
          source: 'reply_message',
          user_reviewed: true,
        };
      })
    );
    setReplyResolutions((prev) =>
      prev.map((item) =>
        item.requirement_id === resolutionItem.requirement_id
          ? { ...item, applied: true }
          : item
      )
    );
  }, []);

  const value = {
    originalMessage,
    setOriginalMessage,
    analysis,
    proofToken,
    signedRequirements,
    requirements,
    briefFields,
    customItems,
    replyResolutions,
    setReplyResolutions,
    loadAnalysisResult,
    clearWorkspace,
    updateRequirementStatus,
    updateBriefField,
    addCustomRequirement,
    applyReplyResolution,
  };

  return <BriefContext.Provider value={value}>{children}</BriefContext.Provider>;
}

export function useBrief() {
  const ctx = useContext(BriefContext);
  if (!ctx) {
    throw new Error('useBrief must be used within a BriefProvider');
  }
  return ctx;
}
