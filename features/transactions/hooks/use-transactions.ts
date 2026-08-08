"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MockStore } from "@/lib/mock-store";
import { Transaction } from "@/types";

export function useTransactions() {
  const queryClient = useQueryClient();

  const transactionsQuery = useQuery({
    queryKey: ["transactions"],
    queryFn: async () => MockStore.getTransactions(),
  });

  const addTransactionMutation = useMutation({
    mutationFn: async (newTx: Omit<Transaction, "id" | "created_at">) => {
      return MockStore.addTransaction(newTx);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    },
  });

  const deleteTransactionMutation = useMutation({
    mutationFn: async (id: string) => {
      return MockStore.deleteTransaction(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-data"] });
    },
  });

  return {
    transactions: transactionsQuery.data || [],
    isLoading: transactionsQuery.isLoading,
    addTransaction: addTransactionMutation.mutateAsync,
    deleteTransaction: deleteTransactionMutation.mutateAsync,
  };
}
