const { z } = require('zod');

const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const unit = z.enum(['piece', 'packet', 'kg', 'g', 'litre', 'ml', 'dozen', 'other']);
const booleanField = z.preprocess((value) => value === 'true' ? true : value === 'false' ? false : value, z.boolean());
const productFields = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1200).optional().default(''),
  categoryId: id,
  price: z.coerce.number().finite().min(0.01).max(1000000),
  stockQuantity: z.coerce.number().finite().min(0).max(1000000),
  unit,
  customUnit: z.string().trim().max(24).optional().default(''),
};

const createProductSchema = request(z.object(productFields).superRefine((value, ctx) => {
  if (value.unit === 'other' && !value.customUnit) ctx.addIssue({ code: 'custom', message: 'Enter the custom product unit' });
}));
const updateProductSchema = request(z.object({
  name: productFields.name.optional(),
  description: z.string().trim().max(1200).optional(),
  categoryId: productFields.categoryId.optional(),
  price: productFields.price.optional(),
  unit: unit.optional(),
  customUnit: z.string().trim().max(24).optional(),
  isAvailable: booleanField.optional(),
}).refine((value) => Object.values(value).some((entry) => entry !== undefined), 'Provide at least one product field'), z.object({ productId: id }));
const productIdSchema = request(z.object({}).optional(), z.object({ productId: id }));
const inventoryAdjustmentSchema = request(z.object({
  adjustment: z.coerce.number().finite().min(-1000000).max(1000000).refine((value) => value !== 0, 'Adjustment cannot be zero'),
  reason: z.string().trim().min(3).max(240),
}), z.object({ productId: id }));

const listProductsSchema = request(z.object({}).optional(), z.object({}), z.object({
  search: z.string().trim().max(100).optional(),
  category: id.optional(),
  shop: id.optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'name']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  // The public marketplace loads a bounded catalog once so search and filters stay client-side.
  // Keep this capped to avoid unbounded product queries while supporting the 100-item UI request.
  limit: z.coerce.number().int().min(1).max(100).default(20),
  lat: z.coerce.number().finite().min(-90).max(90).optional(),
  lng: z.coerce.number().finite().min(-180).max(180).optional(),
}).refine((value) => (value.lat === undefined) === (value.lng === undefined), 'Latitude and longitude must be provided together'));
const categoryCreateSchema = request(z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).optional().default(''),
}));
const categoryUpdateSchema = request(z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  isActive: booleanField.optional(),
}).refine((value) => Object.values(value).some((entry) => entry !== undefined), 'Provide a category field'), z.object({ categoryId: id }));

module.exports = {
  createProductSchema, updateProductSchema, productIdSchema, inventoryAdjustmentSchema,
  listProductsSchema, categoryCreateSchema, categoryUpdateSchema,
};
