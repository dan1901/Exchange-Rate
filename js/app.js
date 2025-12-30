// API URLs
const PRIMARY_API_URL = 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api';
const FALLBACK_API_URL = 'https://{date}.currency-api.pages.dev';

// Currency configurations
const CURRENCIES = {
    usd: { name: 'USD', color: '#2563eb', label: 'USD (달러)' },
    jpy: { name: 'JPY', color: '#dc2626', label: 'JPY (엔화)', multiplier: 100 },
    eur: { name: 'EUR', color: '#7c3aed', label: 'EUR (유로)' },
    cny: { name: 'CNY', color: '#ea580c', label: 'CNY (위안)' },
    gbp: { name: 'GBP', color: '#059669', label: 'GBP (파운드)' }
};

const MULTI_CURRENCIES = ['usd', 'jpy', 'eur', 'cny', 'gbp'];

// DOM Elements
const loadingEl = document.getElementById('loading');

// Tab elements
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Single currency elements
const baseCurrencySelect = document.getElementById('baseCurrency');
const targetCurrencySelect = document.getElementById('targetCurrency');
const periodSelect = document.getElementById('period');
const fetchBtn = document.getElementById('fetchBtn');
const displayBaseEl = document.getElementById('displayBase');
const displayRateEl = document.getElementById('displayRate');
const displayTargetEl = document.getElementById('displayTarget');
const currentRateEl = document.getElementById('currentRate');
const highRateEl = document.getElementById('highRate');
const lowRateEl = document.getElementById('lowRate');
const changeRateEl = document.getElementById('changeRate');

// Charts
let multiChart = null;
let singleChart = null;

// Format date as YYYY-MM-DD
function formatDate(date) {
    return date.toISOString().split('T')[0];
}

// Get dates for the specified period
function getDateRange(days) {
    const dates = [];
    const today = new Date();

    for (let i = days - 1; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(today.getDate() - i);
        dates.push(formatDate(date));
    }

    return dates;
}

// Fetch exchange rate with fallback
async function fetchRate(date, baseCurrency) {
    const primaryUrl = `${PRIMARY_API_URL}@${date}/v1/currencies/${baseCurrency}.json`;
    const fallbackUrl = `${FALLBACK_API_URL.replace('{date}', date)}/v1/currencies/${baseCurrency}.json`;

    try {
        const response = await fetch(primaryUrl);
        if (!response.ok) throw new Error('Primary API failed');
        return await response.json();
    } catch (error) {
        console.warn(`Primary API failed for ${date}, trying fallback...`);
        try {
            const response = await fetch(fallbackUrl);
            if (!response.ok) throw new Error('Fallback API failed');
            return await response.json();
        } catch (fallbackError) {
            console.error(`Failed to fetch data for ${date}`);
            return null;
        }
    }
}

// Fetch exchange rates for date range
async function fetchRates(baseCurrency, targetCurrencies, days) {
    const dates = getDateRange(days);
    const results = {};

    // Initialize results
    targetCurrencies.forEach(currency => {
        results[currency] = [];
    });

    // Fetch in batches
    const batchSize = 7;
    for (let i = 0; i < dates.length; i += batchSize) {
        const batch = dates.slice(i, i + batchSize);
        const batchResults = await Promise.all(
            batch.map(date => fetchRate(date, baseCurrency))
        );

        batchResults.forEach((data, index) => {
            const date = batch[index];
            if (data && data[baseCurrency]) {
                targetCurrencies.forEach(currency => {
                    if (data[baseCurrency][currency] !== undefined) {
                        const multiplier = CURRENCIES[currency]?.multiplier || 1;
                        results[currency].push({
                            date: date,
                            rate: data[baseCurrency][currency] * multiplier
                        });
                    }
                });
            }
        });
    }

    return results;
}

