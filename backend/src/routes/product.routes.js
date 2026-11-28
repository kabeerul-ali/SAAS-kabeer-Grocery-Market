const { Router } = require('express');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const upload = require('../middleware/product-upload.middleware');
const asyncHandler = require('../utils/async-handler');
const controller = require('../controllers/product.controller');
const {
  createProductSchema, updateProductSchema, productIdSchema, inventoryAdjustmentSchema,
  listProductsSchema, categoryCreateSchema, categoryUpdateSchema,
} = require('../validators/product.validators');

const publicRouter = Router();
publicRouter.get('/categories', asyncHandler(controller.categories));
publicRouter.get('/', validate(listProductsSchema), asyncHandler(controller.publicList));
publicRouter.get('/:productId', validate(productIdSchema), asyncHandler(controller.publicDetail));

const ownerRouter = Router();
ownerRouter.use(authenticate, authorize('shop_owner'));
ownerRouter.get('/', validate(listProductsSchema), asyncHandler(controller.ownerList));
ownerRouter.post('/', upload.single('image'), validate(createProductSchema), asyncHandler(controller.create));
ownerRouter.patch('/:productId', upload.single('image'), validate(updateProductSchema), asyncHandler(controller.update));
ownerRouter.post('/:productId/inventory', validate(inventoryAdjustmentSchema), asyncHandler(controller.adjustInventory));
ownerRouter.get('/:productId/inventory', validate(productIdSchema), asyncHandler(controller.inventory));
ownerRouter.delete('/:productId', validate(productIdSchema), asyncHandler(controller.deactivate));

const adminCategoryRouter = Router();
adminCategoryRouter.use(authenticate, authorize('admin'));
adminCategoryRouter.get('/', asyncHandler(controller.adminCategories));
adminCategoryRouter.post('/', validate(categoryCreateSchema), asyncHandler(controller.createCategory));
adminCategoryRouter.patch('/:categoryId', validate(categoryUpdateSchema), asyncHandler(controller.updateCategory));

module.exports = { publicRouter, ownerRouter, adminCategoryRouter };
