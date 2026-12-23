const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate, authorize } = require("../middleware/auth");
const salesService = require("../services/sales.service");

const router = express.Router();

// GET /api/sales/invoices
router.get(
  "/invoices",
  authenticate,
  asyncHandler(async (req, res) => {
    const invoices = await salesService.listInvoices(req.query);
    res.json(invoices);
  }),
);

// GET /api/sales/invoices/:id
router.get(
  "/invoices/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const invoice = await salesService.getInvoiceById(req.params.id);
    res.json(invoice);
  }),
);

// POST /api/sales/invoices (ACID Checkout)
router.post(
  "/invoices",
  authenticate,
  authorize(["admin", "manager", "cashier"]),
  asyncHandler(async (req, res) => {
    const result = await salesService.createInvoice(req.body, req.user);
    res.status(201).json(result);
  }),
);

// POST /api/sales/invoices/:id/payment
router.post(
  "/invoices/:id/payment",
  authenticate,
  authorize(["admin", "manager", "cashier"]),
  asyncHandler(async (req, res) => {
    const invoice = await salesService.recordPayment(req.params.id, req.body);
    res.json(invoice);
  }),
);

// POST /api/sales/invoices/:id/void
router.post(
  "/invoices/:id/void",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const result = await salesService.voidInvoice(req.params.id, req.user);
    res.json(result);
  }),
);

module.exports = router;
