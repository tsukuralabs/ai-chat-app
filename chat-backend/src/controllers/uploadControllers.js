const { PutObjectCommand } = require("@aws-sdk/client-s3");
const crypto = require("crypto");
const path = require("path");
const s3Client = require("../config/s3");
const {
  User,
  GroupMember,
  Message,
  Attachment,
} = require("../models/associations");
const {
  createPersonalRoomId,
  normalizeEmail,
  parsePersonalRoomId,
} = require("../helpers/roomHelpers");
const {
  MAX_ATTACHMENT_SIZE_BYTES,
  PRESIGNED_PUT_EXPIRES_SECONDS,
  sanitizeFileName,
  normalizeMimeType,
  isAllowedMimeType,
  buildStorageKey,
  createPresignedPutUrl,
} = require("../services/mediaService");

const MAX_MESSAGE_LENGTH = 2000;

/**
 * Validates that the authenticated user is allowed to post media to `roomId`.
 * Returns `{ parsedGroupId }` on success or sends an HTTP error and returns `null`.
 */
const authorizeRoomAccess = async (roomId, sender, res) => {
  if (roomId.startsWith("room:")) {
    const participants = parsePersonalRoomId(roomId);
    if (!participants) {
      res.status(400).json({
        success: false,
        error: "Invalid personal room ID.",
        message: "Invalid personal room ID.",
      });
      return null;
    }

    const currentEmail = normalizeEmail(sender.emailId);
    if (!currentEmail || !participants.includes(currentEmail)) {
      res.status(403).json({
        success: false,
        error: "Unauthorized to upload to this personal room.",
        message: "Unauthorized to upload to this personal room.",
      });
      return null;
    }

    const canonicalRoomId = createPersonalRoomId(
      participants[0],
      participants[1],
    );
    if (canonicalRoomId !== roomId) {
      res.status(400).json({
        success: false,
        error: "Invalid personal room ID.",
        message: "Invalid personal room ID.",
      });
      return null;
    }

    const targetEmail = participants.find((email) => email !== currentEmail);
    if (!targetEmail) {
      res.status(400).json({
        success: false,
        error: "Cannot upload to a personal room with your own email.",
        message: "Cannot upload to a personal room with your own email.",
      });
      return null;
    }

    const targetUser = await User.findOne({
      where: { emailId: targetEmail },
      attributes: ["id"],
    });

    if (!targetUser) {
      res.status(404).json({
        success: false,
        error: "No user found with that email address.",
        message: "No user found with that email address.",
      });
      return null;
    }

    return { parsedGroupId: null };
  }

  if (roomId.startsWith("group:")) {
    const groupId = Number(roomId.slice("group:".length));
    if (!Number.isInteger(groupId) || groupId <= 0) {
      res.status(400).json({
        success: false,
        error: "Invalid group room ID.",
        message: "Invalid group room ID.",
      });
      return null;
    }

    const membership = await GroupMember.findOne({
      where: { groupId, userId: sender.id },
      attributes: ["id"],
    });

    if (!membership) {
      res.status(403).json({
        success: false,
        error: "You are not a member of this group.",
        message: "You are not a member of this group.",
      });
      return null;
    }

    return { parsedGroupId: groupId };
  }

  return { parsedGroupId: null };
};

