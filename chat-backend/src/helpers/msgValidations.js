const validateSendMsg = (req) => {

    const { message } = req.body;

    if (!message) {
        throw new Error('Invalid msg credentials');
    }

};

module.exports = {
    validateSendMsg
};
