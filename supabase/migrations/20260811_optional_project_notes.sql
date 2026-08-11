-- Allow notes to exist without a project assignment.
alter table public.project_notes alter column project_id drop not null;
