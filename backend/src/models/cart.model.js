const mongoose = require('mongoose');
const cartItemSchema = new mongoose.Schema({
 product:{type:mongoose.Schema.Types.ObjectId,ref:'Product',required:true},
 shop:{type:mongoose.Schema.Types.ObjectId,ref:'Shop',required:true},
 quantity:{type:Number,required:true,min:0.001,max:1000000},
},{_id:false});
const cartSchema = new mongoose.Schema({
 customer:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true,unique:true,index:true},
 items:{type:[cartItemSchema],default:[]},
},{timestamps:true,versionKey:false});
module.exports=mongoose.model('Cart',cartSchema);
