const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate, authorize } = require("../middleware/auth");
const reportsService = require("../services/reports.service");

const router = express.Router();

// GET /api/reports/profit-loss
router.get(
  "/profit-loss",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const report = await reportsService.getProfitLoss(req.query);
    res.json(report);
  }),
);

// GET /api/reports/analytics/overview
router.get(
  "/analytics/overview",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const overview = await reportsService.getAnalyticsOverview();
    res.json(overview);
  }),
);

// GET /api/reports/charts
router.get(
  "/charts",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const charts = await reportsService.getCharts(req.query);
    res.json(charts);
  }),
);

module.exports = router;
