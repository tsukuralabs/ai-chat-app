const validator = require("validator");

/**
 * Normalizes an email string for consistent lookup and room generation.
 */
const normalizeEmail = (email) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

/**
 * Generates a deterministic personal room ID by sorting the two participant emails.
 */
const createPersonalRoomId = (emailA, emailB) => {
  const first = normalizeEmail(emailA);
  const second = normalizeEmail(emailB);

  if (!validator.isEmail(first) || !validator.isEmail(second)) {
    return null;
  }

  const [sortedFirst, sortedSecond] = [first, second].sort();
  return `room:${sortedFirst}__${sortedSecond}`;
};

/**
 * Parses a `room:<email1>__<email2>` identifier into its two participant emails.
 */
const parsePersonalRoomId = (roomName) => {
  if (typeof roomName !== "string") return null;
  const trimmed = roomName.trim();
  if (!trimmed.startsWith("room:")) return null;

  const rawParticipants = trimmed.slice("room:".length).split("__");
  if (rawParticipants.length !== 2) return null;

  const [emailA, emailB] = rawParticipants.map(normalizeEmail);
  if (!validator.isEmail(emailA) || !validator.isEmail(emailB)) {
    return null;
  }

  return [emailA, emailB];
};

module.exports = {
  normalizeEmail,
  createPersonalRoomId,
  parsePersonalRoomId,
};
