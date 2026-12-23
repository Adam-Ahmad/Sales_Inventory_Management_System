const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate, authorize } = require("../middleware/auth");
const recordsService = require("../services/records.service");

const router = express.Router();

// Customers
router.get(
  "/customers",
  authenticate,
  asyncHandler(async (req, res) => {
    const customers = await recordsService.listCustomers();
    res.json(customers);
  }),
);

router.post(
  "/customers",
  authenticate,
  authorize(["admin", "manager", "cashier"]),
  asyncHandler(async (req, res) => {
    const customer = await recordsService.createCustomer(req.body);
    res.status(201).json(customer);
  }),
);

router.patch(
  "/customers/:id",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const customer = await recordsService.updateCustomer(req.params.id, req.body);
    res.json(customer);
  }),
);

// Suppliers
router.get(
  "/suppliers",
  authenticate,
  asyncHandler(async (req, res) => {
    const suppliers = await recordsService.listSuppliers();
    res.json(suppliers);
  }),
);

router.post(
  "/suppliers",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const supplier = await recordsService.createSupplier(req.body);
    res.status(201).json(supplier);
  }),
);

router.patch(
  "/suppliers/:id",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const supplier = await recordsService.updateSupplier(req.params.id, req.body);
    res.json(supplier);
  }),
);

// Expenses
router.get(
  "/expenses",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const expenses = await recordsService.listExpenses(req.query);
    res.json(expenses);
  }),
);

router.post(
  "/expenses",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const expense = await recordsService.createExpense(req.body, req.user.id);
    res.status(201).json(expense);
  }),
);

router.delete(
  "/expenses/:id",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const result = await recordsService.deleteExpense(req.params.id);
    res.json(result);
  }),
);

module.exports = router;
