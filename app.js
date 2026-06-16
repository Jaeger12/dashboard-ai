// app.js
let rawData = [];
let filteredData = [];
let charts = {};
let currentPage = 'page-1';
let detectedAnomaly = null;

const formatCurrency = (val) => {
    if (Math.abs(val) >= 1000000) {
        const millions = val / 1000000;
        return 'Rp ' + millions.toLocaleString('id-ID', { maximumFractionDigits: 2 }) + ' Jt';
    }
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(val);
};
const formatNumber = (val) => new Intl.NumberFormat('id-ID').format(val);

document.addEventListener('DOMContentLoaded', () => {
    console.log("DOM ready. Checking dependencies...");
    console.log("Papa:", typeof Papa !== 'undefined' ? "✓" : "✗");
    console.log("Chart:", typeof Chart !== 'undefined' ? "✓" : "✗");
    
    setupTabSwitching();
    loadCSVData();
    
    // Initialize Google Charts
    if (typeof google !== 'undefined') {
        google.charts.load('current', {
            'packages':['geochart'],
        });
        google.charts.setOnLoadCallback(() => {
            window.isGoogleChartsReady = true;
            console.log("Google Charts ready");
            if (filteredData && filteredData.length > 0) {
                renderAll();
            }
        });
    } else {
        console.warn("Google Charts library not found");
    }
});

function setupTabSwitching() {
    try {
        const navBtns = document.querySelectorAll('.nav-btn');
        const sections = document.querySelectorAll('.page-view');

        navBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                navBtns.forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');

                const targetId = e.currentTarget.getAttribute('data-target');
                sections.forEach(sec => sec.classList.add('hidden'));
                const targetSection = document.getElementById(targetId);
                if (targetSection) targetSection.classList.remove('hidden');

                currentPage = targetId;

                Object.values(charts).forEach(chart => {
                    if (chart && typeof chart.resize === 'function') {
                        chart.resize();
                    }
                });

                if (window.AIInsight) {
                    window.AIInsight.generatePageInsight(targetId, filteredData);
                    if (window.AIInsight.generatePageStory) {
                        window.AIInsight.generatePageStory(targetId, filteredData);
                    }
                }
            });
        });

        const filterStartDate = document.getElementById('filter-start-date');
        const filterEndDate = document.getElementById('filter-end-date');
        const filterRegion = document.getElementById('filter-region');
        
        if (filterStartDate) filterStartDate.addEventListener('change', applyFilters);
        if (filterEndDate) filterEndDate.addEventListener('change', applyFilters);
        if (filterRegion) filterRegion.addEventListener('change', applyFilters);

        // Transaction Detail page elements (removed)
        const liveSearch = document.getElementById('live-search');
        const btnPrev = document.getElementById('btn-prev');
        const btnNext = document.getElementById('btn-next');
        const btnExport = document.getElementById('btn-export');
        
        if (liveSearch) liveSearch.addEventListener('input', () => { currentTablePage = 1; renderTransactionTable(); });
        if (btnPrev) btnPrev.addEventListener('click', () => changePage(-1));
        if (btnNext) btnNext.addEventListener('click', () => changePage(1));
        if (btnExport) btnExport.addEventListener('click', exportToCSV);
        
        console.log("setupTabSwitching completed successfully");
    } catch (e) {
        console.error("Error in setupTabSwitching:", e);
    }
}

function setupAnomalyTabs() {
    // Setup tab switching for anomaly section
    const tabBtns = document.querySelectorAll('.anomaly-tab-btn');
    const tabContents = document.querySelectorAll('.anomaly-tab-content');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetTab = btn.getAttribute('data-tab');
            
            // Remove active class from all tabs and contents
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            // Add active class to clicked tab and corresponding content
            btn.classList.add('active');
            const targetContent = document.getElementById(targetTab);
            if (targetContent) {
                targetContent.classList.add('active');
            }
        });
    });
}

