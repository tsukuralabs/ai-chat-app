const crypto = require("crypto");
const path = require("path");
const { PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const s3Client = require("../config/s3");
const sequelize = require("../config/db");
const { Attachment, Message } = require("../models/associations");

const MAX_MESSAGE_LENGTH = 2000;

const MAX_ATTACHMENT_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
const PRESIGNED_PUT_EXPIRES_SECONDS = 120; // 2 minutes
const PRESIGNED_GET_EXPIRES_SECONDS = 3600; // 1 hour

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
  "image/heic",
  "image/heif",
]);

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/ogg",
  "video/x-m4v",
]);

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/webm",
  "audio/aac",
  "audio/mp4",
  "audio/x-m4a",
  "audio/flac",
  "audio/opus",
]);

const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/json",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

const EXTENSION_TO_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".avif": "image/avif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".ogv": "video/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".opus": "audio/opus",
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".csv": "text/csv",
  ".json": "application/json",
  ".zip": "application/zip",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const MIME_TO_EXTENSION = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/bmp": ".bmp",
  "image/avif": ".avif",
  "image/heic": ".heic",
  "image/heif": ".heif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/ogg": ".ogv",
  "video/x-m4v": ".m4v",
  "audio/mpeg": ".mp3",
  "audio/mp3": ".mp3",
  "audio/wav": ".wav",
  "audio/x-wav": ".wav",
  "audio/ogg": ".ogg",
  "audio/webm": ".webm",
  "audio/aac": ".aac",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/flac": ".flac",
  "audio/opus": ".opus",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "application/json": ".json",
  "application/zip": ".zip",
  "application/x-zip-compressed": ".zip",
  "application/msword": ".doc",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    ".pptx",
};

const getBucketConfig = () => {
  const bucketName = process.env.AWS_BUCKET_NAME;
  const region = process.env.AWS_REGION;
  if (!bucketName || !region) {
    const err = new Error("S3 storage is not configured.");
    err.status = 500;
    throw err;
  }
  return { bucketName, region };
};

const sanitizeFileName = (rawFileName) => {
  if (typeof rawFileName !== "string") return "attachment";
  const baseName = path.basename(rawFileName.trim());
  const cleaned = baseName.replace(/[\r\n\0]/g, "").slice(0, 255);
  return cleaned || "attachment";
};

const normalizeMimeType = (rawMimeType, fileName = "") => {
  const baseMime =
    typeof rawMimeType === "string"
      ? rawMimeType.trim().toLowerCase().split(";")[0]
      : "";

  if (baseMime && baseMime !== "application/octet-stream") {
    return baseMime;
  }

  const ext = path.extname(fileName).toLowerCase();
  return EXTENSION_TO_MIME[ext] || baseMime;
};

const isAllowedMimeType = (mimeType) => {
  if (!mimeType || typeof mimeType !== "string") return false;
  return (
    ALLOWED_IMAGE_MIME_TYPES.has(mimeType) ||
    ALLOWED_VIDEO_MIME_TYPES.has(mimeType) ||
    ALLOWED_AUDIO_MIME_TYPES.has(mimeType) ||
    ALLOWED_DOCUMENT_MIME_TYPES.has(mimeType)
  );
};

const resolveStorageExtension = (fileName, mimeType) => {
  const extFromName = path.extname(fileName || "").toLowerCase();
  if (extFromName && /^[.][a-z0-9]{1,10}$/.test(extFromName)) {
    return extFromName;
  }
  return MIME_TO_EXTENSION[mimeType] || "";
};

const buildStorageKey = ({
  groupId = null,
  roomId = null,
  attachmentId,
  fileName,
  mimeType,
}) => {
  const ext = resolveStorageExtension(fileName, mimeType);
  if (groupId) {
    return `groups/${groupId}/${attachmentId}${ext}`;
  }
  const roomDigest = crypto
    .createHash("sha256")
    .update(String(roomId || "general"))
    .digest("hex")
    .slice(0, 16);
  return `rooms/${roomDigest}/${attachmentId}${ext}`;
};

const createPresignedPutUrl = async ({
  storageKey,
  mimeType,
  expiresIn = PRESIGNED_PUT_EXPIRES_SECONDS,
}) => {
  const { bucketName } = getBucketConfig();
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: storageKey,
    ContentType: mimeType,
  });

  return getSignedUrl(s3Client, command, { expiresIn });
};

const createPresignedGetUrl = async (
  storageKey,
  { expiresIn = PRESIGNED_GET_EXPIRES_SECONDS } = {},
) => {
  if (!storageKey) return null;
  const { bucketName } = getBucketConfig();
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: storageKey,
  });

  return getSignedUrl(s3Client, command, { expiresIn });
};

const serializeAttachment = (attachment, signedUrl) => ({
  id: attachment.id,
  storageKey: attachment.storageKey,
  fileName: attachment.fileName || path.basename(attachment.storageKey),
  mimeType: attachment.mimeType,
  fileSize: attachment.fileSize,
  status: attachment.status,
  url: signedUrl,
});

const enrichMessageWithSignedAttachments = async (messageRecord) => {
  const plain =
    typeof messageRecord?.get === "function"
      ? messageRecord.get({ plain: true })
      : { ...messageRecord };

  const rawAttachments = Array.isArray(plain.attachments)
    ? plain.attachments
    : [];

  if (rawAttachments.length === 0) {
    return plain;
  }

  const uploadedAttachments = rawAttachments.filter(
    (att) => !att.status || att.status === "UPLOADED",
  );

  if (uploadedAttachments.length === 0) {
    plain.attachments = [];
    return plain;
  }

  const signedAttachments = await Promise.all(
    uploadedAttachments.map(async (att) => {
      const signedUrl = await createPresignedGetUrl(att.storageKey);
      return serializeAttachment(att, signedUrl);
    }),
  );

  const primary = signedAttachments[0];
  return {
    ...plain,
    attachments: signedAttachments,
    attachmentId: primary.id,
    mediaUrl: primary.url,
    fileUrl: primary.url,
    fileName: primary.fileName,
    fileType: primary.mimeType,
    fileSize: primary.fileSize,
  };
};

