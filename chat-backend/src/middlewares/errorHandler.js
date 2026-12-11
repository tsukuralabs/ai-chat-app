const errorHandler = (err, req, res, next) => {
    // Custom operational errors (e.g., from validateSendMsg or services)
    if (err.isOperational && err.statusCode) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
        });
    }

    // Sequelize: foreign key violation
    if (err.name === 'SequelizeForeignKeyConstraintError') {
        return res.status(400).json({
            success: false,
            message: 'Referenced resource does not exist.',
        });
    }

    // Sequelize: unique constraint violation
    if (err.name === 'SequelizeUniqueConstraintError') {
        const field = err.errors?.[0]?.path || 'Resource';
        return res.status(409).json({
            success: false,
            message: `${field} already exists.`,
        });
    }

    // Sequelize: model validation error
    if (err.name === 'SequelizeValidationError') {
        return res.status(400).json({
            success: false,
            message: err.errors?.map((e) => e.message).join(', ') || 'Validation failed.',
        });
    }

    // Unexpected / programmer errors
    console.error('Unhandled error:', err);
    return res.status(500).json({
        success: false,
        message: 'Internal server error.',
    });
};

module.exports = errorHandler;