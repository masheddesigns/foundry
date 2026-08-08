"use client";

import { useQuery } from "@tanstack/react-query";
import { MockStore } from "@/lib/mock-store";

export function useDashboardData() {
  return useQuery({
    queryKey: ["dashboard-data"],
    queryFn: async () => {
      const metrics = MockStore.calculateMetrics();
      const debts = MockStore.calculateDebts();
      const productCosts = MockStore.calculateProductCosts();
      const recentTransactions = MockStore.getTransactions().slice(0, 5);
      const projects = MockStore.getProjects();
      const profiles = MockStore.getProfiles();

      return {
        metrics,
        debts,
        productCosts,
        recentTransactions,
        projects,
        profiles,
      };
    },
  });
}
