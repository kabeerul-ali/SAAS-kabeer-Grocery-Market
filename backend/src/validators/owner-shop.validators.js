const { z } = require('zod');
const request = (body) => z.object({ body, params: z.object({}).default({}), query: z.object({}).default({}) });
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/);
const updateOwnerShopSchema = request(z.object({
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().min(8).max(500).optional(),
  ownerName: z.string().trim().min(2).max(100).optional(),
  ownerPhone: phone.optional(),
  gstNumber: z.string().trim().toUpperCase().max(15).optional().or(z.literal('')),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
}).refine((value) => Object.keys(value).length > 0, 'Provide at least one shop field to update'));
const acceptanceSchema = request(z.object({ isAcceptingOrders: z.boolean() }));
const analyticsSchema = z.object({ body: z.object({}).default({}), params: z.object({}).default({}), query: z.object({ days: z.coerce.number().int().min(7).max(90).default(30) }) });
module.exports = { updateOwnerShopSchema, acceptanceSchema, analyticsSchema };