function loadCSVData() {
    console.log("Starting CSV load from: Sales_BY_Category_202606040914-1.csv");
    
    Papa.parse("Sales_BY_Category_202606040914-1.csv", {
        download: true,
        header: true,
        dynamicTyping: false, // Don't auto-convert to avoid issues
        skipEmptyLines: true,
        complete: function (results) {
            try {
                console.log("CSV parse complete. Rows:", results.data.length, "Errors:", results.errors);
                
                if (results.errors && results.errors.length > 0) {
                    console.error("CSV parsing errors:", results.errors);
                }
                
                if (!results.data || results.data.length === 0) {
                    console.error("No data in CSV");
                    return;
                }
            
            rawData = results.data.map((row, idx) => {
                let dDate = row['OrderDate'] || row['Order Date'];
                return {
                    ...row,
                    OrderDateParsed: new Date(dDate),
                    Sales: Number(row.Sales) || 0,
                    Profit: Number(row.Profit) || 0,
                    Quantity: Number(row.Qty || row.Quantity) || 0,
                    Discount: Number(row.Discount) || 0,
                    Region: row.CountryRegion || row.Region || 'Unknown',
                    CustomerName: row.CustomerName || row['Customer Name'] || 'Unknown',
                    ProductName: row.ProductName || row['Product Name'] || 'Unknown',
                    SubCategory: row.SubCategory || row['Sub-Category'] || 'Unknown',
                    Province: row.Province || row.StateProvince || 'Unknown',
                    Category: row.Category || 'Unknown',
                    Segment: row.Segment || 'Unknown'
                };
            });

            console.log("Data mapped:", rawData.length, "records");
            console.log("Sample row:", rawData[0]);
            
            populateFilters();
            filteredData = [...rawData];
            console.log("Filters populated. Ready to render.");
            renderAll();
            } catch (e) {
                console.error("Error in CSV complete callback:", e);
            }
        },
        error: function (error) {
            console.error("CSV loading error:", error);
        }
    });
}

function populateFilters() {
    const regions = [...new Set(rawData.map(d => d.Region).filter(Boolean))].sort();
    const regionSelect = document.getElementById('filter-region');
    if (regionSelect) {
        regions.forEach(r => {
            const opt = document.createElement('option');
            opt.value = r;
            opt.textContent = r;
            regionSelect.appendChild(opt);
        });
    }

    const dates = rawData.map(d => d.OrderDateParsed).filter(d => !isNaN(d));
    if (dates.length > 0) {
        const minDate = new Date(Math.min(...dates)).toISOString().split('T')[0];
        const maxDate = new Date(Math.max(...dates)).toISOString().split('T')[0];
        const startDateEl = document.getElementById('filter-start-date');
        const endDateEl = document.getElementById('filter-end-date');
        if (startDateEl) startDateEl.value = minDate;
        if (endDateEl) endDateEl.value = maxDate;
    }
}

function applyFilters() {
    const startDateEl = document.getElementById('filter-start-date');
    const endDateEl = document.getElementById('filter-end-date');
    const regionEl = document.getElementById('filter-region');
    
    if (!startDateEl || !endDateEl || !regionEl) return;
    
    const startDate = new Date(startDateEl.value);
    const endDate = new Date(endDateEl.value);
    const region = regionEl.value;

    filteredData = rawData.filter(d => {
        const dDate = d.OrderDateParsed;
        const passDate = (!isNaN(startDate) ? dDate >= startDate : true) &&
            (!isNaN(endDate) ? dDate <= endDate : true);
        const passRegion = region === 'All' || d.Region === region;
        return passDate && passRegion;
    });

    renderAll();
}

function renderAll() {
    console.log("renderAll() called. filteredData length:", filteredData.length);
    
    if (!filteredData || filteredData.length === 0) {
        console.warn("No data to render");
        return;
    }
    
    renderKPIs();
    renderPage1Charts();
    renderPage2Charts();
    renderPage3Charts();
    renderPage4Charts();
    renderTransactionTable();

    if (window.AIInsight) {
        window.AIInsight.generatePageInsight(currentPage, filteredData);
        if (window.AIInsight.generatePageStory) {
            window.AIInsight.generatePageStory(currentPage, filteredData);
        }
    }
}

