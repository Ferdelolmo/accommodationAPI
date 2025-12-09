import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:3001/api';
let token = '';

async function test() {
    console.log('Starting Backend Tests...');

    // 1. Health Check
    const health = await fetch('http://localhost:3001/health').then(r => r.json());
    console.log('Health Check:', health);

    // 2. Login
    const loginRes = await fetch(`${BASE_URL}/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'admin123' })
    });
    const loginData = await loginRes.json();
    if (loginData.token) {
        console.log('Login Successful');
        token = loginData.token;
    } else {
        console.error('Login Failed:', loginData);
        return;
    }

    // 3. Update Prices
    const updateRes = await fetch(`${BASE_URL}/admin/prices`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
            startDate: '2025-01-01',
            endDate: '2025-01-31',
            price: 100,
            modifier: 'standard',
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6]
        })
    });
    console.log('Update Prices:', await updateRes.json());

    // 4. Get Prices
    const pricesRes = await fetch(`${BASE_URL}/admin/prices`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    const prices = await pricesRes.json();
    console.log(`Fetched ${prices.length} price entries`);

    // 5. Public Availability
    const availRes = await fetch(`${BASE_URL}/availability?start=2025-01-01&end=2025-01-05`);
    const avail = await availRes.json();
    console.log('Public Availability (first 5 days):', avail);
}

test().catch(console.error);
