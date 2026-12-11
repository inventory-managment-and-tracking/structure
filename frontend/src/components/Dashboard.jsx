import React, { useState, useEffect, useCallback } from 'react';
import {
  TrendingUp, ShoppingBag, Boxes, AlertCircle, RefreshCw,
  ShoppingCart, Users, ArrowRight, AlertTriangle, Tag, Package
} from 'lucide-react';
import { formatBirr } from '../utils/formatBirr';
import { INVENTORY_CHANGED_EVENT } from '../utils/inventoryEvents';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// Local (not UTC) YYYY-MM-DD so "today" matches the user's clock.
function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function Dashboard({
  user,
  token,
  dbStockSummary,
  dbLoading,
  activeAlertsCount,
  isOwner,
  onRefresh,
  onNavigate,
}) {
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const [daySummary, setDaySummary] = useState(null);
  // One merged list: each row is a product sold today + who sold it.
  const [salesRows, setSalesRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDaily = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const day = localToday();
      const q = new URLSearchParams();
      q.append('date_from', `${day} 00:00:00`);
      q.append('date_to', `${day} 23:59:59`);
      const qs = q.toString();

      const [summaryRes, productRes, staffRes] = await Promise.all([
        fetch(`/api/reports/sales/summary?${qs}`, { headers }),
        fetch(`/api/reports/sales/by-product?limit=500&${qs}`, { headers }),
        fetch(`/api/reports/sales/daily-staff?date=${day}`, { headers }),
      ]);

      if ([summaryRes, productRes, staffRes].some((r) => r.status === 401)) {
        window.dispatchEvent(new Event('unauthorized'));
        return;
      }

      const [summaryData, productData, staffData] = await Promise.all(
        [summaryRes, productRes, staffRes].map((r) => r.json().catch(() => ({})))
      );

      if (summaryData?.success) setDaySummary(summaryData.data);

      // Units left per SKU, from the product report.
      const stockBySku = {};
      if (productData?.success) {
        (productData.data || []).forEach((p) => { stockBySku[p.sku] = p.current_stock; });
      }

      // Merge: flatten staff -> sales -> items into one product-line list,
      // aggregated per (product + seller), carrying the salesman's name.
      const merged = {};
      if (staffData?.success) {
        (staffData.data?.staff || []).forEach((person) => {
          (person.sales || []).forEach((sale) => {
            (sale.items || []).forEach((item) => {
              const key = `${item.product_sku}__${person.id}`;
              if (!merged[key]) {
                merged[key] = {
                  key,
                  name: item.product_name,
                  sku: item.product_sku,
                  sold_by: person.full_name || person.username,
                  qty: 0,
                  revenue: 0,
                  units_left: stockBySku[item.product_sku],
                };
              }
              merged[key].qty += parseInt(item.quantity, 10) || 0;
              merged[key].revenue += parseFloat(item.subtotal || 0);
            });
          });
        });
      }

      setSalesRows(
        Object.values(merged).sort((a, b) => b.qty - a.qty)
      );
    } catch (err) {
      console.error('[DASHBOARD DAILY FETCH ERR]', err);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchDaily();
  }, [fetchDaily]);

  useEffect(() => {
    const handler = () => fetchDaily();
    window.addEventListener(INVENTORY_CHANGED_EVENT, handler);
    return () => window.removeEventListener(INVENTORY_CHANGED_EVENT, handler);
  }, [fetchDaily]);

  const handleRefresh = () => {
    fetchDaily();
    onRefresh?.();
  };

  const busy = loading || dbLoading;

  const metrics = [
    {
      title: "Today's Sales",
      value: formatBirr(daySummary?.net_revenue ?? daySummary?.total_revenue ?? 0),
      sub: `${daySummary?.total_sales || 0} checkout${(daySummary?.total_sales || 0) !== 1 ? 's' : ''} today`,
      icon: TrendingUp,
      accent: 'metric-accent-green',
      iconClass: 'metric-icon-green',
      valueClass: 'text-success',
    },
    {
      title: 'Items Sold Today',
      value: `${daySummary?.total_items_sold || 0}`,
      sub: 'Units sold across all checkouts',
      icon: ShoppingBag,
      accent: 'metric-accent-indigo',
      iconClass: 'metric-icon-indigo',
    },
    {
      title: 'Units Left in Stock',
      value: `${dbStockSummary?.total_units || 0}`,
      sub: 'Total units currently on the shelf',
      icon: Boxes,
      accent: 'metric-accent-blue',
      iconClass: 'metric-icon-blue',
    },
    {
      title: 'Low Stock Alerts',
      value: `${activeAlertsCount} Alert${activeAlertsCount !== 1 ? 's' : ''}`,
      sub: activeAlertsCount > 0
        ? 'Items need restocking soon'
        : 'Stock levels are healthy',
      icon: AlertCircle,
      accent: activeAlertsCount > 0 ? 'metric-accent-red' : 'metric-accent-green',
      iconClass: activeAlertsCount > 0 ? 'metric-icon-red' : 'metric-icon-green',
      valueClass: activeAlertsCount > 0 ? 'text-danger' : 'text-success',
    },
  ];

  return (
    <div className="animate-fade dashboard-page">
      <div className="dashboard-welcome bg-glass">
        <div className="dashboard-welcome-text">
          <h2 className="dashboard-greeting">
            {getGreeting()}, {user?.full_name?.split(' ')[0] || 'Admin'}
          </h2>
          <p className="dashboard-date">{today}</p>
          <p className="dashboard-subtitle">Today's sales activity and stock overview</p>
        </div>
        <button
          onClick={handleRefresh}
          className="btn-secondary dashboard-refresh-btn"
          title="Refresh today's stats"
          disabled={busy}
        >
          <RefreshCw size={14} className={busy ? 'spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="metrics-grid">
        {metrics.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.title} className={`metric-card bg-glass metric-card-enhanced ${m.accent}`}>
              <div className="metric-header">
                <span className="metric-title">{m.title}</span>
                <div className={`metric-icon-wrapper metric-icon-square ${m.iconClass}`}>
                  <Icon size={18} />
                </div>
              </div>
              <div className={`metric-value ${m.valueClass || ''}`}>{m.value}</div>
              <div className="metric-sub">{m.sub}</div>
            </div>
          );
        })}
      </div>

      {activeAlertsCount > 0 && (
        <div className="dashboard-alert-strip" onClick={() => onNavigate('alerts')}>
          <AlertTriangle size={18} />
          <span>
            <strong>{activeAlertsCount} low-stock warning{activeAlertsCount !== 1 ? 's' : ''}</strong>
            {' '}— tap to review and resolve
          </span>
          <ArrowRight size={16} className="dashboard-alert-arrow" />
        </div>
      )}

      {/* Merged: products sold today WITH the salesman who sold each */}
      <div className="dashboard-panel bg-glass">
        <div className="dashboard-panel-header">
          <div className="dashboard-panel-title">
            <Tag size={16} />
            <h3>Products Sold Today</h3>
          </div>
          <span className="dashboard-panel-count">{salesRows.length} line{salesRows.length !== 1 ? 's' : ''}</span>
        </div>

        {busy ? (
          <div className="dashboard-panel-empty">Loading today's sales…</div>
        ) : salesRows.length === 0 ? (
          <div className="dashboard-panel-empty">
            <Package size={28} style={{ opacity: 0.4, marginBottom: 8 }} />
            <div>No products sold yet today</div>
          </div>
        ) : (
          <div className="dashboard-table-scroll">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th><Users size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />Sold By</th>
                  <th style={{ textAlign: 'center' }}>Sold</th>
                  <th style={{ textAlign: 'center' }}>Units Left</th>
                  <th style={{ textAlign: 'right' }}>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {salesRows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.name}</td>
                    <td className="mono" style={{ fontSize: '12px' }}>{r.sku}</td>
                    <td style={{ fontWeight: 600 }}>{r.sold_by}</td>
                    <td style={{ textAlign: 'center', fontWeight: 700 }}>{r.qty}</td>
                    <td style={{ textAlign: 'center' }}>
                      {r.units_left == null ? (
                        <span style={{ color: 'var(--text-dim)' }}>—</span>
                      ) : (
                        <span className={`badge-ui ${r.units_left <= 0 ? 'red' : 'gray'}`} style={{ fontSize: '12px' }}>
                          {r.units_left}
                        </span>
                      )}
                    </td>
                    <td className="mono" style={{ textAlign: 'right', fontWeight: 700 }}>{formatBirr(r.revenue || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="dashboard-actions-grid">
        <div className="dashboard-action-card bg-glass">
          <div className="dashboard-action-icon metric-icon-indigo">
            <ShoppingCart size={20} />
          </div>
          <h3 className="dashboard-action-title">Quick POS Checkout</h3>
          <p className="dashboard-action-desc">
            Process a quick checkout or scan tags using the POS terminal optimized for phone cameras.
          </p>
          <button onClick={() => onNavigate('pos')} className="btn-primary dashboard-action-btn">
            Open POS terminal <ArrowRight size={14} />
          </button>
        </div>

        <div className="dashboard-action-card bg-glass">
          <div className="dashboard-action-icon metric-icon-blue">
            <Users size={20} />
          </div>
          <h3 className="dashboard-action-title">Staff Accounts</h3>
          <p className="dashboard-action-desc">
            Create Cashier, Sales, or Owner accounts. Each role gets access to the appropriate parts of the system.
          </p>
          {isOwner && (
            <button onClick={() => onNavigate('users')} className="btn-primary dashboard-action-btn">
              Manage Staff <ArrowRight size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
