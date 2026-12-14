const { CronJob } = require("cron");
const { Op } = require("sequelize");
const sequelize = require("../config/db");
const { Message, ArchivedChat } = require("../models/associations");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const archiveOldChats = async () => {
  console.log("Running nightly chat archive job...");

  const oneDayAgo = new Date(Date.now() - ONE_DAY_MS);
  const transaction = await sequelize.transaction();

  try {
    const oldChats = await Message.findAll({
      where: {
        createdAt: { [Op.lt]: oneDayAgo },
      },
      raw: true,
      transaction,
    });

    if (oldChats.length === 0) {
      await transaction.commit();
      console.log("No old chats to archive.");
      return;
    }

    await ArchivedChat.bulkCreate(oldChats, { transaction });

    const msgIds = oldChats.map((chat) => chat.msgId);

    await Message.destroy({
      where: {
        msgId: { [Op.in]: msgIds },
      },
      transaction,
    });

    await transaction.commit();
    console.log(`Successfully archived ${oldChats.length} messages.`);
  } catch (error) {
    if (!transaction.finished) {
      await transaction.rollback();
    }
    console.error("Failed to archive chats:", error);
  }
};

const startArchiveJob = () => {
  // Runs every night at 2:00 AM server time
  return CronJob.from({
    cronTime: "0 2 * * *",
    onTick: archiveOldChats,
    start: true,
    waitForCompletion: true,
  });
};

module.exports = startArchiveJob;
