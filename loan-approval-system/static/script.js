// --- STATE MANAGEMENT ---
let sessionHistory = JSON.parse(localStorage.getItem('loanHistory')) || [];
let riskChartInstance = null;

// DOM Elements
const pages = {
    home: document.getElementById('home-page'),
    form: document.getElementById('form-page'),
    result: document.getElementById('result-page'),
    history: document.getElementById('history-page')
};

const formSections = {
    personal: document.getElementById('sec-personal'),
    financial: document.getElementById('sec-financial'),
    loan: document.getElementById('sec-loan')
};

const steps = document.querySelectorAll('.step');
const toastEl = document.getElementById('toast');
const loanForm = document.getElementById('loan-form');
const spinner = document.getElementById('loading-spinner');

// Navigation Functions
function navigateToPage(pageKey) {
    Object.values(pages).forEach(p => {
        p.classList.remove('active');
        p.classList.add('hidden');
    });
    
    pages[pageKey].classList.remove('hidden');
    // slight timeout to allow display:flex to apply before opacity transition
    setTimeout(() => {
        pages[pageKey].classList.add('active');
    }, 50);
}

function navigateFormSection(showId) {
    Object.values(formSections).forEach(s => {
        s.classList.remove('active');
        s.classList.add('hidden');
    });
    
    const target = document.getElementById(showId);
    target.classList.remove('hidden');
    setTimeout(() => {
        target.classList.add('active');
    }, 50);
    
    // Update Stepper
    let stepIndex = 0;
    if (showId === 'sec-financial') stepIndex = 1;
    if (showId === 'sec-loan') stepIndex = 2;
    
    steps.forEach((st, idx) => {
        if (idx <= stepIndex) {
            st.classList.add('active');
        } else {
            st.classList.remove('active');
        }
    });
}

function showToast(message, isError = false) {
    toastEl.textContent = message;
    if (isError) toastEl.classList.add('error');
    else toastEl.classList.remove('error');
    
    toastEl.classList.add('show');
    setTimeout(() => {
        toastEl.classList.remove('show');
    }, 3000);
}

// Validation before moving next
function validateSection(sectionId) {
    const section = document.getElementById(sectionId);
    const inputs = section.querySelectorAll('input, select');
    let isValid = true;
    
    inputs.forEach(input => {
        if (!input.checkValidity()) {
            input.classList.add('error');
            isValid = false;
        } else {
            input.classList.remove('error');
        }
    });
    
    return isValid;
}

// Event Listeners
document.getElementById('btn-start-apply').addEventListener('click', () => {
    navigateToPage('form');
});

document.getElementById('btn-apply-again').addEventListener('click', () => {
    loanForm.reset();
    navigateFormSection('sec-personal');
    navigateToPage('form');
});

// Next / Prev buttons in form
document.querySelectorAll('.next-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const currentSection = e.target.closest('.form-section');
        if (validateSection(currentSection.id)) {
            const nextId = e.target.getAttribute('data-next');
            navigateFormSection(nextId);
        } else {
            showToast('Please fill all required fields correctly.', true);
        }
    });
});

document.querySelectorAll('.prev-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const prevId = e.target.getAttribute('data-prev');
        navigateFormSection(prevId);
    });
});

// Remove error styling on input change
document.querySelectorAll('input, select').forEach(input => {
    input.addEventListener('input', () => {
        input.classList.remove('error');
    });
});

// Form Submission
loanForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateSection('sec-loan')) {
        showToast('Please fill all required fields.', true);
        return;
    }
    
    // Gather Data
    const formData = new FormData(loanForm);
    const jsonData = Object.fromEntries(formData.entries());
    
    // Show spinner
    spinner.classList.remove('hidden');
    
    try {
        const response = await fetch('/predict', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(jsonData)
        });
        
        const data = await response.json();
        
        if (!response.ok) {
            throw new Error(data.error || 'Server error occurred');
        }
        
        // Hide spinner
        spinner.classList.add('hidden');
        showToast('Analysis Complete!');
        
        // Render Result UI
        renderResult(data, jsonData);
        navigateToPage('result');
        
    } catch (error) {
        spinner.classList.add('hidden');
        showToast(error.message, true);
    }
});

