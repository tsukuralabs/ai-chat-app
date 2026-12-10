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

// ride profile
// const validateCreateRideData = (req) => {
//   const {
//     // coverPhoto,
//     startPoint,
//     endPoint,
//     startDate,
//     endDate,
//     startTime,
//     endTime,
//     duration,
//     rideCost,
//     // ridePics,
//   } = req.body;

//   // if (!coverPhoto) {
//   //   throw new Error("Cover photo not valid");
//   // } else

//   if (!startPoint || !endPoint) {
//     throw new Error("Start & End point is not valid");
//   } else if (!validator.isDate(startDate) || !validator.isDate(endDate)) {
//     throw new Error("Invalid Date");
//   } else if (!validator.isTime(startTime) || !validator.isTime(endTime)) {
//     throw new Error("Invalid Time");
//   } else if (!duration) {
//     throw new Error("Duration not valid");
//   } else if (!rideCost) {
//     throw new Error("Cost is not valid");
//   }
// };

// const allowedEditRide = (req) => {
//   const allowedFields = [
//     "checkPoints",
//     // "ridePics",
//     "startTime",
//     // "coverPhoto",
//     // rideType,
//     // "images",
//   ];

//   const updates = Object.keys(req.body);

//   const isValidField = updates.every((field) => allowedFields.includes(field));

//   return isValidField;
// };

// // group rpofile
// const validateGroupData = (req) => {
//   const { groupName, groupLogo, location } = req.body;

//   if (!groupName) {
//     throw new Error("Invalid name");
//   } else if (!validator.isURL(groupLogo)) {
//     throw new Error("Invalid logo");
//   } else if (!location) {
//     throw new Error("Invalid address");
//   }
//   // else if (!rules || guidelines.length < 100 || guidelines.length > 500) {
//   //   throw new Error("Invalid rules");
// };

module.exports = {
  validateSignUpData,
  allowedEditProfile,
//   validateCreateRideData,
//   allowedEditRide,
//   validateGroupData,
};
