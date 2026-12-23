const express = require("express");
const asyncHandler = require("../utils/asyncHandler");
const { authenticate, authorize } = require("../middleware/auth");
const inventoryService = require("../services/inventory.service");

const router = express.Router();

// Categories
router.get(
  "/categories",
  authenticate,
  asyncHandler(async (req, res) => {
    const categories = await inventoryService.listCategories();
    res.json(categories);
  }),
);

router.post(
  "/categories",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const category = await inventoryService.createCategory(req.body);
    res.status(201).json(category);
  }),
);

// Alerts (declared before /:id routes)
router.get(
  "/alerts/low-stock",
  authenticate,
  asyncHandler(async (req, res) => {
    const alerts = await inventoryService.getLowStockAlerts();
    res.json(alerts);
  }),
);

// Products CRUD
router.get(
  "/products",
  authenticate,
  asyncHandler(async (req, res) => {
    const products = await inventoryService.listProducts({
      q: req.query.q,
      category_id: req.query.category_id,
    });
    res.json(products);
  }),
);

router.get(
  "/products/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    const product = await inventoryService.getProductById(req.params.id);
    res.json(product);
  }),
);

router.post(
  "/products",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const product = await inventoryService.createProduct(req.body, req.user.id);
    res.status(201).json(product);
  }),
);

router.patch(
  "/products/:id",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const product = await inventoryService.updateProduct(req.params.id, req.body);
    res.json(product);
  }),
);

// Atomic stock adjustment (damage, recount, shrink)
router.post(
  "/products/:id/adjust",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const product = await inventoryService.adjustStock(
      req.params.id,
      req.body,
      req.user.id,
    );
    res.json(product);
  }),
);

// Stock Movement Audit Log
router.get(
  "/movements",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const movements = await inventoryService.listMovements(req.query);
    res.json(movements);
  }),
);

// Purchases / Restocking
router.get(
  "/purchases",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const purchases = await inventoryService.listPurchases(req.query);
    res.json(purchases);
  }),
);

router.post(
  "/purchases",
  authenticate,
  authorize(["admin", "manager"]),
  asyncHandler(async (req, res) => {
    const purchase = await inventoryService.createPurchase(req.body, req.user.id);
    res.status(201).json(purchase);
  }),
);

module.exports = router;
