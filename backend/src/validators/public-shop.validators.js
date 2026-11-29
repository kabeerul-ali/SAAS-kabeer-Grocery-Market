const { z } = require('zod');

const request = (body, params = z.object({}), query = z.object({})) => z.object({ body, params, query });
const id = z.string().regex(/^[a-f\\d]{24}$/i, 'Invalid shop identifier');

const coordinates = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
}).strict();

const nearbyShopsSchema = request(z.object({}).optional(), z.object({}), coordinates);
const publicShopSchema = request(z.object({}).optional(), z.object({ shopId: id }));

module.exports = { nearbyShopsSchema, publicShopSchema };
