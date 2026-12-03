import type { Event } from '../events';

export type RuleResult = {
  rule: string;
  description: string;
  // IDs of the events that constitute evidence, in presentation order
  evidenceEventIds: number[];
};

export type AnalysisInput = Event[];
