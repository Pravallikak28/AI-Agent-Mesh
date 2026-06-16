/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  Cpu,
  Layers,
  Globe,
  Search,
  Code,
  PenTool,
  Calculator,
  Layout,
  MessageSquare,
  RefreshCw,
  Play,
  CheckCircle,
  AlertCircle,
  TrendingUp,
  DollarSign,
  Settings,
  Clock,
  ArrowRight,
  Plus,
  Trash2,
  ExternalLink,
  ChevronRight,
  Sparkles,
  BookOpen,
  Database,
  Network,
  Users,
  Users2
} from 'lucide-react';

import { Agent, MemoryEvent, Message, TaskSession, TaskStep, DashboardStats, LatencyHistoryEntry, AgentTeam } from './types.js';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';

export default function App() {
  // Navigation & active screens
  const [activeTab, setActiveTab] = useState<'dashboard' | 'marketplace' | 'workspace' | 'bus' | 'memory' | 'analytics' | 'settings' | 'teams'>('dashboard');
  
  // State variables loaded from API
  const [agents, setAgents] = useState<Agent[]>([]);
  const [teams, setTeams] = useState<AgentTeam[]>([]);
  
  // Team creation inputs
  const [teamMissionInput, setTeamMissionInput] = useState('');
  const [teamNameInput, setTeamNameInput] = useState('');
  const [teamBudgetInput, setTeamBudgetInput] = useState('150');
  const [isFormingTeam, setIsFormingTeam] = useState(false);
  const [teamFormError, setTeamFormError] = useState('');
  const [stats, setStats] = useState<DashboardStats>({
    activeAgents: 0,
    totalTasks: 0,
    messagesExchanged: 0,
    topAgent: 'None',
    totalCost: 0
  });
  const [tasks, setTasks] = useState<TaskSession[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskSession | null>(null);
  const [memories, setMemories] = useState<MemoryEvent[]>([]);
  const [latencyHistory, setLatencyHistory] = useState<LatencyHistoryEntry[]>([]);
  
  // Input fields
  const [newPrompt, setNewPrompt] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [messageFilter, setMessageFilter] = useState<'all' | 'research' | 'browser' | 'code' | 'writer' | 'math' | 'design'>('all');
  const [selectedMemoryAgent, setSelectedMemoryAgent] = useState<string>('all');
  const [simulationSpeed, setSimulationSpeed] = useState<'realtime' | 'turbo'>('realtime');

  // Loading/Refresh indicators
  const [isLoading, setIsLoading] = useState(true);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  // Suggested quick prompts
  const suggestedPrompts = [
    "Research AI startups in digital healthcare batch 2025.",
    "Forecast EV market share of BYD vs Tesla with a 5-year statistical matrix projection.",
    "Build a robust FastAPI mock gateway server in python with OAuth routing checks.",
    "Draft a beautiful Tailwind UI dashboard with a Slate dark canvas design system."
  ];

  // Fetch initial baseline data
  const fetchData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [agentsRes, statsRes, tasksRes, memoriesRes, latencyRes, teamsRes] = await Promise.all([
        fetch('/api/agents').then(r => r.json()),
        fetch('/api/stats').then(r => r.json()),
        fetch('/api/tasks').then(r => r.json()),
        fetch('/api/memories').then(r => r.json()),
        fetch('/api/analytics/latency').then(r => r.json()),
        fetch('/api/teams').then(r => r.json()).catch(() => [])
      ]);
      
      setAgents(agentsRes);
      setStats(statsRes);
      setTasks(tasksRes);
      setMemories(memoriesRes);
      setLatencyHistory(latencyRes);
      setTeams(teamsRes || []);

      // Keep focus oncurrently active task if selected
      if (selectedTask) {
        const freshTask = tasksRes.find((t: TaskSession) => t.id === selectedTask.id);
        if (freshTask) {
          setSelectedTask(freshTask);
        }
      }
    } catch (e) {
      console.error('Failed to parse API states', e);
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(() => {
      fetchData(true);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // Polling for active running task
  useEffect(() => {
    let pollInterval: NodeJS.Timeout | null = null;
    
    // If we have a task running, we poll heavily (every 1.5s) to capture the streaming step actions
    const runningTask = tasks.find(t => t.status === 'running' || t.status === 'pending');
    if (runningTask) {
      setActiveTaskId(runningTask.id);
      pollInterval = setInterval(async () => {
        try {
          const res = await fetch(`/api/tasks/${runningTask.id}`);
          if (res.ok) {
            const freshTask: TaskSession = await res.json();
            
            // Update in tasks list
            setTasks(prev => prev.map(t => t.id === freshTask.id ? freshTask : t));
            
            // Keep selected matches
            if (selectedTask?.id === freshTask.id) {
              setSelectedTask(freshTask);
            } else if (!selectedTask && activeTab === 'workspace') {
              // Auto-focus on active stream if user is in workspace
              setSelectedTask(freshTask);
            }

            // Sync metrics and agent list during stream too
            const statsRes = await fetch('/api/stats');
            const statsData = await statsRes.json();
            setStats(statsData);

            if (freshTask.status === 'completed' || freshTask.status === 'failed') {
              // Trigger final refresh on finish
              fetchData(true);
              if (pollInterval) clearInterval(pollInterval);
              setActiveTaskId(null);
            }
          }
        } catch (err) {
          console.error('Task polling error:', err);
        }
      }, 1500);
    } else {
      setActiveTaskId(null);
    }

    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [tasks, selectedTask, activeTab]);

  // Submit new task dispatch
  const handleLaunchTask = async (e?: React.FormEvent, promptValue?: string) => {
    if (e) e.preventDefault();
    const targetPrompt = promptValue || newPrompt;
    if (!targetPrompt.trim() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: targetPrompt })
      });
      if (res.ok) {
        const task: TaskSession = await res.json();
        setNewPrompt('');
        
        // Optimistically add task to state
        setTasks(prev => [task, ...prev]);
        setSelectedTask(task);
        setActiveTab('workspace'); // Auto-switch to showcase streaming Trace Logs immediately!
      }
    } catch (err) {
      console.warn('Network timeout spawning task, starting manual polling.', err);
    } finally {
      setIsSubmitting(false);
      fetchData(true);
    }
  };

  // Clear database mock triggers
  const handleResetMesh = async () => {
    if (!confirm('Are you sure you want to reset the AgentMesh database? This clears all past memories, log messages, and sets nodes to Idle.')) return;
    try {
      const res = await fetch('/api/clear', { method: 'POST' });
      if (res.ok) {
        setSelectedTask(null);
        fetchData();
        alert('AgentMesh Database initialized back to pristine defaults.');
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Form Team via Multi-Agent Selection logic
  const handleFormTeam = async () => {
    if (!teamMissionInput.trim()) {
      setTeamFormError('Please enter a mission objective for the team.');
      return;
    }
    setIsFormingTeam(true);
    setTeamFormError('');
    try {
      const res = await fetch('/api/teams/form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: teamNameInput.trim() || undefined,
          mission: teamMissionInput.trim(),
          budget: Number(teamBudgetInput) || undefined
        })
      });
      if (res.ok) {
        // Clear form inputs
        setTeamNameInput('');
        setTeamMissionInput('');
        setTeamBudgetInput('150');
        // Refresh with background updates
        await fetchData(true);
      } else {
        const errJson = await res.json().catch(() => ({}));
        setTeamFormError(errJson.error || 'Failed to form team. Please check requirements.');
      }
    } catch (e: any) {
      console.error(e);
      setTeamFormError('Network communication failure connecting to mesh.');
    } finally {
      setIsFormingTeam(false);
    }
  };

  // 1-second dynamic UI tick
  useEffect(() => {
    const t = setInterval(() => {
      setTick(prev => prev + 1);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // Heartbeat calculation utility
  const getHeartbeatState = (agent: Agent) => {
    if (agent.status === 'offline') {
      return {
        label: 'OFFLINE',
        color: 'text-rose-500 border-rose-500/20 bg-rose-500/10',
        dot: 'bg-rose-500',
        pulse: false,
        secondsAgo: -1
      };
    }
    if (!agent.lastHeartbeat) {
      return {
        label: 'NO HEARTBEAT',
        color: 'text-slate-500 border-slate-700/20 bg-slate-900/15',
        dot: 'bg-slate-600',
        pulse: false,
        secondsAgo: -1
      };
    }
    const diffMs = Date.now() - new Date(agent.lastHeartbeat).getTime();
    const secondsAgo = Math.max(0, Math.floor(diffMs / 1000));
    
    if (secondsAgo > 30) {
      return {
        label: 'HEARTBEAT LOST',
        color: 'text-rose-450 border-rose-500/20 bg-rose-950/15',
        dot: 'bg-rose-500',
        pulse: false,
        secondsAgo
      };
    }
    if (secondsAgo > 15) {
      return {
        label: 'HEARTBEAT LATE',
        color: 'text-amber-400 border-amber-500/20 bg-amber-950/15',
        dot: 'bg-amber-500',
        pulse: true,
        secondsAgo
      };
    }
    return {
      label: 'ACTIVE',
      color: 'text-emerald-400 border-emerald-500/25 bg-emerald-950/20',
      dot: 'bg-emerald-400',
      pulse: true,
      secondsAgo
    };
  };

  // Health Score Calculation based on latency, uptime, and recent successful task completions
  const calculateHealthScore = (agent: Agent) => {
    if (agent.status === 'offline') {
      return {
        score: 0,
        latencyScore: 0,
        uptimeScore: 0,
        successScore: 0,
        color: 'text-rose-500',
        bgClass: 'bg-rose-500/10 border-rose-500/20',
        label: 'Offline'
      };
    }

    // 1. Latency Score (35%)
    let latencyScore = 100;
    const latestEntry = latencyHistory[latencyHistory.length - 1];
    const lat = latestEntry ? latestEntry[agent.id as keyof LatencyHistoryEntry] : null;
    if (typeof lat === 'number') {
      // 50ms or less -> 100
      // 500ms or more -> 20
      latencyScore = Math.max(15, Math.min(100, Math.round(100 - ((lat - 50) * 85 / 450))));
    }

    // 2. Uptime Score (35%)
    let uptimeScore = 100;
    if (latencyHistory.length > 0) {
      const key = agent.id as keyof LatencyHistoryEntry;
      const validTicks = latencyHistory.filter(entry => entry[key] !== null).length;
      uptimeScore = Math.round((validTicks / latencyHistory.length) * 100);
    } else {
      const hbStatus = getHeartbeatState(agent);
      if (hbStatus.label === 'ACTIVE') uptimeScore = 100;
      else if (hbStatus.label === 'HEARTBEAT LATE') uptimeScore = 75;
      else uptimeScore = 20;
    }

    // 3. Success Factor / completed tasks rate (30%)
    const successScore = agent.successRate || 95;

    const score = Math.round(
      (latencyScore * 0.35) + 
      (uptimeScore * 0.35) + 
      (successScore * 0.30)
    );

    let color = 'text-emerald-400';
    let bgClass = 'bg-emerald-500/10 border-emerald-500/20';
    let label = 'Optimal';

    if (score < 40) {
      color = 'text-rose-500';
      bgClass = 'bg-rose-500/10 border-rose-500/20';
      label = 'Degraded';
    } else if (score < 75) {
      color = 'text-amber-500';
      bgClass = 'bg-amber-500/10 border-amber-500/20';
      label = 'Warning';
    } else if (score < 90) {
      color = 'text-emerald-500';
      bgClass = 'bg-emerald-500/10 border-emerald-500/20';
      label = 'Healthy';
    }

    return {
      score,
      latencyScore,
      uptimeScore,
      successScore,
      color,
      bgClass,
      label
    };
  };

  // Heartbeat Uptime statistics for the analytical bar chart visualization
  const getUptimeData = () => {
    return agents.map(agent => {
      let uptimePercent = 100;
      if (latencyHistory.length > 0) {
        const key = agent.id as keyof LatencyHistoryEntry;
        const validTicks = latencyHistory.filter(entry => entry[key] !== null).length;
        uptimePercent = Math.round((validTicks / latencyHistory.length) * 100);
      } else {
        const hbStatus = getHeartbeatState(agent);
        if (hbStatus.label === 'ACTIVE') uptimePercent = 100;
        else if (hbStatus.label === 'HEARTBEAT LATE') uptimePercent = 85;
        else if (hbStatus.label === 'HEARTBEAT LOST') uptimePercent = 40;
        else uptimePercent = 0;
      }

      if (agent.status === 'offline') {
        uptimePercent = 0;
      }

      // Determine bar color bases matching the status schema
      let barColor = '#10b981'; // emerald
      if (uptimePercent < 50) {
        barColor = '#f43f5e'; // rose
      } else if (uptimePercent < 85) {
        barColor = '#f59e0b'; // amber
      } else if (uptimePercent < 95) {
        barColor = '#3b82f6'; // blue
      }

      return {
        name: agent.name.replace(" Agent", "").replace(" Node", "").replace(" Node", ""), // shorter for axes
        fullName: agent.name,
        uptime: uptimePercent,
        color: barColor
      };
    });
  };

  // getAgentNodeVisuals: calculates coordinates, opacity, scale-rate, glowing filters and color values dynamically based on heartbeat
  const getAgentNodeVisuals = (agentId: string) => {
    const agent = agents.find(a => a.id === agentId);
    if (!agent) {
      return {
        opacity: 0.5,
        color: '#1e293b',
        fill: '#475569',
        pulseType: 'none',
        secondsAgo: -1,
        strokeWidth: '2.5',
        glowingFilter: '',
      };
    }
    const hb = getHeartbeatState(agent);
    let opacity = 1.0;
    let pulseType: 'active-working' | 'active-idle' | 'late' | 'lost' | 'offline' = 'active-idle';
    
    if (hb.label === 'OFFLINE') {
      opacity = 0.35;
      pulseType = 'offline';
    } else if (hb.label === 'HEARTBEAT LOST') {
      opacity = 0.55;
      pulseType = 'lost';
    } else if (hb.label === 'HEARTBEAT LATE') {
      opacity = 0.82;
      pulseType = 'late';
    } else {
      if (activeWorkingAgentId === agentId) {
        pulseType = 'active-working';
      } else {
        pulseType = 'active-idle';
      }
    }

    let color = '#3b82f6';
    if (hb.label === 'OFFLINE' || hb.label === 'HEARTBEAT LOST') {
      color = '#ef4444'; // Red for down/lost signals
    } else if (hb.label === 'HEARTBEAT LATE') {
      color = '#f59e0b'; // Amber warning
    } else if (activeWorkingAgentId === agentId) {
      color = '#10b981'; // Emerald active green
    } else {
      color = '#38bdf8'; // Sky blue for healthy connection
    }

    // Outer boundary vs Inner core circle fill
    const fill = color;

    let breathingClass = 'breathe-node-idle';
    if (pulseType === 'active-working') {
      breathingClass = 'breathe-node-fast';
    } else if (pulseType === 'late') {
      breathingClass = 'breathe-node-late';
    } else if (pulseType === 'lost') {
      breathingClass = 'breathe-node-lost';
    } else if (pulseType === 'offline') {
      breathingClass = 'breathe-node-static';
    }

    return {
      opacity,
      color,
      fill,
      pulseType,
      breathingClass,
      secondsAgo: hb.secondsAgo,
      strokeWidth: (activeWorkingAgentId === agentId || hb.label !== 'ACTIVE') ? '4' : '2.5',
      glowingFilter: activeWorkingAgentId === agentId ? 'url(#glow-emerald)' : '',
    };
  };

  const getAgentSvgColor = (agentId: string) => {
    return getAgentNodeVisuals(agentId).color;
  };

  const getAgentSvgFillColor = (agentId: string) => {
    return getAgentNodeVisuals(agentId).fill;
  };

  const handlePingNode = async (agentId: string) => {
    try {
      const res = await fetch(`/api/agents/${agentId}/ping`, { method: 'POST' });
      if (res.ok) {
        const updatedAgents = await res.json();
        setAgents(updatedAgents);
      }
    } catch (e) {
      console.error('Failed to ping agent', e);
    }
  };

  const handleDisconnectNode = async (agentId: string) => {
    try {
      const res = await fetch(`/api/agents/${agentId}/disconnect`, { method: 'POST' });
      if (res.ok) {
        const updatedAgents = await res.json();
        setAgents(updatedAgents);
      }
    } catch (e) {
      console.error('Failed to disconnect agent', e);
    }
  };

  // Helper mapping values to visual representation
  const getAgentIcon = (agentId: string) => {
    switch (agentId) {
      case 'research-agent': return <Search id={`icon-${agentId}`} className="text-emerald-400 w-5 h-5 animate-pulse" />;
      case 'browser-agent': return <Globe id={`icon-${agentId}`} className="text-blue-400 w-5 h-5" />;
      case 'code-agent': return <Code id={`icon-${agentId}`} className="text-purple-400 w-5 h-5 font-bold" />;
      case 'writer-agent': return <PenTool id={`icon-${agentId}`} className="text-amber-400 w-5 h-5" />;
      case 'math-agent': return <Calculator id={`icon-${agentId}`} className="text-rose-400 w-5 h-5" />;
      case 'design-agent': return <Layers id={`icon-${agentId}`} className="text-cyan-400 w-5 h-5" />;
      default: return <Cpu id={`icon-${agentId}`} className="text-slate-400 w-5 h-5" />;
    }
  };

  const getAgentBadgeColor = (agentId: string) => {
    switch (agentId) {
      case 'research-agent': return 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30';
      case 'browser-agent': return 'bg-blue-950/40 text-blue-300 border-blue-500/30';
      case 'code-agent': return 'bg-purple-950/40 text-purple-300 border-purple-500/30';
      case 'writer-agent': return 'bg-amber-950/40 text-amber-300 border-amber-500/30';
      case 'math-agent': return 'bg-rose-950/40 text-rose-300 border-rose-500/30';
      case 'design-agent': return 'bg-cyan-950/40 text-cyan-300 border-cyan-500/30';
      default: return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  // Find active running agent in steps list for dynamic network rendering
  const activeWorkingAgentId = (() => {
    if (!selectedTask || selectedTask.status !== 'running') return null;
    const runningStep = [...selectedTask.steps].reverse().find(s => s.status === 'working' || s.status === 'thinking' || s.status === 'searching' || s.status === 'communicating');
    return runningStep ? runningStep.agentId : null;
  })();

  return (
    <div className="min-h-screen bg-[#080a0f] text-slate-150 flex flex-col dot-grid" id="main-container">
      
      {/* Dynamic Header */}
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-50" id="navbar">
        <div className="flex items-center space-x-3" id="logo-block">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-mesh shadow-lg shadow-emerald-500/20 to-brand-hub flex items-center justify-center relative overflow-hidden" id="logo-icon">
            <div className="absolute inset-[2px] bg-slate-950 rounded-[10px] flex items-center justify-center">
              <Network className="w-5 h-5 text-emerald-400 animate-spin-slow" />
            </div>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold tracking-tight font-display text-white">AgentMesh</h1>
              <span className="text-[10px] font-mono leading-none bg-emerald-500/10 text-emerald-400 px-1.5 py-0.5 rounded border border-emerald-500/20">v1.2-Nexus</span>
            </div>
            <p className="text-xs text-slate-400">Decentralized Autonomous Multi-Agent OS</p>
          </div>
        </div>

        {/* Global Stats bar top right */}
        <div className="hidden lg:flex items-center space-x-6 text-xs font-mono" id="top-stats-summary">
          <div className="flex items-center space-x-2 bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-slate-400">Mesh Status:</span>
            <span className="text-white font-medium">HEALTHY</span>
          </div>
          <div className="flex items-center space-x-2 bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-800">
            <Activity className="w-3.5 h-3.5 text-purple-400" />
            <span className="text-slate-400">Active Hops:</span>
            <span className="text-white font-medium">{stats.activeAgents}/6 Nodes</span>
          </div>
          <div className="flex items-center space-x-2 bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-800">
            <DollarSign className="w-3.5 h-3.5 text-amber-500" />
            <span className="text-slate-400">Network Settled:</span>
            <span className="text-amber-300 font-semibold">${stats.totalCost.toFixed(3)}</span>
          </div>
          <button 
            onClick={() => fetchData()}
            className="p-1 px-2.5 rounded-md hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white transition-all flex items-center space-x-1"
            title="Refresh network registry"
            id="global-refresh-btn"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Sync</span>
          </button>
        </div>
      </header>

      {/* Main Container Layout */}
      <div className="flex-1 flex flex-col md:flex-row" id="workspace-layout">
        
        {/* Sidebar Nav */}
        <aside className="w-full md:w-64 bg-slate-950/40 border-r border-slate-900/60 p-4 shrink-0 flex flex-col justify-between" id="sidebar-nav">
          <div className="space-y-6" id="nav-group-top">
            {/* Primary workspace creator */}
            <div className="mb-4" id="task-creator-trigger-box">
              <button
                onClick={() => {
                  setActiveTab('workspace');
                  setSelectedTask(null);
                }}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 text-black font-semibold text-sm shadow-lg shadow-emerald-500/10 hover:shadow-emerald-500/20 active:translate-y-[1px] transition-all flex items-center justify-center space-x-2"
                id="new-workspace-task-btn"
              >
                <Plus className="w-4 h-4 text-black stroke-[3]" />
                <span>Orchestrate Task</span>
              </button>
            </div>

            <div className="space-y-1.5" id="navigation-list">
              <p className="text-[10px] font-semibold text-slate-500 tracking-wider font-mono px-3 uppercase mb-2">Network Control</p>
              
              <button
                id="tab-dashboard"
                onClick={() => setActiveTab('dashboard')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'dashboard'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Layout className="w-4 h-4" />
                  <span>Agent Dashboard</span>
                </div>
                <ChevronRight className={`w-3.5 h-3.5 transition-transform ${activeTab === 'dashboard' ? 'rotate-90' : ''}`} />
              </button>

              <button
                id="tab-workspace"
                onClick={() => setActiveTab('workspace')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'workspace'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Cpu className="w-4 h-4" />
                  <span>Streaming Workspace</span>
                </div>
                {activeTaskId && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                )}
              </button>

              <button
                id="tab-marketplace"
                onClick={() => setActiveTab('marketplace')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'marketplace'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Database className="w-4 h-4" />
                  <span>Agent Marketplace</span>
                </div>
                <span className="text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-400 px-1.5 py-0.2 rounded border border-indigo-500/20">6</span>
              </button>

              <button
                id="tab-teams"
                onClick={() => setActiveTab('teams')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'teams'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Users className="w-4 h-4" />
                  <span>Agent Teams</span>
                </div>
                <span className="text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 px-1.5 py-0.2 rounded border border-emerald-500/20" id="teams-badge-count">{teams.length}</span>
              </button>

              <p className="text-[10px] font-semibold text-slate-500 tracking-wider font-mono px-3 uppercase mt-6 mb-2">Audit & Protocols</p>

              <button
                id="tab-bus"
                onClick={() => setActiveTab('bus')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'bus'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <MessageSquare className="w-4 h-4" />
                  <span>Communication Bus</span>
                </div>
              </button>

              <button
                id="tab-memory"
                onClick={() => setActiveTab('memory')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'memory'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <BookOpen className="w-4 h-4" />
                  <span>Memory Vault</span>
                </div>
              </button>

              <button
                id="tab-analytics"
                onClick={() => setActiveTab('analytics')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'analytics'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <TrendingUp className="w-4 h-4" />
                  <span>Hop Analytics</span>
                </div>
              </button>

              <button
                id="tab-settings"
                onClick={() => setActiveTab('settings')}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeTab === 'settings'
                    ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border border-slate-800 text-emerald-400'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/40 border border-transparent'
                }`}
              >
                <div className="flex items-center space-x-3">
                  <Settings className="w-4 h-4" />
                  <span>System Settings</span>
                </div>
              </button>
            </div>
          </div>

          {/* Sidebar bottom */}
          <div className="border-t border-slate-900 pt-4 mt-4 space-y-3" id="sidebar-bottom">
            <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-900 text-xs text-slate-400" id="current-runner-label">
              <span className="font-mono text-[10px] text-brand-mesh font-bold block mb-1">PROMPT COORDINATOR</span>
              <p className="line-clamp-2 leading-relaxed">
                {activeTaskId 
                  ? tasks.find(t => t.id === activeTaskId)?.prompt 
                  : "Mesh is synchronized. Awaiting input mandate..."}
              </p>
            </div>
            <div className="px-3 py-1 flex items-center justify-between text-[11px] text-slate-500 font-mono" id="system-time-stamp">
              <span>EST. SETTLEMENT</span>
              <span>$0.015 / Job</span>
            </div>
          </div>
        </aside>

        {/* Core Stage Area */}
        <main className="flex-1 p-6 overflow-y-auto max-w-7xl mx-auto w-full space-y-6" id="stage-viewport">
          
          {isLoading && (
            <div className="py-20 flex flex-col items-center justify-center space-y-4" id="global-loader">
              <div className="w-12 h-12 rounded-full border-4 border-slate-800 border-t-emerald-500 animate-spin"></div>
              <p className="text-sm font-mono text-slate-400">Loading AgentMesh environment data...</p>
            </div>
          )}

          {!isLoading && (
            <>
              {/* --- 1. DASHBOARD VIEW --- */}
              {activeTab === 'dashboard' && (
                <div className="space-y-6" id="view-dashboard">
                  {/* Top Welcome Title Banner */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-gradient-to-r from-slate-950 to-slate-900/40 border border-slate-850 relative overflow-hidden" id="dashboard-hero-banner">
                    <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial-gradient from-emerald-500/5 to-transparent pointer-events-none"></div>
                    <div className="space-y-1 relative z-10">
                      <h2 className="text-2xl font-bold font-display text-white">Mesh Operations HUD</h2>
                      <p className="text-sm text-slate-400 max-w-xl">
                        Monitor decentralized transactions, deploy prompt mandates, and track downstream routing hops among active autonomous sub-agents.
                      </p>
                    </div>
                    <div className="flex items-center space-x-3 shrink-0" id="sim-speed-toggles">
                      <span className="text-xs font-mono text-slate-500">Mesh Sync Rate:</span>
                      <div className="bg-slate-950 p-1.5 rounded-xl border border-slate-800 flex items-center space-x-1">
                        <button
                          onClick={() => setSimulationSpeed('realtime')}
                          className={`px-3 py-1 text-xs font-mono rounded ${simulationSpeed === 'realtime' ? 'bg-emerald-500 text-black font-semibold' : 'text-slate-400 hover:text-white'}`}
                        >
                          HEURISTIC
                        </button>
                        <button
                          onClick={() => setSimulationSpeed('turbo')}
                          className={`px-3 py-1 text-xs font-mono rounded ${simulationSpeed === 'turbo' ? 'bg-purple-600 text-white font-semibold' : 'text-slate-400 hover:text-white'}`}
                        >
                          TURBO
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Core Metrics Cards Grid */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-4" id="metrics-grid">
                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-900 flex flex-col justify-between space-y-4" id="metric-active-nodes">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-slate-400">ACTIVE LOGICAL NODES</span>
                        <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                          <Cpu className="w-4 h-4 text-emerald-400" />
                        </div>
                      </div>
                      <div>
                        <span className="text-2xl font-bold font-display text-white">{stats.activeAgents}</span>
                        <p className="text-[10px] text-emerald-400 font-mono mt-1">● Online Registry</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-900 flex flex-col justify-between space-y-4" id="metric-orchest-tasks">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-slate-400">DECISION JOBS SPUN</span>
                        <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                          <Activity className="w-4 h-4 text-blue-400" />
                        </div>
                      </div>
                      <div>
                        <span className="text-2xl font-bold font-display text-white">{stats.totalTasks}</span>
                        <p className="text-[10px] text-slate-500 font-mono mt-1">Across multiple sessions</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-900 flex flex-col justify-between space-y-4" id="metric-exchanges">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-slate-400">BUS MESSAGES</span>
                        <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
                          <MessageSquare className="w-4 h-4 text-purple-400" />
                        </div>
                      </div>
                      <div>
                        <span className="text-2xl font-bold font-display text-white">{stats.messagesExchanged}</span>
                        <p className="text-[10px] text-purple-400 font-mono mt-1">Inter-agent dialogues</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-900 flex flex-col justify-between space-y-4" id="metric-top-agent">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-slate-400">TOP WORKER NODE</span>
                        <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                          <Sparkles className="w-4 h-4 text-amber-400" />
                        </div>
                      </div>
                      <div>
                        <span className="text-lg font-bold truncate block text-amber-300 font-display">{stats.topAgent}</span>
                        <p className="text-[10px] text-slate-500 font-mono mt-1">Highest completed count</p>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-900 flex flex-col justify-between space-y-4 col-span-2 lg:col-span-1" id="metric-costs">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-slate-400">SETTLED COST</span>
                        <div className="w-7 h-7 rounded-lg bg-rose-500/10 flex items-center justify-center">
                          <DollarSign className="w-4 h-4 text-rose-400" />
                        </div>
                      </div>
                      <div>
                        <span className="text-2xl font-bold font-display text-emerald-300">${stats.totalCost.toFixed(3)}</span>
                        <p className="text-[10px] text-slate-500 font-mono mt-1">Settled automatically</p>
                      </div>
                    </div>
                  </div>

                  {/* Interactive Dynamic Graph Visualizer Section */}
                  <div className="bg-[#0b0e14] rounded-2xl border border-slate-900 p-6 space-y-4 text-center relative overflow-hidden" id="interactive-mesh-visualizer">
                    <div className="absolute top-4 left-4 flex items-center space-x-2 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono" id="graph-title-label">
                      <Network className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-slate-300 font-medium font-sans">AGENTMESH PROTOCOL NETWORK GRAPH</span>
                    </div>

                    <div className="absolute top-4 right-4 text-[10px] text-slate-500 font-mono uppercase bg-slate-950/50 px-2.5 py-1 rounded border border-slate-900" id="status-legend">
                      Green pulse indicates active node path execution
                    </div>

                    {/* SVG GRAPH BLOCK */}
                    <div className="py-12 px-6 flex items-center justify-center" id="mesh-svg-wrapper">
                      <div className="relative w-full max-w-4xl" id="svg-relative-canvas">
                        {/* Dynamic glow indicators behind SVG nodes */}
                        <div className="absolute inset-0 bg-radial-gradient from-emerald-500/5 to-transparent pointer-events-none"></div>
                        
                        <svg viewBox="0 0 800 320" xmlns="http://www.w3.org/2000/svg" className="w-full h-auto" id="network-svg">
                          <defs>
                            <linearGradient id="purple-emerald" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.8" />
                              <stop offset="100%" stopColor="#10b981" stopOpacity="0.8" />
                            </linearGradient>
                            <filter id="glow-emerald" x="-20%" y="-20%" width="140%" height="140%">
                              <feGaussianBlur stdDeviation="8" result="blur" />
                              <feComposite in="SourceGraphic" in2="blur" operator="over" />
                            </filter>
                          </defs>

                          {/* Connection Lines (Paths) */}
                          {/* Orchestrator -> Research */}
                          <path id="path-rec-research" d="M 120 160 Q 200 80 300 100" stroke={getAgentNodeVisuals('research-agent').color} strokeWidth="2.5" fill="none" opacity={getAgentNodeVisuals('research-agent').opacity} strokeDasharray={activeWorkingAgentId === 'research-agent' ? '6 6' : ''} className={activeWorkingAgentId === 'research-agent' ? 'animate-[dash_2s_linear_infinite]' : 'transition-colors duration-500'} />
                          {/* Research -> Browser */}
                          <path id="path-rec-browser" d="M 300 100 Q 380 60 480 130" stroke={getAgentNodeVisuals('browser-agent').color} strokeWidth="2.5" fill="none" opacity={getAgentNodeVisuals('browser-agent').opacity} strokeDasharray={activeWorkingAgentId === 'browser-agent' ? '6 6' : ''} className={activeWorkingAgentId === 'browser-agent' ? 'animate-[dash_2s_linear_infinite]' : 'transition-colors duration-500'} />
                          {/* Browser -> Code */}
                          <path id="path-rec-code" d="M 480 130 Q 560 180 660 120" stroke={getAgentNodeVisuals('code-agent').color} strokeWidth="2.5" fill="none" opacity={getAgentNodeVisuals('code-agent').opacity} strokeDasharray={activeWorkingAgentId === 'code-agent' ? '6 6' : ''} className={activeWorkingAgentId === 'code-agent' ? 'animate-[dash_2s_linear_infinite]' : 'transition-colors duration-500'} />
                          {/* Browser -> Writer */}
                          <path id="path-rec-writer-browser" d="M 480 130 Q 420 250 320 240" stroke={getAgentNodeVisuals('writer-agent').color} strokeWidth="2.5" fill="none" opacity={getAgentNodeVisuals('writer-agent').opacity} strokeDasharray={activeWorkingAgentId === 'writer-agent' ? '6 6' : ''} className={activeWorkingAgentId === 'writer-agent' ? 'animate-[dash_2s_linear_infinite]' : 'transition-colors duration-500'} />
                          {/* Code -> Writer */}
                          <path id="path-rec-writer-code" d="M 660 120 Q 500 280 320 240" stroke={getAgentNodeVisuals('writer-agent').color} strokeWidth="2.2" fill="none" opacity={getAgentNodeVisuals('writer-agent').opacity} strokeDasharray={activeWorkingAgentId === 'writer-agent' ? '6 6' : ''} className={activeWorkingAgentId === 'writer-agent' ? 'animate-[dash_2s_linear_infinite]' : 'transition-colors duration-500'} />
                          {/* Research -> Math */}
                          <path id="path-rec-math" d="M 300 100 Q 200 220 160 220" stroke={getAgentNodeVisuals('math-agent').color} strokeWidth="2.0" fill="none" opacity={getAgentNodeVisuals('math-agent').opacity} className="transition-colors duration-500" />
                          {/* Design -> Code */}
                          <path id="path-rec-design" d="M 520 250 Q 590 220 660 120" stroke={getAgentNodeVisuals('code-agent').color} strokeWidth="2.0" fill="none" opacity={getAgentNodeVisuals('code-agent').opacity} className="transition-colors duration-500" />

                          {/* Master Orchestrator Node */}
                          <g className="cursor-pointer transform hover:scale-105 transition-all">
                            <circle cx="120" cy="160" r="14" fill="none" stroke="#7c3aed" className="animate-pulse-ring-grow pointer-events-none" />
                            <circle cx="120" cy="160" r="32" fill="#0f172a" stroke="#7c3aed" strokeWidth="3.5" filter={activeWorkingAgentId === 'master' ? 'url(#glow-emerald)' : ''} />
                            <circle cx="120" cy="160" r="14" fill="#7c3aed" className="animate-pulse" />
                            <text x="120" y="210" textAnchor="middle" fill="#c084fc" fontSize="11" fontFamily="Space Grotesk">MASTER NEXUS</text>
                            <text x="120" y="222" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="JetBrains Mono">Orchestrator</text>
                          </g>

                          {/* Research Node */}
                          <g 
                            className="cursor-pointer transition-all duration-550 hover:scale-105"
                            opacity={getAgentNodeVisuals('research-agent').opacity}
                            id="svg-node-research"
                          >
                            {getAgentNodeVisuals('research-agent').pulseType === 'active-working' && (
                              <circle cx="300" cy="100" r="10" fill="none" stroke="#10b981" className="animate-pulse-ring-grow-fast pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('research-agent').pulseType === 'active-idle' && (
                              <circle cx="300" cy="100" r="10" fill="none" stroke="#38bdf8" className="animate-pulse-ring-grow pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('research-agent').pulseType === 'late' && (
                              <circle cx="300" cy="100" r="10" fill="none" stroke="#f59e0b" className="animate-pulse-ring-late pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('research-agent').pulseType === 'lost' && (
                              <circle cx="300" cy="100" r="10" fill="none" stroke="#ef4444" className="animate-pulse-ring-lost pointer-events-none" />
                            )}

                            <circle cx="300" cy="100" r="28" fill="#030712" stroke={getAgentNodeVisuals('research-agent').color} strokeWidth={getAgentNodeVisuals('research-agent').strokeWidth} filter={getAgentNodeVisuals('research-agent').glowingFilter} className={`transition-all duration-350 ${getAgentNodeVisuals('research-agent').breathingClass}`} />
                            <circle cx="300" cy="100" r="10" fill={getAgentNodeVisuals('research-agent').fill} className={`transition-all duration-350 ${getAgentNodeVisuals('research-agent').breathingClass}`} />
                            <text x="300" y="145" textAnchor="middle" fill={getAgentNodeVisuals('research-agent').color} fontSize="11" className="font-semibold select-none transition-colors duration-350">Research Agent</text>
                            <text x="300" y="157" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="JetBrains Mono" className="select-none opacity-85">research-agent</text>
                          </g>

                          {/* Browser Node */}
                          <g 
                            className="cursor-pointer transition-all duration-550 hover:scale-105"
                            opacity={getAgentNodeVisuals('browser-agent').opacity}
                            id="svg-node-browser"
                          >
                            {getAgentNodeVisuals('browser-agent').pulseType === 'active-working' && (
                              <circle cx="480" cy="130" r="10" fill="none" stroke="#10b981" className="animate-pulse-ring-grow-fast pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('browser-agent').pulseType === 'active-idle' && (
                              <circle cx="480" cy="130" r="10" fill="none" stroke="#38bdf8" className="animate-pulse-ring-grow pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('browser-agent').pulseType === 'late' && (
                              <circle cx="480" cy="130" r="10" fill="none" stroke="#f59e0b" className="animate-pulse-ring-late pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('browser-agent').pulseType === 'lost' && (
                              <circle cx="480" cy="130" r="10" fill="none" stroke="#ef4444" className="animate-pulse-ring-lost pointer-events-none" />
                            )}

                            <circle cx="480" cy="130" r="28" fill="#030712" stroke={getAgentNodeVisuals('browser-agent').color} strokeWidth={getAgentNodeVisuals('browser-agent').strokeWidth} filter={getAgentNodeVisuals('browser-agent').glowingFilter} className={`transition-all duration-350 ${getAgentNodeVisuals('browser-agent').breathingClass}`} />
                            <circle cx="480" cy="130" r="10" fill={getAgentNodeVisuals('browser-agent').fill} className={`transition-all duration-350 ${getAgentNodeVisuals('browser-agent').breathingClass}`} />
                            <text x="480" y="175" textAnchor="middle" fill={getAgentNodeVisuals('browser-agent').color} fontSize="11" className="font-semibold select-none transition-colors duration-350">Browser Agent</text>
                            <text x="480" y="187" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="JetBrains Mono" className="select-none opacity-85">browser-agent</text>
                          </g>

                          {/* Code Node */}
                          <g 
                            className="cursor-pointer transition-all duration-550 hover:scale-105"
                            opacity={getAgentNodeVisuals('code-agent').opacity}
                            id="svg-node-code"
                          >
                            {getAgentNodeVisuals('code-agent').pulseType === 'active-working' && (
                              <circle cx="660" cy="120" r="10" fill="none" stroke="#10b981" className="animate-pulse-ring-grow-fast pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('code-agent').pulseType === 'active-idle' && (
                              <circle cx="660" cy="120" r="10" fill="none" stroke="#38bdf8" className="animate-pulse-ring-grow pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('code-agent').pulseType === 'late' && (
                              <circle cx="660" cy="120" r="10" fill="none" stroke="#f59e0b" className="animate-pulse-ring-late pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('code-agent').pulseType === 'lost' && (
                              <circle cx="660" cy="120" r="10" fill="none" stroke="#ef4444" className="animate-pulse-ring-lost pointer-events-none" />
                            )}

                            <circle cx="660" cy="120" r="28" fill="#030712" stroke={getAgentNodeVisuals('code-agent').color} strokeWidth={getAgentNodeVisuals('code-agent').strokeWidth} filter={getAgentNodeVisuals('code-agent').glowingFilter} className={`transition-all duration-350 ${getAgentNodeVisuals('code-agent').breathingClass}`} />
                            <circle cx="660" cy="120" r="10" fill={getAgentNodeVisuals('code-agent').fill} className={`transition-all duration-350 ${getAgentNodeVisuals('code-agent').breathingClass}`} />
                            <text x="660" y="165" textAnchor="middle" fill={getAgentNodeVisuals('code-agent').color} fontSize="11" className="font-semibold select-none transition-colors duration-350">Code Agent</text>
                            <text x="660" y="177" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="JetBrains Mono" className="select-none opacity-85">code-agent</text>
                          </g>

                          {/* Writer Node */}
                          <g 
                            className="cursor-pointer transition-all duration-550 hover:scale-105"
                            opacity={getAgentNodeVisuals('writer-agent').opacity}
                            id="svg-node-writer"
                          >
                            {getAgentNodeVisuals('writer-agent').pulseType === 'active-working' && (
                              <circle cx="320" cy="240" r="10" fill="none" stroke="#10b981" className="animate-pulse-ring-grow-fast pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('writer-agent').pulseType === 'active-idle' && (
                              <circle cx="320" cy="240" r="10" fill="none" stroke="#38bdf8" className="animate-pulse-ring-grow pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('writer-agent').pulseType === 'late' && (
                              <circle cx="320" cy="240" r="10" fill="none" stroke="#f59e0b" className="animate-pulse-ring-late pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('writer-agent').pulseType === 'lost' && (
                              <circle cx="320" cy="240" r="10" fill="none" stroke="#ef4444" className="animate-pulse-ring-lost pointer-events-none" />
                            )}

                            <circle cx="320" cy="240" r="28" fill="#030712" stroke={getAgentNodeVisuals('writer-agent').color} strokeWidth={getAgentNodeVisuals('writer-agent').strokeWidth} filter={getAgentNodeVisuals('writer-agent').glowingFilter} className={`transition-all duration-350 ${getAgentNodeVisuals('writer-agent').breathingClass}`} />
                            <circle cx="320" cy="240" r="10" fill={getAgentNodeVisuals('writer-agent').fill} className={`transition-all duration-350 ${getAgentNodeVisuals('writer-agent').breathingClass}`} />
                            <text x="320" y="285" textAnchor="middle" fill={getAgentNodeVisuals('writer-agent').color} fontSize="11" className="font-semibold select-none transition-colors duration-350">Writer Agent</text>
                            <text x="320" y="297" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="JetBrains Mono" className="select-none opacity-85">writer-agent</text>
                          </g>

                          {/* Math Node (Sub-satellite) */}
                          <g 
                            className="cursor-pointer transition-all duration-550 hover:scale-105"
                            opacity={getAgentNodeVisuals('math-agent').opacity}
                            id="svg-node-math"
                          >
                            {getAgentNodeVisuals('math-agent').pulseType === 'active-idle' && (
                              <circle cx="160" cy="220" r="5" fill="none" stroke="#38bdf8" className="animate-pulse-ring-grow pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('math-agent').pulseType === 'late' && (
                              <circle cx="160" cy="220" r="5" fill="none" stroke="#f59e0b" className="animate-pulse-ring-late pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('math-agent').pulseType === 'lost' && (
                              <circle cx="160" cy="220" r="5" fill="none" stroke="#ef4444" className="animate-pulse-ring-lost pointer-events-none" />
                            )}

                            <circle cx="160" cy="220" r="18" fill="#030712" stroke={getAgentNodeVisuals('math-agent').color} strokeWidth="1.5" className={getAgentNodeVisuals('math-agent').breathingClass} />
                            <circle cx="160" cy="220" r="5" fill={getAgentNodeVisuals('math-agent').fill} className={getAgentNodeVisuals('math-agent').breathingClass} />
                            <text x="160" y="250" textAnchor="middle" fill={getAgentNodeVisuals('math-agent').color} fontSize="9" className="select-none font-semibold">Math Node</text>
                          </g>

                          {/* Design Node (Sub-satellite) */}
                          <g 
                            className="cursor-pointer transition-all duration-550 hover:scale-105"
                            opacity={getAgentNodeVisuals('design-agent').opacity}
                            id="svg-node-design"
                          >
                            {getAgentNodeVisuals('design-agent').pulseType === 'active-idle' && (
                              <circle cx="520" cy="250" r="5" fill="none" stroke="#38bdf8" className="animate-pulse-ring-grow pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('design-agent').pulseType === 'late' && (
                              <circle cx="520" cy="250" r="5" fill="none" stroke="#f59e0b" className="animate-pulse-ring-late pointer-events-none" />
                            )}
                            {getAgentNodeVisuals('design-agent').pulseType === 'lost' && (
                              <circle cx="520" cy="250" r="5" fill="none" stroke="#ef4444" className="animate-pulse-ring-lost pointer-events-none" />
                            )}

                            <circle cx="520" cy="250" r="18" fill="#030712" stroke={getAgentNodeVisuals('design-agent').color} strokeWidth="1.5" className={getAgentNodeVisuals('design-agent').breathingClass} />
                            <circle cx="520" cy="250" r="5" fill={getAgentNodeVisuals('design-agent').fill} className={getAgentNodeVisuals('design-agent').breathingClass} />
                            <text x="520" y="280" textAnchor="middle" fill={getAgentNodeVisuals('design-agent').color} fontSize="9" className="select-none font-semibold">Design Node</text>
                          </g>
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* --- MESH CONNECTION & HEARTBEAT LEDGER --- */}
                  <div className="bg-slate-950/80 border border-slate-900 rounded-2xl p-6 space-y-4 text-left" id="heartbeat-ledger-section">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-900 pb-4">
                      <div className="space-y-1">
                        <h3 className="text-md font-bold font-display text-white flex items-center space-x-2">
                          <span className="relative flex h-3 w-3">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                          </span>
                          <span>Distributed Mesh Signal & Heartbeat Ledger</span>
                        </h3>
                        <p className="text-xs text-slate-400">
                          Monitor real-time agent registration signals and latency thresholds. Simulate offline drops or trigger diagnostic pings to restore active status.
                        </p>
                      </div>
                      
                      <div className="flex items-center space-x-2 bg-slate-900/60 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono text-slate-400 self-start sm:self-auto">
                        <span>Liveness Limit:</span>
                        <span className="text-amber-500 font-semibold">15s (Late)</span>
                        <span className="text-slate-700">|</span>
                        <span className="text-rose-500 font-semibold">30s (Lost)</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" id="ledger-nodes-grid">
                      {agents.map((agent) => {
                        const hb = getHeartbeatState(agent);
                        const health = calculateHealthScore(agent);

                        // Determine bespoke pulse icon styling based on agent heartbeat
                        let pulseIconColor = 'text-slate-600 opacity-30';
                        let pulseIconAnimation = '';
                        let pulseStatusLabel = 'Flatline / Inactive';

                        if (hb.label === 'ACTIVE') {
                          pulseIconColor = 'text-emerald-400 drop-shadow-[0_0_3px_rgba(16,185,129,0.5)]';
                          pulseIconAnimation = 'animate-pulse [animation-duration:1s]';
                          pulseStatusLabel = 'Active Heartbeat (High Frequency)';
                        } else if (hb.label === 'HEARTBEAT LATE') {
                          pulseIconColor = 'text-amber-400 drop-shadow-[0_0_3px_rgba(245,158,11,0.45)]';
                          pulseIconAnimation = 'animate-pulse [animation-duration:2.5s]';
                          pulseStatusLabel = 'Sluggish Heartbeat (Delayed)';
                        } else if (hb.label === 'HEARTBEAT LOST') {
                          pulseIconColor = 'text-rose-500/80 drop-shadow-[0_0_3px_rgba(244,63,94,0.3)]';
                          pulseIconAnimation = 'animate-pulse [animation-duration:4.5s] opacity-70';
                          pulseStatusLabel = 'Fading Signal (Lost)';
                        }

                        return (
                          <div
                            key={agent.id}
                            className={`p-4 rounded-xl border transition-all flex flex-col justify-between space-y-4 ${
                              hb.label === 'ACTIVE' ? 'bg-slate-900/10 border-slate-900 hover:border-emerald-500/20' :
                              hb.label === 'HEARTBEAT LATE' ? 'bg-amber-955/5 border-amber-500/20 shadow-sm shadow-amber-950/5' :
                              'bg-rose-955/5 border-rose-500/20 shadow-md shadow-rose-950/5'
                            }`}
                            id={`heartbeat-node-${agent.id}`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex items-center space-x-3">
                                <div className="w-9 h-9 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center relative">
                                  {getAgentIcon(agent.id)}
                                  
                                  {/* Superimposed mini pulse overlay on the icon */}
                                  {hb.pulse && (
                                    <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                                      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${hb.dot} opacity-75`}></span>
                                      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${hb.dot}`}></span>
                                    </span>
                                  )}
                                </div>
                                <div className="text-left">
                                  <div className="flex items-center gap-1.5 justify-start">
                                    <h4 className="font-semibold text-white text-sm leading-tight">{agent.name}</h4>
                                    <Activity 
                                      className={`w-3.5 h-3.5 shrink-0 ${pulseIconColor} ${pulseIconAnimation}`} 
                                      title={`Heartbeat Pulse: ${pulseStatusLabel}`} 
                                      id={`pulse-indicator-${agent.id}`}
                                    />
                                  </div>
                                  <span className="text-[10px] font-mono text-slate-500 block truncate max-w-[140px]">{agent.id}</span>
                                </div>
                              </div>

                              <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold tracking-tight border ${hb.color}`}>
                                {hb.label}
                              </span>
                            </div>

                            {/* Health Score Metrics Section */}
                            <div className="space-y-2 border-t border-slate-900/60 pt-3" id={`health-score-${agent.id}`}>
                              <div className="flex justify-between items-center text-xs">
                                <span className="font-sans font-medium text-slate-400">Node Balance</span>
                                <div className="flex items-center space-x-1.5 font-mono">
                                  <span className={`text-[11px] font-bold ${health.color}`}>{health.score}%</span>
                                  <span className={`text-[8px] px-1 rounded-sm uppercase tracking-wider bg-slate-905 border border-slate-850 font-sans ${health.score >= 90 ? 'text-emerald-400 border-emerald-500/20' : health.score >= 70 ? 'text-amber-400 border-amber-500/20' : 'text-rose-400 border-rose-500/20'}`}>
                                    {health.label}
                                  </span>
                                </div>
                              </div>
                              <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden flex" title={`Formula weight: Latency 35% (${health.latencyScore}%), Uptime 35% (${health.uptimeScore}%), Success Ratio 30% (${health.successScore}%)`}>
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    health.score >= 90 ? 'bg-emerald-500' :
                                    health.score >= 70 ? 'bg-amber-500' :
                                    'bg-rose-500'
                                  }`}
                                  style={{ width: `${health.score}%` }}
                                ></div>
                              </div>
                              <div className="flex justify-between text-[8px] font-mono text-slate-500 pt-0.5" id={`health-items-row-${agent.id}`}>
                                <span title="Late/slow delays offset score">Lat: {agent.status === 'offline' ? 0 : health.latencyScore}%</span>
                                <span title="Percentage of historic ticks active">Uptime: {agent.status === 'offline' ? 0 : health.uptimeScore}%</span>
                                <span title="Direct engine task output rating">Succ: {health.successScore}%</span>
                              </div>
                            </div>

                            <div className="space-y-1.5 font-mono text-xs text-slate-450 border-t border-slate-900/80 pt-2.5 text-left">
                              <div className="flex justify-between items-center text-slate-400">
                                <span>Signal Delay</span>
                                <span className={`font-mono text-[11px] ${
                                  hb.label === 'ACTIVE' ? 'text-emerald-400 font-bold' :
                                  hb.label === 'HEARTBEAT LATE' ? 'text-amber-400 animate-pulse' :
                                  'text-rose-500'
                                }`}>
                                  {hb.secondsAgo === -1 ? 'None/Lost' : `${hb.secondsAgo}s`}
                                </span>
                              </div>
                              <div className="flex justify-between items-center text-[10px]">
                                <span className="text-slate-500">Node Endpoint</span>
                                <span className="text-slate-400 select-all">{agent.endpoint}</span>
                              </div>
                            </div>

                            {/* Signal Action Buttons */}
                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <button
                                onClick={() => handlePingNode(agent.id)}
                                className="py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-850 text-[11px] font-semibold text-slate-350 hover:text-white border border-slate-800 transition-all active:scale-[0.98] flex items-center justify-center font-sans cursor-pointer"
                                title="Send test packet to renew heartbeat"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block mr-1"></span>
                                <span>Ping</span>
                              </button>
                              
                              {agent.status === 'offline' ? (
                                <button
                                  onClick={() => handlePingNode(agent.id)}
                                  className="py-1.5 px-3 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-[11px] font-semibold text-emerald-400 border border-emerald-500/25 transition-all active:scale-[0.98] flex items-center justify-center font-sans cursor-pointer"
                                  title="Reconnect the node connection"
                                >
                                  <span>Restore</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleDisconnectNode(agent.id)}
                                  className="py-1.5 px-3 rounded-lg bg-rose-950/20 hover:bg-rose-950/40 text-[11px] font-semibold text-rose-400 hover:text-rose-300 border border-rose-950/50 hover:border-rose-900 transition-all active:scale-[0.98] flex items-center justify-center font-sans cursor-pointer"
                                  title="Trigger connection drop fault simulation"
                                >
                                  <span>Disconnect</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fast launcher prompt panel */}
                  <div className="bg-slate-950/70 border border-slate-900 rounded-2xl p-6 space-y-4" id="launcher-box">
                    <h3 className="text-md font-bold font-display text-white flex items-center space-x-2">
                      <Play className="text-emerald-400 w-4 h-4 fill-emerald-400" />
                      <span>Decentralized Task Dispatcher</span>
                    </h3>

                    <form onSubmit={handleLaunchTask} className="flex gap-2 flex-col sm:flex-row" id="launch-form">
                      <input
                        type="text"
                        value={newPrompt}
                        onChange={(e) => setNewPrompt(e.target.value)}
                        placeholder="Type what you need orchestrated (e.g. 'Research healthcare startups' or 'Code TS endpoint')..."
                        className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-all font-sans"
                        id="form-prompt-input"
                      />
                      <button
                        type="submit"
                        disabled={isSubmitting || !newPrompt.trim()}
                        className="bg-emerald-500 hover:bg-emerald-400 text-black font-semibold rounded-xl px-6 py-3 text-sm flex items-center justify-center space-x-2 disabled:bg-slate-800 disabled:text-slate-500 transition-all cursor-pointer"
                        id="form-launch-submit-btn"
                      >
                        {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin text-black" /> : <Sparkles className="w-4 h-4 text-black" />}
                        <span>Orchestrate now</span>
                      </button>
                    </form>

                    {/* Pre-seeds / Suggested */}
                    <div className="space-y-2 pt-2" id="pre-defined-launcher-seeds">
                      <p className="text-[10px] uppercase tracking-wider font-mono text-slate-500">MANDATE PRE-SEEDS LIST (TAP TO RUN INSTANTLY)</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2" id="seeds-grid">
                        {suggestedPrompts.map((p, idx) => (
                          <div
                            key={idx}
                            onClick={() => handleLaunchTask(undefined, p)}
                            className="p-3 text-xs bg-slate-900/40 border border-slate-900 rounded-xl hover:border-slate-800/80 hover:bg-slate-900 hover:text-white transition-all cursor-pointer text-left flex items-start space-x-2 relative group"
                            id={`suggested-prompt-box-${idx}`}
                          >
                            <Sparkles className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-400 shrink-0 mt-0.5" />
                            <span className="line-clamp-2 text-slate-450 leading-relaxed font-sans">{p}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Historic Tasks Table List */}
                  <div className="bg-slate-950/40 border border-slate-900 rounded-2xl p-6 space-y-4" id="recent-sessions-board">
                    <div className="flex items-center justify-between" id="recent-sessions-header">
                      <h3 className="text-md font-bold font-display text-white">Latest Multi-Agent Session Executions</h3>
                      <button 
                        onClick={() => {
                          setActiveTab('workspace');
                          setSelectedTask(null);
                        }}
                        className="text-xs text-emerald-400 hover:text-emerald-300 font-medium flex items-center space-x-1"
                      >
                        <span>View All Workspace Streams</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-slate-900" id="sessions-table-wrapper">
                      <table className="min-w-full divide-y divide-slate-900 text-left" id="historical-sessions-table">
                        <thead className="bg-[#0b0e14]" id="historical-sessions-table-head">
                          <tr className="text-slate-400 text-xs font-mono">
                            <th className="px-6 py-3.5">Mandate Prompt</th>
                            <th className="px-6 py-3.5">Initialized</th>
                            <th className="px-6 py-3.5">Task Status</th>
                            <th className="px-6 py-3.5">Sub-Agent Steps</th>
                            <th className="px-6 py-3.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-900 bg-slate-950/20 text-xs" id="historical-sessions-table-body">
                          {tasks.length === 0 ? (
                            <tr id="empty-tasks-row">
                              <td colSpan={5} className="px-6 py-12 text-center text-slate-500 font-mono">
                                No active session traces logged. Deploy a mandate prompt to initialize the AgentMesh.
                              </td>
                            </tr>
                          ) : (
                            tasks.slice(0, 5).map((t, idx) => (
                              <tr key={idx} className="hover:bg-slate-900/20 transition-all font-sans" id={`task-row-${t.id}`}>
                                <td className="px-6 py-4 max-w-sm truncate text-slate-200">
                                  {t.prompt}
                                </td>
                                <td className="px-6 py-4 font-mono text-slate-500">
                                  {new Date(t.createdAt).toLocaleTimeString()}
                                </td>
                                <td className="px-6 py-4">
                                  <span className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono leading-none border ${
                                    t.status === 'completed' ? 'bg-emerald-950/30 text-emerald-400 border-emerald-500/20' :
                                    t.status === 'running' ? 'bg-blue-950/30 text-blue-400 border-blue-500/30 animate-pulse' :
                                    t.status === 'pending' ? 'bg-slate-950/30 text-slate-400 border-slate-700/30' :
                                    'bg-rose-950/30 text-rose-400 border-rose-500/20'
                                  }`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${
                                      t.status === 'completed' ? 'bg-emerald-400' :
                                      t.status === 'running' ? 'bg-blue-400 animate-ping' :
                                      t.status === 'pending' ? 'bg-slate-500' : 'bg-rose-500'
                                    }`}></span>
                                    <span className="uppercase">{t.status}</span>
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-slate-400 font-mono">
                                  {t.steps?.length || 0} coordinated hops
                                </td>
                                <td className="px-6 py-4 text-right">
                                  <button
                                    onClick={() => {
                                      setSelectedTask(t);
                                      setActiveTab('workspace');
                                    }}
                                    className="p-1 px-3 rounded bg-slate-900 text-[11px] text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-800 transition-all inline-flex items-center space-x-1"
                                    id={`inspect-task-btn-${t.id}`}
                                  >
                                    <span>Trace logs</span>
                                    <ChevronRight className="w-3 h-3" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* --- 2. ACTIVE WORKSPACE / STREAMING TRACE VIEW --- */}
              {activeTab === 'workspace' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="view-workspace">
                  
                  {/* Left Column: Tasks Queue Selector */}
                  <div className="lg:col-span-4 bg-slate-950/70 border border-slate-900 rounded-2xl p-4 h-fit max-h-[80vh] flex flex-col space-y-4" id="workspace-queue">
                    <h3 className="text-sm font-bold font-display text-white border-b border-slate-900 pb-3">Decentralized Execution Streams</h3>
                    
                    <div className="space-y-3 flex-1 overflow-y-auto pr-1" id="workspace-queue-items">
                      {tasks.map((t, idx) => (
                        <div
                          key={idx}
                          onClick={() => setSelectedTask(t)}
                          className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                            selectedTask?.id === t.id
                              ? 'bg-gradient-to-r from-slate-900 to-slate-900/60 border-emerald-500/30'
                              : 'bg-slate-950 border-slate-900 hover:border-slate-805 hover:bg-slate-900/10'
                          }`}
                          id={`queue-task-item-${t.id}`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <span className="text-[10px] font-mono text-slate-500 block truncate max-w-[120px]">{t.id}</span>
                            <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[9px] font-mono leading-none border ${
                              t.status === 'completed' ? 'bg-emerald-950/20 text-emerald-300 border-emerald-500/20' :
                              t.status === 'running' ? 'bg-blue-950/20 text-blue-300 border-blue-500/20 animate-pulse' :
                              t.status === 'pending' ? 'bg-slate-950/20 text-slate-400 border-slate-700/20' :
                              'bg-rose-950/20 text-rose-300 border-rose-500/20'
                            }`}>
                              <span className="uppercase">{t.status}</span>
                            </span>
                          </div>
                          <p className="text-xs text-slate-100 font-medium font-sans line-clamp-2 leading-relaxed">{t.prompt}</p>
                          <div className="mt-3 flex items-center justify-between text-[10px] font-mono text-slate-450" id={`queue-item-meta-${t.id}`}>
                            <span>{new Date(t.createdAt).toLocaleTimeString()}</span>
                            <span>{t.steps?.length || 0} total hops</span>
                          </div>
                        </div>
                      ))}

                      {tasks.length === 0 && (
                        <div className="py-12 text-center text-slate-500 text-xs font-mono" id="workspace-queue-empty">
                          No active traces. Use dispatcher to launch a mandate stream.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Live Streaming Trace panel */}
                  <div className="lg:col-span-8 flex flex-col space-y-6" id="workspace-trace-pane">
                    
                    {!selectedTask ? (
                      <div className="bg-[#0b0e14] border border-slate-900 rounded-2xl p-12 text-center flex flex-col items-center justify-center space-y-4" id="trace-logs-unfocused">
                        <Network className="w-12 h-12 text-slate-600 stroke-[1.5]" />
                        <h3 className="text-md font-bold font-display text-slate-350">No Stream Selected</h3>
                        <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
                          Please select one of the decenralized execution streams on the left, or launch a pristine new task dispatcher prompt inside the Dashboard.
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Selected Task Stats header */}
                        <div className="bg-[#0b0e14] border border-slate-900 rounded-2xl p-6 space-y-3" id="trace-meta-header">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs" id="trace-meta-top">
                            <span className="font-mono text-slate-500 uppercase tracking-wider">{selectedTask.id} / MULTI-AGENT HANDSHAKE WORKSPACE</span>
                            <span className="text-slate-400 font-mono">{new Date(selectedTask.createdAt).toLocaleString()}</span>
                          </div>
                          
                          <h2 className="text-lg font-bold font-display text-white font-sans">{selectedTask.prompt}</h2>
                          
                          <div className="pt-3 border-t border-slate-900 flex flex-wrap gap-4 text-xs font-mono" id="trace-meta-pills">
                            <div className="flex items-center space-x-1.5 text-slate-400">
                              <span>STATE STATUS:</span>
                              <span className={`px-2 py-0.5 rounded uppercase ${
                                selectedTask.status === 'completed' ? 'bg-emerald-950/30 text-emerald-400 border border-emerald-500/20' :
                                selectedTask.status === 'running' ? 'bg-blue-950/30 text-blue-400 border border-blue-500/20 animate-pulse' :
                                'bg-rose-950/30 text-rose-400 border border-rose-500/20'
                              }`}>{selectedTask.status}</span>
                            </div>
                            <div className="flex items-center space-x-1 text-slate-400">
                              <span>HOPS TRACED:</span>
                              <span className="text-white font-semibold">{selectedTask.steps?.length || 0}</span>
                            </div>
                            {selectedTask.completedAt && (
                              <div className="flex items-center space-x-1 text-slate-400">
                                <span>SETTLED IN:</span>
                                <span className="text-amber-300 font-semibold">
                                  {Math.round((new Date(selectedTask.completedAt).getTime() - new Date(selectedTask.createdAt).getTime()) / 1000)} seconds
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* LIVE STREAM TRACE BAR (Streaming trace log of AgentNet v1 / AgentMesh) */}
                        <div className="bg-[#0b0e14] border border-slate-900 rounded-2xl p-6 space-y-4" id="live-streaming-telemetry">
                          <h3 className="text-xs font-bold font-mono uppercase text-slate-400 border-b border-slate-900 pb-3 flex items-center space-x-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                            <span>Live Mesh Inter-Agent Communication Bus & Step Trace</span>
                          </h3>

                          {/* Steps Sequence */}
                          <div className="space-y-4 relative pl-4 border-l border-slate-850" id="steps-trace-list">
                            {selectedTask.steps?.map((step, sIdx) => {
                              const isAgentActive = selectedTask.status === 'running' && sIdx === (selectedTask.steps?.length || 0) - 1;
                              const stepStatusColor = 
                                step.status === 'complete' ? 'bg-emerald-950/60 border-emerald-500 text-emerald-400' :
                                step.status === 'failed' ? 'bg-rose-950/60 border-rose-500 text-rose-400' :
                                step.status === 'communicating' ? 'bg-purple-950/60 border-purple-500 text-purple-400' :
                                'bg-slate-900 border-slate-700 text-slate-300';

                              return (
                                <div key={sIdx} className="space-y-1 text-left relative" id={`step-item-${step.id}`}>
                                  {/* Absolute marker on left timeline border */}
                                  <div className={`absolute -left-[25px] top-1.5 w-4.5 h-4.5 rounded-full border flex items-center justify-center text-[10px] ${
                                    step.status === 'complete' ? 'bg-emerald-950 border-emerald-500 text-emerald-400' :
                                    step.status === 'failed' ? 'bg-rose-950 border-rose-500 text-rose-400' :
                                    step.status === 'communicating' ? 'bg-purple-950 border-purple-500 text-purple-400' :
                                    'bg-slate-950 border-slate-800 text-slate-500'
                                  }`}>
                                    {getAgentIcon(step.agentId)}
                                  </div>

                                  <div className="flex items-center space-x-2" id={`step-header-row-${step.id}`}>
                                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${getAgentBadgeColor(step.agentId)}`}>
                                      {step.agentName}
                                    </span>
                                    <span className="text-[10px] text-slate-500 font-mono">
                                      {new Date(step.timestamp).toLocaleTimeString()}
                                    </span>
                                    {isAgentActive && (
                                      <span className="text-[9px] bg-emerald-500/10 text-emerald-400 px-1.5 rounded-md font-mono animate-pulse">
                                        ACTIVE TRACE ROUTE
                                      </span>
                                    )}
                                  </div>

                                  <div className="pl-2" id={`step-details-container-${step.id}`}>
                                    <p className="text-xs text-slate-200 leading-relaxed font-mono whitespace-pre-wrap py-2 border-b border-slate-900/40">
                                      {step.message}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}

                            {selectedTask.status === 'running' && (
                              <div className="flex items-center space-x-3 py-2 text-xs font-mono text-slate-500 animate-pulse" id="running-trace-waiting">
                                <div className="flex space-x-1">
                                  <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce"></div>
                                  <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:0.2s]"></div>
                                  <div className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce [animation-delay:0.4s]"></div>
                                </div>
                                <span>Negotiating inter-agent callback on communication bus...</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* CONSOLIDATED RESPONSE STAGE (Final report markdown compiled or rendered beautiful) */}
                        {selectedTask.finalResult ? (
                          <div className="bg-[#0b0e14] border border-slate-900 rounded-2xl p-6 space-y-4" id="consolidated-markdown-stage">
                            <div className="flex items-center justify-between border-b border-slate-900 pb-3" id="md-stage-header">
                              <h3 className="text-sm font-bold font-display text-white flex items-center space-x-2">
                                <CheckCircle className="text-emerald-400 w-4.5 h-4.5" />
                                <span>Master Orchestrator - Synthesized Master Resolution</span>
                              </h3>
                              <span className="text-[10px] bg-slate-950 font-mono text-emerald-400 px-2 py-1 rounded border border-slate-900">
                                COMPLETED TRACE
                              </span>
                            </div>

                            {/* Code parsing of response */}
                            <div className="text-sm text-slate-300 leading-relaxed space-y-4 text-left font-sans prose prose-invert overflow-x-auto" id="md-prose-container">
                              <div className="whitespace-pre-wrap font-sans text-slate-300 leading-relaxed">
                                {selectedTask.finalResult}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-6 text-center text-slate-500 text-xs font-mono" id="synthesizing-loader-placeholder">
                            Waiting for final hop to synthesize complete master response...
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* --- 3. AGENT REGISTRY & MARKETPLACE --- */}
              {activeTab === 'marketplace' && (
                <div className="space-y-6" id="view-marketplace">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-900 pb-4" id="market-header">
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold font-display text-white">Agent Directory & Skills Marketplace</h2>
                      <p className="text-xs text-slate-400">Discover and inspect online autonomous sub-agents pre-assigned within the AgentMesh grid.</p>
                    </div>
                    <button
                      onClick={() => fetchData()}
                      className="p-2 rouned bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-300 flex items-center space-x-1.5 transition-all self-start"
                      id="refresh-marketplace-btn"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Sync Registry Ratings</span>
                    </button>
                  </div>

                  {/* Marketplace GRID cards (LinkedIn + App Store analogy!) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" id="marketplace-cards-grid">
                    {agents.map((agent, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-950 border border-slate-900 hover:border-slate-800/80 rounded-2xl p-5 flex flex-col justify-between space-y-4 hover:shadow-xl hover:shadow-slate-950/20 transition-all text-left relative group"
                        id={`market-card-${agent.id}`}
                      >
                        {/* Dynamic Node Status Indicator top right */}
                        <div className="absolute top-4 right-4 flex items-center space-x-1.5" id={`market-status-${agent.id}`}>
                          <span className={`w-2 h-2 rounded-full ${
                            agent.status === 'working' ? 'bg-orange-400 animate-pulse' :
                            agent.status === 'idle' ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'
                          }`}></span>
                          <span className="text-[9px] font-mono uppercase text-slate-400">{agent.status}</span>
                        </div>

                        <div>
                          {/* Agent Header */}
                          <div className="flex items-center space-x-3 mb-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                              {getAgentIcon(agent.id)}
                            </div>
                            <div>
                              <h3 className="font-bold font-display text-white group-hover:text-emerald-400 transition-colors">{agent.name}</h3>
                              <span className="text-[10px] font-mono text-slate-500">{agent.id}</span>
                            </div>
                          </div>

                          {/* Rating & success row */}
                          <div className="flex items-center space-x-4 text-[11px] font-mono bg-slate-900/60 px-3 py-1.5 rounded-lg border border-slate-900/80 mb-3" id={`market-stats-row-${agent.id}`}>
                            <div>
                              <span className="text-slate-500">Reputation: </span>
                              <span className="text-amber-400 font-bold">★ {agent.rating.toFixed(1)}</span>
                            </div>
                            <div className="text-slate-800">|</div>
                            <div>
                              <span className="text-slate-500">Success: </span>
                              <span className="text-emerald-400 font-bold">{agent.successRate}%</span>
                            </div>
                          </div>

                          {/* Description */}
                          <p className="text-xs text-slate-400 leading-relaxed font-sans min-h-[48px] line-clamp-3">
                            {agent.description}
                          </p>

                          {/* Skills badges */}
                          <div className="space-y-1.5 mt-4" id={`market-skills-block-${agent.id}`}>
                            <span className="text-[9px] font-mono uppercase font-semibold text-slate-500 block">Identified Skills:</span>
                            <div className="flex flex-wrap gap-1">
                              {agent.skills.map((skill, sIdx) => (
                                <span key={sIdx} className="text-[9px] bg-slate-900 border border-slate-850 px-2 py-0.5 rounded text-slate-350 font-mono">
                                  #{skill}
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Tools provided */}
                          <div className="space-y-1.5 mt-3" id={`market-tools-block-${agent.id}`}>
                            <span className="text-[9px] font-mono uppercase font-semibold text-slate-500 block">Deterministic Sandboxed Tools:</span>
                            <div className="flex flex-wrap gap-1">
                              {agent.tools.map((tool, tIdx) => (
                                <span key={tIdx} className="text-[9px] bg-slate-900/40 text-purple-400 border border-purple-950/40 px-2 py-0.5 rounded font-mono">
                                  🔧 {tool}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Cost & Jobs metric bottom section */}
                        <div className="pt-4 border-t border-slate-900 flex items-center justify-between text-xs" id={`market-bottom-${agent.id}`}>
                          <div>
                            <span className="font-mono text-slate-500 text-[10px] block">JOBS COMPLETE</span>
                            <span className="font-bold text-white font-mono">{agent.tasksCompleted} tasks</span>
                          </div>
                          <div className="text-right">
                            <span className="font-mono text-slate-500 text-[10px] block">PAY RATE</span>
                            <span className="font-bold text-emerald-400 font-mono">${agent.costPerTask}/task</span>
                          </div>
                        </div>

                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* --- 4. COMMUNICATION BUS VIEW --- */}
              {activeTab === 'bus' && (
                <div className="space-y-6" id="view-communication-bus">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-900 pb-4">
                    <div className="space-y-1 text-left">
                      <h2 className="text-xl font-bold font-display text-white">Mesh Communication Bus Traffic Logs</h2>
                      <p className="text-xs text-slate-400">Audits actual JSON payloads, inter-agent delegation negotiations, and tasks passed on the decentralised bus.</p>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center" id="bus-filter-controls">
                      <span className="text-xs font-mono text-slate-500">Filter Node:</span>
                      <select
                        value={messageFilter}
                        onChange={(e) => setMessageFilter(e.target.value as any)}
                        className="bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 font-mono"
                        id="bus-agent-select"
                      >
                        <option value="all">ALL NODES</option>
                        <option value="research">Research Agent</option>
                        <option value="browser">Browser Agent</option>
                        <option value="code">Code Agent</option>
                        <option value="writer">Writer Agent</option>
                        <option value="math">Math Agent</option>
                        <option value="design">Design Agent</option>
                      </select>
                    </div>
                  </div>

                  {/* List of Bus Transactions */}
                  <div className="space-y-4 text-left" id="bus-payload-list">
                    {/* Get messages filtered */}
                    {(() => {
                      const allMessages = selectedTask ? selectedTask.messages : tasks.flatMap(t => t.messages || []);
                      const filtered = allMessages.filter(m => {
                        if (messageFilter === 'all') return true;
                        if (messageFilter === 'research' && (m.from === 'research-agent' || m.to === 'research-agent')) return true;
                        if (messageFilter === 'browser' && (m.from === 'browser-agent' || m.to === 'browser-agent')) return true;
                        if (messageFilter === 'code' && (m.from === 'code-agent' || m.to === 'code-agent')) return true;
                        if (messageFilter === 'writer' && (m.from === 'writer-agent' || m.to === 'writer-agent')) return true;
                        if (messageFilter === 'math' && (m.from === 'math-agent' || m.to === 'math-agent')) return true;
                        if (messageFilter === 'design' && (m.from === 'design-agent' || m.to === 'design-agent')) return true;
                        return false;
                      });

                      if (filtered.length === 0) {
                        return (
                          <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-12 text-center text-slate-500 text-xs font-mono">
                            No bus transactions matching the filter. Initialize an active task to spawn bus messages.
                          </div>
                        );
                      }

                      return filtered.map((m, mIdx) => (
                        <div key={mIdx} className="bg-slate-950 border border-slate-900 rounded-2xl p-5 space-y-3" id={`bus-msg-${m.id}`}>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono" id={`bus-msg-meta-${m.id}`}>
                            <div className="flex items-center space-x-2">
                              <span className="text-purple-400 font-bold font-mono">BUS PAYLOAD ID:</span>
                              <span className="text-slate-400">{m.id}</span>
                            </div>
                            <span className="text-slate-500">{new Date(m.timestamp).toLocaleString()}</span>
                          </div>

                          {/* Communication direction */}
                          <div className="flex items-center space-x-3 text-xs bg-slate-900/65 px-4 py-2 rounded-xl border border-slate-900" id={`bus-msg-direction-${m.id}`}>
                            <span className={`px-2 py-0.5 rounded leading-none border ${getAgentBadgeColor(m.from)}`}>
                              FROM: {m.from}
                            </span>
                            <ArrowRight className="text-slate-600 w-3.5 h-3.5 shrink-0" />
                            <span className={`px-2 py-0.5 rounded leading-none border ${getAgentBadgeColor(m.to)}`}>
                              TO: {m.to}
                            </span>
                          </div>

                          {m.task && (
                            <div className="text-xs bg-slate-950/50 p-2.5 rounded border border-slate-900 border-l-purple-500/80 pl-3 leading-relaxed" id={`bus-msg-task-${m.id}`}>
                              <span className="font-mono text-purple-400 font-semibold block text-[10px] uppercase">DELEGATED PARAMETER:</span>
                              <span className="text-slate-200">"{m.task}"</span>
                            </div>
                          )}

                          {/* Content text */}
                          <div className="pt-2 text-xs text-slate-350 leading-relaxed font-mono whitespace-pre-wrap max-h-60 overflow-y-auto bg-slate-950/30 p-3.5 rounded-xl border border-slate-905" id={`bus-msg-content-${m.id}`}>
                            {m.message}
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}

              {/* --- 5. AGENT MEMORY VAULT --- */}
              {activeTab === 'memory' && (
                <div className="space-y-6" id="view-memory">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-900 pb-4">
                    <div className="space-y-1 text-left">
                      <h2 className="text-xl font-bold font-display text-white">Agent Memory Archive</h2>
                      <p className="text-xs text-slate-400">Query and read cached semantic memory banks containing historic jobs, failure ratios, and learned preferences.</p>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center" id="memory-filter-controls">
                      <span className="text-xs font-mono text-slate-500">Query Agent:</span>
                      <select
                        value={selectedMemoryAgent}
                        onChange={(e) => setSelectedMemoryAgent(e.target.value)}
                        className="bg-slate-900 border border-slate-800 rounded px-2 py-1 text-xs text-slate-200 font-mono"
                        id="memory-agent-select"
                      >
                        <option value="all">ALL NETWORK MEMORIES</option>
                        <option value="research-agent">Research Agent</option>
                        <option value="browser-agent">Browser Agent</option>
                        <option value="code-agent">Code Agent</option>
                        <option value="writer-agent">Writer Agent</option>
                        <option value="math-agent">Math Agent</option>
                        <option value="design-agent">Design Agent</option>
                      </select>
                    </div>
                  </div>

                  {/* List of Memories */}
                  <div className="grid grid-cols-1 gap-4 text-left" id="memories-grid-wrapper">
                    {(() => {
                      const filteredMem = memories.filter(m => selectedMemoryAgent === 'all' || m.agentId === selectedMemoryAgent);
                      
                      if (filteredMem.length === 0) {
                        return (
                          <div className="bg-slate-950/60 border border-slate-900 rounded-2xl p-12 text-center text-slate-500 text-xs font-mono">
                            No persistent memory events loaded for this sub-agent node. Start a stream job first.
                          </div>
                        );
                      }

                      return filteredMem.map((m, idx) => (
                        <div key={idx} className="bg-slate-950/80 border border-slate-900 rounded-xl p-5 space-y-2 hover:border-slate-800 transition-all" id={`mem-event-${m.id}`}>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900 pb-2 mb-2" id={`mem-meta-${m.id}`}>
                            <div className="flex items-center space-x-2">
                              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${getAgentBadgeColor(m.agentId)}`}>
                                Node: {m.agentId}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">{m.id}</span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-mono">{new Date(m.timestamp).toLocaleTimeString()}</span>
                          </div>

                          <h4 className="text-sm font-semibold text-slate-100 font-sans flex items-center space-x-1">
                            <BookOpen className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span>{m.event}</span>
                          </h4>
                          
                          <p className="text-xs text-slate-400 leading-relaxed font-mono whitespace-pre-wrap bg-slate-900/10 p-3 rounded-lg border border-slate-905">
                            {m.details}
                          </p>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}

              {/* --- 6. HOP ANALYTICS VIEW --- */}
              {activeTab === 'analytics' && (
                <div className="space-y-6" id="view-analytics">
                  <div className="border-b border-slate-900 pb-4">
                    <h2 className="text-xl font-bold font-display text-white text-left">AgentMesh Hop Analytics</h2>
                    <p className="text-xs text-slate-400 text-left">Advanced telemetry metrics measuring network compound utility rate and execution latency logs.</p>
                  </div>

                  {/* Historical Heartbeat Latency Line Chart */}
                  <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4" id="historical-latency-chart-box">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-900/60" id="chart-header">
                      <div>
                        <h3 className="text-sm font-semibold text-white font-display flex items-center gap-2 text-left">
                          <Network className="text-emerald-400 w-4 h-4 animate-pulse shrink-0" />
                          <span>Mesh Network Latency History</span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5 text-left">Real-time heartbeat response time (ms) history. Spikes indicate sub-agent processing queues or scraping delays.</p>
                      </div>
                      <div className="flex items-center space-x-3 text-[10px] font-mono bg-slate-900/50 px-2.5 py-1.5 rounded-lg border border-slate-800 shrink-0" id="bottleneck-legend">
                        <span className="text-slate-400">Bottleneck Threshold:</span>
                        <span className="text-rose-400 font-semibold">&gt; 400ms</span>
                      </div>
                    </div>

                    {/* Bottleneck analysis panel */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="latency-insight-widgets">
                      <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-900/60 text-left">
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">Critical Path Node</span>
                        <span className="text-sm font-semibold text-white block mt-1">Browser Node</span>
                        <span className="text-[10px] text-blue-400 font-mono block">Scraping overhead (Avg ~310ms)</span>
                      </div>
                      <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-900/60 text-left">
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">Active Mesh Jitter</span>
                        <span className="text-sm font-semibold text-emerald-400 block mt-1">
                          {(() => {
                            if (latencyHistory.length < 2) return '±15 ms';
                            const latest = latencyHistory[latencyHistory.length - 1];
                            const prev = latencyHistory[latencyHistory.length - 2];
                            const diffs: number[] = [];
                            ['research-agent', 'browser-agent', 'code-agent', 'writer-agent', 'math-agent', 'design-agent'].forEach(id => {
                              const vL = latest[id as keyof LatencyHistoryEntry];
                              const vP = prev[id as keyof LatencyHistoryEntry];
                              if (typeof vL === 'number' && typeof vP === 'number') {
                                diffs.push(Math.abs(vL - vP));
                              }
                            });
                            if (diffs.length === 0) return '±12 ms';
                            const avgDiff = diffs.reduce((a, b) => a + b, 0) / diffs.length;
                            return `±${Math.round(avgDiff)} ms (Stable)`;
                          })()}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono block">Variance in consecutive queries</span>
                      </div>
                      <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-900/60 text-left">
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">Network Congestion State</span>
                        {(() => {
                          const latest = latencyHistory[latencyHistory.length - 1];
                          let congestedNode = '';
                          let maxLatency = 0;
                          if (latest) {
                            ['research-agent', 'browser-agent', 'code-agent', 'writer-agent', 'math-agent', 'design-agent'].forEach(id => {
                              const val = latest[id as keyof LatencyHistoryEntry];
                              if (typeof val === 'number' && val > maxLatency) {
                                maxLatency = val;
                                if (val > 400) {
                                  congestedNode = id.split('-')[0].toUpperCase();
                                }
                              }
                            });
                          }
                          return congestedNode ? (
                            <>
                              <span className="text-sm font-semibold text-rose-400 block mt-1 flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                                SPIKE AT {congestedNode}
                              </span>
                              <span className="text-[10px] text-rose-400 font-mono block">Node reporting queue congestion</span>
                            </>
                          ) : (
                            <>
                              <span className="text-sm font-semibold text-emerald-400 block mt-1 flex items-center gap-1">
                                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                OPTIMIZED FLOW
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono block">No active routing congestion</span>
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {/* The actual Recharts chart container */}
                    <div className="h-72 w-full pt-2" id="latency-recharts-panel">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={latencyHistory} margin={{ top: 10, right: 30, left: 10, bottom: 5 }}>
                          <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" opacity={0.4} />
                          <XAxis 
                            dataKey="timestamp" 
                            stroke="#475569" 
                            fontSize={10} 
                            fontFamily="JetBrains Mono"
                            tickLine={false} 
                          />
                          <YAxis 
                            stroke="#475569" 
                            fontSize={10} 
                            fontFamily="JetBrains Mono"
                            axisLine={false}
                            tickLine={false}
                            unit="ms"
                          />
                          <Tooltip 
                            contentStyle={{ 
                              backgroundColor: '#020617', 
                              borderColor: '#1e293b', 
                              borderRadius: '12px',
                              color: '#f8fafc',
                              fontSize: '11px',
                              fontFamily: 'JetBrains Mono',
                              boxShadow: '0 10px 15px -3px rgba(0,0,0,0.5)'
                            }}
                            labelClassName="font-bold text-slate-200 border-b border-slate-800 pb-1 mb-2"
                            cursor={{ stroke: '#334155', strokeWidth: 1 }}
                          />
                          <Legend 
                            wrapperStyle={{ 
                              fontSize: '10px', 
                              fontFamily: 'Space Grotesk', 
                              paddingTop: '15px' 
                            }} 
                          />
                          <Line 
                            name="Research Agent"
                            type="monotone" 
                            dataKey="research-agent" 
                            stroke="#10b981" 
                            strokeWidth={2}
                            dot={{ r: 0 }}
                            activeDot={{ r: 4 }}
                          />
                          <Line 
                            name="Browser Agent"
                            type="monotone" 
                            dataKey="browser-agent" 
                            stroke="#3b82f6" 
                            strokeWidth={2}
                            dot={{ r: 0 }}
                            activeDot={{ r: 4 }}
                          />
                          <Line 
                            name="Code Agent"
                            type="monotone" 
                            dataKey="code-agent" 
                            stroke="#a855f7" 
                            strokeWidth={2}
                            dot={{ r: 0 }}
                            activeDot={{ r: 4 }}
                          />
                          <Line 
                            name="Writer Agent"
                            type="monotone" 
                            dataKey="writer-agent" 
                            stroke="#f59e0b" 
                            strokeWidth={2}
                            dot={{ r: 0 }}
                            activeDot={{ r: 4 }}
                          />
                          <Line 
                            name="Math Agent"
                            type="monotone" 
                            dataKey="math-agent" 
                            stroke="#f43f5e" 
                            strokeWidth={2}
                            dot={{ r: 0 }}
                            activeDot={{ r: 4 }}
                          />
                          <Line 
                            name="Design Agent"
                            type="monotone" 
                            dataKey="design-agent" 
                            stroke="#06b6d4" 
                            strokeWidth={2}
                            dot={{ r: 0 }}
                            activeDot={{ r: 4 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Heartbeat Uptime 24H Bar Chart */}
                  <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4 shadow-xl" id="historical-uptime-chart-box">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-slate-900/60" id="uptime-chart-header">
                      <div>
                        <h3 className="text-sm font-semibold text-white font-display flex items-center gap-2 text-left">
                          <Activity className="text-emerald-400 w-4 h-4 animate-pulse shrink-0" />
                          <span>Mesh Heartbeat Uptime (Last 24 Hours)</span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5 text-left">Aggregated node state stability logs measuring continuous ping success rates and active protocol validation.</p>
                      </div>
                      <div className="flex items-center space-x-3 text-[10px] font-mono bg-slate-900/50 px-2.5 py-1.5 rounded-lg border border-slate-800 shrink-0" id="uptime-legend">
                        <span className="text-slate-400">Target SLA:</span>
                        <span className="text-emerald-400 font-semibold">&gt;= 95.0%</span>
                      </div>
                    </div>

                    <div className="h-64 w-full pt-2" id="uptime-recharts-panel">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={getUptimeData()} margin={{ top: 10, right: 30, left: 10, bottom: 5 }} barSize={32}>
                          <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" opacity={0.4} />
                          <XAxis 
                            dataKey="name" 
                            stroke="#475569" 
                            fontSize={10} 
                            fontFamily="Space Grotesk"
                            tickLine={false} 
                          />
                          <YAxis 
                            stroke="#475569" 
                            fontSize={10} 
                            fontFamily="JetBrains Mono"
                            axisLine={false}
                            tickLine={false}
                            unit="%"
                            domain={[0, 100]}
                          />
                          <Tooltip 
                            contentStyle={{ 
                              backgroundColor: '#020617', 
                              borderColor: '#1e293b', 
                              borderRadius: '12px',
                              color: '#f8fafc',
                              fontSize: '11px',
                              fontFamily: 'JetBrains Mono',
                              boxShadow: '0 10px 15px -3px rgba(0,0,0,0.5)'
                            }}
                            labelStyle={{ color: '#94a3b8', fontWeight: 600, fontFamily: 'Space Grotesk' }}
                            cursor={{ fill: '#0f172a', opacity: 0.2 }}
                            formatter={(value: any, name: string, props: any) => [`${value}% Uptime`, `${props.payload.fullName}`]}
                          />
                          <Bar dataKey="uptime" radius={[4, 4, 0, 0]}>
                            {getUptimeData().map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Custom Telemetry Graphs and metrics */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="analytics-grids">
                    
                    {/* Hops latency graph */}
                    <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4" id="latency-stats-box">
                      <h3 className="text-xs font-mono font-bold uppercase text-slate-400 tracking-wider">Average Process Latency per Node</h3>
                      
                      <div className="space-y-4 pt-2" id="node-latency-meters">
                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="text-slate-300">Research Agent</span>
                            <span className="text-emerald-400">1.8s latency (Optimized)</span>
                          </div>
                          <div className="w-full h-2 rounded bg-slate-900 overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded" style={{ width: '35%' }}></div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="text-slate-300">Browser Agent</span>
                            <span className="text-blue-400">2.4s latency (Scraping)</span>
                          </div>
                          <div className="w-full h-2 rounded bg-slate-900 overflow-hidden">
                            <div className="h-full bg-blue-500 rounded" style={{ width: '55%' }}></div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="text-slate-300">Code Agent</span>
                            <span className="text-purple-400">3.1s latency (Syntax verify)</span>
                          </div>
                          <div className="w-full h-2 rounded bg-slate-900 overflow-hidden">
                            <div className="h-full bg-purple-500 rounded" style={{ width: '75%' }}></div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="text-slate-300">Writer Agent</span>
                            <span className="text-amber-400">1.5s latency (Compilation)</span>
                          </div>
                          <div className="w-full h-2 rounded bg-slate-900 overflow-hidden">
                            <div className="h-full bg-amber-500 rounded" style={{ width: '25%' }}></div>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span className="text-slate-300">Math Agent</span>
                            <span className="text-rose-400">1.2s latency (Formulas)</span>
                          </div>
                          <div className="w-full h-2 rounded bg-slate-900 overflow-hidden">
                            <div className="h-full bg-rose-500 rounded" style={{ width: '20%' }}></div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Cost projection and reputation distribution */}
                    <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4" id="success-breakdowns-box">
                      <h3 className="text-xs font-mono font-bold uppercase text-slate-400 tracking-wider">Compound Task Resolution Metrics</h3>
                      
                      <div className="grid grid-cols-2 gap-4 text-center py-4" id="telemetry-big-pills">
                        <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-900">
                          <span className="text-[10px] text-slate-500 uppercase block font-mono">Global Success Rate</span>
                          <span className="text-2xl font-bold text-white font-display">95.4%</span>
                          <span className="text-[9px] text-emerald-400 font-mono block mt-1">↑ 1.2% this batch</span>
                        </div>

                        <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-900">
                          <span className="text-[10px] text-slate-500 uppercase block font-mono">Negotiation Delay</span>
                          <span className="text-2xl font-bold text-white font-display">42 ms</span>
                          <span className="text-[9px] text-purple-400 font-mono block mt-1">Sub-second bus hops</span>
                        </div>
                      </div>

                      <div className="p-4 rounded-xl bg-slate-900/30 border border-slate-900 space-y-2 text-left" id="historical-audit-meta">
                        <span className="text-[10px] font-mono uppercase text-slate-400 block font-semibold">Ledger Settlement Report</span>
                        <p className="text-xs text-slate-400 leading-relaxed font-sans">
                          Transactions settled seamlessly inside our local memory store. Each sub-agent queries past successful collaborations to minimize downstream rate charges.
                        </p>
                      </div>
                    </div>

                  </div>
                </div>
              )}

              {/* --- 7. SYSTEM SETTINGS & UTILITIES --- */}
              {activeTab === 'settings' && (
                <div className="space-y-6 text-left animate-fade-in" id="view-settings">
                  <div className="border-b border-slate-900 pb-4">
                    <h2 className="text-xl font-bold font-display text-white">AgentMesh System Settings</h2>
                    <p className="text-xs text-slate-400">Initialize standard protocol variables, query environment variables, and manage local database states.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="settings-grids">
                    <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4" id="settings-credentials-box">
                      <h3 className="text-sm font-bold font-display text-white">Credential & API Telemetry</h3>
                      
                      <div className="space-y-4" id="secrets-info-pills">
                        <div className="p-3.5 rounded-xl bg-slate-900/40 border border-slate-900 space-y-1.5">
                          <span className="text-[10px] text-slate-500 font-mono block uppercase">GEMINI_API_KEY STATE</span>
                          <div className="flex items-center space-x-2 text-xs font-mono">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                            <span className="text-white font-medium">Injected at runtime from Secrets Manager</span>
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-slate-900/40 border border-slate-900 space-y-1.5">
                          <span className="text-[10px] text-slate-500 font-mono block uppercase">ROUTING ENDPOINT BASE URL</span>
                          <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                            <span className="truncate max-w-[220px]">https://ais-pre-gmywuxzgbsw2yep4x66...</span>
                            <span className="text-emerald-400">ACTIVE</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-950 border border-slate-900 rounded-2xl p-6 space-y-4" id="settings-maintenance-box">
                      <h3 className="text-sm font-bold font-display text-white">Database Maintenance</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Reset AgentMesh values to their cold start baseline to test task streaming and trace logs fresh again.
                      </p>

                      <div className="pt-2" id="db-reset-action-block">
                        <button
                          onClick={handleResetMesh}
                          className="px-5 py-3 rounded-xl bg-rose-600/10 hover:bg-rose-600/25 border border-rose-500/20 text-rose-300 text-xs font-semibold flex items-center space-x-2 transition-all cursor-pointer"
                          id="reset-database-btn"
                        >
                          <Trash2 className="w-4 h-4 text-rose-400" />
                          <span>Wipe local datastores & Reset Idle Statuses</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* --- 8. AGENT TEAMS PANEL --- */}
              {activeTab === 'teams' && (
                <div className="space-y-6 text-left animate-fade-in" id="view-teams">
                  <div className="border-b border-slate-900 pb-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold font-display text-white flex items-center gap-2">
                        <Users2 className="w-5 h-5 text-emerald-400" />
                        <span>Decentralized Agent Teams</span>
                      </h2>
                      <p className="text-xs text-slate-400">Manage autonomous, cross-functional agent alliances assembled to execute complex multi-step missions.</p>
                    </div>
                  </div>

                  {/* Form Team & Active Teams Stats Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="teams-main-grid">
                    
                    {/* LEFT COLUMN: FORM TEAM FORM */}
                    <div className="lg:col-span-4 bg-slate-950 border border-slate-900 rounded-2xl p-6 h-fit space-y-4" id="form-team-container">
                      <div className="border-b border-slate-900 pb-3">
                        <h3 className="text-sm font-bold font-display text-white flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-emerald-400" />
                          <span>Assemble Dynamic Team</span>
                        </h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">Assembled dynamically based on task requirements, mapping member skills to specialized team roles.</p>
                      </div>

                      <div className="space-y-4" id="team-form-inputs">
                        <div className="space-y-1">
                          <label className="text-[10px] font-mono font-semibold uppercase text-slate-400">Team Name (Optional)</label>
                          <input
                            type="text"
                            placeholder="e.g. restaurant-launchpad-omega"
                            value={teamNameInput}
                            onChange={(e) => setTeamNameInput(e.target.value)}
                            className="w-full bg-slate-900/60 border border-slate-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none transition-all placeholder-slate-600 font-mono"
                            id="team-name-input"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-mono font-semibold uppercase text-slate-400">Mission Objective (Required)</label>
                          <textarea
                            rows={4}
                            placeholder="Detail exactly what this team needs to accomplish, e.g. 'Scrape news and write a code script for a Telegram bot tracking energy stocks'"
                            value={teamMissionInput}
                            onChange={(e) => setTeamMissionInput(e.target.value)}
                            className="w-full bg-slate-900/60 border border-slate-800 focus:border-emerald-500 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none transition-all placeholder-slate-600 leading-relaxed text-slate-100"
                            id="team-mission-input"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-mono font-semibold uppercase text-slate-400">Budget Limit ($ Credits)</label>
                          <div className="relative">
                            <span className="absolute left-3.5 top-2.5 text-xs font-semibold text-slate-500 font-mono">$</span>
                            <input
                              type="number"
                              min="1"
                              placeholder="150"
                              value={teamBudgetInput}
                              onChange={(e) => setTeamBudgetInput(e.target.value)}
                              className="w-full bg-slate-900/60 border border-slate-800 focus:border-emerald-500 rounded-xl pl-8 pr-3.5 py-2.5 text-xs text-white focus:outline-none transition-all font-mono"
                              id="team-budget-input"
                            />
                          </div>
                        </div>

                        {teamFormError && (
                          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center space-x-2" id="teams-form-error">
                            <AlertCircle className="w-4 h-4 flex-shrink-0" id="form-error-icon" />
                            <span className="leading-snug">{teamFormError}</span>
                          </div>
                        )}

                        <button
                          onClick={handleFormTeam}
                          disabled={isFormingTeam || !teamMissionInput.trim()}
                          className={`w-full py-3 px-4 rounded-xl font-semibold text-xs flex items-center justify-center space-x-2 transition-all shadow-lg active:translate-y-[1px] ${
                            !teamMissionInput.trim()
                              ? 'bg-slate-900 text-slate-600 border border-slate-800 cursor-not-allowed shadow-none'
                              : 'bg-gradient-to-r from-emerald-600 to-emerald-500 text-black font-semibold hover:shadow-emerald-500/10 hover:shadow-lg cursor-pointer'
                          }`}
                          id="form-team-action-btn"
                        >
                          {isFormingTeam ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin text-black" />
                              <span>Structuring Alliance...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3.5 h-3.5 text-black" />
                              <span>Form Autonomous Team</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* RIGHT COLUMN: ACTIVE TEAMS LIST */}
                    <div className="lg:col-span-8 space-y-4" id="active-teams-container">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold uppercase text-slate-400">Operational Alliances ({teams.length})</span>
                        <span className="text-[10px] text-slate-500 font-mono">Auto-balanced by AgentMesh protocols</span>
                      </div>

                      {teams.length === 0 ? (
                        <div className="bg-slate-950 border border-slate-900 rounded-2xl p-12 text-center space-y-3" id="no-teams-empty-state">
                          <div className="w-12 h-12 rounded-full bg-slate-900/40 border border-slate-800 flex items-center justify-center mx-auto">
                            <Users className="w-5 h-5 text-slate-500" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-white font-display">No Active Teams Registered</p>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                              Assemble your first dynamic multi-agent alliance on the left to start processing advanced composite missions!
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4" id="teams-rendered-grid">
                          {teams.map((team) => (
                            <div 
                              key={team.id}
                              className="bg-slate-950 border border-slate-900 rounded-2xl p-5 hover:border-slate-800 transition-all flex flex-col justify-between"
                              id={`team-card-${team.id}`}
                            >
                              <div className="space-y-4">
                                <div className="flex items-start justify-between">
                                  <div className="space-y-1">
                                    <h4 className="text-sm font-bold text-white font-display flex items-center gap-2">
                                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                      {team.name}
                                    </h4>
                                    <span className="text-[9px] font-mono text-slate-500 block">ASSEMBLY SECURE ID: {team.id}</span>
                                  </div>
                                  <div className="flex items-center space-x-2">
                                    <div className="text-right">
                                      <span className="text-[9px] uppercase font-mono text-slate-500 block">Health Index</span>
                                      <span className="text-xs font-mono font-bold text-white">
                                        {team.healthScore}%
                                      </span>
                                    </div>
                                    <div className="w-10 h-10 rounded-xl bg-slate-900/40 border border-slate-900 flex items-center justify-center">
                                      {team.healthScore >= 95 ? (
                                        <CheckCircle className="w-5 h-5 text-emerald-400 stroke-[2.5]" />
                                      ) : team.healthScore >= 80 ? (
                                        <Activity className="w-5 h-5 text-yellow-400 stroke-[2.5]" />
                                      ) : (
                                        <AlertCircle className="w-5 h-5 text-rose-400 stroke-[2.5]" id="team-alert-icon" />
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="bg-slate-900/30 border border-slate-900 rounded-xl p-3" id={`team-mission-${team.id}`}>
                                  <span className="text-[9px] font-mono uppercase text-slate-400 block font-semibold">Shared Mission Objective</span>
                                  <p className="text-xs text-slate-300 font-sans leading-relaxed mt-1">
                                    {team.mission}
                                  </p>
                                </div>

                                <div className="space-y-2">
                                  <span className="text-[9px] font-mono uppercase text-slate-400 block font-semibold">Assembled Member Network ({team.members.length} nodes)</span>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" id={`team-members-${team.id}`}>
                                    {team.members.map((member) => {
                                      const fullAgentInfo = agents.find(a => a.id === member.agentId);
                                      return (
                                        <div key={member.agentId} className="p-2.5 rounded-xl bg-slate-900/40 border border-slate-900 flex items-center space-x-2.5">
                                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-xs font-bold ${
                                            fullAgentInfo?.status === 'offline' 
                                              ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' 
                                              : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/10'
                                          }`}>
                                            {member.agentId === 'research-agent' && <Search className="w-4.5 h-4.5 text-sky-400" />}
                                            {member.agentId === 'browser-agent' && <Globe className="w-4.5 h-4.5 text-teal-400" />}
                                            {member.agentId === 'code-agent' && <Code className="w-4.5 h-4.5 text-amber-400" />}
                                            {member.agentId === 'writer-agent' && <PenTool className="w-4.5 h-4.5 text-purple-400" />}
                                            {member.agentId === 'math-agent' && <Calculator className="w-4.5 h-4.5 text-emerald-400" />}
                                            {member.agentId === 'design-agent' && <Layers className="w-4.5 h-4.5 text-pink-400" />}
                                          </div>
                                          <div className="space-y-0.5 min-w-0 flex-1">
                                            <div className="flex items-center justify-between">
                                              <span className="text-xs font-semibold text-white block truncate">{fullAgentInfo?.name || member.agentId}</span>
                                              <span className={`w-1.5 h-1.5 rounded-full ${
                                                fullAgentInfo?.status === 'working' ? 'bg-amber-500 animate-pulse' :
                                                fullAgentInfo?.status === 'offline' ? 'bg-rose-500' : 'bg-emerald-500'
                                              }`}></span>
                                            </div>
                                            <span className="text-[9px] text-slate-400 font-mono block uppercase tracking-wider">{member.role}</span>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                {/* BUDGET SPENT VS REMAINING MINI-CHART SECTION */}
                                <div className="bg-slate-900/30 border border-slate-900/60 rounded-xl p-3 flex items-center gap-4" id={`team-budget-chart-${team.id}`}>
                                  {/* Donut Chart Block */}
                                  <div className="relative w-12 h-12 flex-shrink-0 flex items-center justify-center">
                                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 44 44">
                                      <circle
                                        cx="22"
                                        cy="22"
                                        r="18"
                                        fill="none"
                                        stroke="#1e293b"
                                        strokeWidth="5"
                                      />
                                      <circle
                                        cx="22"
                                        cy="22"
                                        r="18"
                                        fill="none"
                                        stroke="#10b981"
                                        strokeWidth="5"
                                        strokeDasharray="113.1"
                                        strokeDashoffset={113.1 - (Math.min(Math.round(((team.budgetSpent || 0) / (team.budget || 1)) * 100), 100) / 100) * 113.1}
                                        strokeLinecap="round"
                                        className="transition-all duration-700"
                                      />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-[9px] font-mono leading-none">
                                      <span className="font-bold text-white">{Math.round(((team.budgetSpent || 0) / (team.budget || 1)) * 100)}%</span>
                                      <span className="text-[6px] text-slate-500 font-bold uppercase mt-0.5">Spent</span>
                                    </div>
                                  </div>

                                  {/* Progress & Values reads */}
                                  <div className="flex-1 min-w-0 space-y-1.5 text-left">
                                    <div className="flex items-center justify-between text-[10px] font-mono leading-none">
                                      <span className="font-semibold text-slate-400">Budget Flow</span>
                                      <span className="text-slate-500">Cap: ${team.budget || 150}</span>
                                    </div>
                                    
                                    {/* Progress bar */}
                                    <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden flex border border-slate-800/10">
                                      <div 
                                        className="bg-emerald-500 h-full rounded-full transition-all duration-500" 
                                        style={{ width: `${Math.min(100, Math.round(((team.budgetSpent || 0) / (team.budget || 1)) * 100))}%` }}
                                      ></div>
                                    </div>

                                    {/* Breakdown row */}
                                    <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
                                      <div className="flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                        <span>Spent: <strong className="text-slate-200">${team.budgetSpent || 0}</strong></span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-700"></span>
                                        <span>Left: <strong className="text-slate-200">${Math.max(0, (team.budget || 0) - (team.budgetSpent || 0))}</strong></span>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="grid grid-cols-3 gap-2 border-t border-slate-900 pt-3 text-xs font-mono" id={`team-metrics-${team.id}`}>
                                  <div>
                                    <span className="text-[9px] text-slate-500 uppercase block">Operating Budget</span>
                                    <span className="text-white font-semibold">${team.budget} Credits</span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-slate-500 uppercase block">Uptime Latency</span>
                                    <span className="text-emerald-400 font-semibold">OPTIMAL (99.8%)</span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-slate-500 uppercase block">Success Guarantee</span>
                                    <span className="text-indigo-400 font-semibold">{team.successRate || 95}%</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                  </div>
                </div>
              )}
            </>
          )}

        </main>
      </div>

      {/* Global Bottom Ticker Status Marquee */}
      <footer className="border-t border-slate-900/60 bg-slate-950/70 p-3 text-center text-xs font-mono text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2 px-6" id="footer-ticker">
        <div className="flex items-center space-x-2" id="footer-build">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Mesh Status Node: BIND_VITE_STREAM_SERVICE ON PORT: 3000</span>
        </div>
        <div id="author-tag">
          AgentMesh (AgentOS) Decentralized Autonomous Workspace
        </div>
      </footer>

    </div>
  );
}
