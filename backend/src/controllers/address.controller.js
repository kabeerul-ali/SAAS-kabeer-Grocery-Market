const service = require('../services/address.service');
async function list(req, res) { res.json({ success: true, data: await service.list(req.user.id) }); }
async function create(req, res) { res.status(201).json({ success: true, data: await service.create(req.user.id, req.validated.body) }); }
async function update(req, res) { res.json({ success: true, data: await service.update(req.user.id, req.validated.params.addressId, req.validated.body) }); }
async function remove(req, res) { res.json({ success: true, data: await service.remove(req.user.id, req.validated.params.addressId) }); }
module.exports = { list, create, update, remove };