function renderKPIs() {
    const totalSales = filteredData.reduce((sum, d) => sum + d.Sales, 0);
    const totalProfit = filteredData.reduce((sum, d) => sum + d.Profit, 0);
    const totalQty = filteredData.reduce((sum, d) => sum + d.Quantity, 0);
    const aov = filteredData.length > 0 ? totalSales / filteredData.length : 0;

    const kpiSales = document.getElementById('kpi-sales');
    const kpiProfit = document.getElementById('kpi-profit');
    const kpiQty = document.getElementById('kpi-qty');
    const kpiAov = document.getElementById('kpi-aov');
    
    if (kpiSales) kpiSales.textContent = formatCurrency(totalSales);
    if (kpiProfit) kpiProfit.textContent = formatCurrency(totalProfit);
    if (kpiQty) kpiQty.textContent = formatNumber(totalQty);
    if (kpiAov) kpiAov.textContent = formatCurrency(aov);
}

function createOrUpdateChart(chartId, config) {
    const canvas = document.getElementById(chartId);
    if (!canvas) {
        console.warn("Chart canvas not found:", chartId);
        return;
    }
    try {
        const ctx = canvas.getContext('2d');
        if (charts[chartId]) {
            charts[chartId].destroy();
        }
        
        // Add gradient plugin
        const gradientPlugin = {
            id: 'gradientPlugin',
            afterDatasetsDraw(chart) {
                chart.data.datasets.forEach((dataset, datasetIndex) => {
                    // Skip if already processed or no backgroundColor
                    if (!dataset.backgroundColor || typeof dataset.backgroundColor === 'object') return;
                    
                    const meta = chart.getDatasetMeta(datasetIndex);
                    if (!meta.data || !meta.data.length) return;
                    
                    if (chart.config.type === 'bar') {
                        // For bar charts - create dramatic gradient from color to transparent black
                        const gradient = ctx.createLinearGradient(0, 0, 0, chart.chartArea.bottom);
                        const color = dataset.backgroundColor;
                        
                        // Extract RGB values from color string
                        const colorStop1 = color; // Full color at top
                        const colorStop2 = color.replace(/[\d.]+\)/, '0.3)'); // Semi-transparent middle
                        const colorStop3 = 'rgba(0, 0, 0, 0)'; // Complete transparent at bottom
                        
                        gradient.addColorStop(0, colorStop1);
                        gradient.addColorStop(0.5, colorStop2);
                        gradient.addColorStop(1, colorStop3);
                        
                        dataset.backgroundColor = gradient;
                    } else if (chart.config.type === 'line') {
                        // For line charts - gradient fill from color to transparent
                        const gradient = ctx.createLinearGradient(0, 0, 0, chart.chartArea.bottom);
                        const color = dataset.backgroundColor || 'rgba(6, 182, 212, 0.3)';
                        
                        gradient.addColorStop(0, color);
                        gradient.addColorStop(0.4, color.replace(/[\d.]+\)/, '0.2)'));
                        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
                        
                        dataset.backgroundColor = gradient;
                    }
                });
            }
        };
        
        if (!config.plugins) config.plugins = {};
        config.plugins.gradientPlugin = gradientPlugin;
        
        charts[chartId] = new Chart(ctx, config);
        console.log("Chart rendered:", chartId);
    } catch (e) {
        console.error("Error rendering chart", chartId, ":", e);
    }
}

