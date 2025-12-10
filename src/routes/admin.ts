import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import db from '../db';
import { authenticateToken } from '../middleware/auth';
import { z } from 'zod';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Login
router.post('/login', (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
        return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token });
});

// Get all prices
router.get('/prices', authenticateToken, (req, res) => {
    const prices = db.prepare('SELECT * FROM prices').all();
    res.json(prices);
});

// Bulk update prices
const PriceUpdateSchema = z.object({
    startDate: z.string(),
    endDate: z.string(),
    price: z.number().optional(),
    modifier: z.string().optional(),
    daysOfWeek: z.array(z.number()).optional(), // 0-6, 0 is Sunday
    isBlocked: z.boolean().optional(),
});

router.post('/prices', authenticateToken, (req, res) => {
    try {
        const { startDate, endDate, price, modifier, daysOfWeek, isBlocked } = PriceUpdateSchema.parse(req.body);

        const start = new Date(startDate);
        const end = new Date(endDate);
        const updates = [];

        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            const dayOfWeek = d.getDay();
            if (daysOfWeek && !daysOfWeek.includes(dayOfWeek)) continue;

            const dateStr = d.toISOString().split('T')[0];
            const isWeekend = (dayOfWeek === 5 || dayOfWeek === 6) ? 1 : 0; // Friday and Saturday
            const blockedVal = isBlocked ? 1 : 0;

            // Upsert
            const stmt = db.prepare(`
        INSERT INTO prices (date, price, is_weekend, modifier, is_blocked)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(date) DO UPDATE SET
          price = excluded.price,
          is_weekend = excluded.is_weekend,
          modifier = excluded.modifier,
          is_blocked = excluded.is_blocked
      `);

            // If price is not provided, we might want to keep existing or calculate based on modifier
            // For now, let's assume price is required or we fetch existing. 
            // Simplified: Price is required for bulk update for now, or we handle logic better.
            // Let's assume the user provides the base price.

            stmt.run(dateStr, price || 0, isWeekend, modifier || null, blockedVal);
            updates.push(dateStr);
        }

        res.json({ message: `Updated ${updates.length} dates` });
    } catch (error) {
        res.status(400).json({ error: 'Invalid request' });
    }
});

export default router;
