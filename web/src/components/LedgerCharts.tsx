"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLedgerStatement } from "@/lib/api";
import { Card, EmptyState, Money, MoneyDrCr } from "@/components/ui";
import type { Ledger } from "@/lib/types";

interface LedgerBalancePoint {
  ledger: Ledger;
  balance: string;
}

interface ExpensePoint {
  ledger: Ledger;
  totalDebit: string;
}

function amount(value: string) {
  return Number.parseFloat(value) || 0;
}

export function LedgerBalancesChart({ rows }: { rows: LedgerBalancePoint[] }) {
  const maximum = Math.max(0, ...rows.map(({ balance }) => Math.abs(amount(balance))));

  return (
    <Card>
      <div className="mb-1 text-[15px] font-semibold text-neutral-900">
        Ledger balances
      </div>
      <p className="mb-4 text-xs text-neutral-500">
        Current balances for Cash, Bank and Limit ledgers
      </p>
      {rows.length === 0 ? (
        <EmptyState title="No ledger balances to chart" />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map(({ ledger, balance }) => {
            const value = amount(balance);
            const width = maximum === 0 ? 0 : (Math.abs(value) / maximum) * 100;
            return (
              <Link
                key={ledger.id}
                href={`/ledgers/${ledger.id}`}
                className="grid grid-cols-[minmax(5rem,9rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-1 hover:bg-neutral-50"
              >
                <span className="truncate text-sm font-medium text-neutral-700">
                  {ledger.name}
                </span>
                <span className="h-3 overflow-hidden rounded-full bg-neutral-100">
                  <span
                    className={`block h-full rounded-full ${value < 0 ? "bg-rose-400" : "bg-(--accent)"}`}
                    style={{ width: `${width}%` }}
                  />
                </span>
                <MoneyDrCr value={balance} className="whitespace-nowrap text-sm font-medium text-neutral-800" />
              </Link>
            );
          })}
        </div>
      )}
      <div className="mt-4 flex items-center gap-4 text-xs text-neutral-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-(--accent)" />
          Debit balance
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
          Credit balance
        </span>
      </div>
    </Card>
  );
}

