(() => {
  const STORAGE_KEY = 'planificador_libertad_financiera_v1';
  const MAX_MONTHS = 600; // Límite de seguridad (50 años)

  // Estado de la aplicación
  let state = {
    extraPayment: 200,
    debts: [],
    selectedScheduleStrategy: 'avalanche'
  };

  // Referencias al DOM
  const el = {
    extraInput: document.getElementById('extra-payment'),
    debtForm: document.getElementById('debt-form'),
    debtName: document.getElementById('debt-name'),
    debtBalance: document.getElementById('debt-balance'),
    debtRate: document.getElementById('debt-rate'),
    debtMin: document.getElementById('debt-min'),
    formError: document.getElementById('form-error'),
    debtList: document.getElementById('debt-list'),
    debtCount: document.getElementById('debt-count'),
    totalDebtBadge: document.getElementById('total-debt-badge'),
    btnDemo: document.getElementById('btn-demo'),
    btnClear: document.getElementById('btn-clear'),
    canvas: document.getElementById('payoff-chart'),
    pills: document.querySelectorAll('.pill'),
    scheduleTbody: document.getElementById('schedule-tbody')
  };

  // Formateadores
  const currencyFmt = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  const shortCurrencyFmt = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  });

  function formatCurrency(val) {
    return currencyFmt.format(val || 0);
  }

  function getEstimatedDate(monthsFromNow) {
    if (monthsFromNow === 0) return 'Hoy';
    if (monthsFromNow >= MAX_MONTHS) return '+50 años';
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() + monthsFromNow);
    return date.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  }

  // Persistencia en localStorage
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        extraPayment: state.extraPayment,
        debts: state.debts
      }));
    } catch (err) {
      console.error('Error guardando en localStorage:', err);
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.extraPayment = typeof parsed.extraPayment === 'number' ? parsed.extraPayment : 200;
        state.debts = Array.isArray(parsed.debts) ? parsed.debts : [];
      }
    } catch (err) {
      console.error('Error leyendo localStorage:', err);
    }
  }

  /**
   * Simula el pago mensual de deudas bajo una estrategia:
   * - 'baseline': solo pagos mínimos (sin bola de nieve ni pago extra)
   * - 'snowball': menor saldo primero, acumulando mínimos liberados + extra
   * - 'avalanche': mayor tasa de interés primero, acumulando mínimos liberados + extra
   */
  function simulatePayoff(debts, extraMonthly, strategy) {
    if (!debts.length) {
      return {
        months: 0,
        totalInterest: 0,
        balanceHistory: [0],
        debtResults: []
      };
    }

    // Clonar deudas y ordenar según la estrategia
    const items = debts.map(d => ({
      id: d.id,
      name: d.name,
      initialBalance: d.balance,
      balance: d.balance,
      rate: d.rate,
      minPayment: d.minPayment,
      interestPaid: 0,
      payoffMonth: null
    }));

    if (strategy === 'snowball') {
      items.sort((a, b) => a.balance - b.balance || b.rate - a.rate);
    } else if (strategy === 'avalanche') {
      items.sort((a, b) => b.rate - a.rate || a.balance - b.balance);
    }

    let month = 0;
    let totalInterest = 0;
    const totalInitial = items.reduce((sum, d) => sum + d.balance, 0);
    const balanceHistory = [totalInitial];

    // Presupuesto mensual total comprometido cuando se usa bola de nieve/avalancha
    const baseMinTotal = items.reduce((sum, d) => sum + d.minPayment, 0);
    const committedMonthlyBudget = strategy === 'baseline' ? baseMinTotal : baseMinTotal + Math.max(0, extraMonthly);

    while (items.some(d => d.balance > 0.005) && month < MAX_MONTHS) {
      month++;

      // 1. Generar intereses del mes
      for (const d of items) {
        if (d.balance > 0) {
          const monthlyInterest = d.balance * (d.rate / 100 / 12);
          d.balance += monthlyInterest;
          d.interestPaid += monthlyInterest;
          totalInterest += monthlyInterest;
        }
      }

      if (strategy === 'baseline') {
        // Solo cada deuda recibe su pago mínimo (sin reciclar pagos liberados)
        for (const d of items) {
          if (d.balance > 0) {
            const payment = Math.min(d.balance, d.minPayment);
            d.balance -= payment;
            if (d.balance <= 0.005) {
              d.balance = 0;
              if (d.payoffMonth === null) d.payoffMonth = month;
            }
          }
        }
      } else {
        // Bola de nieve o Avalancha: pagar mínimos primero y destinar el excedente a la deuda prioritaria
        let availableBudget = committedMonthlyBudget;

        for (const d of items) {
          if (d.balance > 0) {
            const minPay = Math.min(d.balance, d.minPayment, availableBudget);
            d.balance -= minPay;
            availableBudget -= minPay;
            if (d.balance <= 0.005) {
              d.balance = 0;
              if (d.payoffMonth === null) d.payoffMonth = month;
            }
          }
        }

        // Aplicar excedente (extra + mínimos de deudas ya liquidadas) en orden de prioridad
        for (const d of items) {
          if (availableBudget <= 0.005) break;
          if (d.balance > 0) {
            const extraPay = Math.min(d.balance, availableBudget);
            d.balance -= extraPay;
            availableBudget -= extraPay;
            if (d.balance <= 0.005) {
              d.balance = 0;
              if (d.payoffMonth === null) d.payoffMonth = month;
            }
          }
        }
      }

      const remainingTotal = items.reduce((sum, d) => sum + d.balance, 0);
      balanceHistory.push(Math.max(0, remainingTotal));
    }

    return {
      months: month,
      totalInterest,
      balanceHistory,
      debtResults: items
    };
  }

  // Renderizado de la lista de deudas
  function renderDebtList() {
    el.debtCount.textContent = state.debts.length;
    const totalDebt = state.debts.reduce((sum, d) => sum + d.balance, 0);
    el.totalDebtBadge.textContent = `Total: ${formatCurrency(totalDebt)}`;

    if (!state.debts.length) {
      el.debtList.innerHTML = '<p class="empty-state">Aún no has agregado deudas. Añade una arriba o carga los datos de ejemplo.</p>';
      return;
    }

    el.debtList.innerHTML = state.debts.map(debt => `
      <div class="debt-item">
        <div class="debt-info">
          <h3>${escapeHtml(debt.name)}</h3>
          <div class="debt-meta">
            Saldo: <strong>${formatCurrency(debt.balance)}</strong> · 
            Tasa: <strong>${debt.rate}%</strong> · 
            Mínimo: <strong>${formatCurrency(debt.minPayment)}/mes</strong>
          </div>
        </div>
        <button class="btn-delete" data-id="${debt.id}" title="Eliminar deuda" aria-label="Eliminar ${escapeHtml(debt.name)}">&times;</button>
      </div>
    `).join('');
  }

  // Renderizado de métricas, tabla comparativa y cronograma
  function renderResults() {
    const baseline = simulatePayoff(state.debts, 0, 'baseline');
    const snowball = simulatePayoff(state.debts, state.extraPayment, 'snowball');
    const avalanche = simulatePayoff(state.debts, state.extraPayment, 'avalanche');

    const snowInterestSaved = Math.max(0, baseline.totalInterest - snowball.totalInterest);
    const avalInterestSaved = Math.max(0, baseline.totalInterest - avalanche.totalInterest);
    const snowMonthsSaved = Math.max(0, baseline.months - snowball.months);
    const avalMonthsSaved = Math.max(0, baseline.months - avalanche.months);

    const hasDebts = state.debts.length > 0;

    // Tarjetas resumen
    document.getElementById('snowball-date').textContent = hasDebts ? getEstimatedDate(snowball.months) : '—';
    document.getElementById('snowball-months').textContent = `${snowball.months} ${snowball.months === 1 ? 'mes' : 'meses'}`;
    document.getElementById('snowball-interest').textContent = shortCurrencyFmt.format(snowball.totalInterest);
    document.getElementById('snowball-saved').textContent = `Ahorro vs. solo mínimos: ${formatCurrency(snowInterestSaved)}`;

    document.getElementById('avalanche-date').textContent = hasDebts ? getEstimatedDate(avalanche.months) : '—';
    document.getElementById('avalanche-months').textContent = `${avalanche.months} ${avalanche.months === 1 ? 'mes' : 'meses'}`;
    document.getElementById('avalanche-interest').textContent = shortCurrencyFmt.format(avalanche.totalInterest);
    document.getElementById('avalanche-saved').textContent = `Ahorro vs. solo mínimos: ${formatCurrency(avalInterestSaved)}`;

    // Tabla comparativa
    document.getElementById('tbl-base-date').textContent = hasDebts ? getEstimatedDate(baseline.months) : '—';
    document.getElementById('tbl-snow-date').textContent = hasDebts ? getEstimatedDate(snowball.months) : '—';
    document.getElementById('tbl-aval-date').textContent = hasDebts ? getEstimatedDate(avalanche.months) : '—';

    document.getElementById('tbl-base-months').textContent = hasDebts ? `${baseline.months} meses` : '—';
    document.getElementById('tbl-snow-months').textContent = hasDebts ? `${snowball.months} meses` : '—';
    document.getElementById('tbl-aval-months').textContent = hasDebts ? `${avalanche.months} meses` : '—';

    document.getElementById('tbl-base-interest').textContent = hasDebts ? formatCurrency(baseline.totalInterest) : '—';
    document.getElementById('tbl-snow-interest').textContent = hasDebts ? formatCurrency(snowball.totalInterest) : '—';
    document.getElementById('tbl-aval-interest').textContent = hasDebts ? formatCurrency(avalanche.totalInterest) : '—';

    document.getElementById('tbl-snow-saved').textContent = hasDebts ? formatCurrency(snowInterestSaved) : '—';
    document.getElementById('tbl-aval-saved').textContent = hasDebts ? formatCurrency(avalInterestSaved) : '—';

    document.getElementById('tbl-snow-months-saved').textContent = hasDebts ? `${snowMonthsSaved} meses` : '—';
    document.getElementById('tbl-aval-months-saved').textContent = hasDebts ? `${avalMonthsSaved} meses` : '—';

    // Cronograma por deuda
    const activeResult = state.selectedScheduleStrategy === 'avalanche' ? avalanche : snowball;
    if (!hasDebts) {
      el.scheduleTbody.innerHTML = '<tr><td colspan="6" class="empty-cell">Agrega deudas para visualizar el cronograma.</td></tr>';
    } else {
      el.scheduleTbody.innerHTML = activeResult.debtResults.map((d, idx) => `
        <tr>
          <td><strong>#${idx + 1}</strong></td>
          <td>${escapeHtml(d.name)}</td>
          <td>${formatCurrency(d.initialBalance)}</td>
          <td>${d.rate}%</td>
          <td>${formatCurrency(d.interestPaid)}</td>
          <td style="text-transform: capitalize;">${d.payoffMonth ? `${getEstimatedDate(d.payoffMonth)} (Mes ${d.payoffMonth})` : '+50 años'}</td>
        </tr>
      `).join('');
    }

    drawChart(baseline.balanceHistory, snowball.balanceHistory, avalanche.balanceHistory);
  }

  // Dibujo del gráfico en Canvas nativo (responsivo y con soporte Retina/HiDPI)
  function drawChart(baseSeries, snowSeries, avalSeries) {
    const canvas = el.canvas;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement.getBoundingClientRect();
    const width = Math.max(300, rect.width);
    const height = 280;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const pad = { top: 20, right: 20, bottom: 34, left: 68 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxMonths = Math.max(baseSeries.length - 1, snowSeries.length - 1, avalSeries.length - 1, 1);
    const maxBalance = Math.max(baseSeries[0] || 0, 100);

    // Líneas guía horizontales y etiquetas eje Y
    ctx.strokeStyle = '#e2e8f0';
    ctx.fillStyle = '#64748b';
    ctx.font = '11px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const yTicks = 4;
    for (let i = 0; i <= yTicks; i++) {
      const ratio = i / yTicks;
      const y = pad.top + plotH - ratio * plotH;
      const val = maxBalance * ratio;

      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillText(shortCurrencyFmt.format(val), pad.left - 8, y);
    }

    // Etiquetas eje X
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const xTicks = Math.min(maxMonths, 6);
    for (let i = 0; i <= xTicks; i++) {
      const monthVal = Math.round((maxMonths / xTicks) * i);
      const x = pad.left + (monthVal / maxMonths) * plotW;
      ctx.fillText(`Mes ${monthVal}`, x, pad.top + plotH + 10);
    }

    if (!state.debts.length) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Agrega deudas para proyectar la evolución de tu saldo', pad.left + plotW / 2, pad.top + plotH / 2);
      return;
    }

    function plotLine(series, color, dashed = false) {
      if (series.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      if (dashed) ctx.setLineDash([5, 5]);

      ctx.beginPath();
      series.forEach((val, idx) => {
        const x = pad.left + (idx / maxMonths) * plotW;
        const y = pad.top + plotH - (val / maxBalance) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    plotLine(baseSeries, '#94a3b8', true);
    plotLine(snowSeries, '#2563eb', false);
    plotLine(avalSeries, '#059669', false);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function updateAll() {
    saveState();
    renderDebtList();
    renderResults();
  }

  // Event Listeners
  el.extraInput.addEventListener('input', (e) => {
    const val = parseFloat(e.target.value);
    state.extraPayment = isNaN(val) || val < 0 ? 0 : val;
    updateAll();
  });

  el.debtForm.addEventListener('submit', (e) => {
    e.preventDefault();
    el.formError.textContent = '';

    const name = el.debtName.value.trim();
    const balance = parseFloat(el.debtBalance.value);
    const rate = parseFloat(el.debtRate.value);
    const minPayment = parseFloat(el.debtMin.value);

    if (!name) {
      el.formError.textContent = 'Ingresa un nombre para identificar la deuda.';
      return;
    }
    if (isNaN(balance) || balance <= 0) {
      el.formError.textContent = 'El saldo total debe ser mayor a $0.';
      return;
    }
    if (isNaN(rate) || rate < 0) {
      el.formError.textContent = 'Ingresa una tasa de interés anual válida (0 o superior).';
      return;
    }
    if (isNaN(minPayment) || minPayment <= 0) {
      el.formError.textContent = 'El pago mínimo mensual debe ser mayor a $0.';
      return;
    }

    const monthlyInterest = balance * (rate / 100 / 12);
    if (minPayment <= monthlyInterest) {
      el.formError.textContent = `Advertencia: el pago mínimo debe superar el interés mensual (${formatCurrency(monthlyInterest)}) para reducir el capital.`;
      return;
    }

    state.debts.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name,
      balance,
      rate,
      minPayment
    });

    el.debtForm.reset();
    el.debtName.focus();
    updateAll();
  });

  el.debtList.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-delete');
    if (!btn) return;
    const id = btn.dataset.id;
    state.debts = state.debts.filter(d => d.id !== id);
    updateAll();
  });

  el.pills.forEach(pill => {
    pill.addEventListener('click', () => {
      el.pills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      state.selectedScheduleStrategy = pill.dataset.strategy;
      renderResults();
    });
  });

  el.btnDemo.addEventListener('click', () => {
    state.extraPayment = 300;
    el.extraInput.value = 300;
    state.debts = [
      { id: 'demo1', name: 'Tarjeta de Crédito Tienda', balance: 1450, rate: 24.9, minPayment: 55 },
      { id: 'demo2', name: 'Tarjeta Visa Principal', balance: 5200, rate: 19.5, minPayment: 140 },
      { id: 'demo3', name: 'Préstamo Personal', balance: 3800, rate: 12.0, minPayment: 115 },
      { id: 'demo4', name: 'Crédito Automotriz', balance: 9600, rate: 8.5, minPayment: 230 }
    ];
    el.formError.textContent = '';
    updateAll();
  });

  el.btnClear.addEventListener('click', () => {
    state.debts = [];
    state.extraPayment = 0;
    el.extraInput.value = 0;
    el.formError.textContent = '';
    updateAll();
  });

  window.addEventListener('resize', () => {
    renderResults();
  });

  // Inicialización
  loadState();
  el.extraInput.value = state.extraPayment;
  renderDebtList();
  renderResults();
})();
