// DOM & UI Elements
const connectBtn = document.getElementById('connectBtn');
const btText = document.getElementById('bt-text');
const btDot = document.getElementById('bt-dot');
const batteryFill = document.getElementById('battery-fill');
const dateText = document.getElementById('current-date');

// KPIs
const stateCard = document.getElementById('state-card');
const currentState = document.getElementById('current-state');
const tremorVal = document.getElementById('tremor-val');
const zcrVal = document.getElementById('zcr-val');
const fogCount = document.getElementById('fog-count');

// ML Predictor
const probCircle = document.getElementById('prob-circle');
const probText = document.getElementById('prob-text');
const eventFeed = document.getElementById('event-feed');

// Set Date
dateText.innerText = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

// Setup Main Chart
const ctx = document.getElementById('accelChart').getContext('2d');

Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = 'Inter';

// Create a gradient under the line
const gradientX = ctx.createLinearGradient(0, 0, 0, 400);
gradientX.addColorStop(0, 'rgba(52, 211, 153, 0.25)'); // #34d399
gradientX.addColorStop(1, 'rgba(52, 211, 153, 0)');

const accelChart = new Chart(ctx, {
    type: 'line',
    data: {
        labels: Array(50).fill(''),
        datasets: [
            { label: 'Ankle X', borderColor: '#34d399', backgroundColor: gradientX, borderWidth: 2, pointRadius: 0, tension: 0.4, fill: true, data: Array(50).fill(0) },
            { label: 'Ankle Y', borderColor: '#fbbf24', borderWidth: 2, pointRadius: 0, tension: 0.4, fill: false, data: Array(50).fill(0) },
            { label: 'Ankle Z', borderColor: '#cbd5e1', borderWidth: 2, pointRadius: 0, tension: 0.4, fill: false, data: Array(50).fill(0) }
        ]
    },
    options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 150 },
        interaction: { intersect: false, mode: 'index' },
        scales: {
            y: {
                min: -3, max: 3,
                grid: { color: 'rgba(255,255,255,0.05)', drawBorder: false },
                ticks: { padding: 10 }
            },
            x: { grid: { display: false }, ticks: { display: false } }
        },
        plugins: {
            legend: { display: false }, // Custom legend handled in HTML
            tooltip: { enabled: false }
        }
    }
});

function appendLog(msg, type = "system") {
    const time = new Date().toLocaleTimeString('en-US', { hour12: false });
    const template = `
        <div class="event-item ${type}">
            <div class="event-time">${time}</div>
            <div class="event-msg">${msg}</div>
        </div>
    `;
    eventFeed.insertAdjacentHTML('afterbegin', template);
    // Keep max 6 logs
    if (eventFeed.children.length > 7) {
        eventFeed.lastElementChild.remove();
    }
}

// ── SIMULATION ENGINE ──
let isConnected = false;
let simInterval = null;
let totalFogs = 0;
let consecutiveFogs = 0;
let isRecovering = false;
let timeStep = 0;

function updateGauge(prob) {
    const dash = (prob / 100) * 100; // Stroke-dasharray is 100 total
    probCircle.setAttribute('stroke-dasharray', `${dash}, 100`);
    probText.textContent = `${prob.toFixed(0)}%`;

    // Color thresholds matching our exact Random Forest probabilities
    probCircle.className.baseVal = "circle";
    if (prob < 40) probCircle.classList.add('safe');
    else if (prob < 60) probCircle.classList.add('warning');
    else probCircle.classList.add('danger');
}

