"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MockStore } from "@/lib/mock-store";
import { Project } from "@/types";

export function useProjects() {
  const queryClient = useQueryClient();

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    queryFn: async () => MockStore.getProjects(),
  });

  const addProjectMutation = useMutation({
    mutationFn: async (newProject: Omit<Project, "id" | "created_at">) => {
      return MockStore.addProject(newProject);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    },
  });

  return {
    projects: projectsQuery.data || [],
    isLoading: projectsQuery.isLoading,
    addProject: addProjectMutation.mutateAsync,
  };
}