function renderPage1Charts() {
    // Monthly Trend
    const monthlyData = {};
    filteredData.forEach(d => {
        if (isNaN(d.OrderDateParsed)) return;
        const monthYear = d.OrderDateParsed.toISOString().substring(0, 7);
        monthlyData[monthYear] = (monthlyData[monthYear] || 0) + d.Sales;
    });

    const labelsMonthly = Object.keys(monthlyData).sort();
    const dataMonthly = labelsMonthly.map(k => monthlyData[k]);

    // Anomaly Detection
    const mean = dataMonthly.reduce((a, b) => a + b, 0) / (dataMonthly.length || 1);
    const stdDev = Math.sqrt(dataMonthly.reduce((sq, n) => sq + Math.pow(n - mean, 2), 0) / (dataMonthly.length || 1));
    const threshold = mean + (2 * stdDev);

    let anomalyPoints = [];
    const pointColors = dataMonthly.map((val, idx) => {
        if (val > threshold && val > 0) {
            anomalyPoints.push({ month: labelsMonthly[idx], sales: val, diff: val - mean });
            return '#ef4444';
        }
        return 'rgba(168, 85, 247, 1)';
    });

    const pointRadii = dataMonthly.map(val => val > threshold ? 8 : 4);

    // === 1. MoM Revenue Spikes ===
    const momAnomalies = [];
    for (let i = 1; i < labelsMonthly.length; i++) {
        const prev = dataMonthly[i - 1];
        const curr = dataMonthly[i];
        if (prev > 0) {
            const momPct = ((curr - prev) / prev * 100);
            if (momPct >= 100) {
                momAnomalies.push({ month: labelsMonthly[i], sales: curr, prevSales: prev, momPct });
            }
        }
    }
    momAnomalies.sort((a, b) => b.momPct - a.momPct);

    // === 2. Profit Margin Anomalies by Sub-Category ===
    const subCatMap = {};
    filteredData.forEach(d => {
        if (!d.SubCategory) return;
        if (!subCatMap[d.SubCategory]) subCatMap[d.SubCategory] = { sales: 0, profit: 0 };
        subCatMap[d.SubCategory].sales += d.Sales;
        subCatMap[d.SubCategory].profit += d.Profit;
    });
    const catMargins = Object.entries(subCatMap)
        .filter(([, v]) => v.sales > 0)
        .map(([name, v]) => ({ name, margin: (v.profit / v.sales) * 100 }));
    const mVals = catMargins.map(c => c.margin);
    const mMean = mVals.reduce((a, b) => a + b, 0) / (mVals.length || 1);
    const mStd = Math.sqrt(mVals.reduce((s, n) => s + Math.pow(n - mMean, 2), 0) / (mVals.length || 1));
    const marginAnomalies = catMargins
        .map(c => ({ ...c, zscore: mStd > 0 ? (c.margin - mMean) / mStd : 0 }))
        .filter(c => Math.abs(c.zscore) > 1.4)
        .sort((a, b) => a.zscore - b.zscore);

    // === Render Card Columns & Table ===
    const anomalyCard = document.getElementById('anomaly-card');
    const anomalyBadge = document.getElementById('anomaly-count-badge');
    const revenueCardsContainer = document.getElementById('revenue-anomalies-cards');
    const marginCardsContainer = document.getElementById('margin-anomalies-cards');
    const anomalyNarasiContent = document.getElementById('anomaly-narasi-content');
    
    const totalAnomalies = momAnomalies.length + marginAnomalies.length;

    if (totalAnomalies > 0) {
        if (anomalyCard) anomalyCard.classList.remove('hidden');
        if (anomalyBadge) anomalyBadge.textContent = `${totalAnomalies} anomali`;
        detectedAnomaly = momAnomalies[0] || null;

        // === Render Revenue Anomaly Cards ===
        if (revenueCardsContainer) {
            if (momAnomalies.length > 0) {
                revenueCardsContainer.innerHTML = momAnomalies.map(a => `
                    <div class="anomaly-card-item revenue">
                        <div class="anomaly-card-title">
                            <i class="fa-solid fa-arrow-trend-up"></i>
                            Revenue Spike
                        </div>
                        <div class="anomaly-card-meta">
                            <strong>Bulan:</strong> ${a.month}<br>
                            <strong>Naik:</strong> ${a.momPct.toFixed(1)}% MoM<br>
                            <strong>Nilai:</strong> ${formatCurrency(a.sales)}<br>
                            <strong>Sebelumnya:</strong> ${formatCurrency(a.prevSales)}
                        </div>
                    </div>
                `).join('');
            } else {
                revenueCardsContainer.innerHTML = '<div style="color: #64748b; text-align: center; padding: 20px;">Tidak ada revenue spike anomali</div>';
            }
        }

        // === Render Margin Anomaly Cards ===
        if (marginCardsContainer) {
            if (marginAnomalies.length > 0) {
                marginCardsContainer.innerHTML = marginAnomalies.map(a => {
                    const dir = a.zscore < 0 ? 'Rendah' : 'Tinggi';
                    return `
                        <div class="anomaly-card-item margin">
                            <div class="anomaly-card-title">
                                <i class="fa-solid fa-chart-pie"></i>
                                Profit Margin
                            </div>
                            <div class="anomaly-card-meta">
                                <strong>Kategori:</strong> ${a.name}<br>
                                <strong>Margin:</strong> ${a.margin.toFixed(2)}%<br>
                                <strong>Z-Score:</strong> ${a.zscore.toFixed(2)}<br>
                                <strong>Status:</strong> ${dir} dibanding rata-rata
                            </div>
                        </div>
                    `;
                }).join('');
            } else {
                marginCardsContainer.innerHTML = '<div style="color: #64748b; text-align: center; padding: 20px;">Tidak ada margin anomali</div>';
            }
        }



        // Trigger AI narasi
        if (window.AIInsight) {
            window.AIInsight.generateAnomalyNarrative({ momAnomalies, marginAnomalies });
        }
        
        // Setup tab switching
        setupAnomalyTabs();
    } else {
        if (anomalyCard) anomalyCard.classList.add('hidden');
        detectedAnomaly = null;
    }

    createOrUpdateChart('chart-monthly-trend', {
        type: 'line',
        data: {
            labels: labelsMonthly,
            datasets: [{
                label: 'Sales',
                data: dataMonthly,
                borderColor: 'rgba(6, 182, 212, 0.9)',
                backgroundColor: 'rgba(6, 182, 212, 0.2)',
                borderWidth: 3,
                fill: true,
                tension: 0.4,
                pointBackgroundColor: pointColors,
                pointRadius: pointRadii
            }]
        },
        options: { scales: { x: { grid: gridConfig }, y: { grid: gridConfig } } }
    });

    // SubCategory
    const subCatData = {};
    filteredData.forEach(d => {
        if (d.SubCategory) subCatData[d.SubCategory] = (subCatData[d.SubCategory] || 0) + d.Sales;
    });
    const subCatSorted = Object.entries(subCatData).sort((a, b) => b[1] - a[1]).slice(0, 10);
    createOrUpdateChart('chart-subcategory', {
        type: 'bar',
        data: {
            labels: subCatSorted.map(x => x[0]),
            datasets: [{
                label: 'Sales',
                data: subCatSorted.map(x => x[1]),
                backgroundColor: 'rgba(6, 182, 212, 0.65)',
                borderRadius: 4
            }]
        },
        options: { scales: { x: { grid: gridConfig }, y: { grid: gridConfig } } }
    });
}

