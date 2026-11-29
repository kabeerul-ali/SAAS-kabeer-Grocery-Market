const cloudinary = require('cloudinary').v2;
const AppError = require('../utils/app-error');

function getCloudinary() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new AppError('Product image storage is not configured. Set the Cloudinary environment variables.', 503);
  }
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
  return cloudinary;
}

function uploadImage(file, folder) {
  const client = getCloudinary();
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream({
      folder,
      resource_type: 'image',
      transformation: [{ width: 1200, height: 1200, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
    }, (error, result) => {
      if (error) return reject(new AppError('Product image upload failed. Please try again.', 502));
      return resolve({ url: result.secure_url, publicId: result.public_id });
    });
    stream.end(file.buffer);
  });
}

async function deleteImage(publicId) {
  if (!publicId) return;
  const client = getCloudinary();
  await client.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
}

const uploadProductImage = (file) => uploadImage(file, 'freshlocal/products');
const uploadShopImage = (file) => uploadImage(file, 'freshlocal/shops');
const deleteProductImage = deleteImage;
const deleteShopImage = deleteImage;
module.exports = { uploadProductImage, deleteProductImage, uploadShopImage, deleteShopImage };
