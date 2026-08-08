import {
  Profile,
  Organization,
  OrganizationMember,
  OrganizationInvite,
  Project,
  Transaction,
  ProjectNote,
  Task,
  ActivityItem,
  DebtOwed,
  DashboardMetrics,
  ProductCostSummary,
  OrgRole,
} from "@/types";
import { FinancialEngine } from "./financial-engine";

const INITIAL_PROFILES: Profile[] = [
  {
    id: "usr_1",
    name: "Alex Founder",
    email: "alex@foundry.app",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    created_at: new Date().toISOString(),
  },
  {
    id: "usr_2",
    name: "Sam Partner",
    email: "sam@foundry.app",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    created_at: new Date().toISOString(),
  },
  {
    id: "usr_3",
    name: "Jordan Dev",
    email: "jordan@foundry.app",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
    created_at: new Date().toISOString(),
  },
];

const INITIAL_ORGS: Organization[] = [
  {
    id: "org_1",
    name: "DailyUsable",
    slug: "dailyusable",
    description: "Daily Usable product ventures and ledger",
    created_by: "usr_1",
    created_at: new Date().toISOString(),
  },
  {
    id: "org_2",
    name: "Viper Riders",
    slug: "viper-riders",
    description: "Viper Riders tech and gear workspace",
    created_by: "usr_1",
    created_at: new Date().toISOString(),
  },
];

const INITIAL_ORG_MEMBERS: OrganizationMember[] = [
  {
    id: "om_1",
    organization_id: "org_1",
    user_id: "usr_1",
    user_name: "Alex Founder",
    user_email: "alex@foundry.app",
    user_avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    role: "owner",
    status: "active",
    joined_at: new Date().toISOString(),
  },
  {
    id: "om_2",
    organization_id: "org_1",
    user_id: "usr_2",
    user_name: "Sam Partner",
    user_email: "sam@foundry.app",
    user_avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    role: "admin",
    status: "active",
    joined_at: new Date().toISOString(),
  },
  {
    id: "om_3",
    organization_id: "org_1",
    user_id: "usr_3",
    user_name: "Jordan Dev",
    user_email: "jordan@foundry.app",
    user_avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
    role: "member",
    status: "active",
    joined_at: new Date().toISOString(),
  },
];

const INITIAL_PROJECTS: Project[] = [
  {
    id: "proj_1",
    organization_id: "org_1",
    name: "DailyUsable",
    emoji: "⚡",
    color: "#3b82f6",
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_2",
    organization_id: "org_1",
    name: "SpendX",
    emoji: "💳",
    color: "#10b981",
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_3",
    organization_id: "org_1",
    name: "EpisodeX",
    emoji: "🎬",
    color: "#8b5cf6",
    is_active: true,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_4",
    organization_id: "org_2",
    name: "Viper Riders",
    emoji: "🏍️",
    color: "#f59e0b",
    is_active: true,
    created_at: new Date().toISOString(),
  },
];

const INITIAL_TRANSACTIONS: Transaction[] = [
  {
    id: "tx_1",
    organization_id: "org_1",
    type: "funding",
    project_id: "proj_1",
    amount: 50000,
    currency: "USD",
    category: "Angel Investment",
    description: "Pre-seed funding check from Tech Ventures",
    paid_by: "usr_1",
    splits: [],
    payment_method: "wire",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 5).toISOString(),
    created_by: "usr_1",
    created_at: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
  {
    id: "tx_2",
    organization_id: "org_1",
    type: "expense",
    project_id: "proj_1",
    amount: 2400,
    currency: "USD",
    category: "Cloud Infrastructure",
    description: "Vercel Enterprise & AWS Annual Server Billing",
    paid_by: "usr_1",
    splits: [
      { id: "s_1", transaction_id: "tx_2", profile_id: "usr_1", amount: 1200, is_settled: true },
      { id: "s_2", transaction_id: "tx_2", profile_id: "usr_2", amount: 1200, is_settled: false },
    ],
    payment_method: "card",
    receipt: "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=600&auto=format&fit=crop&q=80",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 3).toISOString(),
    created_by: "usr_1",
    created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: "tx_3",
    organization_id: "org_2",
    type: "expense",
    project_id: "proj_4",
    amount: 850,
    currency: "USD",
    category: "Software Subscriptions",
    description: "Figma Teams & Cursor AI annual licenses",
    paid_by: "usr_2",
    splits: [
      { id: "s_3", transaction_id: "tx_3", profile_id: "usr_1", amount: 425, is_settled: false },
      { id: "s_4", transaction_id: "tx_3", profile_id: "usr_2", amount: 425, is_settled: true },
    ],
    payment_method: "card",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 2).toISOString(),
    created_by: "usr_2",
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: "tx_4",
    organization_id: "org_1",
    type: "income",
    project_id: "proj_2",
    amount: 3200,
    currency: "USD",
    category: "SaaS Subscriptions",
    description: "Stripe Monthly Payout for SpendX Pro Subscribers",
    paid_by: "usr_1",
    splits: [],
    payment_method: "stripe",
    sync_state: "synced",
    transaction_date: new Date(Date.now() - 86400000 * 1).toISOString(),
    created_by: "usr_1",
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
];

