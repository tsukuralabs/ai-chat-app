const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const authRouter = require('./src/routes/authRoutes');
const msgRouter = require('./src/routes/msgRoutes');
const userRouter = require('./src/routes/userRoutes');
const groupRouter = require('./src/routes/groupRoutes');
const uploadRouter = require('./src/routes/uploadRoutes');
const startArchiveJob = require('./src/jobs/archiveChats');
const geminiRouter = require('./src/routes/geminiRoutes');

const app = express();

app.use(cors());
app.use(helmet());

const cookieParser = require('cookie-parser');

app.use(express.json());
app.use(cookieParser());

app.get("/", (req, res) => {
  res.json({ message: "Welcome to ChatMate", success: true });
});

app.use('/', authRouter);
app.use('/', msgRouter);
app.use('/', userRouter);
app.use('/', uploadRouter);
app.use('/', groupRouter);
app.use('/', geminiRouter);

startArchiveJob();

app.use((req, res) => {
  res.status(404).json({ message: "404 - Route Not Found" });
});


module.exports = app;
