export interface Agent {
  id: string;
  name: string;
  description: string;
  skills: string[];
  tools: string[];
  rating: number;
  successRate: number;
  tasksCompleted: number;
  costPerTask: number;
  status: 'idle' | 'working' | 'offline';
  endpoint: string;
  lastHeartbeat?: string;
}

export interface MemoryEvent {
  id: string;
  agentId: string;
  event: string;
  details: string;
  timestamp: string;
}

export interface Message {
  id: string;
  conversationId: string;
  from: string; // agentId or 'user' or 'master'
  to: string;   // agentId or 'user' or 'master'
  message: string;
  task?: string;
  data?: any;
  timestamp: string;
}

export interface TaskStep {
  id: string;
  agentId: string;
  agentName: string;
  status: 'thinking' | 'searching' | 'working' | 'complete' | 'failed' | 'communicating';
  message: string;
  timestamp: string;
}

export interface TaskSession {
  id: string;
  prompt: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: string;
  completedAt?: string;
  steps: TaskStep[];
  messages: Message[];
  finalResult?: string;
}

export interface DashboardStats {
  activeAgents: number;
  totalTasks: number;
  messagesExchanged: number;
  topAgent: string;
  totalCost: number;
}

export interface LatencyHistoryEntry {
  timestamp: string;
  'research-agent': number | null;
  'browser-agent': number | null;
  'code-agent': number | null;
  'writer-agent': number | null;
  'math-agent': number | null;
  'design-agent': number | null;
}

export interface TeamMember {
  agentId: string;
  role: string;
  allocatedBudget?: number;
}

export interface NegotiationLog {
  id: string;
  timestamp: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  message: string;
  type: 'announcement' | 'pitch' | 'resolution';
}

export interface AgentTeam {
  id: string;
  name: string;
  mission: string;
  members: TeamMember[];
  healthScore: number;
  createdAt: string;
  budget?: number;
  budgetSpent?: number;
  successRate?: number;
  negotiationLogs?: NegotiationLog[];
  isRebalancing?: boolean;
}


