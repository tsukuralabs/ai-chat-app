const validateSendMsg = (body = {}) => {
  const source = body?.body && typeof body.body === "object" ? body.body : body;
  const { message } = source || {};

  if (!message || typeof message !== "string") {
    throw new Error("Invalid msg credentials");
  }

  return { message };
};

module.exports = {
  validateSendMsg,
};
