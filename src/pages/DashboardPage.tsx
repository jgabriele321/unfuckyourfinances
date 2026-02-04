import { Suspense, lazy, useState } from "react";
import { db } from "../data/db";
import { useSettings } from "../data/useSettings";
import { useMetrics } from "../metrics/useMetrics";
import { formatCurrency } from "../utils/format";

const CategoryDonut = lazy(() => import("../components/charts/CategoryDonut"));
const CategoryBar = lazy(() => import("../components/charts/CategoryBar"));
const DailySpendLine = lazy(() => import("../components/charts/DailySpendLine"));
const TopMerchantsBar = lazy(() => import("../components/charts/TopMerchantsBar"));

export default function DashboardPage() {
  const metrics = useMetrics();
  const settings = useSettings();
  const [incomeInput, setIncomeInput] = useState("");
  const [targetInput, setTargetInput] = useState("");

  const tiles = [
    {
      label: "Avg monthly spend (12 mo)",
      value: metrics ? formatCurrency(metrics.avgMonthlySpend) : "$--",
    },
    {
      label: "Last 30 days spend",
      value: metrics ? formatCurrency(metrics.thisMonthSpend) : "$--",
    },
    {
      label: "Subscriptions (30 days)",
      value: metrics ? formatCurrency(metrics.subscriptionsTotal) : "$--",
    },
    {
      label: "Leak spend",
      value: metrics ? formatCurrency(metrics.leakSpend) : "$--",
    },
    {
      label: "Potential savings",
      value: metrics
        ? formatCurrency(metrics.leakSpend + metrics.subscriptionsTotal)
        : "$--",
    },
  ];

  const topCategories = metrics
    ? metrics.categoryTable
        .slice()
        .sort((a, b) => b.thisMonth - a.thisMonth)
        .slice(0, 3)
    : [];

  const yearlyBurn = metrics ? metrics.thisMonthSpend * 12 : 0;

  const topMovers = metrics
    ? metrics.categoryDeltas
        .slice()
        .sort((a, b) => b.delta - a.delta)
        .slice(0, 3)
    : [];

  const netDelta = metrics
    ? metrics.thisMonthSpend - metrics.lastMonthSpend
    : 0;

  const leakCategories = metrics
    ? metrics.categoryTable.filter((row) =>
        ["Dining", "Coffee", "Transportation", "Shopping"].includes(row.category)
      )
    : [];

  const handleSaveSettings = async () => {
    if (!settings) return;
    const monthly = incomeInput ? Number(incomeInput) : settings.monthly_post_tax_income;
    const target = targetInput ? Number(targetInput) : settings.target_monthly_savings;
    await db.settings.put({
      ...settings,
      monthly_post_tax_income: Number.isFinite(monthly) ? monthly : undefined,
      target_monthly_savings: Number.isFinite(target) ? target : undefined,
    });
    setIncomeInput("");
    setTargetInput("");
  };

  return (
    <section className="grid" aria-label="Dashboard">
      <header className="page-header">
        <div>
          <h1 className="page-title">Honest Overview</h1>
          <p className="page-subtitle">Blunt numbers from your last 30 days.</p>
        </div>
        <div className="card">
          Monthly income:{" "}
          {settings?.monthly_post_tax_income
            ? formatCurrency(settings.monthly_post_tax_income)
            : "$--"}
        </div>
      </header>

      <div className="grid grid-3 truth-grid">
        {tiles.map((tile) => (
          <div key={tile.label} className="card truth-tile">
            <div>{tile.label}</div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{tile.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Category spend</div>
          {metrics ? (
            <Suspense fallback={<div>Loading chart...</div>}>
              <CategoryDonut data={metrics.categoryTable} />
            </Suspense>
          ) : (
            <div>No data yet.</div>
          )}
        </div>
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>This month vs 12-mo avg</div>
          {metrics ? (
            <Suspense fallback={<div>Loading chart...</div>}>
              <CategoryBar data={metrics.categoryTable} />
            </Suspense>
          ) : (
            <div>No data yet.</div>
          )}
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Daily spend (last 30 days)</div>
          {metrics ? (
            <Suspense fallback={<div>Loading chart...</div>}>
              <DailySpendLine data={metrics.dailySpend} />
            </Suspense>
          ) : (
            <div>No data yet.</div>
          )}
        </div>
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Settings</div>
          <div style={{ display: "grid", gap: 8 }}>
            <label style={{ display: "grid", gap: 6 }}>
              <span>Monthly post-tax income</span>
              <input
                type="number"
                value={incomeInput}
                placeholder={
                  settings?.monthly_post_tax_income
                    ? String(settings.monthly_post_tax_income)
                    : "Enter amount"
                }
                onChange={(event) => setIncomeInput(event.target.value)}
              />
            </label>
            <label style={{ display: "grid", gap: 6 }}>
              <span>Target savings per month</span>
              <input
                type="number"
                value={targetInput}
                placeholder={
                  settings?.target_monthly_savings
                    ? String(settings.target_monthly_savings)
                    : "2000"
                }
                onChange={(event) => setTargetInput(event.target.value)}
              />
            </label>
            <button type="button" onClick={handleSaveSettings}>
              Save settings
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Biggest movers (30d vs prior)</div>
          {metrics ? (
            <ul>
              {topMovers.map((item) => (
                <li key={item.category}>
                  {item.category}: {formatCurrency(item.delta)}
                </li>
              ))}
            </ul>
          ) : (
            <div>No data yet.</div>
          )}
        </div>
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Leak categories</div>
          {metrics ? (
            <ul>
              {leakCategories.map((item) => (
                <li key={item.category}>
                  {item.category}: {formatCurrency(item.thisMonth)}
                </li>
              ))}
            </ul>
          ) : (
            <div>No data yet.</div>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Net change vs prior 30 days</div>
        {metrics ? (
          <div style={{ fontSize: 20, fontWeight: 700 }}>
            {formatCurrency(netDelta)}
          </div>
        ) : (
          <div>No data yet.</div>
        )}
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>
          Spend by category (this month vs 12-mo avg)
        </div>
        {metrics ? (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left" }}>Category</th>
                <th style={{ textAlign: "left" }}>This month</th>
                <th style={{ textAlign: "left" }}>12-mo avg</th>
              </tr>
            </thead>
            <tbody>
              {metrics.categoryTable.map((row) => (
                <tr key={row.category}>
                  <td>{row.category}</td>
                  <td>{formatCurrency(row.thisMonth)}</td>
                  <td>{formatCurrency(row.avg12mo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div>No data yet.</div>
        )}
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Top merchants (30 days)</div>
          {metrics ? (
            <Suspense fallback={<div>Loading chart...</div>}>
              <TopMerchantsBar data={metrics.topMerchants} />
            </Suspense>
          ) : (
            <div>No data yet.</div>
          )}
        </div>
        <div className="card">
          <div style={{ fontWeight: 600, marginBottom: 8 }}>Motivation block</div>
          {metrics ? (
            <div className="motivation">
              <p>
                If you keep spending at this rate, you will burn{" "}
                <strong>{formatCurrency(yearlyBurn)}</strong> per year.
              </p>
              <p>
                Top categories:{" "}
                {topCategories.length
                  ? topCategories
                      .map((cat) => `${cat.category} (${formatCurrency(cat.thisMonth)})`)
                      .join(", ")
                  : "No category data yet."}
              </p>
              <p>
                You can reclaim{" "}
                <strong>
                  {formatCurrency(metrics.subscriptionsTotal + metrics.leakSpend)}
                </strong>{" "}
                per month by cutting subscriptions and leaks.
              </p>
            </div>
          ) : (
            <div>No data yet.</div>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ fontWeight: 600, marginBottom: 8 }}>Top leak merchants</div>
        {metrics?.leakMerchants.length ? (
          <ul>
            {metrics.leakMerchants.map((merchant) => (
              <li key={merchant.merchant}>
                {merchant.merchant}: {formatCurrency(merchant.spend)} ({merchant.count})
              </li>
            ))}
          </ul>
        ) : (
          <div>No leak merchants yet.</div>
        )}
      </div>
    </section>
  );
}
