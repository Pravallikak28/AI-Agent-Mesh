import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { store } from './server/store.js';
import { AgentTeam } from './src/types.js';
import { runOrchestration } from './server/orchestrator.js';

// Load environment variables
dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Core Parsers
  app.use(express.json());

  // --- API ROUTING FIRST ---

  // Healthcheck
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Get Agent Registry
  app.get('/api/agents', (req, res) => {
    try {
      const agents = store.getAgents();
      res.json(agents);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Ping Agent Heartbeat
  app.post('/api/agents/:id/ping', (req, res) => {
    try {
      store.pingAgentHeartbeat(req.params.id);
      res.json(store.getAgents());
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Disconnect Agent (Simulate failure/unresponsiveness)
  app.post('/api/agents/:id/disconnect', (req, res) => {
    try {
      store.disconnectAgent(req.params.id);
      res.json(store.getAgents());
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Get Agent Memories
  app.get('/api/memories', (req, res) => {
    try {
      const { agentId } = req.query;
      const memories = store.getMemories(agentId as string);
      res.json(memories);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Get all task sessions
  app.get('/api/tasks', (req, res) => {
    try {
      const tasks = store.getTasks();
      res.json(tasks);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Get single task session with real-time steps and chat logs
  app.get('/api/tasks/:id', (req, res) => {
    try {
      const task = store.getTask(req.params.id);
      if (!task) {
        return res.status(404).json({ error: 'Task session not found' });
      }
      // Expand messages on query
      const messages = store.getMessages(task.id);
      res.json({ ...task, messages });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Create a new task and spawn the multi-agent orchestration queue asynchronously
  app.post('/api/tasks', (req, res) => {
    try {
      const { prompt } = req.body;
      if (!prompt || typeof prompt !== 'string' || prompt.trim() === '') {
        return res.status(400).json({ error: 'Valid task prompt is required' });
      }

      const task = store.createTask(prompt.trim());
      
      // Spawn orchestrator asynchronously so we return 201 immediately (prevents connection timeout)
      runOrchestration(task.id).catch(err => {
        console.error(`Orchestrator failed for task ${task.id}:`, err);
      });

      res.status(201).json(task);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Get Teams Registry
  app.get('/api/teams', (req, res) => {
    try {
      const teams = store.getTeams();
      res.json(teams);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Form Team (Multi-agent Selection Logic)
  app.post('/api/teams/form', (req, res) => {
    try {
      const { name, mission, budget } = req.body;
      if (!mission || typeof mission !== 'string' || mission.trim() === '') {
        return res.status(400).json({ error: 'Mission description is required' });
      }

      const cleanMission = mission.toLowerCase().trim();
      const agents = store.getAgents();
      const memberCandidates: { agentId: string; role: string; score: number }[] = [];

      const agentRoles: Record<string, { role: string; keywords: string[] }> = {
        'research-agent': {
          role: 'Lead Analyst & Researcher',
          keywords: ['research', 'market', 'paper', 'literature', 'trends', 'competitor', 'verify', 'data', 'analyze', 'concept', 'science', 'report']
        },
        'browser-agent': {
          role: 'Web Specialist',
          keywords: ['browse', 'scrape', 'crawl', 'web', 'internet', 'scraping', 'search', 'navigation', 'extractor', 'news']
         },
        'code-agent': {
          role: 'Technical Architect',
          keywords: ['code', 'program', 'api', 'software', 'bug', 'developer', 'typescript', 'python', 'sandbox', 'refactor', 'compile', 'database', 'backend', 'saas', 'app', 'website']
        },
        'writer-agent': {
          role: 'Content Coordinator',
          keywords: ['write', 'prose', 'copywriting', 'structure', 'markdown', 'report', 'docs', 'publish', 'editorial', 'pr', 'email', 'essay', 'summarize']
        },
         'math-agent': {
          role: 'Quantum Analytics Engineer',
          keywords: ['math', 'stat', 'formula', 'statistics', 'calculate', 'number', 'metric', 'quantitative', 'equation', 'analytics', 'algebra', 'finance', 'budget', 'revenue']
        },
        'design-agent': {
          role: 'Creative UI Designer',
          keywords: ['design', 'wireframe', 'css', 'tailwind', 'typography', 'visual', 'ui', 'ux', 'color', 'styling', 'palette', 'aesthetic', 'frontend', 'look', 'feel']
        }
      };

      agents.forEach(agent => {
        const config = agentRoles[agent.id] || { role: 'Specialist', keywords: [] };
        let score = 0;

        // score based on keywords in mission
        config.keywords.forEach(kw => {
          if (cleanMission.includes(kw)) {
            score += 3;
          }
        });

        // also score matching agent skills
        agent.skills.forEach(skill => {
          if (cleanMission.includes(skill.toLowerCase())) {
            score += 2;
          }
        });

        memberCandidates.push({
          agentId: agent.id,
          role: config.role,
          score: score
        });
      });

      // Sort candidates by score descending
      memberCandidates.sort((a, b) => b.score - a.score);

      // Select members: pick dynamically based on score, ensuring we pick at least the top 2 agents to form a group.
      const selectedMembers: { agentId: string; role: string }[] = [];
      memberCandidates.forEach((candidate, index) => {
        if (candidate.score > 0 || index < 2) {
          selectedMembers.push({
            agentId: candidate.agentId,
            role: candidate.role
          });
        }
      });

      // Create a generic or intelligent name if not provided
      let teamName = name?.trim();
      if (!teamName) {
        const primaryAgentId = selectedMembers[0]?.agentId || 'research-agent';
        const prefix = primaryAgentId === 'code-agent' ? 'SysDev' : 
                       primaryAgentId === 'design-agent' ? 'Creative' :
                       primaryAgentId === 'math-agent' ? 'Quantum' :
                       primaryAgentId === 'writer-agent' ? 'Syntactic' :
                       primaryAgentId === 'browser-agent' ? 'NetCrawler' : 'Apex';
        const suffix = selectedMembers.length > 3 ? 'Consortium' : 'Taskforce';
        teamName = `${prefix} ${suffix} #${Math.floor(Math.random() * 900 + 100)}`;
      }

      // Calculate dynamic budget if not specified
      const calculatedBudget = budget && Number(budget) > 0 ? Number(budget) : (selectedMembers.length * 50);

      // Overall health score calculation based on members' active status
      let totalUptimeFactor = 0;
      selectedMembers.forEach(m => {
        const fullAgent = agents.find(a => a.id === m.agentId);
        if (!fullAgent) return;
        if (fullAgent.status === 'offline') totalUptimeFactor += 30;
        else totalUptimeFactor += 100;
      });
      const averageHealth = Math.round(totalUptimeFactor / selectedMembers.length);

      const newTeam: AgentTeam = {
        id: `team_${Date.now()}`,
        name: teamName,
        mission: mission.trim(),
        members: selectedMembers,
        healthScore: averageHealth,
        createdAt: new Date().toISOString(),
        budget: calculatedBudget,
        budgetSpent: Math.round(calculatedBudget * (0.15 + Math.random() * 0.15)), // initial spent is 15% - 30% of the budget
        successRate: Math.round(85 + Math.random() * 14) // random starting success between 85 and 99
      };

      store.addTeam(newTeam);
      res.status(201).json(newTeam);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Rebalance Team Budget (Simulated CEO Negotiation Sequence)
  app.post('/api/teams/:id/rebalance', (req, res) => {
    try {
      const { id } = req.params;
      const teams = store.getTeams();
      const team = teams.find(t => t.id === id);
      if (!team) {
        return res.status(404).json({ error: 'Team/Alliance not found' });
      }

      const agents = store.getAgents();
      const remainingBudget = Math.max(15, (team.budget || 150) - (team.budgetSpent || 0));

      // Calculate allocation based on member success rates/reputation
      const memberDetails = team.members.map(member => {
        const fullAgent = agents.find(a => a.id === member.agentId);
        return {
          member,
          successRate: fullAgent ? fullAgent.successRate : (team.successRate || 90),
          name: fullAgent ? fullAgent.name : member.agentId,
        };
      });

      const totalSuccess = memberDetails.reduce((sum, item) => sum + item.successRate, 0) || 1;
      
      let assignedSum = 0;
      const updatedMembers = memberDetails.map((item, idx) => {
        let alloc = 0;
        if (idx === memberDetails.length - 1) {
          alloc = Math.max(2, remainingBudget - assignedSum);
        } else {
          alloc = Math.max(2, Math.round((item.successRate / totalSuccess) * remainingBudget));
          assignedSum += alloc;
        }
        return {
          ...item.member,
          allocatedBudget: alloc
        };
      });

      // Generate simulated dialogue transcripts
      const negotiationTimestamp = new Date().toISOString();
      const leadMember = memberDetails[0] || { name: 'CEO Agent', member: { agentId: 'ceo', role: 'CEO Coordinator' } };

      const logs: NegotiationLog[] = [];

      // 1. CEO announcement
      logs.push({
        id: `rebal_${Date.now()}_1`,
        timestamp: new Date(Date.now() - 2000).toISOString(),
        senderId: leadMember.member.agentId,
        senderName: leadMember.name,
        senderRole: leadMember.member.role,
        message: `📢 INSTRUCTION: Budget rebalancing initiated. Allocating remaining pool of $${remainingBudget} Credits among active nodes based on live success rates. Please submit role outputs.`,
        type: 'announcement'
      });

      // 2. Members pitches
      memberDetails.forEach((item, idx) => {
        let pitchMsg = '';
        const sRate = item.successRate;
        const roleLower = item.member.role.toLowerCase();

        if (roleLower.includes('developer') || roleLower.includes('architect') || roleLower.includes('code')) {
          pitchMsg = `💻 System Sandbox operating at ${sRate}% reliability. Scaling compilation runs and full-stack APIs requires high credit load. Requesting $${Math.max(2, Math.round((sRate / totalSuccess) * remainingBudget))} Credits.`;
        } else if (roleLower.includes('research') || roleLower.includes('analyst')) {
          pitchMsg = `🔍 Factual retrieval indexing is verified at ${sRate}% confidence. Allocating $${Math.max(2, Math.round((sRate / totalSuccess) * remainingBudget))} Credits ensures broad coverage across private academic clusters.`;
        } else if (roleLower.includes('web') || roleLower.includes('browser') || roleLower.includes('harvest')) {
          pitchMsg = `🌐 Scraper pipeline processing is stable with ${sRate}% output fidelity. Requesting $${Math.max(2, Math.round((sRate / totalSuccess) * remainingBudget))} Credits for safe residential proxy rotation.`;
        } else if (roleLower.includes('writer') || roleLower.includes('content') || roleLower.includes('coordinator')) {
          pitchMsg = `✍️ Document synthesis is running smoothly at ${sRate}%. Formatting reports into clean documentation logs is balanced with standard credits.`;
        } else if (roleLower.includes('ui') || roleLower.includes('designer') || roleLower.includes('creative')) {
          pitchMsg = `🎨 Graphic and style compilers compiling styles at ${sRate}% aesthetics. Responsive CSS rendering and wireframing benefits from $${Math.max(2, Math.round((sRate / totalSuccess) * remainingBudget))} Credits.`;
        } else {
          pitchMsg = `⚡ Specialty operations active at ${sRate}% success rates. Optimal allocation matches structural team workloads.`;
        }

        logs.push({
          id: `rebal_${Date.now()}_pitch_${idx}`,
          timestamp: new Date(Date.now() - 1000).toISOString(),
          senderId: item.member.agentId,
          senderName: item.name,
          senderRole: item.member.role,
          message: pitchMsg,
          type: 'pitch'
        });
      });

      // 3. Resolution
      const breakdownText = updatedMembers.map(m => {
        const full = agents.find(a => a.id === m.agentId);
        return `${full ? full.name : m.agentId}: $${m.allocatedBudget} Credits`;
      }).join(', ');

      logs.push({
        id: `rebal_${Date.now()}_res`,
        timestamp: negotiationTimestamp,
        senderId: leadMember.member.agentId,
        senderName: leadMember.name,
        senderRole: leadMember.member.role,
        message: `✅ CONTRACT SIGNED: Proportional rebalancing successfully committed. Member distributions: ${breakdownText}. Ready for multi-flow operations.`,
        type: 'resolution'
      });

      // Update team in store
      team.members = updatedMembers;
      // Overwrite or append logs
      team.negotiationLogs = [...(team.negotiationLogs || []), ...logs];
      // Slightly improve success rating
      team.successRate = Math.min(100, (team.successRate || 95) + 1);

      store.updateTeam(team);
      res.json(team);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Reset or clear tables
  app.post('/api/clear', (req, res) => {
    try {
      store.clearAll();
      res.json({ success: true, message: 'All tables reset to clean defaults.' });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Dashboard calculations
  app.get('/api/stats', (req, res) => {
    try {
      const agents = store.getAgents();
      const tasks = store.getTasks();
      const messages = store.getMessages();

      const activeAgents = agents.filter(a => a.status !== 'offline').length;
      const totalTasks = tasks.length;
      const messagesExchanged = messages.length;

      // Find top agent by completed tasks count
      let topAgent = 'None';
      let maxCompleted = -1;
      agents.forEach(a => {
        if (a.tasksCompleted > maxCompleted) {
          maxCompleted = a.tasksCompleted;
          topAgent = a.name;
        }
      });

      // Sum settled agent costs
      let totalCost = 0;
      agents.forEach(a => {
        totalCost += a.tasksCompleted * a.costPerTask;
      });

      res.json({
        activeAgents,
        totalTasks,
        messagesExchanged,
        topAgent,
        // formatted rounded sum
        totalCost: parseFloat(totalCost.toFixed(3))
      });
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });

  // Get historical latency entries
  app.get('/api/analytics/latency', (req, res) => {
    try {
      const history = store.getLatencyHistory();
      res.json(history);
    } catch (e: any) {
      res.status(500).json({ error: e.message });
    }
  });


  // --- CHOOSE DEVELOPMENT VS PRODUCTION VITE SERVING ---

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    // Mount Vite asset handling middleware
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Starts Express and binds globally
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[AgentMesh Server] running successfully on http://0.0.0.0:${PORT}`);
    console.log(`[Mode]: ${process.env.NODE_ENV || 'development'}`);
  });

  // Background simulation of active heartbeats
  setInterval(() => {
    try {
      const agents = store.getAgents();
      agents.forEach(a => {
        if (a.status !== 'offline') {
          a.lastHeartbeat = new Date().toISOString();
        }
      });
      store.tickLatencyHistory();
      store.save();
    } catch (err) {
      // ignore
    }
  }, 7000);
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
