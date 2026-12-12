const validator = require("validator");

// user profile
const validateSignUpData = (req) => {
  const { fullName, emailId, password, phoneNumber } = req.body;

  if (!fullName) {
    throw new Error("Name is not valid");
  } else if (!validator.isEmail(emailId)) {
    throw new Error("Email is not correct");
  } else if (!validator.isStrongPassword(password)) {
    throw new Error("invalid password");
  } else if (!validator.isMobilePhone(phoneNumber, "en-IN")) {
    throw new Error("Invalid Phone Number");
  }
};

const allowedEditProfile = (req) => {
  const allowedFields = ["photoUrl", "phoneNumber"];

  const updates = Object.keys(req.body);

  // check if field is allowed or map through each field -> it is exist or not
  const isValidField = updates.every((k) => allowedFields.includes(k));

  return isValidField;
};

module.exports = {
  validateSignUpData,
  allowedEditProfile,
};
