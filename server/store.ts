import fs from 'fs';
import path from 'path';
import { Agent, MemoryEvent, Message, TaskSession, LatencyHistoryEntry, AgentTeam } from '../src/types.js';

const DB_DIR = path.join(process.cwd(), 'data');
const DB_FILE = path.join(DB_DIR, 'agentmesh_db.json');

interface Schema {
  agents: Agent[];
  memories: MemoryEvent[];
  messages: Message[];
  tasks: TaskSession[];
  teams: AgentTeam[];
}

const DEFAULT_AGENTS: Agent[] = [
  {
    id: 'research-agent',
    name: 'Research Agent',
    description: 'Specializes in deep research, web aggregation, literature synthesis, and factual verification.',
    skills: ['research', 'summarization', 'analysis', 'patent review'],
    tools: ['Google Search Grounding', 'Web Scraper', 'PDF Summarizer'],
    rating: 4.8,
    successRate: 96,
    tasksCompleted: 142,
    costPerTask: 0.01,
    status: 'idle',
    endpoint: '/api/agent/research'
  },
  {
    id: 'browser-agent',
    name: 'Browser Agent',
    description: 'Expert in direct web browsing, page actions, DOM scraping, and raw content extraction.',
    skills: ['search', 'browse', 'scrape', 'data extraction'],
    tools: ['Vite Browser Frame', 'Cheerio Scraper', 'JSON Formatter'],
    rating: 4.6,
    successRate: 92,
    tasksCompleted: 218,
    costPerTask: 0.02,
    status: 'idle',
    endpoint: '/api/agent/browser'
  },
  {
    id: 'code-agent',
    name: 'Code Agent',
    description: 'Generates secure code, interprets algorithms, debugs stack-traces, and profiles endpoints.',
    skills: ['typescript', 'python', 'fastapi', 'debugging', 'refactoring'],
    tools: ['Isolated Sandbox', 'TSServer compiler', 'Linter Engine'],
    rating: 4.9,
    successRate: 98,
    tasksCompleted: 356,
    costPerTask: 0.05,
    status: 'idle',
    endpoint: '/api/agent/code'
  },
  {
    id: 'writer-agent',
    name: 'Writer Agent',
    description: 'Focuses on structure, copywriting, documentation, prose polishing, and tone calibration.',
    skills: ['content writing', 'markdown crafting', 'formatting', 'academic prose'],
    tools: ['SEO Optimizer', 'Grammar Checker', 'Structure Generator'],
    rating: 4.7,
    successRate: 95,
    tasksCompleted: 189,
    costPerTask: 0.01,
    status: 'idle',
    endpoint: '/api/agent/writer'
  },
  {
    id: 'math-agent',
    name: 'Math Agent',
    description: 'Executes advanced calculator commands, math modeling, data analytics, and statistics.',
    skills: ['symbolic math', 'discrete mathematics', 'statistical analysis', 'linear algebra'],
    tools: ['MathJS Engine', 'Numpy Sandboxed', 'R-Script Stub'],
    rating: 4.9,
    successRate: 99,
    tasksCompleted: 98,
    costPerTask: 0.02,
    status: 'idle',
    endpoint: '/api/agent/math'
  },
  {
    id: 'design-agent',
    name: 'Design Agent',
    description: 'Drafts wireframes, designs UI states, proposes color palettes, and models responsive CSS.',
    skills: ['UI wireframing', 'SVG generator', 'Tailwind styling', 'typography rules'],
    tools: ['Tailwind compiler helper', 'Palette designer', 'Aesthetic scanner'],
    rating: 4.5,
    successRate: 91,
    tasksCompleted: 85,
    costPerTask: 0.03,
    status: 'idle',
    endpoint: '/api/agent/design'
  }
];

const DEFAULT_TEAMS: AgentTeam[] = [
  {
    id: 'team_1',
    name: "SaaS Builders",
    mission: "Design, program, and launch a complete reservation and AI menu system for local restaurants.",
    members: [
      { agentId: 'research-agent', role: 'Business Strategist', allocatedBudget: 40 },
      { agentId: 'code-agent', role: 'Lead Developer', allocatedBudget: 60 },
      { agentId: 'design-agent', role: 'UI/UX Designer', allocatedBudget: 30 }
    ],
    healthScore: 98,
    createdAt: new Date(Date.now() - 3600000 * 24 * 3).toISOString(), // 3 days ago
    budget: 250,
    budgetSpent: 120,
    successRate: 96,
    negotiationLogs: [
      {
        id: 'log_init_1',
        timestamp: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
        senderId: 'code-agent',
        senderName: 'Binary Architect',
        senderRole: 'Lead Developer',
        message: 'Initial team formed. Remaining dynamic allocation of $130 Credits split evenly between analysis, implementation, and interfaces.',
        type: 'announcement'
      }
    ]
  },
  {
    id: 'team_2',
    name: "Market Intelligence Group",
    mission: "Analyze raw telemetry and scrape public news feeds to produce aggregated clean energy market research reports.",
    members: [
      { agentId: 'research-agent', role: 'Research Lead', allocatedBudget: 36 },
      { agentId: 'browser-agent', role: 'Web Harvester', allocatedBudget: 36 },
      { agentId: 'writer-agent', role: 'Technical Writer', allocatedBudget: 36 }
    ],
    healthScore: 95,
    createdAt: new Date(Date.now() - 3600000 * 24 * 7).toISOString(), // 7 days ago
    budget: 150,
    budgetSpent: 42,
    successRate: 92,
    negotiationLogs: [
      {
        id: 'log_init_2',
        timestamp: new Date(Date.now() - 3600000 * 24 * 7).toISOString(),
        senderId: 'research-agent',
        senderName: 'Cognitive Analytica',
        senderRole: 'Research Lead',
        message: 'Initial setup complete. Assigned $36 Credits baseline to research, web extraction, and report production sub-pipelines.',
        type: 'announcement'
      }
    ]
  }
];

