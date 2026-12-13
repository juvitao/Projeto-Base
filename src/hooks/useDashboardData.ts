import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { traduzErro } from "@/lib/errors";
import { addDays, getTodayStringInBrazil, startOfMonth, toBrazilDay } from "@/lib/dateUtils";

interface DailyData {
    date: string;       // "27/02"
    dateISO: string;    // "2026-02-27"
    vendas: number;
    receitas: number;
    despesas: number;
}

interface ClientSummary {
    id: string;
    name: string;
    phone: string | null;
    totalPurchases: number;
    lastPurchase: string | null;
}

export interface DashboardData {
    // Sales
    totalSalesAmount: number;
    totalSalesCount: number;
    salesToday: number;
    salesThisWeek: number;
    salesThisMonth: number;
    averageTicket: number;
    topPaymentMethod: string;

    // Clients
    totalClients: number;
    clientsThisMonth: number;
    topClients: ClientSummary[];

    // Inventory
    totalProducts: number;
    totalStockValue: number;
    totalCostValue: number;
    projectedProfit: number;
    lowStockCount: number;
    outOfStockCount: number;

    // Financial
    totalIncome: number;
    totalExpenses: number;
    realProfit: number;
    pendingReceivables: number;
    pendingReceivablesCount: number;
    overdueReceivables: number;
    overdueCount: number;

    // Chart
    dailyData: DailyData[];

    // Recent sales
    recentSales: {
        id: string;
        date: string;
        client: string;
        amount: number;
        method: string;
    }[];

    isLoading: boolean;
    /** Frase de erro quando alguma leitura falhou; nesse caso os números não valem. */
    error: string | null;
    refetch: () => void;
}