function renderPage2Charts() {
    const scatterData = filteredData.map(d => ({
        x: d.Discount,
        y: d.Profit,
        r: 5
    }));
    createOrUpdateChart('chart-scatter-discount', {
        type: 'bubble',
        data: {
            datasets: [{
                label: 'Discount vs Profit',
                data: scatterData,
                backgroundColor: 'rgba(6, 182, 212, 0.5)'
            }]
        },
        options: { scales: { x: { title: { display: true, text: 'Discount' }, grid: gridConfig }, y: { title: { display: true, text: 'Profit' }, grid: gridConfig } } }
    });

    const prodData = {};
    filteredData.forEach(d => {
        if (d.ProductName) prodData[d.ProductName] = (prodData[d.ProductName] || 0) + d.Profit;
    });
    const sortedProds = Object.entries(prodData).sort((a, b) => b[1] - a[1]);
    const top5 = sortedProds.slice(0, 5);
    const bottom5 = sortedProds.slice(-5).reverse();

    createOrUpdateChart('chart-top-profit', {
        type: 'bar',
        data: {
            labels: top5.map(x => x[0].substring(0, 15) + '...'),
            datasets: [{ label: 'Profit', data: top5.map(x => x[1]), backgroundColor: 'rgba(6, 182, 212, 0.7)', borderRadius: 4 }]
        },
        options: { indexAxis: 'y', scales: { x: { grid: gridConfig }, y: { grid: gridConfig } } }
    });

    createOrUpdateChart('chart-bottom-profit', {
        type: 'bar',
        data: {
            labels: bottom5.map(x => x[0].substring(0, 15) + '...'),
            datasets: [{ label: 'Loss', data: bottom5.map(x => x[1]), backgroundColor: 'rgba(20, 184, 166, 0.6)', borderRadius: 4 }]
        },
        options: { indexAxis: 'y', scales: { x: { grid: gridConfig }, y: { grid: gridConfig } } }
    });

    const catData = {};
    filteredData.forEach(d => {
        if (d.Category) catData[d.Category] = (catData[d.Category] || 0) + d.Sales;
    });
    createOrUpdateChart('chart-category', {
        type: 'doughnut',
        data: {
            labels: Object.keys(catData),
            datasets: [{
                data: Object.values(catData),
                backgroundColor: ['rgba(6, 182, 212, 0.7)', 'rgba(20, 184, 166, 0.6)', 'rgba(45, 212, 191, 0.5)'],
                borderWidth: 0
            }]
        },
        options: { cutout: '65%' }
    });
}

