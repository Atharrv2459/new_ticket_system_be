import multer from 'multer';
import { S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import path from 'path';

/* =================================================
   S3 CLIENT
================================================= */
const s3 = new S3Client({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
  }
});

/* =================================================
   MULTER (MEMORY STORAGE)
================================================= */
const storage = multer.memoryStorage();
export const uploadToS3 = multer({ storage }).array('attachments', 5);

/* =================================================
   S3 UPLOAD MIDDLEWARE
================================================= */
export const uploadFilesToS3 = async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return next();
    }

    const uploadedFiles = [];

    for (const file of req.files) {
      /* ---------------- SAFE FILE NAME ---------------- */
      const original = path.basename(file.originalname);

      const safeFileName = original
        .replace(/\\/g, '')                 // remove backslashes
        .replace(/\s+/g, '_')               // spaces → _
        .replace(/[^a-zA-Z0-9._-]/g, '');   // remove special chars

      const fileName = `${Date.now()}_${safeFileName}`;
      const s3Key = `tickets/${fileName}`;

      /* ---------------- UPLOAD TO S3 ---------------- */
      const upload = new Upload({
        client: s3,
        params: {
          Bucket: process.env.AWS_S3_BUCKET_NAME,
          Key: s3Key,
          Body: file.buffer,
          ContentType: file.mimetype
        }
      });

      await upload.done();

      /* ---------------- DEBUG LOG (TEMP) ---------------- */
     

      /* ---------------- STORE ONLY KEY ---------------- */
      uploadedFiles.push({
        originalname: original,
        s3_key: s3Key
      });
    }

    req.uploadedFiles = uploadedFiles;
    next();
  } catch (error) {
    console.error('S3 upload error:', error);
    res.status(500).json({ message: 'File upload failed' });
  }
};