export function ExpenseBreakdownChart({
  rows,
  loading,
  error,
}: {
  rows: ExpensePoint[];
  loading: boolean;
  error: string;
}) {
  const activeRows = rows
    .filter(({ totalDebit }) => amount(totalDebit) > 0)
    .slice()
    .sort((a, b) => amount(b.totalDebit) - amount(a.totalDebit));
  const maximum = Math.max(0, ...activeRows.map(({ totalDebit }) => amount(totalDebit)));

  return (
    <Card>
      <div className="text-[15px] font-semibold text-neutral-900">
        Expenses by ledger
      </div>
      <p className="mb-4 text-xs text-neutral-500">
        Debit postings over the last 30 days
      </p>
      {error ? (
        <p role="alert" className="text-sm text-rose-700">{error}</p>
      ) : loading ? (
        <p className="text-sm text-neutral-400">Loading expense ledgers...</p>
      ) : activeRows.length === 0 ? (
        <EmptyState title="No expense postings in the last 30 days" />
      ) : (
        <div className="flex flex-col gap-3">
          {activeRows.map(({ ledger, totalDebit }) => {
            const width = (amount(totalDebit) / maximum) * 100;
            return (
              <Link
                key={ledger.id}
                href={`/ledgers/${ledger.id}`}
                className="grid grid-cols-[minmax(5rem,9rem)_1fr_auto] items-center gap-3 rounded-lg px-2 py-1 hover:bg-neutral-50"
              >
                <span className="truncate text-sm font-medium text-neutral-700">
                  {ledger.name}
                </span>
                <span className="h-3 overflow-hidden rounded-full bg-neutral-100">
                  <span
                    className="block h-full rounded-full bg-(--accent)"
                    style={{ width: `${width}%` }}
                  />
                </span>
                <Money value={totalDebit} className="whitespace-nowrap text-sm font-medium text-neutral-800" />
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}

interface MonthlyLedgerTotals {
  month: string;
  debit: string;
  credit: string;
}

function monthLabel(month: string) {
  return new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

export function MonthlyLedgerChart({
  ledgerId,
  from,
  to,
  transactionDates,
}: {
  ledgerId: number;
  from: string;
  to: string;
  transactionDates: string[];
}) {
  const [result, setResult] = useState<{
    key: string;
    totals: MonthlyLedgerTotals[];
    error: string;
  } | null>(null);
  const transactionDateKey = transactionDates.join(",");
  const queryKey = `${ledgerId}:${from}:${to}:${transactionDateKey}`;

  useEffect(() => {
    let active = true;

    async function loadMonthlyTotals() {
      try {
        const months = [
          ...new Set(transactionDateKey.split(",").filter(Boolean).map((date) => date.slice(0, 7))),
        ].sort();
        const totals: MonthlyLedgerTotals[] = [];

        for (let i = 0; i < months.length; i += 6) {
          const batch = await Promise.all(
            months.slice(i, i + 6).map(async (month) => {
              const [year, monthNumber] = month.split("-").map(Number);
              const monthStart = `${month}-01`;
              const monthEnd = new Date(Date.UTC(year, monthNumber, 0))
                .toISOString()
                .slice(0, 10);
              const statement = await getLedgerStatement(
                ledgerId,
                monthStart < from ? from : monthStart,
                monthEnd > to ? to : monthEnd
              );
              return {
                month,
                debit: statement.total_debit,
                credit: statement.total_credit,
              };
            })
          );
          totals.push(...batch);
        }

        if (active) {
          setResult({ key: queryKey, totals, error: "" });
        }
      } catch (e) {
        if (active) {
          setResult({
            key: queryKey,
            totals: [],
            error: e instanceof Error ? e.message : "Could not load monthly ledger totals",
          });
        }
      }
    }

    loadMonthlyTotals();
    return () => {
      active = false;
    };
  }, [ledgerId, from, to, transactionDateKey, queryKey]);

  const loading = result?.key !== queryKey;
  const monthlyTotals = result?.key === queryKey ? result.totals : [];
  const error = result?.key === queryKey ? result.error : "";
  const maximum = Math.max(
    0,
    ...monthlyTotals.flatMap(({ debit, credit }) => [amount(debit), amount(credit)])
  );

  return (
    <div className="mb-4 rounded-xl border border-(--border) bg-neutral-50/70 p-4">
      <div className="text-sm font-semibold text-neutral-800">Monthly debit and credit</div>
      <p className="mb-4 text-xs text-neutral-500">Totals by month for this date range</p>
      {error ? (
        <p role="alert" className="text-sm text-rose-700">{error}</p>
      ) : loading ? (
        <p className="text-sm text-neutral-400">Loading monthly totals...</p>
      ) : monthlyTotals.length === 0 ? (
        <p className="text-sm text-neutral-400">No activity to chart in this date range.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {monthlyTotals.map(({ month, debit, credit }) => {
            const debitWidth = maximum === 0 ? 0 : (amount(debit) / maximum) * 100;
            const creditWidth = maximum === 0 ? 0 : (amount(credit) / maximum) * 100;
            return (
              <div
                key={month}
                className="grid grid-cols-[minmax(5rem,8rem)_1fr] gap-x-3 gap-y-1.5"
              >
                <div className="truncate self-center text-xs font-medium text-neutral-700">
                  {monthLabel(month)}
                </div>
                <div className="flex min-w-0 flex-col justify-center gap-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-neutral-200">
                      <span
                        className="block h-full rounded-full bg-(--accent)"
                        style={{ width: `${debitWidth}%` }}
                      />
                    </span>
                    <span className="w-24 text-right text-xs text-neutral-600">
                      {amount(debit) > 0 ? <Money value={debit} /> : "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-neutral-200">
                      <span
                        className="block h-full rounded-full bg-amber-400"
                        style={{ width: `${creditWidth}%` }}
                      />
                    </span>
                    <span className="w-24 text-right text-xs text-neutral-600">
                      {amount(credit) > 0 ? <Money value={credit} /> : "—"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-3 flex gap-4 text-xs text-neutral-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-(--accent)" />
          Debit
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          Credit
        </span>
      </div>
    </div>
  );
}