function renderPage3Charts() {
    const custData = {};
    filteredData.forEach(d => {
        if (d.CustomerName) {
            if (!custData[d.CustomerName]) custData[d.CustomerName] = { sales: 0, profit: 0 };
            custData[d.CustomerName].sales += d.Sales;
            custData[d.CustomerName].profit += d.Profit;
        }
    });
    const topCust = Object.entries(custData).sort((a, b) => b[1].sales - a[1].sales).slice(0, 10);
    const tbody = document.getElementById('top-customer-table');
    if (tbody) {
        tbody.innerHTML = '';
        topCust.forEach(([name, data]) => {
            tbody.innerHTML += `<tr><td>${name}</td><td>${formatCurrency(data.sales)}</td><td>${formatCurrency(data.profit)}</td></tr>`;
        });
    }

    const segData = {};
    filteredData.forEach(d => {
        if (d.Segment) segData[d.Segment] = (segData[d.Segment] || 0) + d.Sales;
    });
    createOrUpdateChart('chart-segment-pie', {
        type: 'pie',
        data: {
            labels: Object.keys(segData),
            datasets: [{
                data: Object.values(segData),
                backgroundColor: ['rgba(6, 182, 212, 0.7)', 'rgba(20, 184, 166, 0.6)', 'rgba(45, 212, 191, 0.5)'],
                borderWidth: 0
            }]
        }
    });
}