// Function to render Result Page
function renderResult(data, jsonData) {
    const isApproved = data.result === 'Approved';
    
    // Set text
    document.getElementById('result-title').textContent = data.result;
    document.getElementById('result-title').className = isApproved ? 'approved font-bold' : 'rejected font-bold';
    document.getElementById('result-probability').textContent = `${data.probability}%`;
    document.getElementById('result-probability').className = isApproved ? 'approved' : 'rejected';
    
    document.getElementById('res-name').textContent = data.applicant_name;
    document.getElementById('res-amount').textContent = data.loan_amount;
    document.getElementById('res-risk').textContent = data.risk;
    
    // Risk coloring
    const riskEl = document.getElementById('res-risk');
    if (data.risk === 'Low') riskEl.style.color = 'var(--success-color)';
    else if (data.risk === 'Medium') riskEl.style.color = 'var(--warning-color)';
    else riskEl.style.color = 'var(--danger-color)';
    
    document.getElementById('res-dti').textContent = `${data.dti}%`;
    
    // Fraud Warning
    const fraudEl = document.getElementById('fraud-warning');
    if (data.fraud_warning) {
        fraudEl.classList.remove('hidden');
    } else {
        fraudEl.classList.add('hidden');
    }
    
    // Suggestions Logic
    const suggestionsBox = document.getElementById('suggestions-box');
    const suggList = document.getElementById('suggestion-list');
    suggList.innerHTML = '';
    
    if (!isApproved || data.risk === 'High') {
        suggestionsBox.classList.remove('hidden');
        const s1 = document.createElement('li');
        s1.textContent = "Improve your credit score above 700 to significantly boost chances.";
        const s2 = document.createElement('li');
        s2.textContent = "Consider reducing your requested loan amount.";
        const s3 = document.createElement('li');
        s3.textContent = "Increase your loan term to lower the monthly payment burden (DTI).";
        
        if (data.dti > 40) {
            const s4 = document.createElement('li');
            s4.textContent = "Your Debt-to-Income ratio is high. Consider requesting a lower loan amount.";
            suggList.appendChild(s4);
        }
        
        suggList.appendChild(s1);
        suggList.appendChild(s2);
        suggList.appendChild(s3);
    } else {
        suggestionsBox.classList.add('hidden');
    }
    
    // Render Gauge Chart
    renderGauge(data.probability, isApproved);
    
    // Add to Session History
    addToHistory(data, jsonData);
}

// Gauge Chart Config
function renderGauge(probability, isApproved) {
    const ctx = document.getElementById('riskGauge').getContext('2d');
    
    if (riskChartInstance) {
        riskChartInstance.destroy(); // destroy old chart
    }
    
    const color = isApproved ? '#22c55e' : '#ef4444';
    const remaining = 100 - probability;
    
    riskChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            datasets: [{
                data: [probability, remaining],
                backgroundColor: [color, 'rgba(255,255,255,0.1)'],
                borderWidth: 0,
                circumference: 180,
                rotation: 270
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '80%',
            plugins: {
                tooltip: { enabled: false },
                legend: { display: false }
            },
            animation: {
                animateScale: true,
                animateRotate: true,
                duration: 1500,
                easing: 'easeOutQuart'
            }
        }
    });
}

// History Panel
function addToHistory(data, jsonData) {
    sessionHistory.unshift({
        name: data.applicant_name,
        result: data.result,
        prob: data.probability,
        risk: data.risk,
        dti: data.dti,
        fraud: data.fraud_warning,
        time: new Date().toLocaleTimeString(),
        details: jsonData
    });
    
    if (sessionHistory.length > 5) {
        sessionHistory.pop();
    }
    
    localStorage.setItem('loanHistory', JSON.stringify(sessionHistory));
    
    renderHistory();
}

