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
import { pushOrgCreationToSupabase, pushProjectToSupabase, pushTransactionToSupabase } from "./supabase-sync";

const INITIAL_PROFILES: Profile[] = [];
const INITIAL_ORGS: Organization[] = [];
const INITIAL_ORG_MEMBERS: OrganizationMember[] = [];
const INITIAL_PROJECTS: Project[] = [];
const INITIAL_TRANSACTIONS: Transaction[] = [];
const INITIAL_ACCOUNT_MAPPINGS: AccountMapping[] = [];
const INITIAL_EXPORT_BATCHES: ExportBatch[] = [];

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
    if (profile) {
      return this.getOrganizationsForUser(profile.id, profile.email);
    }
    if (!this.isClient()) return [];
    const storedOrgs = localStorage.getItem(STORAGE_KEYS.ORGS);
    return storedOrgs ? JSON.parse(storedOrgs) : [];
  }

  static getOrganizationsForUser(userId?: string, userEmail?: string): Organization[] {
    if (!this.isClient()) return [];

    const storedOrgs = localStorage.getItem(STORAGE_KEYS.ORGS);
    const orgs: Organization[] = storedOrgs ? JSON.parse(storedOrgs) : [];
    if (orgs.length === 0) return [];

    if (!userId && !userEmail) return orgs;

    const storedMembers = localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS);
    const members: OrganizationMember[] = storedMembers ? JSON.parse(storedMembers) : [];

    const matched = orgs.filter(
      (o) =>
        o.created_by === userId ||
        members.some(
          (m) =>
            m.organization_id === o.id &&
            (m.user_id === userId || (userEmail && m.user_email?.toLowerCase() === userEmail.toLowerCase()))
        )
    );

    if (matched.length > 0) return matched;

    // Fallback: If local storage has orgs, return them so user is not blocked by ID mismatch
    return orgs;
  }

  static getSelectedOrgId(): string {
    if (!this.isClient()) return "";
    const stored = localStorage.getItem(STORAGE_KEYS.SELECTED_ORG);
    if (stored) return stored;
    const orgs = this.getOrganizations();
    if (orgs.length > 0) {
      localStorage.setItem(STORAGE_KEYS.SELECTED_ORG, orgs[0].id);
      return orgs[0].id;
    }
    return "";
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

  // Used when joining via invite link — preserves the exact orgId from the token
  static addOrgFromInvite(orgId: string, orgName: string, orgCurrency: string, userId: string, userName: string, userEmail: string, role: string): void {
    if (!this.isClient()) return;

    // 1. Ensure org record exists with exact ID
    const storedOrgs = localStorage.getItem(STORAGE_KEYS.ORGS);
    const orgs: Organization[] = storedOrgs ? JSON.parse(storedOrgs) : [];
    if (!orgs.some((o) => o.id === orgId)) {
      orgs.unshift({
        id: orgId,
        name: orgName || "Foundry Workspace",
        slug: (orgName || "foundry-workspace").toLowerCase().replace(/[^a-z0-9]/g, "-"),
        description: "Joined via invitation",
        currency: orgCurrency || "INR",
        created_by: userId,
        created_at: new Date().toISOString(),
      } as Organization);
      localStorage.setItem(STORAGE_KEYS.ORGS, JSON.stringify(orgs));
    }

    // 2. Ensure member record exists
    const storedMembers = localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS);
    const members: OrganizationMember[] = storedMembers ? JSON.parse(storedMembers) : [];
    if (!members.some((m) => m.organization_id === orgId && m.user_id === userId)) {
      members.push({
        id: `om_${Date.now()}`,
        organization_id: orgId,
        user_id: userId,
        user_name: userName,
        user_email: userEmail,
        role: role === "owner" ? "member" : role,
        status: "active",
        joined_at: new Date().toISOString(),
      } as OrganizationMember);
      localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(members));
    }

    // 3. Set this as the active org
    this.setSelectedOrgId(orgId);
  }

  static addOrganization(name: string, description?: string, creatorIdInput?: string, currencyInput: string = "INR"): Organization {
    const profile = this.getCurrentProfile();
    const creatorId = creatorIdInput || profile?.id || `usr_${Date.now()}`;
    const creatorName = profile?.name || "Founder Owner";
    const creatorEmail = profile?.email || "";

    const storedOrgs = this.isClient() ? localStorage.getItem(STORAGE_KEYS.ORGS) : null;
    const orgs: Organization[] = storedOrgs ? JSON.parse(storedOrgs) : [];

    const newOrg: Organization = {
      id: `org_${Date.now()}`,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]/g, "-"),
      description,
      currency: currencyInput || "INR",
      created_by: creatorId,
      created_at: new Date().toISOString(),
    };
    orgs.unshift(newOrg);

    const storedMembers = this.isClient() ? localStorage.getItem(STORAGE_KEYS.ORG_MEMBERS) : null;
    const members: OrganizationMember[] = storedMembers ? JSON.parse(storedMembers) : [];

    members.push({
      id: `om_${Date.now()}`,
      organization_id: newOrg.id,
      user_id: creatorId,
      user_name: creatorName,
      user_email: creatorEmail,
      role: "owner",
      status: "active",
      joined_at: new Date().toISOString(),
    });

    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.ORGS, JSON.stringify(orgs));
      localStorage.setItem(STORAGE_KEYS.ORG_MEMBERS, JSON.stringify(members));
      this.setSelectedOrgId(newOrg.id);
      pushOrgCreationToSupabase(newOrg, creatorId, creatorName, creatorEmail, profile?.avatar || "");
    }
    return newOrg;
  }

  static updateOrganization(orgId: string, updates: Partial<Organization>): Organization | null {
    if (!this.isClient()) return null;
    const storedOrgs = localStorage.getItem(STORAGE_KEYS.ORGS);
    let orgs: Organization[] = storedOrgs ? JSON.parse(storedOrgs) : [];

    if (orgs.length === 0) {
      orgs = this.getOrganizations();
    }

    let index = orgs.findIndex((o) => o.id === orgId);
    if (index === -1 && orgs.length > 0) {
      index = 0;
    }
    if (index === -1) return null;

    const updated = { ...orgs[index], ...updates };
    orgs[index] = updated;
    localStorage.setItem(STORAGE_KEYS.ORGS, JSON.stringify(orgs));
    return updated;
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
      invited_by: this.getCurrentProfile()?.id || "usr_inviter",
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
      pushProjectToSupabase(newProject);
      const currentProf = this.getCurrentProfile();
      this.addActivity({
        organization_id: activeOrgId,
        project_id: newProject.id,
        actor_id: currentProf?.id || "usr_current",
        actor_name: currentProf?.name || "Team Founder",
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
      pushTransactionToSupabase(newTx);
      const currentProf = this.getCurrentProfile();
      this.addActivity({
        organization_id: activeOrgId,
        project_id: newTx.project_id,
        actor_id: currentProf?.id || "usr_current",
        actor_name: currentProf?.name || "Team Founder",
        type: "transaction.logged",
        description: `logged ${newTx.type} of $${newTx.amount} (${newTx.category})`,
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
      updated_by: this.getCurrentProfile()?.id || "usr_current",
      updated_at: new Date().toISOString(),
    };

    transactions[index] = updated;
    localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(transactions));
    const currentProf = this.getCurrentProfile();
    const activeOrgId = this.getSelectedOrgId();
    this.addActivity({
      organization_id: activeOrgId,
      project_id: updated.project_id || undefined,
      actor_id: currentProf?.id || "usr_current",
      actor_name: currentProf?.name || "Team Founder",
      type: "transaction.updated",
      description: `updated transaction $${updated.amount} (${updated.category})`,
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
        const currentProf = this.getCurrentProfile();
        const activeOrgId = this.getSelectedOrgId();
        this.addActivity({
          organization_id: activeOrgId,
          project_id: tx.project_id || undefined,
          actor_id: currentProf?.id || "usr_current",
          actor_name: currentProf?.name || "Team Founder",
          type: "transaction.deleted",
          description: `deleted transaction ${tx.category}`,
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

    const currentProf = this.getCurrentProfile();
    const batch: ExportBatch = {
      id: `batch_${Date.now()}`,
      organization_id: activeOrgId,
      export_type: exportType,
      record_count: recordCount,
      total_amount: totalAmount,
      downloaded_by: currentProf?.id || "usr_current",
      downloaded_by_name: currentProf?.name || "Team Founder",
      created_at: new Date().toISOString(),
    };

    batches.unshift(batch);
    if (this.isClient()) {
      localStorage.setItem(STORAGE_KEYS.EXPORT_BATCHES, JSON.stringify(batches));
      this.addActivity({
        organization_id: activeOrgId,
        actor_id: currentProf?.id || "usr_current",
        actor_name: currentProf?.name || "Team Founder",
        type: "export.generated",
        description: `exported ${batch.export_type} (${batch.record_count} entries)`,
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

    const currentProf = this.getCurrentProfile();
    const integration = this.getCalendarIntegration(currentProf?.id);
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

  static getCalendarIntegration(userIdInput?: string): CalendarIntegration {
    const userId = userIdInput || this.getCurrentProfile()?.id || "usr_current";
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

  static setCalendarIntegration(userIdInput: string | undefined, isConnected: boolean): CalendarIntegration {
    const userId = userIdInput || this.getCurrentProfile()?.id || "usr_current";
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