function renderPage4Charts() {
    const regData = {};
    filteredData.forEach(d => {
        if (d.Region) regData[d.Region] = (regData[d.Region] || 0) + d.Sales;
    });
    // === Google Charts GeoChart for Sales Density ===
    if (window.isGoogleChartsReady && document.getElementById('chart-region-map')) {
        const dataMap = [['Region', 'Sales', { role: 'tooltip', p: {html: true} }]];
        Object.entries(regData).forEach(([region, sales]) => {
            const tooltip = `<div style="background-color: #1f2937; padding: 12px; border-radius: 6px; border-left: 3px solid #3b82f6; color: #ffffff; font-family: Arial; font-size: 13px;"><strong>${region}</strong><br>Sales: Rp ${(sales/1000000).toFixed(1)}Jt</div>`;
            dataMap.push([region, sales, tooltip]);
        });
        
        const dataTable = google.visualization.arrayToDataTable(dataMap);
        const options = {
            backgroundColor: 'transparent',
            colorAxis: {colors: ['#0f172a', '#3b82f6', '#e0f2fe']}, // Dark blue to light blue
            datalessRegionColor: 'rgba(255, 255, 255, 0.08)',
            defaultColor: 'rgba(255, 255, 255, 0.15)',
            keepAspectRatio: true,
            tooltip: {
                trigger: 'focus',
                isHtml: true
            },
            enableRegionInteractivity: true
        };
        
        const chart = new google.visualization.GeoChart(document.getElementById('chart-region-map'));
        chart.draw(dataTable, options);
    }

    const provData = {};
    filteredData.forEach(d => {
        if (d.Province) provData[d.Province] = (provData[d.Province] || 0) + d.Sales;
    });
    const provSorted = Object.entries(provData).sort((a, b) => b[1] - a[1]).slice(0, 5);
    createOrUpdateChart('chart-province', {
        type: 'bar',
        data: {
            labels: provSorted.map(x => x[0]),
            datasets: [{
                label: 'Sales',
                data: provSorted.map(x => x[1]),
                backgroundColor: 'rgba(59, 130, 246, 0.6)',
                borderRadius: 4
            }]
        },
        options: { scales: { x: { grid: gridConfig }, y: { grid: gridConfig } } }
    });
}

let currentTablePage = 1;
const rowsPerPage = 25;

function renderTransactionTable() {
    // Skip if transaction table elements don't exist (page removed)
    const liveSearchEl = document.getElementById('live-search');
    const tbodyEl = document.getElementById('transaction-table');
    const pageInfoEl = document.getElementById('page-info');
    
    if (!tbodyEl || !liveSearchEl || !pageInfoEl) return;
    
    const search = liveSearchEl.value.toLowerCase();
    const tableData = filteredData.filter(d => {
        const custMatch = d.CustomerName && d.CustomerName.toLowerCase().includes(search);
        const prodMatch = d.ProductName && d.ProductName.toLowerCase().includes(search);
        return custMatch || prodMatch;
    });

    const totalPages = Math.ceil(tableData.length / rowsPerPage);
    if (currentTablePage > totalPages) currentTablePage = totalPages || 1;
    if (currentTablePage < 1) currentTablePage = 1;

    pageInfoEl.textContent = `Page ${currentTablePage} of ${totalPages || 1}`;

    const startIdx = (currentTablePage - 1) * rowsPerPage;
    const endIdx = startIdx + rowsPerPage;
    const pageData = tableData.slice(startIdx, endIdx);

    const tbody = document.getElementById('transaction-table');
    if (tbody) {
        tbody.innerHTML = '';
        pageData.forEach(d => {
            let orderDateStr = '';
            if (d.OrderDateParsed && !isNaN(d.OrderDateParsed)) {
                orderDateStr = d.OrderDateParsed.toISOString().split('T')[0];
            } else {
                orderDateStr = d.OrderDate || d['Order Date'] || '';
            }
            tbody.innerHTML += `
                <tr>
                    <td>${d.SalesOrderID || d.OrderID || d['Order ID'] || ''}</td>
                    <td>${orderDateStr}</td>
                    <td>${d.CustomerName}</td>
                    <td>${d.ProductName ? d.ProductName.substring(0, 30) + '...' : ''}</td>
                    <td>${formatCurrency(d.Sales)}</td>
                    <td>${formatCurrency(d.Profit)}</td>
                </tr>
            `;
        });
    }
}

function changePage(dir) {
    currentTablePage += dir;
    renderTransactionTable();
}

function exportToCSV() {
    const csv = Papa.unparse(filteredData);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", "exported_data.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
