import express from 'express';
import db from '../db';
import fetch from 'node-fetch';
import ICAL from 'ical.js';

const router = express.Router();

const CALENDAR_URLS = {
    'deluxe': 'https://ical.booking.com/v1/export?t=6a508e72-47b8-441e-ab73-221ae38f7f5b',
    'suite': 'https://ical.booking.com/v1/export?t=434277a1-8068-4518-b3d6-4699fcb96435'
};

// Helper to format date as YYYY-MM-DD
const formatDateKey = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

router.get('/', async (req, res) => {
    try {
        const { start, end } = req.query;

        // 1. Fetch Prices from DB
        const prices = db.prepare('SELECT * FROM prices').all();
        const priceMap = new Map(prices.map((p: any) => [p.date, p]));

        // 2. Fetch Availability from Booking.com
        const calendarIds = Object.keys(CALENDAR_URLS);
        const bookedDatesPerCalendar: Record<string, Set<string>> = {};

        await Promise.all(calendarIds.map(async (id) => {
            bookedDatesPerCalendar[id] = new Set<string>();
            try {
                const url = CALENDAR_URLS[id as keyof typeof CALENDAR_URLS];
                const response = await fetch(url);
                if (!response.ok) throw new Error(`Failed to fetch ${id}`);

                const icalData = await response.text();
                const jcalData = ICAL.parse(icalData);
                const comp = new ICAL.Component(jcalData);
                const vevents = comp.getAllSubcomponents('vevent');

                if (vevents) {
                    vevents.forEach((vevent: any) => {
                        const event = new ICAL.Event(vevent);
                        const startDate = event.startDate.toJSDate();
                        const endDate = event.endDate.toJSDate();

                        for (let d = new Date(startDate); d < endDate; d.setDate(d.getDate() + 1)) {
                            bookedDatesPerCalendar[id].add(formatDateKey(d));
                        }
                    });
                }
            } catch (err) {
                console.error(`Error fetching/parsing calendar ${id}:`, err);
                // If fetch fails, we might assume it's NOT booked or handle error. 
                // For safety, maybe assume booked? Or just log. 
                // Let's assume not booked if fail, but log error.
            }
        }));

        // 3. Generate Result
        const startDate = start ? new Date(String(start)) : new Date();
        const endDate = end ? new Date(String(end)) : new Date(startDate.getTime() + 365 * 24 * 60 * 60 * 1000); // Default 365 days

        const result = [];
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const dateStr = formatDateKey(d);
            const priceData = priceMap.get(dateStr);

            // Check availability: Available if AT LEAST ONE calendar is free.
            // So Booked if ALL calendars are booked.
            const isDeluxeBooked = bookedDatesPerCalendar['deluxe'].has(dateStr);
            const isSuiteBooked = bookedDatesPerCalendar['suite'].has(dateStr);

            // Logic: "if the apartment is available (any of the 2), then we should show up the price"
            // So if (Deluxe is Free) OR (Suite is Free) -> Available.
            let isAvailable = !isDeluxeBooked || !isSuiteBooked;

            // Manual Block Override
            if (priceData && priceData.is_blocked) {
                isAvailable = false;
            }

            let finalPrice = 100; // Default base price
            let isWeekend = (d.getDay() === 5 || d.getDay() === 6);

            if (priceData) {
                finalPrice = priceData.price;
            } else {
                if (isWeekend) finalPrice = 120;
            }

            result.push({
                date: dateStr,
                available: isAvailable,
                websitePrice: finalPrice,
                isWeekend
            });
        }

        res.json(result);
    } catch (error) {
        console.error('Error fetching availability:', error);
        res.status(500).json({ error: 'Failed to fetch availability' });
    }
});

export default router;