const parseSenderFallback = (rawSender) => {
  if (!rawSender) return {};
  if (typeof rawSender === "object") return rawSender;
  if (typeof rawSender === "string") {
    try {
      const parsed = JSON.parse(rawSender);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
};

const uploadFile = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized.",
        message: "Unauthorized.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: "No file uploaded",
        message: "No file uploaded",
      });
    }

    const rawRoomId = req.body?.roomId ?? req.body?.roomName;
    const roomId = typeof rawRoomId === "string" ? rawRoomId.trim() : "";
    if (!roomId) {
      return res.status(400).json({
        success: false,
        error: "roomId is required.",
        message: "roomId is required.",
      });
    }

    const senderRecord = await User.findByPk(req.user.id, {
      attributes: ["id", "fullName", "emailId", "photoUrl"],
    });

    if (!senderRecord) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized.",
        message: "Unauthorized.",
      });
    }

    const sender = senderRecord.get({ plain: true });
    const access = await authorizeRoomAccess(roomId, sender, res);
    if (!access) return;

    const bucketName = process.env.AWS_BUCKET_NAME;
    const region = process.env.AWS_REGION;
    if (!bucketName || !region) {
      return res.status(500).json({
        success: false,
        error: "S3 storage is not configured.",
        message: "S3 storage is not configured.",
      });
    }

    // Generate a unique filename to prevent overwriting files with the same name
    const fileExtension = path.extname(req.file.originalname);
    const uniqueFileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${fileExtension}`;
    const fileUrl = `https://${bucketName}.s3.${region}.amazonaws.com/${uniqueFileName}`;

    const rawCaption = req.body?.message ?? req.body?.caption;
    const caption = typeof rawCaption === "string" ? rawCaption.trim() : "";
    const persistedText = caption ? `${caption}\n${fileUrl}` : fileUrl;

    if (
      access.parsedGroupId &&
      persistedText.length > MAX_MESSAGE_LENGTH
    ) {
      return res.status(400).json({
        success: false,
        error: `Caption and attachment URL cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
        message: `Caption and attachment URL cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
      });
    }

    // Prepare the S3 PutObject command and upload to S3
    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: uniqueFileName,
      Body: req.file.buffer,
      ContentType: req.file.mimetype,
    });

    await s3Client.send(command);

    let savedMsg = null;
    if (access.parsedGroupId) {
      savedMsg = await Message.create({
        message: persistedText,
        userId: sender.id,
        groupId: access.parsedGroupId,
      });
    }

    const senderFallback = parseSenderFallback(req.body?.sender);
    const senderInfo = {
      id: sender.id,
      fullName:
        sender.fullName ||
        (typeof senderFallback.fullName === "string"
          ? senderFallback.fullName
          : sender.emailId),
      emailId:
        sender.emailId ||
        (typeof senderFallback.emailId === "string"
          ? senderFallback.emailId
          : ""),
      photoUrl: sender.photoUrl ?? null,
    };

    const messagePayload = {
      id: savedMsg
        ? `group-msg-${savedMsg.msgId}`
        : `media-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      ...(savedMsg ? { msgId: savedMsg.msgId } : {}),
      roomId,
      ...(access.parsedGroupId ? { groupId: access.parsedGroupId } : {}),
      mediaUrl: fileUrl,
      fileUrl,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      message: caption,
      caption,
      senderId: senderInfo.id,
      senderName: senderInfo.fullName,
      senderEmail: senderInfo.emailId,
      senderPhotoUrl: senderInfo.photoUrl,
      sender: senderInfo,
      userId: senderInfo.id,
      User: senderInfo,
      createdAt: savedMsg?.createdAt
        ? new Date(savedMsg.createdAt).toISOString()
        : new Date().toISOString(),
    };

    console.log("S3 upload response:", {
      roomId,
      fileUrl,
      messagePayload,
    });

    const io = req.app.get("io");
    if (io) {
      io.to(roomId).emit("receive_message", messagePayload);
    }

    return res.status(200).json({
      success: true,
      message: "File uploaded successfully",
      url: fileUrl,
      mediaUrl: fileUrl,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      roomId,
      data: messagePayload,
    });
  } catch (error) {
    console.error("S3 Upload Error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to upload file to S3",
      message: "Failed to upload file to S3",
    });
  }
};

/**
 * POST /api/files/upload-url
 * Validates permissions, file metadata, inserts a PENDING attachment record,
 * and returns a short-lived S3 pre-signed PUT URL for direct client upload.
 */
const createPresignedUploadUrl = async (req, res) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized.",
        message: "Unauthorized.",
      });
    }

    const senderRecord = await User.findByPk(req.user.id, {
      attributes: ["id", "fullName", "emailId", "photoUrl"],
    });

    if (!senderRecord) {
      return res.status(401).json({
        success: false,
        error: "Unauthorized.",
        message: "Unauthorized.",
      });
    }

    const sender = senderRecord.get({ plain: true });
    const {
      groupId: rawGroupId,
      roomId: rawRoomId,
      fileName: rawFileName,
      mimeType: rawMimeType,
      fileType: rawFileType,
      fileSize: rawFileSize,
    } = req.body || {};

    let resolvedRoomId =
      typeof rawRoomId === "string" ? rawRoomId.trim() : "";
    let parsedGroupId = null;

    if (rawGroupId !== undefined && rawGroupId !== null && rawGroupId !== "") {
      const numericGroupId = Number(rawGroupId);
      if (!Number.isInteger(numericGroupId) || numericGroupId <= 0) {
        return res.status(400).json({
          success: false,
          error: "Invalid groupId.",
          message: "Invalid groupId.",
        });
      }
      resolvedRoomId = `group:${numericGroupId}`;
    }

    if (
      !resolvedRoomId ||
      (!resolvedRoomId.startsWith("group:") &&
        !resolvedRoomId.startsWith("room:"))
    ) {
      return res.status(400).json({
        success: false,
        error: "A valid groupId or roomId is required.",
        message: "A valid groupId or roomId is required.",
      });
    }

    const access = await authorizeRoomAccess(resolvedRoomId, sender, res);
    if (!access) return;
    parsedGroupId = access.parsedGroupId;

    const parsedFileSize = Number(rawFileSize);
    if (
      !Number.isFinite(parsedFileSize) ||
      parsedFileSize <= 0 ||
      parsedFileSize > MAX_ATTACHMENT_SIZE_BYTES
    ) {
      return res.status(400).json({
        success: false,
        error: `File size must be between 1 byte and ${MAX_ATTACHMENT_SIZE_BYTES / (1024 * 1024)} MB.`,
        message: `File size must be between 1 byte and ${MAX_ATTACHMENT_SIZE_BYTES / (1024 * 1024)} MB.`,
      });
    }

    const safeFileName = sanitizeFileName(rawFileName);
    const mimeType = normalizeMimeType(
      rawMimeType || rawFileType,
      safeFileName,
    );

    if (!isAllowedMimeType(mimeType)) {
      return res.status(400).json({
        success: false,
        error: "Unsupported file type.",
        message: "Unsupported file type.",
      });
    }

    const attachmentId = crypto.randomUUID();
    const storageKey = buildStorageKey({
      groupId: parsedGroupId,
      roomId: resolvedRoomId,
      attachmentId,
      fileName: safeFileName,
      mimeType,
    });

    const uploadUrl = await createPresignedPutUrl({
      storageKey,
      mimeType,
      expiresIn: PRESIGNED_PUT_EXPIRES_SECONDS,
    });

    await Attachment.create({
      id: attachmentId,
      messageId: null,
      groupId: parsedGroupId,
      roomId: resolvedRoomId,
      uploaderId: sender.id,
      storageKey,
      fileName: safeFileName,
      mimeType,
      fileSize: Math.round(parsedFileSize),
      status: "PENDING",
    });

    return res.status(200).json({
      success: true,
      uploadUrl,
      attachmentId,
      storageKey,
      expiresIn: PRESIGNED_PUT_EXPIRES_SECONDS,
    });
  } catch (error) {
    console.error("Presigned Upload URL Error:", error);
    const status = error.status || 500;
    return res.status(status).json({
      success: false,
      error: error.message || "Failed to generate upload URL.",
      message: error.message || "Failed to generate upload URL.",
    });
  }
};

module.exports = { uploadFile, createPresignedUploadUrl };
