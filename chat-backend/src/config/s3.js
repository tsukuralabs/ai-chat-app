const { S3Client } = require("@aws-sdk/client-s3");
require("dotenv").config();

const accessKeyId =
  process.env.AWS_ACCESS_KEY_ID || process.env.IAM_USER_ACCESS_KEY;
const secretAccessKey =
  process.env.AWS_SECRET_ACCESS_KEY || process.env.IAM_USER_SECRET_ACCESS_KEY;

// Automatically reads AWS credentials and AWS_REGION from .env
// When deployed to EC2 with an IAM Role later, it will automatically use the IAM Role if keys are removed
const s3Client = new S3Client({
  region: process.env.AWS_REGION,
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  ...(accessKeyId && secretAccessKey
    ? {
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      }
    : {}),
});

module.exports = s3Client;