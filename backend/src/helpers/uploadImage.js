const { v2: cloudinary } = require("cloudinary");

const configureCloudinary = () => {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
};

const uploadImage = (buffer, options = {}) => {
  configureCloudinary();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { resource_type: "image", ...options },
      (error, result) => {
        if (error) return reject(error);
        resolve({ url: result.secure_url, publicId: result.public_id });
      },
    );
    stream.end(buffer);
  });
};

// Видаляє файл із Cloudinary за public_id. Відповідь "not found" не вважаємо помилкою:
// файлу вже немає, а запис у базі все одно треба очистити.
const deleteImage = async (publicId) => {
  configureCloudinary();

  const { result } = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true,
  });

  if (result !== "ok" && result !== "not found") {
    throw new Error(`Cloudinary did not delete the image: ${result}`);
  }
};

module.exports = { uploadImage, deleteImage };
