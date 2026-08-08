import { z } from "zod";

export const OrganizationSchema = z.object({
  name: z.string().min(2, "Organization name must be at least 2 characters").max(50),
  description: z.string().max(200).optional(),
});

export const InviteMemberSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  role: z.enum(["owner", "admin", "member", "viewer"]),
});

export const ProjectSchema = z.object({
  name: z.string().min(2, "Project name must be at least 2 characters").max(50),
  emoji: z.string().min(1).max(4).default("🚀"),
  color: z.string().default("#3b82f6"),
});

export const TransactionSchema = z.object({
  type: z.enum(["income", "expense", "funding", "transfer"]),
  amount: z.number().positive("Amount must be greater than 0"),
  currency: z.string().default("USD"),
  project_id: z.string().nullable(),
  category: z.string().min(1, "Category is required"),
  description: z.string().nullable().optional(),
  paid_by: z.string().min(1, "Paid by user is required"),
  payment_method: z.string().default("card"),
});

export const ProjectNoteSchema = z.object({
  title: z.string().min(1, "Note title is required").max(100),
  content: z.string().default(""),
});

export const TaskSchema = z.object({
  title: z.string().min(1, "Task title is required").max(120),
  description: z.string().nullable().optional(),
  status: z.enum(["todo", "in_progress", "done"]).default("todo"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  assignee_id: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  parent_task_id: z.string().nullable().optional(),
});