// Format number for display
function formatRate(rate) {
    if (rate >= 1000) {
        return rate.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
    } else if (rate >= 1) {
        return rate.toFixed(4);
    } else {
        return rate.toFixed(8);
    }
}

// Show/hide loading
function setLoading(show) {
    loadingEl.classList.toggle('hidden', !show);
    if (fetchBtn) fetchBtn.disabled = show;
}

// Tab switching
function switchTab(tabId) {
    tabBtns.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
    });
    tabContents.forEach(content => {
        content.classList.toggle('active', content.id === tabId);
    });
}

// ==================== Multi Currency Chart (Overview Tab) ====================

async function loadMultiCurrencyChart() {
    setLoading(true);

    try {
        // Fetch KRW rates for all currencies (14 days)
        // We need to fetch from each currency to KRW
        const dates = getDateRange(14);
        const allRates = {};

        MULTI_CURRENCIES.forEach(currency => {
            allRates[currency] = [];
        });

        // Fetch data for each date
        const batchSize = 7;
        for (let i = 0; i < dates.length; i += batchSize) {
            const batch = dates.slice(i, i + batchSize);
            const batchResults = await Promise.all(
                batch.map(date => fetchRate(date, 'krw'))
            );

            batchResults.forEach((data, index) => {
                const date = batch[index];
                if (data && data['krw']) {
                    MULTI_CURRENCIES.forEach(currency => {
                        if (data['krw'][currency] !== undefined) {
                            // krw to currency rate -> convert to currency to krw
                            const krwToCurrency = data['krw'][currency];
                            const currencyToKrw = 1 / krwToCurrency;
                            const multiplier = CURRENCIES[currency]?.multiplier || 1;
                            allRates[currency].push({
                                date: date,
                                rate: currencyToKrw * multiplier
                            });
                        }
                    });
                }
            });
        }

        // Update currency cards
        updateCurrencyCards(allRates);

        // Update multi chart
        updateMultiChart(allRates);

    } catch (error) {
        console.error('Error loading multi currency data:', error);
    } finally {
        setLoading(false);
    }
}

function updateCurrencyCards(allRates) {
    MULTI_CURRENCIES.forEach(currency => {
        const rates = allRates[currency];
        if (rates.length === 0) return;

        const rateEl = document.getElementById(`rate-${currency}`);
        const changeEl = document.getElementById(`change-${currency}`);

        const current = rates[rates.length - 1].rate;
        const first = rates[0].rate;
        const change = ((current - first) / first) * 100;

        if (rateEl) {
            const suffix = currency === 'jpy' ? ' 원/100엔' : ' 원';
            rateEl.textContent = formatRate(current) + suffix;
        }

        if (changeEl) {
            const changeText = `${change >= 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(2)}%`;
            changeEl.textContent = changeText;
            changeEl.className = 'card-change ' + (change >= 0 ? 'positive' : 'negative');
        }
    });
}

