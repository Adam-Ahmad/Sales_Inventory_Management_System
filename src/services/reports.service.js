const { sequelize } = require("../models");
const {
  roundMoney,
  parseIsoDate,
  getDefaultDateRange,
} = require("../utils/validators");

function resolveRange(query = {}) {
  const defaults = getDefaultDateRange();
  return {
    start: parseIsoDate(query.start, defaults.start),
    end: parseIsoDate(query.end, defaults.end),
  };
}

async function getProfitLoss(query = {}) {
  const { start, end } = resolveRange(query);

  const [[salesRows], [cogsRows], [expenseRows]] = await Promise.all([
    sequelize.query(
      `SELECT
         COUNT(*)::int AS invoice_count,
         COALESCE(SUM(subtotal), 0) AS gross_sales,
         COALESCE(SUM(discount_amount), 0) AS total_discounts,
         COALESCE(SUM(subtotal - discount_amount), 0) AS net_sales,
         COALESCE(SUM(tax_amount), 0) AS total_tax,
         COALESCE(SUM(total_amount), 0) AS total_billed,
         COALESCE(SUM(amount_paid), 0) AS total_collected,
         COALESCE(SUM(total_amount - amount_paid), 0) AS total_receivables
       FROM invoices
       WHERE status != 'void'
         AND created_at::date BETWEEN :start::date AND :end::date`,
      { replacements: { start, end } },
    ),
    sequelize.query(
      `SELECT COALESCE(SUM(ii.quantity * ii.cost_price), 0) AS cogs
       FROM invoice_items ii
       JOIN invoices i ON ii.invoice_id = i.id
       WHERE i.status != 'void'
         AND i.created_at::date BETWEEN :start::date AND :end::date`,
      { replacements: { start, end } },
    ),
    sequelize.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_expenses
       FROM expenses
       WHERE expense_date BETWEEN :start::date AND :end::date`,
      { replacements: { start, end } },
    ),
  ]);

  const s = salesRows[0];
  const grossSales = roundMoney(s.gross_sales);
  const totalDiscounts = roundMoney(s.total_discounts);
  const netSales = roundMoney(s.net_sales);
  const totalTax = roundMoney(s.total_tax);
  const cogs = roundMoney(cogsRows[0].cogs);
  const grossProfit = roundMoney(netSales - cogs);
  const totalExpenses = roundMoney(expenseRows[0].total_expenses);
  const netProfit = roundMoney(grossProfit - totalExpenses);

  return {
    period: { start, end },
    invoice_count: s.invoice_count,
    gross_sales: grossSales,
    total_discounts: totalDiscounts,
    net_sales: netSales,
    total_tax: totalTax,
    total_billed: roundMoney(s.total_billed),
    total_collected: roundMoney(s.total_collected),
    total_receivables: roundMoney(s.total_receivables),
    cogs,
    gross_profit: grossProfit,
    gross_margin_pct: netSales > 0 ? roundMoney((grossProfit / netSales) * 100) : 0,
    total_expenses: totalExpenses,
    net_profit: netProfit,
    net_margin_pct: netSales > 0 ? roundMoney((netProfit / netSales) * 100) : 0,
  };
}

async function getAnalyticsOverview() {
  const [[topProducts], [inventoryRows], [paymentMix], [customerRows]] =
    await Promise.all([
      sequelize.query(`
        SELECT
          p.id,
          p.sku,
          p.name,
          SUM(ii.quantity)::int AS units_sold,
          SUM(ii.line_total) AS revenue,
          SUM(ii.line_total - (ii.quantity * ii.cost_price)) AS profit
        FROM invoice_items ii
        JOIN invoices i ON ii.invoice_id = i.id
        JOIN products p ON ii.product_id = p.id
        WHERE i.status != 'void'
        GROUP BY p.id, p.sku, p.name
        ORDER BY revenue DESC
        LIMIT 10
      `),
      sequelize.query(`
        SELECT
          COUNT(*)::int AS total_products,
          COALESCE(SUM(stock_quantity), 0)::int AS total_units,
          COUNT(*) FILTER (WHERE stock_quantity <= reorder_level)::int AS low_stock_count,
          COUNT(*) FILTER (WHERE stock_quantity = 0)::int AS out_of_stock_count,
          COALESCE(SUM(stock_quantity * cost_price), 0) AS inventory_cost_value,
          COALESCE(SUM(stock_quantity * selling_price), 0) AS inventory_retail_value
        FROM products
      `),
      sequelize.query(`
        SELECT
          payment_method,
          COUNT(*)::int AS count,
          COALESCE(SUM(amount_paid), 0) AS total
        FROM invoices
        WHERE status != 'void'
        GROUP BY payment_method
        ORDER BY total DESC
      `),
      sequelize.query(`SELECT COUNT(*)::int AS total_customers FROM customers`),
    ]);

  return {
    top_products: topProducts,
    inventory: inventoryRows[0],
    payment_mix: paymentMix,
    total_customers: customerRows[0].total_customers,
  };
}

async function getCharts(query = {}) {
  const { start, end } = resolveRange(query);

  const [[dailyTrend], [expenseBreakdown]] = await Promise.all([
    sequelize.query(
      `SELECT
         i.created_at::date AS day,
         COALESCE(SUM(i.subtotal - i.discount_amount), 0) AS revenue,
         COALESCE(SUM((
           SELECT SUM(ii.quantity * ii.cost_price)
           FROM invoice_items ii
           WHERE ii.invoice_id = i.id
         )), 0) AS cogs
       FROM invoices i
       WHERE i.status != 'void'
         AND i.created_at::date BETWEEN :start::date AND :end::date
       GROUP BY day
       ORDER BY day ASC`,
      { replacements: { start, end } },
    ),
    sequelize.query(
      `SELECT category, SUM(amount) AS total
       FROM expenses
       WHERE expense_date BETWEEN :start::date AND :end::date
       GROUP BY category
       ORDER BY total DESC`,
      { replacements: { start, end } },
    ),
  ]);

  return {
    period: { start, end },
    daily_trend: dailyTrend,
    expense_breakdown: expenseBreakdown,
  };
}

module.exports = {
  getProfitLoss,
  getAnalyticsOverview,
  getCharts,
};
