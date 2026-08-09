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
  AccountMapping,
  ExportBatch,
  FounderSettlementSummary,
  DebtOwed,
  DashboardMetrics,
  ProductCostSummary,
  OrgRole,
  ExportType,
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
    currency: "USD",
    created_by: "usr_1",
    created_at: new Date().toISOString(),
  },
  {
    id: "org_2",
    name: "Viper Riders",
    slug: "viper-riders",
    description: "Viper Riders tech and gear workspace",
    currency: "USD",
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
    is_archived: false,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_2",
    organization_id: "org_1",
    name: "SpendX",
    emoji: "💳",
    color: "#10b981",
    is_active: true,
    is_archived: false,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_3",
    organization_id: "org_1",
    name: "EpisodeX",
    emoji: "🎬",
    color: "#8b5cf6",
    is_active: true,
    is_archived: false,
    created_at: new Date().toISOString(),
  },
  {
    id: "proj_4",
    organization_id: "org_2",
    name: "Viper Riders",
    emoji: "🏍️",
    color: "#f59e0b",
    is_active: true,
    is_archived: false,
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

const INITIAL_ACCOUNT_MAPPINGS: AccountMapping[] = [
  { id: "am_1", organization_id: "org_1", category: "Cloud Infrastructure", zoho_account: "Software / Hosting", payment_method: "card", zoho_payment_account: "Corporate Credit Card" },
  { id: "am_2", organization_id: "org_1", category: "Software Subscriptions", zoho_account: "Software Expense", payment_method: "stripe", zoho_payment_account: "Stripe Clearing Account" },
  { id: "am_3", organization_id: "org_1", category: "Angel Investment", zoho_account: "Owner Contribution / Equity", payment_method: "wire", zoho_payment_account: "Primary Operating Bank" },
  { id: "am_4", organization_id: "org_1", category: "Legal & Advisory", zoho_account: "Legal Expense" },
  { id: "am_5", organization_id: "org_1", category: "Marketing & Ads", zoho_account: "Advertising & Marketing" },
  { id: "am_6", organization_id: "org_1", category: "SaaS Subscriptions", zoho_account: "Subscription Revenue" },
];

const INITIAL_EXPORT_BATCHES: ExportBatch[] = [
  {
    id: "batch_1",
    organization_id: "org_1",
    export_type: "zoho_csv",
    record_count: 2,
    total_amount: 52400,
    downloaded_by: "usr_1",
    downloaded_by_name: "Alex Founder",
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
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
  ACCOUNT_MAPPINGS: "foundry_account_mappings",
  EXPORT_BATCHES: "foundry_export_batches",
  NOTES: "foundry_notes",
  TASKS: "foundry_tasks",
  ACTIVITY: "foundry_activity",
};

export class MockStore {
  private static isClient(): boolean {
    return typeof window !== "undefined";
  }

  private static currentProfile: Profile | null = null;

  static setCurrentProfile(profile: Profile): void {
    this.currentProfile = profile;
    if (this.isClient()) {
      localStorage.setItem("foundry_current_user_profile", JSON.stringify(profile));
    }
  }

  static getCurrentProfile(): Profile | null {
    if (this.currentProfile) return this.currentProfile;
    if (this.isClient()) {
      const stored = localStorage.getItem("foundry_current_user_profile");
      if (stored) {
        try {
          this.currentProfile = JSON.parse(stored);
          return this.currentProfile;
        } catch {
          return null;
        }
      }
    }
    return null;
  }

  static getProfiles(): Profile[] {
    if (!this.isClient()) return [];
    const stored = localStorage.getItem(STORAGE_KEYS.PROFILES);
    return stored ? JSON.parse(stored) : [];
  }

  static updateProfile(profileId: string, updates: Partial<Profile>): Profile | null {
    if (!this.isClient()) return null;
    const profiles = this.getProfiles();
    const index = profiles.findIndex((p) => p.id === profileId);
    if (index === -1) return null;

    const updated = { ...profiles[index], ...updates };
    profiles[index] = updated;
    localStorage.setItem(STORAGE_KEYS.PROFILES, JSON.stringify(profiles));
    return updated;
  }

  static getOrganizations(): Organization[] {
    const profile = this.getCurrentProfile();
    if (profile && profile.id) {
      return this.getOrganizationsForUser(profile.id);
    }
    return [];
  }

  static getOrganizationsForUser(userId?: string): Organization[] {
    if (!userId) return [];
    if (!this.isClient()) return [];

    const storedOrgs = localStorage.getItem(STORAGE_KEYS.ORGS);
    const orgs: Organization[] = storedOrgs ? JSON.parse(storedOrgs) : [];

    const storedMembers = localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS);
    const members: OrganizationMember[] = storedMembers ? JSON.parse(storedMembers) : [];

    return orgs.filter((o) => o.created_by === userId || members.some((m) => m.organization_id === o.id && m.user_id === userId));
  }

  static getSelectedOrgId(): string {
    if (!this.isClient()) return "";
    const stored = localStorage.getItem(STORAGE_KEYS.SELECTED_ORG);
    return stored || "";
  }

  static setSelectedOrgId(orgId: string): void {
    if (this.isClient()) {
      if (orgId) {
        localStorage.setItem(STORAGE_KEYS.SELECTED_ORG, orgId);
      } else {
        localStorage.removeItem(STORAGE_KEYS.SELECTED_ORG);
      }
    }
  }

  static setActiveOrganization(orgId: string | null): void {
    if (orgId) {
      this.setSelectedOrgId(orgId);
    } else if (this.isClient()) {
      localStorage.removeItem(STORAGE_KEYS.SELECTED_ORG);
    }
  }

  static addOrganization(name: string, description?: string): Organization {
    const orgs = this.getOrganizations();
    const newOrg: Organization = {
      id: `org_${Date.now()}`,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]/g, "-"),
      description,
      currency: "USD",
      created_by: "usr_1",
      created_at: new Date().toISOString(),
    };
    orgs.unshift(newOrg);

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
      localStorage.setItem(STORAGE_KEYS.ORGS, JSON.stringify(orgs));
      localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(members));
      this.setSelectedOrgId(newOrg.id);
    }
    return newOrg;
  }

  static deleteOrganization(orgId: string): void {
    if (!this.isClient()) return;
    let orgs = this.getOrganizations().filter((o) => o.id !== orgId);
    localStorage.setItem(STORAGE_KEYS.ORGS, JSON.stringify(orgs));

    // Cleanup cascading records
    let members = JSON.parse(localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS) || "[]").filter((m: any) => m.organization_id !== orgId);
    localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(members));

    let projects = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROJECTS) || "[]").filter((p: any) => p.organization_id !== orgId);
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));

    let transactions = JSON.parse(localStorage.getItem(STORAGE_KEYS.TRANSACTIONS) || "[]").filter((t: any) => t.organization_id !== orgId);
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));

    if (orgs.length > 0) {
      this.setSelectedOrgId(orgs[0].id);
    } else {
      localStorage.removeItem(STORAGE_KEYS.SELECTED_ORG);
    }
  }

  static leaveOrganization(orgId: string, userId: string): boolean {
    if (!this.isClient()) return false;
    const members = this.getOrgMembers(orgId);
    const member = members.find((m) => m.user_id === userId);

    if (member?.role === "owner") {
      const owners = members.filter((m) => m.role === "owner");
      if (owners.length <= 1) {
        alert("You cannot leave this organization while you are its only owner. Please transfer ownership or delete the organization.");
        return false;
      }
    }

    const updatedMembers = members.filter((m) => m.user_id !== userId);
    localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(updatedMembers));

    const remainingOrgs = this.getOrganizations().filter((o) => o.id !== orgId);
    if (remainingOrgs.length > 0) {
      this.setSelectedOrgId(remainingOrgs[0].id);
    } else {
      localStorage.removeItem(STORAGE_KEYS.SELECTED_ORG);
    }
    return true;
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

  static removeOrgMember(memberId: string): void {
    if (!this.isClient()) return;
    const stored = localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS);
    const members: OrganizationMember[] = stored ? JSON.parse(stored) : INITIAL_ORG_MEMBERS;
    const updated = members.filter((m) => m.id !== memberId);
    localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(updated));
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

  static getProjects(orgId?: string, includeArchived: boolean = false): Project[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return INITIAL_PROJECTS.filter((p) => p.organization_id === activeOrgId && (includeArchived || !p.is_archived));
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    let allProjects: Project[] = INITIAL_PROJECTS;
    if (stored) {
      allProjects = JSON.parse(stored);
    } else {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(INITIAL_PROJECTS));
    }
    return allProjects.filter((p) => p.organization_id === activeOrgId && (includeArchived || !p.is_archived));
  }

  static addProject(project: Omit<Project, "id" | "created_at" | "organization_id">): Project {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    const projects: Project[] = stored ? JSON.parse(stored) : INITIAL_PROJECTS;

    const newProject: Project = {
      ...project,
      id: `proj_${Date.now()}`,
      organization_id: activeOrgId,
      is_archived: false,
      created_at: new Date().toISOString(),
    };
    projects.unshift(newProject);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));
      this.addActivity({
        organization_id: activeOrgId,
        project_id: newProject.id,
        actor_id: "usr_1",
        actor_name: "Alex Founder",
        type: "project.created",
        description: `created venture project ${newProject.name}`,
      });
    }
    return newProject;
  }

  static archiveProject(projectId: string): void {
    if (!this.isClient()) return;
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    const projects: Project[] = stored ? JSON.parse(stored) : INITIAL_PROJECTS;
    const updated = projects.map((p) => (p.id === projectId ? { ...p, is_archived: true, is_active: false } : p));
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(updated));
  }

  static restoreProject(projectId: string): void {
    if (!this.isClient()) return;
    const stored = localStorage.getItem(STORAGE_KEYS.PROJECTS);
    const projects: Project[] = stored ? JSON.parse(stored) : INITIAL_PROJECTS;
    const updated = projects.map((p) => (p.id === projectId ? { ...p, is_archived: false, is_active: true } : p));
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(updated));
  }

  static deleteProject(projectId: string): void {
    if (!this.isClient()) return;
    let projects: Project[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROJECTS) || "[]");
    projects = projects.filter((p) => p.id !== projectId);
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(projects));

    // Cleanup cascading tasks & notes
    let tasks: Task[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "[]");
    tasks = tasks.filter((t) => t.project_id !== projectId);
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));

    let notes: ProjectNote[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.NOTES) || "[]");
    notes = notes.filter((n) => n.project_id !== projectId);
    localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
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
        project_id: newTx.project_id || undefined,
        actor_id: newTx.paid_by,
        actor_name: "Alex Founder",
        type: "transaction.created",
        description: `logged ${newTx.type} of $${newTx.amount.toLocaleString()} (${newTx.category})`,
      });
    }
    return newTx;
  }

  static updateTransaction(id: string, updates: Partial<Transaction>): Transaction | null {
    if (!this.isClient()) return null;
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    const transactions: Transaction[] = stored ? JSON.parse(stored) : INITIAL_TRANSACTIONS;
    const index = transactions.findIndex((t) => t.id === id);
    if (index === -1) return null;

    const updated: Transaction = {
      ...transactions[index],
      ...updates,
      updated_by: "usr_1",
      updated_at: new Date().toISOString(),
    };

    transactions[index] = updated;
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    this.addActivity({
      organization_id: updated.organization_id,
      project_id: updated.project_id || undefined,
      actor_id: "usr_1",
      actor_name: "Alex Founder",
      type: "transaction.updated",
      description: `updated transaction ${updated.description || updated.category} ($${updated.amount.toLocaleString()})`,
    });
    return updated;
  }

  static deleteTransaction(id: string): void {
    const stored = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
    let transactions: Transaction[] = stored ? JSON.parse(stored) : INITIAL_TRANSACTIONS;
    const tx = transactions.find((t) => t.id === id);
    transactions = transactions.filter((t) => t.id !== id);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
      if (tx) {
        this.addActivity({
          organization_id: tx.organization_id,
          project_id: tx.project_id || undefined,
          actor_id: "usr_1",
          actor_name: "Alex Founder",
          type: "transaction.deleted",
          description: `deleted transaction ${tx.description || tx.category} ($${tx.amount.toLocaleString()})`,
        });
      }
    }
  }

  // ZOHO ACCOUNT MAPPINGS & EXPORT BATCHES
  static getAccountMappings(orgId?: string): AccountMapping[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return INITIAL_ACCOUNT_MAPPINGS.filter((m) => m.organization_id === activeOrgId);
    const stored = localStorage.getItem(STORAGE_KEYS.ACCOUNT_MAPPINGS);
    let mappings: AccountMapping[] = INITIAL_ACCOUNT_MAPPINGS;
    if (stored) {
      mappings = JSON.parse(stored);
    } else {
      localStorage.setItem(STORAGE_KEYS.ACCOUNT_MAPPINGS, JSON.stringify(INITIAL_ACCOUNT_MAPPINGS));
    }
    return mappings.filter((m) => m.organization_id === activeOrgId);
  }

  static setAccountMapping(orgId: string, category: string, zohoAccount: string, paymentMethod?: string, zohoPaymentAccount?: string): AccountMapping {
    const stored = localStorage.getItem(STORAGE_KEYS.ACCOUNT_MAPPINGS);
    let mappings: AccountMapping[] = stored ? JSON.parse(stored) : INITIAL_ACCOUNT_MAPPINGS;

    const existingIndex = mappings.findIndex((m) => m.organization_id === orgId && m.category === category);
    let updated: AccountMapping;

    if (existingIndex >= 0) {
      updated = {
        ...mappings[existingIndex],
        zoho_account: zohoAccount,
        payment_method: paymentMethod || mappings[existingIndex].payment_method,
        zoho_payment_account: zohoPaymentAccount || mappings[existingIndex].zoho_payment_account,
      };
      mappings[existingIndex] = updated;
    } else {
      updated = {
        id: `am_${Date.now()}`,
        organization_id: orgId,
        category,
        zoho_account: zohoAccount,
        payment_method: paymentMethod,
        zoho_payment_account: zohoPaymentAccount,
        created_at: new Date().toISOString(),
      };
      mappings.unshift(updated);
    }

    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.ACCOUNT_MAPPINGS, JSON.stringify(mappings));
    }
    return updated;
  }

  static getExportBatches(orgId?: string): ExportBatch[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return INITIAL_EXPORT_BATCHES.filter((b) => b.organization_id === activeOrgId);
    const stored = localStorage.getItem(STORAGE_KEYS.EXPORT_BATCHES);
    let batches: ExportBatch[] = INITIAL_EXPORT_BATCHES;
    if (stored) {
      batches = JSON.parse(stored);
    } else {
      localStorage.setItem(STORAGE_KEYS.EXPORT_BATCHES, JSON.stringify(INITIAL_EXPORT_BATCHES));
    }
    return batches.filter((b) => b.organization_id === activeOrgId);
  }

  static recordExportBatch(exportType: ExportType, recordCount: number, totalAmount: number): ExportBatch {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.EXPORT_BATCHES);
    const batches: ExportBatch[] = stored ? JSON.parse(stored) : INITIAL_EXPORT_BATCHES;

    const batch: ExportBatch = {
      id: `batch_${Date.now()}`,
      organization_id: activeOrgId,
      export_type: exportType,
      record_count: recordCount,
      total_amount: totalAmount,
      downloaded_by: "usr_1",
      downloaded_by_name: "Alex Founder",
      created_at: new Date().toISOString(),
    };

    batches.unshift(batch);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.EXPORT_BATCHES, JSON.stringify(batches));
      this.addActivity({
        organization_id: activeOrgId,
        actor_id: "usr_1",
        actor_name: "Alex Founder",
        type: "export_generated",
        description: `exported ${exportType.toUpperCase()} (${recordCount} records, $${totalAmount.toLocaleString()})`,
      });
    }
    return batch;
  }

  static calculateFounderSettlementSummaries(transactions?: Transaction[], profiles?: Profile[]): FounderSettlementSummary[] {
    const txs = transactions || this.getTransactions();
    const prs = profiles || this.getProfiles();

    if (prs.length === 0) return [];

    let totalExpensePool = 0;
    const paidByMap: Record<string, number> = {};
    prs.forEach((p) => (paidByMap[p.id] = 0));

    txs.forEach((t) => {
      if (t.type === "expense") {
        totalExpensePool += t.amount;
        paidByMap[t.paid_by] = (paidByMap[t.paid_by] || 0) + t.amount;
      }
    });

    const fairShare = totalExpensePool / prs.length;

    return prs.map((p) => {
      const totalPaid = paidByMap[p.id] || 0;
      const netSettlement = totalPaid - fairShare;

      let status: "creditor" | "debtor" | "settled" = "settled";
      if (netSettlement > 0.01) status = "creditor";
      if (netSettlement < -0.01) status = "debtor";

      return {
        profileId: p.id,
        profileName: p.name,
        totalPaid,
        fairShare,
        netSettlement,
        status,
      };
    });
  }

  // CALENDAR EVENTS & INTEGRATIONS
  static getCalendarEvents(orgId?: string): CalendarEvent[] {
    const activeOrgId = orgId || this.getSelectedOrgId();
    if (!this.isClient()) return [];
    const stored = localStorage.getItem(STORAGE_KEYS.EVENTS);
    const events: CalendarEvent[] = stored ? JSON.parse(stored) : [];
    return events.filter((e) => e.organization_id === activeOrgId);
  }

  static addCalendarEvent(event: Omit<CalendarEvent, "id" | "created_at" | "organization_id">): CalendarEvent {
    const activeOrgId = this.getSelectedOrgId();
    const stored = localStorage.getItem(STORAGE_KEYS.EVENTS);
    const events: CalendarEvent[] = stored ? JSON.parse(stored) : [];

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
    }
    return newEvent;
  }

  static deleteCalendarEvent(id: string, deleteGoogleEvent: boolean = false): void {
    const stored = localStorage.getItem(STORAGE_KEYS.EVENTS);
    let events: CalendarEvent[] = stored ? JSON.parse(stored) : [];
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

  static deleteNote(id: string): void {
    if (!this.isClient()) return;
    let notes: ProjectNote[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.NOTES) || "[]");
    notes = notes.filter((n) => n.id !== id);
    localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify(notes));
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

  static deleteTask(taskId: string): void {
    if (!this.isClient()) return;
    let tasks: Task[] = JSON.parse(localStorage.getItem(STORAGE_KEYS.TASKS) || "[]");

    const filterTree = (items: Task[]): Task[] => {
      return items
        .filter((t) => t.id !== taskId)
        .map((t) => ({
          ...t,
          subtasks: t.subtasks ? filterTree(t.subtasks) : [],
        }));
    };

    tasks = filterTree(tasks);
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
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

  static signOut(): void {
    if (!this.isClient()) return;
    localStorage.removeItem(STORAGE_KEYS.SELECTED_ORG);
    localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS);
    localStorage.removeItem(STORAGE_KEYS.NOTES);
    localStorage.removeItem(STORAGE_KEYS.TASKS);
    localStorage.removeItem(STORAGE_KEYS.EVENTS);
    localStorage.removeItem(STORAGE_KEYS.EXPORT_BATCHES);
    localStorage.removeItem(STORAGE_KEYS.ACTIVITY);
  }

  static clearDemoData(): void {
    if (!this.isClient()) return;
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.NOTES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.EXPORT_BATCHES, JSON.stringify([]));
    localStorage.setItem(STORAGE_KEYS.ACTIVITY, JSON.stringify([]));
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