function renderHistory() {
    const listSidebar = document.getElementById('history-list');
    const listDedicated = document.getElementById('dedicated-history-list');
    const noMsgDedicated = document.getElementById('dedicated-no-history');
    
    if (noMsgDedicated) {
        if (sessionHistory.length > 0) noMsgDedicated.classList.add('hidden');
        else noMsgDedicated.classList.remove('hidden');
    }
    
    [listSidebar, listDedicated].forEach(list => {
        if (!list) return;
        list.innerHTML = '';
        
        sessionHistory.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = `history-item ${item.result === 'Approved' ? 'approved-hist' : 'rejected-hist'}`;
            div.style.flexDirection = 'column';
            div.style.alignItems = 'stretch';
            
            let detailsHtml = '';
            if (item.details) {
                const fraudText = item.fraud ? '<span style="color: var(--danger-color); font-weight: bold;">Yes ⚠️</span>' : 'No';
                const riskColor = item.risk === 'Low' ? 'var(--success-color)' : (item.risk === 'Medium' ? 'var(--warning-color)' : 'var(--danger-color)');
                
                detailsHtml = `
                    <div style="margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--border-color); display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; font-size: 0.85rem; color: var(--text-secondary);">
                        <div><strong>Age:</strong> ${item.details.Age}</div>
                        <div><strong>Gender:</strong> ${item.details.Gender}</div>
                        <div><strong>Marital:</strong> ${item.details.MaritalStatus}</div>
                        <div><strong>Education:</strong> ${item.details.Education}</div>
                        <div><strong>Employment:</strong> ${item.details.EmploymentType}</div>
                        <div><strong>Annual Income:</strong> ₹${item.details.AnnualIncome || item.details.MonthlyIncome}</div>
                        <div><strong>Loan Amt:</strong> ₹${item.details.LoanAmount}</div>
                        <div><strong>Term (mos):</strong> ${item.details.LoanTerm}</div>
                        <div><strong>Credit Score:</strong> ${item.details.CreditScore}</div>
                        <div><strong>Property:</strong> ${item.details.PropertyArea}</div>
                        <div><strong>Purpose:</strong> ${item.details.LoanPurpose}</div>
                        <div style="grid-column: 1 / -1; margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px dashed rgba(255,255,255,0.1);">
                            <strong>Risk Level:</strong> <span style="color: ${riskColor}; font-weight: bold;">${item.risk || 'N/A'}</span> &nbsp;|&nbsp; 
                            <strong>DTI:</strong> ${item.dti || 'N/A'}% &nbsp;|&nbsp; 
                            <strong>Fraud Flag:</strong> ${fraudText}
                        </div>
                    </div>
                `;
            }
            
            div.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <span class="hist-name">${item.name}</span>
                        <div style="font-size: 0.8rem; color: var(--text-secondary)">${item.time}</div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 1rem;">
                        <div style="font-weight: bold; font-size: 1.1rem; color: ${item.result === 'Approved' ? 'var(--success-color)' : 'var(--danger-color)'}">
                            ${item.prob}% - ${item.result}
                        </div>
                        <button class="delete-history-btn" data-index="${index}" style="background: transparent; border: none; font-size: 1.2rem; cursor: pointer; color: var(--danger-color); padding: 0.2rem;" title="Remove Entry">✖</button>
                    </div>
                </div>
                ${detailsHtml}
            `;
            list.appendChild(div);
        });
        
        list.querySelectorAll('.delete-history-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const idx = parseInt(btn.getAttribute('data-index'), 10);
                sessionHistory.splice(idx, 1);
                localStorage.setItem('loanHistory', JSON.stringify(sessionHistory));
                renderHistory();
            });
        });
    });
}
// Nav Links
document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', (e) => {
        e.preventDefault();
        const target = e.target.getAttribute('data-target');
        if (target) {
            if (target === 'form') {
                loanForm.reset();
                navigateFormSection('sec-personal');
            }
            navigateToPage(target);
        }
    });
});

// Initial Render
document.addEventListener('DOMContentLoaded', () => {
    renderHistory();
});