const INITIAL_NOTES: ProjectNote[] = [
  {
    id: "note_1",
    organization_id: "org_1",
    project_id: "proj_1",
    author_id: "usr_1",
    author_name: "Alex Founder",
    title: "V1 Launch Priorities & Roadmap",
    content: "Keep core loop rock-solid: Add money → record expense → split → see balance → export → reconcile. No heavy Jira/Notion bloat.",
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: "note_2",
    organization_id: "org_1",
    project_id: "proj_1",
    author_id: "usr_2",
    author_name: "Sam Partner",
    title: "Zoho Books Expense Sync Spec",
    content: "Export format requires Date, Expense Account, Paid Through, Amount, Description, Reference#, and Project Name.",
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
];

const INITIAL_TASKS: Task[] = [
  {
    id: "task_1",
    organization_id: "org_1",
    project_id: "proj_1",
    parent_task_id: null,
    title: "Launch Foundry V1 Workspace",
    description: "Verify PWA installability, dark mode, and multi-tenant org switcher.",
    status: "in_progress",
    priority: "high",
    assignee_id: "usr_1",
    assignee_name: "Alex Founder",
    created_by: "usr_1",
    due_date: new Date(Date.now() + 86400000 * 3).toISOString(),
    created_at: new Date().toISOString(),
    subtasks: [
      {
        id: "task_1_1",
        organization_id: "org_1",
        project_id: "proj_1",
        parent_task_id: "task_1",
        title: "Test multi-tenant RLS isolation",
        status: "done",
        priority: "urgent",
        assignee_id: "usr_1",
        assignee_name: "Alex Founder",
        created_by: "usr_1",
        completed_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      },
      {
        id: "task_1_2",
        organization_id: "org_1",
        project_id: "proj_1",
        parent_task_id: "task_1",
        title: "Test mobile drawer navigation & quick add",
        status: "todo",
        priority: "medium",
        assignee_id: "usr_2",
        assignee_name: "Sam Partner",
        created_by: "usr_1",
        created_at: new Date().toISOString(),
      },
    ],
  },
  {
    id: "task_2",
    organization_id: "org_1",
    project_id: "proj_2",
    parent_task_id: null,
    title: "Configure Zoho Books CSV Export",
    description: "Validate header fields for instant accounting import.",
    status: "done",
    priority: "urgent",
    assignee_id: "usr_2",
    assignee_name: "Sam Partner",
    created_by: "usr_1",
    completed_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    subtasks: [],
  },
];

const INITIAL_ACTIVITY: ActivityItem[] = [
  {
    id: "act_1",
    organization_id: "org_1",
    project_id: "proj_1",
    actor_id: "usr_1",
    actor_name: "Alex Founder",
    type: "transaction_created",
    description: "added expense AWS & Vercel ($2,400)",
    created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: "act_2",
    organization_id: "org_1",
    project_id: "proj_1",
    actor_id: "usr_2",
    actor_name: "Sam Partner",
    type: "note_added",
    description: "added note: 'Zoho Books Expense Sync Spec'",
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
  {
    id: "act_3",
    organization_id: "org_1",
    project_id: "proj_1",
    actor_id: "usr_1",
    actor_name: "Alex Founder",
    type: "task_completed",
    description: "completed subtask: 'Test multi-tenant RLS isolation'",
    created_at: new Date().toISOString(),
  },
];

const STORAGE_KEYS = {
  PROFILES: "foundry_profiles",
  ORGS: "foundry_organizations",
  SELECTED_ORG: "foundry_selected_org_id",
  ORG_MEMBERS: "foundry_org_members",
  ORG_INVITES: "foundry_org_invites",
  PROJECTS: "foundry_projects",
  TRANSACTIONS: "foundry_transactions",
  NOTES: "foundry_notes",
  TASKS: "foundry_tasks",
  ACTIVITY: "foundry_activity",
};

export class MockStore {
  private static isClient(): boolean {
    return typeof window !== "undefined";
  }

  static getProfiles(): Profile[] {
    if (!this.isClient()) return INITIAL_PROFILES;
    const stored = localStorage.getItem(STORAGE_KEYS.PROFILES);
    if (!stored) {
      localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(INITIAL_PROFILES));
      return INITIAL_PROFILES;
    }
    return JSON.parse(stored);
  }

  static getOrganizations(): Organization[] {
    if (!this.isClient()) return INITIAL_ORGS;
    const stored = localStorage.getItem(STORAGE_KEYS.ORGS);
    if (!stored) {
      localStorage.setItem(STORAGE_KEYS.ORGS, JSON.stringify(INITIAL_ORGS));
      return INITIAL_ORGS;
    }
    return JSON.parse(stored);
  }

  static getSelectedOrgId(): string {
    if (!this.isClient()) return INITIAL_ORGS[0].id;
    const stored = localStorage.getItem(STORAGE_KEYS.SELECTED_ORG);
    if (!stored) {
      localStorage.setItem(STORAGE_KEYS.SELECTED_ORG, INITIAL_ORGS[0].id);
      return INITIAL_ORGS[0].id;
    }
    return stored;
  }

  static setSelectedOrgId(orgId: string): void {
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.SELECTED_ORG, orgId);
    }
  }

  static addOrganization(name: string, description?: string): Organization {
    const orgs = this.getOrganizations();
    const newOrg: Organization = {
      id: `org_${Date.now()}`,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]/g, "-"),
      description,
      created_by: "usr_1",
      created_at: new Date().toISOString(),
    };
    orgs.unshift(newOrg);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.ORGS, JSON.stringify(orgs));
      this.setSelectedOrgId(newOrg.id);
    }

    // Add creator as Owner
    const members = this.getOrgMembers(newOrg.id);
    members.push({
      id: `om_${Date.now()}`,
      organization_id: newOrg.id,
      user_id: "usr_1",
      user_name: "Alex Founder",
      user_email: "alex@foundry.app",
      role: "owner",
      status: "active",
      joined_at: new Date().toISOString(),
    });
    if (this.isClient()) {
      const allMembers = JSON.parse(localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS) || JSON.stringify(INITIAL_ORG_MEMBERS));
      allMembers.push(...members);
      localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(allMembers));
    }

    return newOrg;
  }

  static getOrgMembers(orgId: string): OrganizationMember[] {
    if (!this.isClient()) return INITIAL_ORG_MEMBERS.filter((m) => m.organization_id === orgId);
    const stored = localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS);
    let allMembers: OrganizationMember[] = INITIAL_ORG_MEMBERS;
    if (stored) {
      allMembers = JSON.parse(stored);
    } else {
      localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(INITIAL_ORG_MEMBERS));
    }
    return allMembers.filter((m) => m.organization_id === orgId);
  }

  static updateMemberRole(memberId: string, role: OrgRole): void {
    if (!this.isClient()) return;
    const stored = localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS);
    const members: OrganizationMember[] = stored ? JSON.parse(stored) : INITIAL_ORG_MEMBERS;
    const updated = members.map((m) => (m.id === memberId ? { ...m, role } : m));
    localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(updated));
  }

  static inviteMember(orgId: string, email: string, role: OrgRole): OrganizationInvite {
    const invite: OrganizationInvite = {
      id: `inv_${Date.now()}`,
      organization_id: orgId,
      email,
      role,
      token: `tok_${Math.random().toString(36).substring(2)}`,
      expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
      invited_by: "usr_1",
      created_at: new Date().toISOString(),
    };
    if (this.isClient()) {
      const stored = localStorage.getItem(STORAGE_KEYS.ORG_INVITES);
      const invites: OrganizationInvite[] = stored ? JSON.parse(stored) : [];
      invites.unshift(invite);
      localStorage.setItem(STORAGE_KEYS.ORG_INVITES, JSON.stringify(invites));
    }
    return invite;
  }

  static getProjects(orgId?: string): Project[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return INITIAL_PROJECTS.filter((p) => p.organization_id === activeOrgId);
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    let allProjects: Project[] = INITIAL_PROJECTS;
    if (stored) {
      allProjects = JSON.parse(stored);
    } else {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(INITIAL_PROJECTS));
    }
    return allProjects.filter((p) => p.organization_id === activeOrgId);
  }

  static addProject(project: Omit<Project, "id" | "created_at" | "organization_id">): Project {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    const projects: Project[] = stored ? JSON.parse(stored) : INITIAL_PROJECTS;

    const newProject: Project = {
      ...project,
      id: `proj_${Date.now()}`,
      organization_id: activeOrgId,
      created_at: new Date().toISOString(),
    };
    projects.unshift(newProject);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
    }
    return newProject;
  }

  static getTransactions(orgId?: string): Transaction[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return INITIAL_TRANSACTIONS.filter((t) => t.organization_id === activeOrgId);
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    let allTx: Transaction[] = INITIAL_TRANSACTIONS;
    if (stored) {
      allTx = JSON.parse(stored);
    } else {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(INITIAL_TRANSACTIONS));
    }
    return allTx.filter((t) => t.organization_id === activeOrgId);
  }

  static addTransaction(tx: Omit<Transaction, "id" | "created_at" | "organization_id">): Transaction {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    const transactions: Transaction[] = stored ? JSON.parse(stored) : INITIAL_TRANSACTIONS;
    const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;

    const newTx: Transaction = {
      ...tx,
      id: `tx_${Date.now()}`,
      organization_id: activeOrgId,
      sync_state: tx.sync_state || (isOnline ? "synced" : "offline"),
      splits: tx.splits.map((s, i) => ({
        ...s,
        id: s.id || `s_${Date.now()}_${i}`,
      })),
      created_at: new Date().toISOString(),
    };

    transactions.unshift(newTx);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
      this.addActivity({
        organization_id: activeOrgId,
        project_id: newTx.project_id,
        actor_id: newTx.paid_by,
        actor_name: "Alex Founder",
        type: "transaction_created",
        description: `added ${newTx.type} ${newTx.description || newTx.category} ($${newTx.amount.toLocaleString()})`,
      });
    }
    return newTx;
  }

  static deleteTransaction(id: string): void {
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    let transactions: Transaction[] = stored ? JSON.parse(stored) : INITIAL_TRANSACTIONS;
    transactions = transactions.filter((t) => t.id !== id);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    }
  }

  static getNotes(orgId?: string, projectId?: string): ProjectNote[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) {
      return INITIAL_NOTES.filter(
        (n) => n.organization_id === activeOrgId && (!projectId || n.project_id === projectId)
      );
    }
    const stored = localStorage.getItem(STORAGE_KEYS.NOTES);
    let notes: ProjectNote[] = stored ? JSON.parse(stored) : INITIAL_NOTES;
    return notes.filter(
      (n) => n.organization_id === activeOrgId && (!projectId || n.project_id === projectId)
    );
  }

  static addNote(note: Omit<ProjectNote, "id" | "created_at" | "organization_id">): ProjectNote {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.NOTES);
    const notes: ProjectNote[] = stored ? JSON.parse(stored) : INITIAL_NOTES;

    const newNote: ProjectNote = {
      ...note,
      id: `note_${Date.now()}`,
      organization_id: activeOrgId,
      created_at: new Date().toISOString(),
    };
    notes.unshift(newNote);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
      this.addActivity({
        organization_id: activeOrgId,
        project_id: newNote.project_id,
        actor_id: newNote.author_id,
        actor_name: newNote.author_name || "Alex Founder",
        type: "note_added",
        description: `added note: "${newNote.title}"`,
      });
    }
    return newNote;
  }

  static getTasks(orgId?: string, projectId?: string): Task[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) {
      return INITIAL_TASKS.filter(
        (t) => t.organization_id === activeOrgId && (!projectId || t.project_id === projectId)
      );
    }
    const stored = localStorage.getItem(STORAGE_KEYS.TASKS);
    let tasks: Task[] = stored ? JSON.parse(stored) : INITIAL_TASKS;
    return tasks.filter(
      (t) => t.organization_id === activeOrgId && (!projectId || t.project_id === projectId)
    );
  }

  static addTask(task: Omit<Task, "id" | "created_at" | "organization_id">): Task {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.TASKS);
    const tasks: Task[] = stored ? JSON.parse(stored) : INITIAL_TASKS;

    const newTask: Task = {
      ...task,
      id: `task_${Date.now()}`,
      organization_id: activeOrgId,
      created_at: new Date().toISOString(),
      subtasks: task.subtasks || [],
    };

    if (newTask.parent_task_id) {
      // Add as subtask to parent
      const parent = tasks.find((t) => t.id === newTask.parent_task_id);
      if (parent) {
        if (!parent.subtasks) parent.subtasks = [];
        parent.subtasks.push(newTask);
      }
    } else {
      tasks.unshift(newTask);
    }

    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
      this.addActivity({
        organization_id: activeOrgId,
        project_id: newTask.project_id,
        actor_id: newTask.created_by,
        actor_name: "Alex Founder",
        type: "task_created",
        description: `created task: "${newTask.title}"`,
      });
    }
    return newTask;
  }

  static updateTaskStatus(taskId: string, status: "todo" | "in_progress" | "done"): void {
    if (!this.isClient()) return;
    const stored = localStorage.getItem(STORAGE_KEYS.TASKS);
    const tasks: Task[] = stored ? JSON.parse(stored) : INITIAL_TASKS;

    let updatedTaskTitle = "";
    let activeOrgId = this.getSelectedOrgId();

    const updateInTree = (items: Task[]): Task[] => {
      return items.map((t) => {
        if (t.id === taskId) {
          updatedTaskTitle = t.title;
          return {
            ...t,
            status,
            completed_at: status === "done" ? new Date().toISOString() : null,
          };
        }
        if (t.subtasks && t.subtasks.length > 0) {
          return { ...t, subtasks: updateInTree(t.subtasks) };
        }
        return t;
      });
    };

    const updated = updateInTree(tasks);
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updated));

    if (status === "done" && updatedTaskTitle) {
      this.addActivity({
        organization_id: activeOrgId,
        actor_id: "usr_1",
        actor_name: "Alex Founder",
        type: "task_completed",
        description: `completed task: "${updatedTaskTitle}"`,
      });
    }
  }

  static getActivity(orgId?: string, projectId?: string): ActivityItem[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) {
      return INITIAL_ACTIVITY.filter(
        (a) => a.organization_id === activeOrgId && (!projectId || a.project_id === projectId)
      );
    }
    const stored = localStorage.getItem(STORAGE_KEYS.ACTIVITY);
    let items: ActivityItem[] = stored ? JSON.parse(stored) : INITIAL_ACTIVITY;
    return items.filter(
      (a) => a.organization_id === activeOrgId && (!projectId || a.project_id === projectId)
    );
  }

  static addActivity(item: Omit<ActivityItem, "id" | "created_at">): ActivityItem {
    const stored = localStorage.getItem(STORAGE_KEYS.ACTIVITY);
    const items: ActivityItem[] = stored ? JSON.parse(stored) : INITIAL_ACTIVITY;

    const newActivity: ActivityItem = {
      ...item,
      id: `act_${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    items.unshift(newActivity);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.ACTIVITY, JSON.stringify(items));
    }
    return newActivity;
  }

  static calculateMetrics(): DashboardMetrics {
    return FinancialEngine.calculateMetrics(this.getTransactions());
  }

  static calculateDebts(): DebtOwed[] {
    return FinancialEngine.calculateDebts(this.getTransactions(), this.getProfiles());
  }

  static calculateProductCosts(): ProductCostSummary[] {
    return FinancialEngine.calculateProductCosts(this.getTransactions(), this.getProjects());
  }
}
