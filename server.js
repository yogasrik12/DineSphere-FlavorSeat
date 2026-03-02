const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bodyParser = require("body-parser");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
const PORT = 3000;
const SECRET_KEY = "your_secret_key";
const MONGO_URI = "mongodb://127.0.0.1:27017/restaurant-system";

// Middleware
app.use(cors());
app.use(bodyParser.json());

// MongoDB Connection
mongoose.connect(MONGO_URI)
    .then(() => console.log("✅ MongoDB Connected"))
    .catch(err => console.error("❌ MongoDB Connection Error:", err));

// User Schema
const UserSchema = new mongoose.Schema({
    username: { type: String, required: true },
    password: { type: String, required: true },
});
const User = mongoose.model("User", UserSchema);

// Order Schema
const OrderSchema = new mongoose.Schema({
    username: { type: String, required: true },
    items: { type: [String], required: true },
    total: { type: Number, required: true },
    createdAt: { type: Date, default: Date.now }
});
const Order = mongoose.model("Order", OrderSchema);

// Authentication Middleware
function authenticateToken(req, res, next) {
    const token = req.headers["authorization"];
    if (!token) return res.status(401).json({ success: false, message: "Access denied. No token provided." });

    try {
        const decoded = jwt.verify(token.split(" ")[1], SECRET_KEY);
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({ success: false, message: "Invalid token!" });
    }
}
// Register User
app.post("/register", async (req, res) => {
    try {
        const { username, password } = req.body;
        console.log("Received registration:", req.body);

        if (!username || !password) {
            console.log("Missing username or password");
            return res.status(400).json({ success: false, message: "Username and password required!" });
        }

        const existingUser = await User.findOne({ username });
        if (existingUser) {
            console.log("Username already exists:", username);
            return res.status(400).json({ success: false, message: "Username already taken!" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ username, password: hashedPassword });

        await newUser.save();
        console.log("User saved in DB:", newUser);

        res.json({ success: true, message: "User registered successfully!" });
    } catch (error) {
        console.error("Registration error:", error);
        res.status(500).json({ success: false, message: "Server error!" });
    }
});
// Dish Schema
const dishSchema = new mongoose.Schema({
    name: String,
    price: Number,
    vegan: Boolean,
    glutenFree: Boolean,
    lowCarb: Boolean,
    allergens: [String]
});

const Dish = mongoose.model("Dish", dishSchema);

// API to get filtered dishes
app.get("/api/dishes", async (req, res) => {
    const { vegan, glutenFree, lowCarb } = req.query;

    let query = {};
    if (vegan === "true") query.vegan = true;
    if (glutenFree === "true") query.glutenFree = true;
    if (lowCarb === "true") query.lowCarb = true;

    try {
        const dishes = await Dish.find(query);
        res.json(dishes);
    } catch (err) {
        res.status(500).json({ error: "Server error" });
    }
});
// Login User
app.post("/login", async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) return res.status(400).json({ success: false, message: "Username and password required!" });

        const user = await User.findOne({ username });
        if (!user) return res.status(400).json({ success: false, message: "User not found!" });

        const isPasswordValid = await bcrypt.compare(password, user.password);
        if (!isPasswordValid) return res.status(401).json({ success: false, message: "Invalid password!" });

        const token = jwt.sign({ username: user.username }, SECRET_KEY, { expiresIn: "1h" });
        res.json({ success: true, message: "Login successful!", token });
    } catch (error) {
        res.status(500).json({ success: false, message: "Server error!" });
    }
});

// Store Order
app.post("/store-order", authenticateToken, async (req, res) => {
    try {
        const { items } = req.body;
        if (!items || items.length === 0) return res.status(400).json({ success: false, message: "No items selected!" });

        const prices = { Burger: 350, Pasta: 250, Sandwich: 200, Biryani: 400 };
        const total = items.reduce((sum, item) => sum + (prices[item] || 0), 0);

        const newOrder = new Order({ username: req.user.username, items, total });
        await newOrder.save();

        res.json({ success: true, message: "Order stored successfully!" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Order storage failed!" });
    }
   
});

// Get Latest Order
app.get("/get-latest-order", authenticateToken, async (req, res) => {
    try {
        const latestOrder = await Order.findOne({ username: req.user.username }).sort({ createdAt: -1 });
        if (!latestOrder) return res.json({ success: false, message: "No orders found!" });

        res.json({ success: true, order: latestOrder });
    } catch (error) {
        res.status(500).json({ success: false, message: "Failed to fetch latest order!" });
    }
});

// Process Payment (Mock)
app.post("/process-payment", authenticateToken, async (req, res) => {
    try {
        res.json({ success: true, message: "Payment processed successfully!" });
    } catch (error) {
        res.status(500).json({ success: false, message: "Payment processing failed!" });
    }
});

// Logout Route
app.post("/logout", (req, res) => {
    res.json({ message: "Logout successful" });
});

// Start Server
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});
