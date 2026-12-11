// require('dotenv').config();

// const app = require('./app');
// const sequelize = require('./src/config/db');

// const { User, Message } = require('./src/models/associations');

// const PORT = process.env.PORT || 4000;

// const startServer = async () => {
//   try {
//     await sequelize.authenticate();
//     console.log("Database connected successfully!");

//     await sequelize.sync();
//     console.log("Database synced successfully!");

//     app.listen(PORT, () => {
//       console.log(`Server running on port ${PORT}`);
//     });
//   } catch (error) {
//     console.error("Server startup failed:", error);
//     await sequelize.close();
//     process.exit(1);
//   }
// };

// startServer();

require("dotenv").config();

const http = require("http");
const app = require("./app");
const sequelize = require("./src/config/db");
const initSocket = require("./src/socket/socket");

// Ensure models & associations are registered before sync
require("./src/models/associations");

const PORT = process.env.PORT || 4000;

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log("Database connected successfully!");

    await sequelize.sync();
    console.log("Database synced successfully!");

    const server = http.createServer(app);
    initSocket(server);

    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    await sequelize.close();
    process.exit(1);
  }
};

startServer();