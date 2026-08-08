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
  CalendarEvent,
  CalendarIntegration,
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

const INITIAL_EVENTS: CalendarEvent[] = [
  {
    id: "evt_1",
    organization_id: "org_1",
    project_id: "proj_1",
    task_id: "task_1",
    created_by: "usr_1",
    title: "Finish DailyUsable V1 Landing Page",
    description: "Finalize mobile responsive hero section and quick add sheet.",
    start_at: new Date(Date.now() + 86400000 * 2).toISOString(),
    end_at: new Date(Date.now() + 86400000 * 2 + 3600000 * 2).toISOString(),
    timezone: "UTC",
    google_event_id: "g_evt_101",
    sync_status: "synced",
    created_at: new Date().toISOString(),
  },
  {
    id: "evt_2",
    organization_id: "org_1",
    project_id: "proj_2",
    task_id: "task_2",
    created_by: "usr_2",
    title: "Submit App Store & Zoho Export Review",
    description: "Verify Zoho Books CSV headers and accounting reconciliation.",
    start_at: new Date(Date.now() + 86400000 * 3).toISOString(),
    end_at: new Date(Date.now() + 86400000 * 3 + 3600000).toISOString(),
    timezone: "UTC",
    sync_status: "pending_sync",
    created_at: new Date().toISOString(),
  },
  {
    id: "evt_3",
    organization_id: "org_1",
    project_id: "proj_1",
    created_by: "usr_1",
    title: "Foundry V1 Co-founder Strategy Review",
    description: "Review treasury balance, AWS server costs, and pending splits.",
    start_at: new Date(Date.now() + 86400000 * 4).toISOString(),
    end_at: new Date(Date.now() + 86400000 * 4 + 3600000 * 1.5).toISOString(),
    timezone: "UTC",
    sync_status: "not_synced",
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
  EVENTS: "foundry_calendar_events",
  CALENDAR_INTEGRATION: "foundry_calendar_integration",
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
    if (!this.isClient()) return [];
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    const allTx: Transaction[] = stored ? JSON.parse(stored) : [];
    return allTx.filter((t) => t.organization_id === activeOrgId);
  }

  static addTransaction(tx: Omit<Transaction, "id" | "created_at" | "organization_id">): Transaction {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    const transactions: Transaction[] = stored ? JSON.parse(stored) : [];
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
    }
    return newTx;
  }

  static deleteTransaction(id: string): void {
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    let transactions: Transaction[] = stored ? JSON.parse(stored) : [];
    transactions = transactions.filter((t) => t.id !== id);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    }
  }

  // CALENDAR EVENTS & INTEGRATIONS (Phase 4)
  static getCalendarEvents(orgId?: string): CalendarEvent[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return INITIAL_EVENTS.filter((e) => e.organization_id === activeOrgId);
    const stored = localStorage.getItem(STORAGE_KEYS.EVENTS);
    let events: CalendarEvent[] = INITIAL_EVENTS;
    if (stored) {
      events = JSON.parse(stored);
    } else {
      localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(INITIAL_EVENTS));
    }
    return events.filter((e) => e.organization_id === activeOrgId);
  }

  static addCalendarEvent(event: Omit<CalendarEvent, "id" | "created_at" | "organization_id">): CalendarEvent {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.EVENTS);
    const events: CalendarEvent[] = stored ? JSON.parse(stored) : INITIAL_EVENTS;

    const integration = this.getCalendarIntegration("usr_1");
    const isGoogleConnected = integration.is_connected;

    const newEvent: CalendarEvent = {
      ...event,
      id: `evt_${Date.now()}`,
      organization_id: activeOrgId,
      google_event_id: isGoogleConnected ? `g_evt_${Date.now()}` : null,
      sync_status: isGoogleConnected ? "synced" : "not_synced",
      created_at: new Date().toISOString(),
    };

    events.unshift(newEvent);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
      this.addActivity({
        organization_id: activeOrgId,
        project_id: newEvent.project_id,
        actor_id: newEvent.created_by,
        actor_name: "Alex Founder",
        type: "calendar_event_created",
        description: `scheduled calendar event: "${newEvent.title}"`,
      });
    }
    return newEvent;
  }

  static deleteCalendarEvent(id: string): void {
    const stored = localStorage.getItem(STORAGE_KEYS.EVENTS);
    let events: CalendarEvent[] = stored ? JSON.parse(stored) : INITIAL_EVENTS;
    events = events.filter((e) => e.id !== id);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
    }
  }

  static getCalendarIntegration(userId: string = "usr_1"): CalendarIntegration {
    if (!this.isClient()) {
      return { id: "ci_1", user_id: userId, provider: "google", is_connected: true, created_at: new Date().toISOString() };
    }
    const stored = localStorage.getItem(STORAGE_KEYS.CALENDAR_INTEGRATION);
    if (!stored) {
      const initial = { id: "ci_1", user_id: userId, provider: "google" as const, is_connected: true, created_at: new Date().toISOString() };
      localStorage.setItem(STORAGE_KEYS.CALENDAR_INTEGRATION, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(stored);
  }

  static setCalendarIntegration(userId: string = "usr_1", isConnected: boolean): CalendarIntegration {
    const integration: CalendarIntegration = {
      id: `ci_${Date.now()}`,
      user_id: userId,
      provider: "google",
      is_connected: isConnected,
      created_at: new Date().toISOString(),
    };
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.CALENDAR_INTEGRATION, JSON.stringify(integration));
    }
    return integration;
  }

  static getNotes(orgId?: string, projectId?: string): ProjectNote[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return [];
    const stored = localStorage.getItem(STORAGE_KEYS.NOTES);
    const notes: ProjectNote[] = stored ? JSON.parse(stored) : [];
    return notes.filter((n) => n.organization_id === activeOrgId && (!projectId || n.project_id === projectId));
  }

  static addNote(note: Omit<ProjectNote, "id" | "created_at" | "organization_id">): ProjectNote {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.NOTES);
    const notes: ProjectNote[] = stored ? JSON.parse(stored) : [];

    const newNote: ProjectNote = {
      ...note,
      id: `note_${Date.now()}`,
      organization_id: activeOrgId,
      created_at: new Date().toISOString(),
    };
    notes.unshift(newNote);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
    }
    return newNote;
  }

  static getTasks(orgId?: string, projectId?: string): Task[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return [];
    const stored = localStorage.getItem(STORAGE_KEYS.TASKS);
    const tasks: Task[] = stored ? JSON.parse(stored) : [];
    return tasks.filter((t) => t.organization_id === activeOrgId && (!projectId || t.project_id === projectId));
  }

  static addTask(task: Omit<Task, "id" | "created_at" | "organization_id">): Task {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.TASKS);
    const tasks: Task[] = stored ? JSON.parse(stored) : [];

    const newTask: Task = {
      ...task,
      id: `task_${Date.now()}`,
      organization_id: activeOrgId,
      created_at: new Date().toISOString(),
      subtasks: task.subtasks || [],
    };

    if (newTask.parent_task_id) {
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
    }
    return newTask;
  }

  static updateTaskStatus(taskId: string, status: "todo" | "in_progress" | "done"): void {
    if (!this.isClient()) return;
    const stored = localStorage.getItem(STORAGE_KEYS.TASKS);
    const tasks: Task[] = stored ? JSON.parse(stored) : [];

    const updateInTree = (items: Task[]): Task[] => {
      return items.map((t) => {
        if (t.id === taskId) {
          return { ...t, status, completed_at: status === "done" ? new Date().toISOString() : null };
        }
        if (t.subtasks && t.subtasks.length > 0) {
          return { ...t, subtasks: updateInTree(t.subtasks) };
        }
        return t;
      });
    };

    const updated = updateInTree(tasks);
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updated));
  }

  static getActivity(orgId?: string, projectId?: string): ActivityItem[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return [];
    const stored = localStorage.getItem(STORAGE_KEYS.ACTIVITY);
    const items: ActivityItem[] = stored ? JSON.parse(stored) : [];
    return items.filter((a) => a.organization_id === activeOrgId && (!projectId || a.project_id === projectId));
  }

  static addActivity(item: Omit<ActivityItem, "id" | "created_at">): ActivityItem {
    const stored = localStorage.getItem(STORAGE_KEYS.ACTIVITY);
    const items: ActivityItem[] = stored ? JSON.parse(stored) : [];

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
