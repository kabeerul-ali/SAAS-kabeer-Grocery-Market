const service=require('../services/cart.service');
const get=async(req,res)=>res.status(200).json({success:true,data:await service.loadCart(req.user.id)});
const add=async(req,res)=>res.status(200).json({success:true,data:await service.addItem(req.user.id,req.validated.body)});
const update=async(req,res)=>res.status(200).json({success:true,data:await service.updateItem(req.user.id,req.validated.params.productId,req.validated.body.quantity)});
const remove=async(req,res)=>res.status(200).json({success:true,data:await service.removeItem(req.user.id,req.validated.params.productId)});
const clear=async(req,res)=>res.status(200).json({success:true,data:await service.clearCart(req.user.id)});
const merge=async(req,res)=>res.status(200).json({success:true,data:await service.mergeGuestCart(req.user.id,req.validated.body.items)});
module.exports={get,add,update,remove,clear,merge};