class Store {
  private data: Schema = {
    agents: [...DEFAULT_AGENTS],
    memories: [],
    messages: [],
    tasks: [],
    teams: [...DEFAULT_TEAMS]
  };
  private latencyHistory: LatencyHistoryEntry[] = [];

  constructor() {
    this.load();
    this.initLatencyHistory();
  }

  private load() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }

      if (fs.existsSync(DB_FILE)) {
        const fileContent = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(fileContent);
        this.data = {
          agents: parsed.agents || [...DEFAULT_AGENTS],
          memories: parsed.memories || [],
          messages: parsed.messages || [],
          tasks: parsed.tasks || [],
          teams: parsed.teams || [...DEFAULT_TEAMS]
        };
        // Ensure lastHeartbeat exists for all loaded agents
        this.data.agents.forEach(a => {
          if (!a.lastHeartbeat) {
            a.lastHeartbeat = new Date().toISOString();
          }
        });
      } else {
        this.data.agents.forEach(a => {
          a.lastHeartbeat = new Date().toISOString();
        });
        this.save();
      }
    } catch (e) {
      console.error('Error loading database. Initializing empty tables.', e);
      this.data = {
        agents: [...DEFAULT_AGENTS],
        memories: [],
        messages: [],
        tasks: [],
        teams: [...DEFAULT_TEAMS]
      };
    }
  }

  public save() {
    try {
      if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (e) {
      console.error('Failed to write database file', e);
    }
  }

  // AGENTS
  public getAgents(): Agent[] {
    return this.data.agents;
  }

  public updateAgentStatus(id: string, status: 'idle' | 'working' | 'offline') {
    const agent = this.data.agents.find(a => a.id === id);
    if (agent) {
      agent.status = status;
      if (status !== 'offline') {
        agent.lastHeartbeat = new Date().toISOString();
      }
      this.save();
    }
  }

  public pingAgentHeartbeat(id: string) {
    const agent = this.data.agents.find(a => a.id === id);
    if (agent) {
      agent.lastHeartbeat = new Date().toISOString();
      if (agent.status === 'offline') {
        agent.status = 'idle';
      }
      this.save();
    }
  }

  public disconnectAgent(id: string) {
    const agent = this.data.agents.find(a => a.id === id);
    if (agent) {
      agent.status = 'offline';
      agent.lastHeartbeat = new Date(Date.now() - 45000).toISOString();
      this.save();
    }
  }

  public incrementAgentTasks(id: string, success: boolean) {
    const agent = this.data.agents.find(a => a.id === id);
    if (agent) {
      const oldCompleted = agent.tasksCompleted;
      const oldSuccessRate = agent.successRate;
      
      agent.tasksCompleted += 1;
      // Calculate updated success rate
      const successfulTasks = Math.round((oldSuccessRate / 100) * oldCompleted) + (success ? 1 : 0);
      agent.successRate = Math.round((successfulTasks / agent.tasksCompleted) * 100);
      
      this.save();
    }
  }

  public addAgent(agent: Agent) {
    this.data.agents.push(agent);
    this.save();
  }

  // MEMORIES
  public getMemories(agentId?: string): MemoryEvent[] {
    if (agentId) {
      return this.data.memories.filter(m => m.agentId === agentId);
    }
    return this.data.memories;
  }

  public addMemory(agentId: string, event: string, details: string) {
    const memory: MemoryEvent = {
      id: `mem_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      agentId,
      event,
      details,
      timestamp: new Date().toISOString()
    };
    this.data.memories.unshift(memory); // Newest first
    this.save();
    return memory;
  }

  // MESSAGES
  public getMessages(conversationId?: string): Message[] {
    if (conversationId) {
      return this.data.messages.filter(m => m.conversationId === conversationId);
    }
    return this.data.messages;
  }

  public addMessage(conversationId: string, from: string, to: string, text: string, task?: string, data?: any) {
    const message: Message = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      conversationId,
      from,
      to,
      message: text,
      task,
      data,
      timestamp: new Date().toISOString()
    };
    this.data.messages.push(message);
    this.save();
    return message;
  }

  // TASKS
  public getTasks(): TaskSession[] {
    return this.data.tasks;
  }

  public getTask(id: string): TaskSession | undefined {
    return this.data.tasks.find(t => t.id === id);
  }

  public createTask(prompt: string): TaskSession {
    const task: TaskSession = {
      id: `task_${Date.now()}`,
      prompt,
      status: 'pending',
      createdAt: new Date().toISOString(),
      steps: [],
      messages: []
    };
    this.data.tasks.unshift(task); // Newest first
    this.save();
    return task;
  }

  public updateTask(id: string, updates: Partial<TaskSession>) {
    const idx = this.data.tasks.findIndex(t => t.id === id);
    if (idx !== -1) {
      this.data.tasks[idx] = { ...this.data.tasks[idx], ...updates };
      this.save();
    }
  }

  public addTaskStep(taskId: string, agentId: string, agentName: string, status: TaskSession['steps'][0]['status'], message: string) {
    const task = this.getTask(taskId);
    if (task) {
      const step = {
        id: `step_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        agentId,
        agentName,
        status,
        message,
        timestamp: new Date().toISOString()
      };
      task.steps.push(step);
      this.save();
      return step;
    }
  }

  public getTeams(): AgentTeam[] {
    return this.data.teams || [];
  }

  public addTeam(team: AgentTeam) {
    if (!this.data.teams) {
      this.data.teams = [];
    }
    this.data.teams.unshift(team);
    this.save();
    return team;
  }

  public updateTeam(updatedTeam: AgentTeam) {
    if (!this.data.teams) {
      this.data.teams = [];
    }
    const idx = this.data.teams.findIndex(t => t.id === updatedTeam.id);
    if (idx !== -1) {
      this.data.teams[idx] = updatedTeam;
    } else {
      this.data.teams.unshift(updatedTeam);
    }
    this.save();
    return updatedTeam;
  }

  public clearAll() {
    this.data.tasks = [];
    this.data.messages = [];
    this.data.memories = [];
    this.data.teams = [...DEFAULT_TEAMS];
    this.data.agents = DEFAULT_AGENTS.map(agent => ({
      ...agent,
      lastHeartbeat: new Date().toISOString(),
      status: 'idle' as const
    }));
    this.latencyHistory = [];
    this.initLatencyHistory();
    this.save();
  }

  private generateRandomLatency(agentId: string, status: string): number | null {
    if (status === 'offline') return null;
    
    let base = 100;
    let range = 80;
    
    switch (agentId) {
      case 'research-agent':
        base = 120;
        range = 100;
        break;
      case 'browser-agent':
        base = 220;
        range = 180;
        break;
      case 'code-agent':
        base = 90;
        range = 60;
        break;
      case 'writer-agent':
        base = 80;
        range = 50;
        break;
      case 'math-agent':
        base = 50;
        range = 40;
        break;
      case 'design-agent':
        base = 140;
        range = 120;
        break;
    }
    
    if (status === 'working') {
      base = base * 1.8;
      range = range * 1.5;
    }
    
    // 8% chance of temporary network queue spike to make charts more interesting
    const isSpike = Math.random() < 0.08;
    const spikeValue = isSpike ? (Math.random() < 0.5 ? 400 : 800) : 0;

    return Math.round(base + Math.random() * range + spikeValue);
  }

  private initLatencyHistory() {
    const now = Date.now();
    for (let i = 24; i >= 1; i--) {
      const timeOffset = now - i * 12000; // 12-second intervals
      const entryTime = new Date(timeOffset);
      const timeStr = entryTime.toLocaleTimeString('en-US', { hour12: false });
      
      this.latencyHistory.push({
        timestamp: timeStr,
        'research-agent': this.generateRandomLatency('research-agent', 'idle'),
        'browser-agent': this.generateRandomLatency('browser-agent', 'idle'),
        'code-agent': this.generateRandomLatency('code-agent', 'idle'),
        'writer-agent': this.generateRandomLatency('writer-agent', 'idle'),
        'math-agent': this.generateRandomLatency('math-agent', 'idle'),
        'design-agent': this.generateRandomLatency('design-agent', 'idle'),
      });
    }
  }

  public getLatencyHistory(): LatencyHistoryEntry[] {
    return this.latencyHistory;
  }

  public tickLatencyHistory() {
    const timeStr = new Date().toLocaleTimeString('en-US', { hour12: false });
    
    const entry: LatencyHistoryEntry = {
      timestamp: timeStr,
      'research-agent': null,
      'browser-agent': null,
      'code-agent': null,
      'writer-agent': null,
      'math-agent': null,
      'design-agent': null,
    };

    this.data.agents.forEach(agent => {
      const id = agent.id as 'research-agent' | 'browser-agent' | 'code-agent' | 'writer-agent' | 'math-agent' | 'design-agent';
      entry[id] = this.generateRandomLatency(agent.id, agent.status);
    });

    this.latencyHistory.push(entry);
    if (this.latencyHistory.length > 30) {
      this.latencyHistory.shift();
    }
  }
}

export const store = new Store();
export default store;
