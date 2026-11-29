const Cart=require('../models/cart.model');
const Product=require('../models/product.model');
const Shop=require('../models/shop.model');
const AppError=require('../utils/app-error');
const eligibleShop={registrationStatus:'active',isActive:true,isAcceptingOrders:true};
async function loadCart(customerId){
 const cart=await Cart.findOne({customer:customerId}).populate({path:'items.product',select:'name description image pricePaise stockQuantity unit customUnit isAvailable isActive shop',transform:(doc,id)=>doc||{_id:id,missing:true}}).populate({path:'items.shop',select:'name registrationStatus isActive isAcceptingOrders',transform:(doc,id)=>doc||{_id:id,missing:true}}).lean();
 if(!cart)return{id:null,items:[],subtotal:0,itemCount:0,issues:[]};
 const issues=[],items=[],deduplicated=new Map();
 for(const entry of cart.items){
  const key=`${String(entry.product?._id||entry.product)}:${String(entry.shop?._id||entry.shop)}`;
  const current=deduplicated.get(key);
  if(current)current.quantity+=entry.quantity;else deduplicated.set(key,{...entry,quantity:entry.quantity});
 }
 for(const entry of deduplicated.values()){
  const p=entry.product,s=entry.shop;
  const valid=p&&s&&String(p.shop)===String(s._id)&&p.isActive&&p.isAvailable&&p.stockQuantity>0&&s.registrationStatus==='active'&&s.isActive&&s.isAcceptingOrders;
  if(!valid){issues.push({productId:p?._id?.toString()||null,message:'This item is currently unavailable or its shop is not accepting orders.'});items.push({productId:p?._id?.toString()||null,shopId:s?._id?.toString()||null,name:p?.name||'Unavailable product',quantity:entry.quantity,available:false,issue:'Unavailable'});continue;}
  const q=Math.min(entry.quantity,p.stockQuantity),lineTotal=Math.round(p.pricePaise*q)/100;
  items.push({productId:String(p._id),shopId:String(s._id),shopName:s.name,name:p.name,description:p.description,image:p.image,price:p.pricePaise/100,unit:p.unit,customUnit:p.customUnit,quantity:q,requestedQuantity:entry.quantity,stockQuantity:p.stockQuantity,available:true,quantityAdjusted:q!==entry.quantity,lineTotal});
  if(q!==entry.quantity)issues.push({productId:String(p._id),message:'Quantity was reduced to current available stock.'});
 }
 const valid=items.filter(x=>x.available);
 return{id:String(cart._id),items,subtotal:Math.round(valid.reduce((sum,x)=>sum+x.lineTotal,0)*100)/100,itemCount:valid.reduce((sum,x)=>sum+x.quantity,0),issues};
}
async function assertPurchasable(productId,shopId){
 const p=await Product.findOne({_id:productId,shop:shopId,isActive:true,isAvailable:true,stockQuantity:{$gt:0}}).select('_id shop stockQuantity');
 if(!p)throw new AppError('This product is no longer available.',409);
 const s=await Shop.findOne({_id:shopId,...eligibleShop}).select('_id');
 if(!s)throw new AppError('This shop is not accepting orders.',409);
 return p;
}
async function getOrCreate(customerId){return Cart.findOneAndUpdate({customer:customerId},{$setOnInsert:{customer:customerId}},{new:true,upsert:true});}
async function addItem(customerId,{productId,shopId,quantity}){
 const p=await assertPurchasable(productId,shopId),cart=await getOrCreate(customerId),existing=cart.items.find(x=>String(x.product)===productId);
 if(existing)existing.quantity=Math.min(p.stockQuantity,existing.quantity+quantity);else cart.items.push({product:p._id,shop:shopId,quantity:Math.min(p.stockQuantity,quantity)});
 await cart.save();return loadCart(customerId);
}
async function updateItem(customerId,productId,quantity){
 const cart=await Cart.findOne({customer:customerId}),entry=cart?.items.find(x=>String(x.product)===productId);
 if(!entry)throw new AppError('Cart item not found.',404);
 const p=await assertPurchasable(productId,String(entry.shop));entry.quantity=Math.min(quantity,p.stockQuantity);await cart.save();return loadCart(customerId);
}
async function removeItem(customerId,productId){await Cart.updateOne({customer:customerId},{$pull:{items:{product:productId}}});return loadCart(customerId);}
async function clearCart(customerId){await Cart.updateOne({customer:customerId},{$set:{items:[]}},{upsert:true,setDefaultsOnInsert:true});return loadCart(customerId);}
async function mergeGuestCart(customerId,guestItems){
 const products=await Product.find({_id:{$in:guestItems.map(x=>x.productId)},isActive:true,isAvailable:true,stockQuantity:{$gt:0}}).select('_id shop stockQuantity').lean();
 const byId=new Map(products.map(p=>[String(p._id),p]));
 const shops=await Shop.find({_id:{$in:[...new Set(products.map(p=>String(p.shop)))]},...eligibleShop}).select('_id').lean();
 const shopIds=new Set(shops.map(s=>String(s._id))),cart=await getOrCreate(customerId),warnings=[];
 for(const item of guestItems){
  const p=byId.get(item.productId);
  if(!p||String(p.shop)!==item.shopId||!shopIds.has(String(p.shop))){warnings.push({productId:item.productId,message:'Item skipped because the product or shop is unavailable.'});continue;}
  const existing=cart.items.find(x=>String(x.product)===item.productId),requested=(existing?.quantity||0)+item.quantity,accepted=Math.min(requested,p.stockQuantity);
  if(existing)existing.quantity=accepted;else cart.items.push({product:p._id,shop:p.shop,quantity:accepted});
  if(accepted<requested)warnings.push({productId:item.productId,message:'Quantity limited to available stock.'});
 }
 await cart.save();return{cart:await loadCart(customerId),warnings};
}
module.exports={loadCart,addItem,updateItem,removeItem,clearCart,mergeGuestCart};
