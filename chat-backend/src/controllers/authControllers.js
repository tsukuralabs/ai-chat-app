// bcrypt for hashing the password
const bcrypt = require('bcryptjs');
const User = require('../models/userModels');
const { validateSignUpData } = require('../helpers/authValidations');
const generateJwtToken = require('../services/tokenService');
const sequelize = require('../config/db');

const signup = async (req, res) => {

    try {
        validateSignUpData(req);

        const { fullName, emailId, phoneNumber, password } = req.body;

        const normalizedEmail = emailId.trim().toLowerCase();

        const existingUser = await User.findOne({
            where: { emailId: normalizedEmail },
        });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "User already exists."
            });
        };

        //? hashed the password using bcrypt + salt rounds
        const hashedPassword = await bcrypt.hash(password, 10);

        // Create user inside a database transaction
        const newUser = await sequelize.transaction(
            async (transaction) => {
                
                const user = await User.create({
                    fullName,
                    emailId: normalizedEmail,
                    phoneNumber,
                    password: hashedPassword,
                }, 
                { transaction });

                return user;
            }
        );

        // genertae an jwt token after successfull commit.
        const token = generateJwtToken(newUser.id);

        return res.status(201).json({
            success: true,
            message: "User registered successfully.",
            token,
            user: {
                id: newUser.id,
                fullName: newUser.fullName,
                emailId: newUser.emailId
            }
        });

    } catch (err) {
        console.log("Signup Error:", err);
        return res.status(500).json({
            success: false,
            message: "Internal server error during signup.",
        });
    }
};

const login = async (req, res) => {

    try {
        const { emailId, password } = req.body;

        if (!emailId || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        };

        if (typeof emailId !== 'string' || typeof password !== 'string') {
            return res.status(400).json({
                message: "Email and password must be strings."
            });
        };

        const normalizedEmail = emailId.trim().toLowerCase();

        if (!normalizedEmail) {
            return res.status(400).json({
                message: "Email cannot be empty."
            });
        };

        const user = await User.findOne({
            where: { emailId: normalizedEmail },
        });

        if (!user) {
            return res.status(401).json({ message: "Invalid credentials" });
        };

        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        };
        
        const token = generateJwtToken(user.id);

        return res.status(200).json({
            message: "Login successful",
            token,
        });

    } catch (err) {
        console.log("Login Error:", err);
        
        return res.status(500).json({
            message: "Internal server error during login."
        });
    }
};

module.exports = {
    signup,
    login,
};