const enrichMessagesWithSignedAttachments = async (messages) => {
  if (!Array.isArray(messages) || messages.length === 0) {
    return [];
  }
  return Promise.all(messages.map(enrichMessageWithSignedAttachments));
};

/**
 * Verifies that an attachment belongs to the sender, matches the target room/group,
 * is currently PENDING, and atomically marks it UPLOADED linked to `messageId`.
 */
const claimAndLinkAttachment = async ({
  attachmentId,
  uploaderId,
  groupId = null,
  roomId = null,
  messageId,
  transaction,
}) => {
  const attachment = await Attachment.findByPk(attachmentId, { transaction });
  if (!attachment) {
    const err = new Error("Attachment not found.");
    err.status = 404;
    throw err;
  }

  if (Number(attachment.uploaderId) !== Number(uploaderId)) {
    const err = new Error("You do not have permission to send this attachment.");
    err.status = 403;
    throw err;
  }

  if (groupId !== null && groupId !== undefined) {
    if (Number(attachment.groupId) !== Number(groupId)) {
      const err = new Error("Attachment does not belong to this group.");
      err.status = 403;
      throw err;
    }
  } else if (roomId) {
    if (attachment.roomId !== roomId) {
      const err = new Error("Attachment does not belong to this room.");
      err.status = 403;
      throw err;
    }
  }

  if (attachment.status !== "PENDING" || attachment.messageId !== null) {
    const err = new Error("Attachment has already been linked to a message.");
    err.status = 409;
    throw err;
  }

  const [updatedCount] = await Attachment.update(
    {
      status: "UPLOADED",
      messageId,
    },
    {
      where: {
        id: attachmentId,
        uploaderId,
        status: "PENDING",
        messageId: null,
      },
      transaction,
    },
  );

  if (updatedCount !== 1) {
    const err = new Error("Attachment could not be claimed.");
    err.status = 409;
    throw err;
  }

  attachment.status = "UPLOADED";
  attachment.messageId = messageId;
  return attachment;
};

/**
 * Persists a group message and optionally links a pre-uploaded PENDING attachment,
 * returning the broadcast-ready message payload with a short-lived pre-signed GET URL.
 */
const createGroupMessageWithAttachment = async ({
  groupId,
  rawText,
  attachmentId = null,
  user,
}) => {
  const parsedGroupId = Number(groupId);
  if (!Number.isInteger(parsedGroupId) || parsedGroupId <= 0) {
    const err = new Error("Valid groupId is required.");
    err.status = 400;
    throw err;
  }

  const trimmedMessage = typeof rawText === "string" ? rawText.trim() : "";
  const normalizedAttachmentId =
    typeof attachmentId === "string" && attachmentId.trim()
      ? attachmentId.trim()
      : null;

  if (!trimmedMessage && !normalizedAttachmentId) {
    const err = new Error("Message text or attachmentId is required.");
    err.status = 400;
    throw err;
  }

  if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
    const err = new Error(
      `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
    );
    err.status = 400;
    throw err;
  }

  const { newMsg, linkedAttachment } = await sequelize.transaction(
    async (transaction) => {
      const createdMsg = await Message.create(
        {
          message: trimmedMessage,
          userId: user.id,
          groupId: parsedGroupId,
        },
        { transaction },
      );

      let claimedAttachment = null;
      if (normalizedAttachmentId) {
        claimedAttachment = await claimAndLinkAttachment({
          attachmentId: normalizedAttachmentId,
          uploaderId: user.id,
          groupId: parsedGroupId,
          messageId: createdMsg.msgId,
          transaction,
        });
      }

      return { newMsg: createdMsg, linkedAttachment: claimedAttachment };
    },
  );

  let signedAttachment = null;
  if (linkedAttachment) {
    const signedUrl = await createPresignedGetUrl(linkedAttachment.storageKey);
    signedAttachment = serializeAttachment(linkedAttachment, signedUrl);
  }

  return {
    msgId: newMsg.msgId,
    groupId: parsedGroupId,
    roomId: `group:${parsedGroupId}`,
    message: newMsg.message,
    userId: newMsg.userId,
    createdAt: newMsg.createdAt,
    User: user,
    ...(signedAttachment
      ? {
          attachmentId: signedAttachment.id,
          mediaUrl: signedAttachment.url,
          fileUrl: signedAttachment.url,
          fileName: signedAttachment.fileName,
          fileType: signedAttachment.mimeType,
          fileSize: signedAttachment.fileSize,
          attachments: [signedAttachment],
        }
      : {}),
  };
};

module.exports = {
  MAX_ATTACHMENT_SIZE_BYTES,
  MAX_MESSAGE_LENGTH,
  PRESIGNED_PUT_EXPIRES_SECONDS,
  PRESIGNED_GET_EXPIRES_SECONDS,
  getBucketConfig,
  sanitizeFileName,
  normalizeMimeType,
  isAllowedMimeType,
  buildStorageKey,
  createPresignedPutUrl,
  createPresignedGetUrl,
  serializeAttachment,
  enrichMessageWithSignedAttachments,
  enrichMessagesWithSignedAttachments,
  claimAndLinkAttachment,
  createGroupMessageWithAttachment,
};
