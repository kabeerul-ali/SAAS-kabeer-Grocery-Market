const multer = require('multer');
const AppError = require('../utils/app-error');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.mimetype)) {
      return callback(new AppError('Product image must be JPG, PNG, WEBP or AVIF.', 400));
    }
    return callback(null, true);
  },
});

module.exports = upload;