export function useDashboardData(): DashboardData {
    const { user } = useAuth();
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [rawSales, setRawSales] = useState<any[]>([]);
    const [rawClients, setRawClients] = useState<any[]>([]);
    const [rawInventory, setRawInventory] = useState<any[]>([]);
    const [rawEntries, setRawEntries] = useState<any[]>([]);
    const [rawReceivables, setRawReceivables] = useState<any[]>([]);

    const fetchAll = useCallback(async () => {
        if (!user) return;
        setIsLoading(true);
        try {
            const [salesRes, clientsRes, inventoryRes, entriesRes, receivablesRes] = await Promise.all([
                supabase.from("vora_sales").select("*, vora_clients(name, phone)").eq("user_id", user.id).eq("status", "active").order("sale_date", { ascending: false }),
                supabase.from("vora_clients").select("*").eq("user_id", user.id),
                supabase.from("vora_inventory_view").select("quantity, sale_price, cost_price, is_low_stock").is("archived_at", null),
                supabase.from("vora_financial_entries").select("*").eq("user_id", user.id),
                supabase.from("vora_receivables_view").select("status, is_overdue, balance"),
            ]);
            const falha = [salesRes, clientsRes, inventoryRes, entriesRes, receivablesRes].find(r => r.error);
            if (falha?.error) throw falha.error;
            setRawSales(salesRes.data ?? []);
            setRawClients(clientsRes.data ?? []);
            setRawInventory(inventoryRes.data ?? []);
            setRawEntries(entriesRes.data ?? []);
            setRawReceivables(receivablesRes.data ?? []);
            setError(null);
        } catch (err) {
            setError(traduzErro(err));
        } finally {
            setIsLoading(false);
        }
    }, [user]);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    return useMemo(() => {
        // "Hoje", semana e mês contam pelo dia em São Paulo; a venda vem com hora e é convertida.
        const today = getTodayStringInBrazil();
        const weekAgo = addDays(today, -7);
        const monthStart = startOfMonth(today);
        const saleDay = (s: { sale_date: string }) => toBrazilDay(s.sale_date);

        // Sales
        const totalSalesAmount = rawSales.reduce((s, sale) => s + Number(sale.total_amount || 0), 0);
        const salesToday = rawSales.filter(s => saleDay(s) === today).reduce((sum, s) => sum + Number(s.total_amount || 0), 0);
        const salesThisWeek = rawSales.filter(s => saleDay(s) >= weekAgo).reduce((sum, s) => sum + Number(s.total_amount || 0), 0);
        const salesThisMonth = rawSales.filter(s => saleDay(s) >= monthStart).reduce((sum, s) => sum + Number(s.total_amount || 0), 0);
        const averageTicket = rawSales.length > 0 ? totalSalesAmount / rawSales.length : 0;

        // Top payment method
        const methodCounts: Record<string, number> = {};
        rawSales.forEach(s => { const m = s.payment_method || "N/A"; methodCounts[m] = (methodCounts[m] || 0) + 1; });
        const topPaymentMethod = Object.entries(methodCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "";

        // Clients
        const clientsThisMonth = rawClients.filter(c => c.created_at && toBrazilDay(c.created_at) >= monthStart).length;

        // Top clients by purchases
        const clientPurchases: Record<string, { name: string; phone: string | null; total: number; lastDate: string | null }> = {};
        rawSales.forEach(s => {
            if (!s.client_id) return;
            const clientData = s.vora_clients as any;
            const name = clientData?.name || "Desconhecido";
            const phone = clientData?.phone || null;
            if (!clientPurchases[s.client_id]) {
                clientPurchases[s.client_id] = { name, phone, total: 0, lastDate: null };
            }
            clientPurchases[s.client_id].total += Number(s.total_amount || 0);
            if (!clientPurchases[s.client_id].lastDate || s.sale_date > clientPurchases[s.client_id].lastDate!) {
                clientPurchases[s.client_id].lastDate = s.sale_date;
            }
        });
        const topClients: ClientSummary[] = Object.entries(clientPurchases)
            .map(([id, d]) => ({ id, name: d.name, phone: d.phone, totalPurchases: d.total, lastPurchase: d.lastDate }))
            .sort((a, b) => b.totalPurchases - a.totalPurchases)
            .slice(0, 5);

        // Inventory
        const totalStockValue = rawInventory.reduce((s, i) => s + i.quantity * i.sale_price, 0);
        const totalCostValue = rawInventory.reduce((s, i) => s + i.quantity * i.cost_price, 0);
        const lowStockCount = rawInventory.filter(i => i.quantity > 0 && i.is_low_stock).length;
        const outOfStockCount = rawInventory.filter(i => i.quantity === 0).length;

        // Financial
        const incomes = rawEntries.filter(e => e.type === "income");
        const expenses = rawEntries.filter(e => e.type === "expense");
        const totalIncome = incomes.reduce((s, e) => s + Number(e.amount), 0);
        const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
        const totalNetIncome = incomes.reduce((s, e) => s + Number(e.net_amount ?? e.amount), 0);
        const realProfit = totalNetIncome - totalExpenses;

        // O atraso vem calculado da view; o banco não grava mais status "overdue"
        const pendingRecv = rawReceivables.filter(r => r.status === "pending");
        const overdueRecv = pendingRecv.filter(r => r.is_overdue);
        const pendingReceivables = pendingRecv.reduce((s, r) => s + Number(r.balance), 0);
        const overdueReceivables = overdueRecv.reduce((s, r) => s + Number(r.balance), 0);

        // Daily chart (full current month: day 1 to today)
        const dailyData: DailyData[] = [];
        for (let isoDate = monthStart; isoDate <= today; isoDate = addDays(isoDate, 1)) {
            const label = `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;

            const daySales = rawSales.filter(s => saleDay(s) === isoDate).reduce((sum, s) => sum + Number(s.total_amount || 0), 0);
            const dayIncome = rawEntries.filter(e => e.type === "income" && e.entry_date === isoDate).reduce((sum, e) => sum + Number(e.amount), 0);
            const dayExpense = rawEntries.filter(e => e.type === "expense" && e.entry_date === isoDate).reduce((sum, e) => sum + Number(e.amount), 0);

            dailyData.push({ date: label, dateISO: isoDate, vendas: daySales, receitas: dayIncome, despesas: dayExpense });
        }

        // Recent sales
        const recentSales = rawSales.slice(0, 5).map(s => ({
            id: s.id,
            date: s.sale_date,
            client: (s.vora_clients as any)?.name || "Sem cliente",
            amount: Number(s.total_amount || 0),
            method: s.payment_method || "",
        }));

        return {
            totalSalesAmount,
            totalSalesCount: rawSales.length,
            salesToday,
            salesThisWeek,
            salesThisMonth,
            averageTicket,
            topPaymentMethod,
            totalClients: rawClients.length,
            clientsThisMonth,
            topClients,
            totalProducts: rawInventory.length,
            totalStockValue,
            totalCostValue,
            projectedProfit: totalStockValue - totalCostValue,
            lowStockCount,
            outOfStockCount,
            totalIncome,
            totalExpenses,
            realProfit,
            pendingReceivables,
            pendingReceivablesCount: pendingRecv.length,
            overdueReceivables,
            overdueCount: overdueRecv.length,
            dailyData,
            recentSales,
            isLoading,
            error,
            refetch: fetchAll,
        };
    }, [rawSales, rawClients, rawInventory, rawEntries, rawReceivables, isLoading, error, fetchAll]);
}