function startDataStream() {
    let internalClock = 0;

    simInterval = setInterval(() => {
        internalClock += 0.1;

        // 1. Simulate Freezing physics logic
        // Freeze occurs randomly, or resolves after a few seconds
        const rollFOG = Math.random();
        let isFreezingFrame = false;

        if (!isRecovering && rollFOG > 0.95) {
            consecutiveFogs++;
        } else if (consecutiveFogs > 0) {
            consecutiveFogs++;
            if (consecutiveFogs > 15) { // Stop freeze after ~3 seconds
                consecutiveFogs = 0;
                isRecovering = true;
                setTimeout(() => isRecovering = false, 4000); // 4 sec safe period
            }
        }

        // 2. Generate Data based on State
        let targetX, targetY, targetZ;
        let tremorHz, zcrCount, mlProb;

        if (consecutiveFogs > 0) {
            // FOG STATE (High frequency tremor, low forward movement)
            isFreezingFrame = true;
            targetX = Math.sin(internalClock * 15) * 1.5 + (Math.random() * 0.5); // Leg shaking
            targetY = Math.sin(internalClock * 16) * 1.2 + (Math.random() * 0.5);
            targetZ = Math.cos(internalClock * 15) * 1.0;
            tremorHz = (4.5 + Math.random() * 3).toFixed(1); // 4-8Hz
            zcrCount = Math.floor(25 + Math.random() * 10);
            mlProb = Math.min(99, 65 + (consecutiveFogs * 2)); // Confidence rises
        } else {
            // NORMAL WALK (Low frequency, smooth sine waves)
            targetX = Math.sin(internalClock * 3) * 0.8;
            targetY = Math.cos(internalClock * 3) * 0.5;
            targetZ = Math.sin(internalClock * 6) * 0.3;
            tremorHz = (1.2 + Math.random() * 1).toFixed(1); // 1-2Hz
            zcrCount = Math.floor(5 + Math.random() * 4);
            mlProb = Math.max(0, 15 - Math.random() * 10);
        }

        // 3. Update Chart
        accelChart.data.datasets[0].data.shift(); accelChart.data.datasets[0].data.push(targetX);
        accelChart.data.datasets[1].data.shift(); accelChart.data.datasets[1].data.push(targetY);
        accelChart.data.datasets[2].data.shift(); accelChart.data.datasets[2].data.push(targetZ);
        accelChart.update();

        // 4. Update KPIs
        tremorVal.innerText = tremorHz;
        zcrVal.innerText = zcrCount;
        updateGauge(mlProb);

        // 5. ML Decision Logic (Hardware Debouncing logic implemented!)
        // Two consecutive frames > 60% confidence triggers the alarm
        if (isFreezingFrame && consecutiveFogs === 2) {
            stateCard.classList.add('state-freeze');
            currentState.innerText = "FREEZE (FOG)";

            totalFogs++;
            fogCount.innerText = totalFogs;
            appendLog(`Tremor Spiked! FOG onset at ${tremorHz}Hz`, "alert");
        } else if (!isFreezingFrame && stateCard.classList.contains('state-freeze')) {
            stateCard.classList.remove('state-freeze');
            currentState.innerText = "Normal";
            appendLog("Normal gait restored. ML Confidence < 40%", "ml-log");
        }

    }, 200); // 5fps UI update to match the sliding window steps
}

connectBtn.addEventListener('click', () => {
    if (!isConnected) {
        // Connect
        isConnected = true;
        connectBtn.classList.add('connected');
        connectBtn.innerHTML = `<span class="btn-text">Disconnect Base</span><i class="ri-bluetooth-line"></i>`;

        btText.innerText = "Connected";
        btText.style.color = "var(--success)";
        btDot.classList.add("active");

        batteryFill.style.width = "85%";
        batteryFill.style.background = "var(--success)";

        appendLog("BLE GATT Connection established.", "system");
        appendLog("Calibrating 25-Tree TinyML Model...", "ml-log");

        setTimeout(() => {
            appendLog("Inference started on ESP32.", "system");
            startDataStream();
        }, 1500);

    } else {
        // Disconnect
        isConnected = false;
        connectBtn.classList.remove('connected');
        connectBtn.innerHTML = `<span class="btn-text">Connect Device</span><i class="ri-bluetooth-connect-line"></i>`;

        btText.innerText = "Disconnected";
        btText.style.color = "var(--text-secondary)";
        btDot.classList.remove("active");
        batteryFill.style.width = "0%";

        clearInterval(simInterval);
        appendLog("BLE Connection terminated by user.", "system");

        // Reset Gauge
        updateGauge(0);
        tremorVal.innerText = "0.0";
        zcrVal.innerText = "0.0";
        stateCard.classList.remove('state-freeze');
        currentState.innerText = "Standby";

        // Reset Chart
        accelChart.data.datasets.forEach(ds => ds.data = Array(50).fill(0));
        accelChart.update();
    }
});