function updateMultiChart(allRates) {
    const ctx = document.getElementById('multiChart');
    if (!ctx) return;

    // Get labels from first currency that has data
    const firstCurrency = MULTI_CURRENCIES.find(c => allRates[c].length > 0);
    if (!firstCurrency) return;

    const labels = allRates[firstCurrency].map(r => {
        const date = new Date(r.date);
        return `${date.getMonth() + 1}/${date.getDate()}`;
    });

    // Normalize data for comparison (percentage change from first day)
    const datasets = MULTI_CURRENCIES.map(currency => {
        const rates = allRates[currency];
        if (rates.length === 0) return null;

        const baseRate = rates[0].rate;
        const normalizedData = rates.map(r => ((r.rate - baseRate) / baseRate) * 100);

        return {
            label: CURRENCIES[currency].label,
            data: normalizedData,
            borderColor: CURRENCIES[currency].color,
            backgroundColor: CURRENCIES[currency].color + '20',
            borderWidth: 2,
            fill: false,
            tension: 0.3,
            pointRadius: 3,
            pointHoverRadius: 5
        };
    }).filter(d => d !== null);

    if (multiChart) {
        multiChart.destroy();
    }

    multiChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: datasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const value = context.raw;
                            return `${context.dataset.label}: ${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    },
                    ticks: {
                        callback: function(value) {
                            return value.toFixed(1) + '%';
                        }
                    }
                }
            }
        }
    });
}

// ==================== Single Currency Chart (Compare Tab) ====================

async function loadSingleCurrencyChart() {
    const baseCurrency = baseCurrencySelect.value;
    const targetCurrency = targetCurrencySelect.value;
    const days = parseInt(periodSelect.value);

    if (baseCurrency === targetCurrency) {
        alert('기준 통화와 대상 통화가 같습니다. 다른 통화를 선택해주세요.');
        return;
    }

    setLoading(true);

    try {
        const results = await fetchRates(baseCurrency, [targetCurrency], days);
        const rates = results[targetCurrency];

        if (rates.length === 0) {
            alert('환율 데이터를 가져오지 못했습니다. 잠시 후 다시 시도해주세요.');
            return;
        }

        updateSingleChart(rates, baseCurrency, targetCurrency);
        updateSingleInfoPanel(rates, baseCurrency, targetCurrency);
    } catch (error) {
        console.error('Error fetching single currency data:', error);
        alert('오류가 발생했습니다. 잠시 후 다시 시도해주세요.');
    } finally {
        setLoading(false);
    }
}

function updateSingleChart(rates, baseCurrency, targetCurrency) {
    const ctx = document.getElementById('singleChart');
    if (!ctx) return;

    const labels = rates.map(r => {
        const date = new Date(r.date);
        return `${date.getMonth() + 1}/${date.getDate()}`;
    });
    const data = rates.map(r => r.rate);

    if (singleChart) {
        singleChart.destroy();
    }

    singleChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: `${baseCurrency.toUpperCase()} → ${targetCurrency.toUpperCase()}`,
                data: data,
                borderColor: '#2563eb',
                backgroundColor: 'rgba(37, 99, 235, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.3,
                pointRadius: rates.length > 30 ? 0 : 3,
                pointHoverRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: 'index'
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `환율: ${formatRate(context.raw)}`;
                        }
                    }
                }
            },
            scales: {
                x: {
                    grid: {
                        display: false
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(0, 0, 0, 0.05)'
                    }
                }
            }
        }
    });
}

function updateSingleInfoPanel(rates, baseCurrency, targetCurrency) {
    if (rates.length === 0) {
        displayRateEl.textContent = '-';
        currentRateEl.textContent = '-';
        highRateEl.textContent = '-';
        lowRateEl.textContent = '-';
        changeRateEl.textContent = '-';
        return;
    }

    const values = rates.map(r => r.rate);
    const current = values[values.length - 1];
    const first = values[0];
    const high = Math.max(...values);
    const low = Math.min(...values);
    const change = ((current - first) / first) * 100;

    // Update display
    displayBaseEl.textContent = `1 ${baseCurrency.toUpperCase()}`;
    displayRateEl.textContent = formatRate(current);
    displayTargetEl.textContent = targetCurrency.toUpperCase();

    currentRateEl.textContent = formatRate(current);
    highRateEl.textContent = formatRate(high);
    lowRateEl.textContent = formatRate(low);

    const changeText = `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
    changeRateEl.textContent = changeText;
    changeRateEl.className = 'value ' + (change >= 0 ? 'positive' : 'negative');
}

// ==================== Event Listeners ====================

// Tab switching
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
    });
});

// Single currency fetch
if (fetchBtn) {
    fetchBtn.addEventListener('click', loadSingleCurrencyChart);
}

// ==================== Initialize ====================

document.addEventListener('DOMContentLoaded', () => {
    // Load multi currency chart on page load
    loadMultiCurrencyChart();
});
