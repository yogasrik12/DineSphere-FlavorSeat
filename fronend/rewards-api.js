const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');

// Define schemas
const userRewardSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    points: { type: Number, default: 0 },
    level: { type: String, default: 'Bronze' },
    rewardsRedeemed: [{
        rewardId: String,
        redeemedAt: Date,
        code: String
    }],
    quizCompleted: { type: Boolean, default: false },
    quizScore: { type: Number, default: 0 }
});

const rewardSchema = new mongoose.Schema({
    name: String,
    pointsRequired: Number,
    description: String,
    active: { type: Boolean, default: true },
    discountCode: String
});

const tableSchema = new mongoose.Schema({
    tableNumber: Number,
    seats: Number,
    location: String,
    status: { type: String, enum: ['available', 'reserved', 'occupied'], default: 'available' },
    type: String,
    reservedBy: String,
    reservationTime: Date
});

const quizSchema = new mongoose.Schema({
    question: String,
    options: [String],
    correctAnswer: Number,
    points: Number,
    active: { type: Boolean, default: true }
});

// Create models
const UserReward = mongoose.model('UserReward', userRewardSchema);
const Reward = mongoose.model('Reward', rewardSchema);
const Table = mongoose.model('Table', tableSchema);
const Quiz = mongoose.model('Quiz', quizSchema);

// Routes

// Get user rewards info
router.get('/user/:userId/rewards', async (req, res) => {
    try {
        const userReward = await UserReward.findOne({ userId: req.params.userId });
        if (!userReward) {
            return res.status(404).json({ message: 'User not found' });
        }
        res.json(userReward);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Add points from order
router.post('/user/:userId/add-points', async (req, res) => {
    try {
        const { points, orderId } = req.body;
        const userReward = await UserReward.findOneAndUpdate(
            { userId: req.params.userId },
            { $inc: { points: points } },
            { new: true, upsert: true }
        );
        
        // Check for level upgrade
        const newLevel = calculateLevel(userReward.points + points);
        if (newLevel !== userReward.level) {
            userReward.level = newLevel;
            await userReward.save();
        }
        
        res.json({
            success: true,
            points: userReward.points,
            level: userReward.level
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Redeem a reward
router.post('/user/:userId/redeem', async (req, res) => {
    try {
        const { rewardId } = req.body;
        const userReward = await UserReward.findOne({ userId: req.params.userId });
        const reward = await Reward.findById(rewardId);
        
        if (!userReward || !reward) {
            return res.status(404).json({ message: 'User or reward not found' });
        }
        
        if (userReward.points < reward.pointsRequired) {
            return res.status(400).json({ message: 'Not enough points' });
        }
        
        // Generate unique code
        const redemptionCode = `GH${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).substr(2, 3).toUpperCase()}`;
        
        // Update user points and add to redeemed rewards
        userReward.points -= reward.pointsRequired;
        userReward.rewardsRedeemed.push({
            rewardId: rewardId,
            redeemedAt: new Date(),
            code: redemptionCode
        });
        
        await userReward.save();
        
        res.json({
            success: true,
            points: userReward.points,
            redemptionCode: redemptionCode,
            rewardName: reward.name
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Get all available rewards
router.get('/rewards', async (req, res) => {
    try {
        const rewards = await Reward.find({ active: true });
        res.json(rewards);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Get all tables
router.get('/tables', async (req, res) => {
    try {
        const tables = await Table.find();
        res.json(tables);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Reserve a table
router.post('/tables/:tableId/reserve', async (req, res) => {
    try {
        const { userId, reservationTime } = req.body;
        const table = await Table.findById(req.params.tableId);
        
        if (!table) {
            return res.status(404).json({ message: 'Table not found' });
        }
        
        if (table.status !== 'available') {
            return res.status(400).json({ message: 'Table is not available' });
        }
        
        table.status = 'reserved';
        table.reservedBy = userId;
        table.reservationTime = reservationTime || new Date();
        
        await table.save();
        
        // Add points for reservation
        const userReward = await UserReward.findOneAndUpdate(
            { userId: userId },
            { $inc: { points: 50 } },
            { new: true, upsert: true }
        );
        
        res.json({
            success: true,
            table: table,
            pointsEarned: 50,
            totalPoints: userReward.points
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Get quiz questions
router.get('/quiz', async (req, res) => {
    try {
        const questions = await Quiz.find({ active: true }).limit(5);
        res.json(questions);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Submit quiz answers
router.post('/quiz/submit', async (req, res) => {
    try {
        const { userId, answers } = req.body;
        
        // Calculate score
        let score = 0;
        const results = [];
        
        for (const answer of answers) {
            const question = await Quiz.findById(answer.questionId);
            if (question && question.correctAnswer === answer.selectedAnswer) {
                score++;
                results.push({ questionId: answer.questionId, correct: true });
            } else {
                results.push({ questionId: answer.questionId, correct: false });
            }
        }
        
        // Calculate points earned (10 points per correct answer)
        const pointsEarned = score * 10;
        
        // Update user rewards
        const userReward = await UserReward.findOneAndUpdate(
            { userId: userId },
            { 
                $inc: { points: pointsEarned },
                quizCompleted: true,
                quizScore: score
            },
            { new: true, upsert: true }
        );
        
        res.json({
            success: true,
            score: score,
            totalQuestions: answers.length,
            pointsEarned: pointsEarned,
            totalPoints: userReward.points,
            results: results
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// Helper function to calculate user level
function calculateLevel(points) {
    if (points >= 5000) return 'Platinum';
    if (points >= 2000) return 'Gold';
    if (points >= 1000) return 'Silver';
    return 'Bronze';
}

module.exports = router;