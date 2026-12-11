'use strict';

const { Router } = require('express');
const { body }   = require('express-validator');
const authorize  = require('../../middleware/authorize');
const ctrl       = require('./products.controller');

const router = Router();

// QR scan lookup — must be before /:id to avoid route conflict
router.get('/sku/:sku', ctrl.getBySku);

router.get('/',    ctrl.list);
router.get('/:id', ctrl.getOne);

router.post(
  '/',
  authorize('owner', 'cashier'),
  [
    body('name').trim().notEmpty().withMessage('Product name is required'),
    body('unit_price').isFloat({ gt: 0 }).withMessage('Unit price must be > 0'),
    body('category_id').optional().isInt(),
    body('supplier_id').optional().isInt(),
    body('supplier_name').optional().trim(),
    body('quantity').optional().isInt({ min: 0 }),
    body('low_stock_threshold').optional().isInt({ min: 0 }),
    body('cost_price').optional().isFloat({ min: 0 }),
    body('image_url').optional({ nullable: true }).isString().isLength({ max: 5_000_000 }).withMessage('Image is too large'),
  ],
  ctrl.create
);

router.patch(
  '/:id',
  authorize('owner'),
  [
    body('name').optional().trim().notEmpty(),
    body('unit_price').optional().isFloat({ gt: 0 }),
    body('cost_price').optional().isFloat({ min: 0 }),
    body('low_stock_threshold').optional().isInt({ min: 0 }),
    body('supplier_id').optional().isInt(),
    body('supplier_name').optional().trim(),
    body('image_url').optional({ nullable: true }).isString().isLength({ max: 5_000_000 }).withMessage('Image is too large'),
  ],
  ctrl.update
);

router.patch(
  '/:id/adjust-stock',
  authorize('owner', 'cashier'),
  [
    body('quantity_change')
      .isInt()
      .not().equals('0')
      .withMessage('quantity_change must be a non-zero integer'),
  ],
  ctrl.adjustStock
);

router.delete(
  '/:id',
  authorize('owner'),
  [
    body('strategy').optional().isIn(['write_off', 'transfer']).withMessage('strategy must be write_off or transfer'),
    body('replacement_name').optional().trim().notEmpty().withMessage('replacement_name cannot be empty'),
  ],
  ctrl.remove
);

module.exports = router;
