/* ============================================================
   SimTrade — App Logic (SPA sederhana, tanpa framework)
   ============================================================ */

const state = {
  view: 'dashboard',
  selectedAssetId: 'btc',
  mainChart: null,
  marketFilter: 'semua',
  notifOpen: false
};

const CATEGORY_LABEL = { crypto: 'Kripto', emas: 'Emas' };

/* ---------------- AUTH ---------------- */
function toggleAuth(mode){
  document.getElementById('loginForm').style.display = mode==='login' ? 'block' : 'none';
  document.getElementById('registerForm').style.display = mode==='register' ? 'block' : 'none';
  document.getElementById('authTitle').textContent = mode==='login' ? 'Masuk ke SimTrade' : 'Buat Akun SimTrade';
}

async function doLogin(){
  const username = document.getElementById('loginUsername').value;
  const password = document.getElementById('loginPassword').value;
  const res = await SIM.login(username, password);
  if(!res.ok) return toast(res.message, 'err');
  SIM.sound.login();
  bootApp();
}

async function doRegister(){
  const username = document.getElementById('regUsername').value;
  const email = document.getElementById('regEmail').value;
  const password = document.getElementById('regPassword').value;
  if(password.length < 4) return toast('Password minimal 4 karakter.', 'err');
  const res = await SIM.register(username, email, password);
  if(!res.ok) return toast(res.message, 'err');
  SIM.sound.login();
  toast('Akun berhasil dibuat! Selamat datang 🎉');
  bootApp();
}

function logout(){
  SIM.logout();
  clearInterval(window._tick);
  document.getElementById('app').style.display = 'none';
  document.getElementById('bottomNav').style.display = 'none';
  document.getElementById('authScreen').style.display = 'flex';
}

/* ---------------- BOOT ---------------- */
function bootApp(){
  document.getElementById('authScreen').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  document.getElementById('bottomNav').style.display = 'grid';
  goView('dashboard');
  renderTopBar();
  window._tick = setInterval(tickLoop, 1000);
}

function tickLoop(){
  const updated = SIM.marketTick();
  const user = SIM.getCurrentUser();
  if(!user){ logout(); return; }

  const prevUnread = state._unread || 0;
  const unread = SIM.unreadCount(user.username);
  if(unread > prevUnread){
    const notifs = SIM.getUserNotifs(user.username);
    const newest = notifs[0];
    if(newest){ toast(`🔔 ${newest.title}: ${newest.message}`); SIM.sound.target(); }
  }
  state._unread = unread;

  renderTopBar();
  if(state.view === 'dashboard') updateDashboardLive();
  if(state.view === 'market') updateMarketLive();
  if(state.view === 'portfolio') updatePortfolioLive();
  if(state.notifOpen) renderNotifPanel();
}

/* ---------------- TOP BAR / NOTIF ---------------- */
function renderTopBar(){
  const user = SIM.getCurrentUser();
  if(!user) return;
  document.getElementById('topBalance').textContent = SIM.formatCurrency(user.balance);
  const unread = SIM.unreadCount(user.username);
  const badge = document.getElementById('bellBadge');
  if(unread > 0){ badge.style.display='flex'; badge.textContent = unread > 9 ? '9+' : unread; }
  else { badge.style.display = 'none'; }
}

function toggleNotifPanel(){
  state.notifOpen = !state.notifOpen;
  const panel = document.getElementById('notifPanel');
  panel.style.display = state.notifOpen ? 'block' : 'none';
  if(state.notifOpen){
    renderNotifPanel();
    const user = SIM.getCurrentUser();
    SIM.markAllRead(user.username);
    renderTopBar();
  }
}

function renderNotifPanel(){
  const user = SIM.getCurrentUser();
  const notifs = SIM.getUserNotifs(user.username);
  const panel = document.getElementById('notifPanel');
  if(notifs.length === 0){
    panel.innerHTML = '<div class="empty-state">Belum ada notifikasi</div>';
    return;
  }
  panel.innerHTML = notifs.slice(0,30).map(n => `
    <div class="notif-item">
      <div class="notif-title">${n.title}</div>
      <div class="notif-msg">${n.message}</div>
      <div class="notif-time">${SIM.timeAgo(n.ts)}</div>
    </div>
  `).join('');
}

/* ---------------- TOAST ---------------- */
function toast(msg, type=''){
  const wrap = document.getElementById('toast-wrap');
  const el = document.createElement('div');
  el.className = 'toast' + (type==='err' ? ' err' : '');
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(()=>{ el.style.opacity='0'; el.style.transition='opacity .3s'; setTimeout(()=>el.remove(), 300); }, 3200);
}

/* ---------------- NAV ---------------- */
function goView(view){
  state.view = view;
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.view === view);
  });
  const renderers = {
    dashboard: renderDashboard, market: renderMarket, buy: renderBuy, sell: renderSell,
    portfolio: renderPortfolio, withdraw: renderWithdraw, history: renderHistory, profile: renderProfile
  };
  (renderers[view] || renderDashboard)();
}

/* ---------------- SPARKLINE (canvas kecil, tanpa Chart.js) ---------------- */
function drawSparkline(canvas, history, isUp){
  if(!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0,0,w,h);
  if(!history || history.length < 2) return;
  const min = Math.min(...history), max = Math.max(...history);
  const range = (max - min) || 1;
  const step = w / (history.length - 1);
  ctx.beginPath();
  history.forEach((v,i) => {
    const x = i * step;
    const y = h - ((v - min) / range) * (h - 4) - 2;
    if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.strokeStyle = isUp ? '#22C55E' : '#F87171';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

/* ---------------- DASHBOARD ---------------- */
function renderDashboard(){
  const user = SIM.getCurrentUser();
  const assets = SIM.getAssets();
  const holdings = SIM.getUserHoldings(user.username);

  let portfolioValue = 0, portfolioCost = 0;
  Object.keys(holdings).forEach(id => {
    const a = assets.find(x=>x.id===id);
    if(a){ portfolioValue += a.price * holdings[id].qty; portfolioCost += holdings[id].avgBuyPrice * holdings[id].qty; }
  });
  const pl = portfolioValue - portfolioCost;

  const selected = assets.find(a=>a.id===state.selectedAssetId) || assets[0];

  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="grid-2">
        <div class="card">
          <div class="stat-label">Saldo Tersedia</div>
          <div class="stat-value">${SIM.formatCurrency(user.balance)}</div>
        </div>
        <div class="card">
          <div class="stat-label">Nilai Portofolio</div>
          <div class="stat-value">${SIM.formatCurrency(portfolioValue)}</div>
        </div>
      </div>
      <div class="card" style="margin-top:12px;">
        <div class="stat-label">Profit / Loss Total</div>
        <div class="stat-value ${pl>=0?'up':'down'}" id="dashPL">${pl>=0?'+':''}${SIM.formatCurrency(pl)}</div>
      </div>

      <div class="section-title">Grafik Harga Real-Time</div>
      <div class="card glow-card">
        <select id="dashAssetSelect" onchange="changeSelectedAsset(this.value)" style="margin-bottom:12px;">
          ${assets.map(a=>`<option value="${a.id}" ${a.id===selected.id?'selected':''}>${a.name} (${a.symbol})</option>`).join('')}
        </select>
        <div style="display:flex; align-items:baseline; gap:10px; margin-bottom:8px;">
          <div class="stat-value" id="dashPrice">${SIM.formatCurrency(selected.price)}</div>
          <div class="asset-change ${selected.price>=selected.prevPrice?'up':'down'}" id="dashChange">
            ${changeLabel(selected)}
          </div>
        </div>
        <canvas id="mainChart" height="180"></canvas>
      </div>

      <div class="section-title">Ringkasan Market</div>
      <div class="card" id="dashMarketList"></div>
    </div>
  `;
  buildMainChart(selected);
  renderMiniMarketList();
}

function changeLabel(a){
  const pct = a.prevPrice ? ((a.price - a.prevPrice)/a.prevPrice*100) : 0;
  return SIM.formatPercent(pct);
}

function changeSelectedAsset(id){
  state.selectedAssetId = id;
  renderDashboard();
}

function buildMainChart(asset){
  const ctx = document.getElementById('mainChart');
  if(!ctx) return;
  if(state.mainChart){ state.mainChart.destroy(); }
  const gradient = ctx.getContext('2d').createLinearGradient(0,0,0,180);
  const up = asset.price >= (asset.prevPrice ?? asset.price);
  const color = up ? '#22C55E' : '#F87171';
  gradient.addColorStop(0, up ? 'rgba(34,197,94,0.35)' : 'rgba(248,113,113,0.35)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');

  state.mainChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: asset.history.map((_,i)=>i),
      datasets: [{
        data: asset.history,
        borderColor: color,
        backgroundColor: gradient,
        borderWidth: 2.5,
        pointRadius: 0,
        fill: true,
        tension: 0.35
      }]
    },
    options: {
      responsive: true,
      animation: { duration: 400 },
      plugins: {
        legend: { display:false },
        tooltip: {
          callbacks: { label: (ctx) => SIM.formatCurrency(ctx.parsed.y) }
        }
      },
      scales: {
        x: { display:false },
        y: { display:false }
      }
    }
  });
}

function updateDashboardLive(){
  if(!document.getElementById('mainChart')) return;
  const assets = SIM.getAssets();
  const asset = assets.find(a=>a.id===state.selectedAssetId) || assets[0];
  const user = SIM.getCurrentUser();

  document.getElementById('dashPrice').textContent = SIM.formatCurrency(asset.price);
  const changeEl = document.getElementById('dashChange');
  const up = asset.price >= asset.prevPrice;
  changeEl.textContent = changeLabel(asset);
  changeEl.className = 'asset-change ' + (up ? 'up' : 'down');

  if(state.mainChart){
    state.mainChart.data.labels = asset.history.map((_,i)=>i);
    state.mainChart.data.datasets[0].data = asset.history;
    const color = up ? '#22C55E' : '#F87171';
    state.mainChart.data.datasets[0].borderColor = color;
    state.mainChart.update('none');
  }

  // efek suara mengikuti pergerakan aset yang sedang dilihat
  if(asset.prevPrice){ up ? SIM.sound.up() : SIM.sound.down(); }

  // update PL card
  const holdings = SIM.getUserHoldings(user.username);
  let portfolioValue=0, portfolioCost=0;
  Object.keys(holdings).forEach(id=>{
    const a = assets.find(x=>x.id===id);
    if(a){ portfolioValue += a.price*holdings[id].qty; portfolioCost += holdings[id].avgBuyPrice*holdings[id].qty; }
  });
  const pl = portfolioValue - portfolioCost;
  const plEl = document.getElementById('dashPL');
  if(plEl){ plEl.textContent = (pl>=0?'+':'')+SIM.formatCurrency(pl); plEl.className = 'stat-value ' + (pl>=0?'up':'down'); }

  renderMiniMarketList();
}

function renderMiniMarketList(){
  const el = document.getElementById('dashMarketList');
  if(!el) return;
  const assets = SIM.getAssets();
  el.innerHTML = assets.map(a => assetRowHtml(a)).join('');
  assets.forEach(a => drawSparkline(document.getElementById('spark_'+a.id), a.history, a.price>=a.prevPrice));
}

function assetRowHtml(a){
  const up = a.price >= (a.prevPrice ?? a.price);
  return `
    <div class="asset-row" onclick="changeSelectedAsset('${a.id}'); goView('dashboard');">
      <div class="asset-left">
        <div class="asset-icon" style="background:${a.color}22; color:${a.color}; border:1px solid ${a.color}55;">${a.symbol.slice(0,3)}</div>
        <div>
          <div class="asset-name">${a.name}</div>
          <div class="asset-sym">${a.symbol} · ${CATEGORY_LABEL[a.category]||a.category}</div>
        </div>
      </div>
      <canvas class="sparkline" id="spark_${a.id}" width="54" height="28"></canvas>
      <div class="asset-right">
        <div class="asset-price">${SIM.formatCurrency(a.price)}</div>
        <div class="asset-change ${up?'up':'down'}">${changeLabel(a)}</div>
      </div>
    </div>
  `;
}

/* ---------------- MARKET ---------------- */
function renderMarket(){
  const assets = SIM.getAssets();
  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="tabs">
        <button class="tab-btn ${state.marketFilter==='semua'?'active':''}" onclick="setMarketFilter('semua')">Semua</button>
        <button class="tab-btn ${state.marketFilter==='crypto'?'active':''}" onclick="setMarketFilter('crypto')">Kripto</button>
        <button class="tab-btn ${state.marketFilter==='emas'?'active':''}" onclick="setMarketFilter('emas')">Emas</button>
      </div>
      <div class="card" id="marketList"></div>

      <div class="section-title">Pasang Target Harga</div>
      <div class="card">
        <div class="input-group">
          <label class="input-label">Aset</label>
          <select id="targetAsset">${assets.map(a=>`<option value="${a.id}">${a.name}</option>`).join('')}</select>
        </div>
        <div class="grid-2">
          <div class="input-group">
            <label class="input-label">Harga Target (Rp)</label>
            <input class="input" id="targetPrice" type="number" placeholder="cth: 1000000000" />
          </div>
          <div class="input-group">
            <label class="input-label">Kondisi</label>
            <select id="targetDirection">
              <option value="above">Jika naik ke atas target</option>
              <option value="below">Jika turun ke bawah target</option>
            </select>
          </div>
        </div>
        <button class="btn btn-primary btn-block" onclick="setTarget()">Simpan Target</button>
      </div>
    </div>
  `;
  updateMarketLive();
}

function setMarketFilter(f){ state.marketFilter = f; renderMarket(); }

function updateMarketLive(){
  const el = document.getElementById('marketList');
  if(!el) return;
  const assets = SIM.getAssets().filter(a => state.marketFilter==='semua' ? true : a.category===state.marketFilter);
  el.innerHTML = assets.map(a => assetRowHtml(a)).join('');
  assets.forEach(a => drawSparkline(document.getElementById('spark_'+a.id), a.history, a.price>=a.prevPrice));
}

function setTarget(){
  const user = SIM.getCurrentUser();
  const assetId = document.getElementById('targetAsset').value;
  const price = Number(document.getElementById('targetPrice').value);
  const direction = document.getElementById('targetDirection').value;
  if(!price || price<=0) return toast('Masukkan harga target yang valid.', 'err');
  SIM.setTargetPrice(user.username, assetId, price, direction);
  toast('Target harga disimpan ✅');
  document.getElementById('targetPrice').value = '';
}

/* ---------------- BUY ---------------- */
function renderBuy(){
  const assets = SIM.getAssets();
  const user = SIM.getCurrentUser();
  const selected = assets.find(a=>a.id===state.selectedAssetId) || assets[0];
  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="card glow-card">
        <div class="input-group">
          <label class="input-label">Pilih Aset</label>
          <select id="buyAsset" onchange="renderBuyPreview()">
            ${assets.map(a=>`<option value="${a.id}" ${a.id===selected.id?'selected':''}>${a.name} — ${SIM.formatCurrency(a.price)}</option>`).join('')}
          </select>
        </div>
        <div class="input-group">
          <label class="input-label">Jumlah</label>
          <input class="input" id="buyQty" type="number" min="0" step="any" placeholder="0" oninput="renderBuyPreview()" />
        </div>
        <div class="card" style="background:rgba(255,255,255,0.03); box-shadow:none;">
          <div class="stat-label">Estimasi Total</div>
          <div class="stat-value" id="buyTotal">Rp0</div>
        </div>
        <div style="height:12px;"></div>
        <div class="stat-label">Saldo tersedia: <b style="color:var(--mint)">${SIM.formatCurrency(user.balance)}</b></div>
        <div style="height:12px;"></div>
        <button class="btn btn-primary btn-block" onclick="submitBuy()">Beli Sekarang (Simulasi)</button>
      </div>
    </div>
  `;
  renderBuyPreview();
}
function renderBuyPreview(){
  const assets = SIM.getAssets();
  const id = document.getElementById('buyAsset').value;
  state.selectedAssetId = id;
  const asset = assets.find(a=>a.id===id);
  const qty = Number(document.getElementById('buyQty').value) || 0;
  document.getElementById('buyTotal').textContent = SIM.formatCurrency(asset.price * qty);
}
function submitBuy(){
  const user = SIM.getCurrentUser();
  const id = document.getElementById('buyAsset').value;
  const qty = document.getElementById('buyQty').value;
  const res = SIM.buyAsset(user.username, id, qty);
  if(!res.ok) return toast(res.message, 'err');
  SIM.sound.buy();
  toast('Pembelian simulasi berhasil ✅');
  renderTopBar();
  renderBuy();
}

/* ---------------- SELL ---------------- */
function renderSell(){
  const user = SIM.getCurrentUser();
  const assets = SIM.getAssets();
  const holdings = SIM.getUserHoldings(user.username);
  const ownedIds = Object.keys(holdings);

  if(ownedIds.length === 0){
    document.getElementById('viewArea').innerHTML = `
      <div class="view">
        <div class="card empty-state">Kamu belum memiliki aset apa pun.<br>Beli dulu di menu "Beli".</div>
      </div>
    `;
    return;
  }

  const firstId = ownedIds.includes(state.selectedAssetId) ? state.selectedAssetId : ownedIds[0];

  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="card glow-card">
        <div class="input-group">
          <label class="input-label">Pilih Aset</label>
          <select id="sellAsset" onchange="renderSellPreview()">
            ${ownedIds.map(id=>{
              const a = assets.find(x=>x.id===id);
              return `<option value="${id}" ${id===firstId?'selected':''}>${a.name} — dimiliki ${holdings[id].qty}</option>`;
            }).join('')}
          </select>
        </div>
        <div class="input-group">
          <label class="input-label">Jumlah</label>
          <input class="input" id="sellQty" type="number" min="0" step="any" placeholder="0" oninput="renderSellPreview()" />
        </div>
        <div class="card" style="background:rgba(255,255,255,0.03); box-shadow:none;">
          <div class="stat-label">Estimasi Diterima</div>
          <div class="stat-value" id="sellTotal">Rp0</div>
        </div>
        <div style="height:12px;"></div>
        <div class="stat-label" id="sellOwned"></div>
        <div style="height:12px;"></div>
        <button class="btn btn-danger btn-block" onclick="submitSell()">Jual Sekarang (Simulasi)</button>
      </div>
    </div>
  `;
  renderSellPreview();
}
function renderSellPreview(){
  const user = SIM.getCurrentUser();
  const assets = SIM.getAssets();
  const holdings = SIM.getUserHoldings(user.username);
  const id = document.getElementById('sellAsset').value;
  state.selectedAssetId = id;
  const asset = assets.find(a=>a.id===id);
  const qty = Number(document.getElementById('sellQty').value) || 0;
  document.getElementById('sellTotal').textContent = SIM.formatCurrency(asset.price * qty);
  document.getElementById('sellOwned').innerHTML = `Dimiliki: <b style="color:var(--mint)">${holdings[id]?.qty ?? 0} ${asset.symbol}</b>`;
}
function submitSell(){
  const user = SIM.getCurrentUser();
  const id = document.getElementById('sellAsset').value;
  const qty = document.getElementById('sellQty').value;
  const res = SIM.sellAsset(user.username, id, qty);
  if(!res.ok) return toast(res.message, 'err');
  SIM.sound.sell();
  toast('Penjualan simulasi berhasil ✅');
  renderTopBar();
  renderSell();
}

/* ---------------- PORTFOLIO ---------------- */
function renderPortfolio(){
  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="section-title">Portofolio Live</div>
      <div id="portfolioList"></div>
    </div>
  `;
  updatePortfolioLive();
}

function updatePortfolioLive(){
  const wrap = document.getElementById('portfolioList');
  if(!wrap) return;
  const user = SIM.getCurrentUser();
  const assets = SIM.getAssets();
  const holdings = SIM.getUserHoldings(user.username);
  const ids = Object.keys(holdings);

  if(ids.length === 0){
    wrap.innerHTML = '<div class="card empty-state">Belum ada aset di portofolio.<br>Yuk mulai "Beli" aset pertamamu.</div>';
    return;
  }

  const rows = ids.map(id => {
    const a = assets.find(x=>x.id===id);
    const h = holdings[id];
    const value = a.price * h.qty;
    const cost = a.avgBuyPrice !== undefined ? h.avgBuyPrice * h.qty : h.avgBuyPrice * h.qty;
    const pl = value - (h.avgBuyPrice * h.qty);
    const plPct = h.avgBuyPrice ? (pl / (h.avgBuyPrice*h.qty)) * 100 : 0;
    return { id, a, h, value, pl, plPct };
  });

  const best = rows.reduce((m,r)=> r.plPct > (m?.plPct ?? -Infinity) ? r : m, null);
  const worst = rows.reduce((m,r)=> r.plPct < (m?.plPct ?? Infinity) ? r : m, null);

  wrap.innerHTML = rows.map(r => {
    const up = r.pl >= 0;
    const isBest = best && r.id===best.id && rows.length>1;
    const isWorst = worst && r.id===worst.id && rows.length>1;
    return `
      <div class="card ${up?'':''}" style="margin-bottom:10px; ${isBest?'border-color:rgba(34,197,94,0.5);':''} ${isWorst?'border-color:rgba(248,113,113,0.5);':''}">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div class="asset-left">
            <div class="asset-icon" style="background:${r.a.color}22; color:${r.a.color}; border:1px solid ${r.a.color}55;">${r.a.symbol.slice(0,3)}</div>
            <div>
              <div class="asset-name">${r.a.name} ${isBest?'<span class="badge badge-up">Top Profit</span>':''} ${isWorst?'<span class="badge badge-down">Terendah</span>':''}</div>
              <div class="asset-sym">${r.h.qty} ${r.a.symbol} · avg ${SIM.formatCurrency(r.h.avgBuyPrice)}</div>
            </div>
          </div>
          <canvas class="sparkline" id="pspark_${r.id}" width="56" height="30"></canvas>
        </div>
        <div class="grid-2" style="margin-top:12px;">
          <div>
            <div class="stat-label">Nilai Sekarang</div>
            <div class="stat-value" style="font-size:15px;">${SIM.formatCurrency(r.value)}</div>
          </div>
          <div>
            <div class="stat-label">Profit / Loss</div>
            <div class="stat-value ${up?'up':'down'}" style="font-size:15px;">
              ${up?'▲':'▼'} ${SIM.formatCurrency(Math.abs(r.pl))} (${SIM.formatPercent(r.plPct)})
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  rows.forEach(r => drawSparkline(document.getElementById('pspark_'+r.id), r.a.history, r.a.price>=r.a.prevPrice));
}

/* ---------------- WITHDRAW ---------------- */
function renderWithdraw(){
  const user = SIM.getCurrentUser();
  const settings = SIM.getSettings();
  const list = SIM.getUserWithdrawals(user.username);
  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="card glow-card">
        <div class="input-group">
          <label class="input-label">Metode</label>
          <select id="wdMethod">
            <option value="OVO">OVO</option>
            <option value="DANA">DANA</option>
            <option value="GoPay">GoPay</option>
          </select>
        </div>
        <div class="input-group">
          <label class="input-label">Nomor Tujuan</label>
          <input class="input" id="wdAccount" placeholder="0812xxxxxxx" />
        </div>
        <div class="input-group">
          <label class="input-label">Nama Penerima</label>
          <input class="input" id="wdName" placeholder="Nama sesuai akun" />
        </div>
        <div class="input-group">
          <label class="input-label">Nominal (min ${SIM.formatCurrency(settings.minWithdraw)})</label>
          <input class="input" id="wdAmount" type="number" placeholder="0" />
        </div>
        <button class="btn btn-primary btn-block" onclick="submitWithdraw()">Ajukan Withdraw (Simulasi)</button>
        <div class="sim-disclaimer" style="margin-top:14px;">Ini simulasi — tidak ada dana nyata yang benar-benar dikirim ke akun e-wallet mana pun.</div>
      </div>

      <div class="section-title">Riwayat Withdraw</div>
      <div class="card" id="wdHistory">
        ${list.length===0 ? '<div class="empty-state">Belum ada pengajuan withdraw.</div>' : list.map(w => `
          <div class="asset-row">
            <div>
              <div class="asset-name">${w.method} · ${w.account}</div>
              <div class="asset-sym">${SIM.timeAgo(w.ts)}</div>
            </div>
            <div class="asset-right">
              <div class="asset-price">${SIM.formatCurrency(w.amount)}</div>
              <span class="badge ${statusBadgeClass(w.status)}">${w.status}</span>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
function statusBadgeClass(status){
  return { 'Menunggu':'badge-wait', 'Diproses':'badge-info', 'Berhasil':'badge-ok', 'Ditolak':'badge-reject' }[status] || 'badge-info';
}
function submitWithdraw(){
  const user = SIM.getCurrentUser();
  const method = document.getElementById('wdMethod').value;
  const account = document.getElementById('wdAccount').value;
  const name = document.getElementById('wdName').value;
  const amount = document.getElementById('wdAmount').value;
  const res = SIM.requestWithdraw(user.username, method, account, name, amount);
  if(!res.ok) return toast(res.message, 'err');
  SIM.sound.withdraw();
  toast('Pengajuan withdraw simulasi terkirim, menunggu diproses admin.');
  renderTopBar();
  renderWithdraw();
}

/* ---------------- HISTORY ---------------- */
function renderHistory(){
  const user = SIM.getCurrentUser();
  const tx = SIM.getUserTx(user.username);
  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="section-title">Riwayat Transaksi</div>
      <div class="card">
        ${tx.length===0 ? '<div class="empty-state">Belum ada transaksi.</div>' : tx.map(t => `
          <div class="asset-row">
            <div>
              <div class="asset-name">${t.type==='beli'?'🟢 Beli':'🔴 Jual'} ${t.assetName}</div>
              <div class="asset-sym">${t.qty} unit @ ${SIM.formatCurrency(t.price)} · ${SIM.timeAgo(t.ts)}</div>
            </div>
            <div class="asset-right">
              <div class="asset-price">${SIM.formatCurrency(t.total)}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/* ---------------- PROFILE ---------------- */
function renderProfile(){
  const user = SIM.getCurrentUser();
  const settings = SIM.getSettings();
  document.getElementById('viewArea').innerHTML = `
    <div class="view">
      <div class="card glow-card" style="text-align:center;">
        <div class="auth-logo" style="margin:0 auto 12px;">${user.username.slice(0,1).toUpperCase()}</div>
        <div style="font-weight:800; font-size:16px;">${user.username}</div>
        <div style="color:var(--muted); font-size:12.5px;">${user.email}</div>
      </div>

      <div class="section-title">Pengaturan Suara</div>
      <div class="card">
        <div class="slider-row" style="justify-content:space-between; margin-bottom:14px;">
          <div>
            <div style="font-weight:700; font-size:13.5px;">Efek Suara</div>
            <div class="stat-label">Bunyi naik/turun, beli/jual, dll</div>
          </div>
          <div class="switch ${settings.soundOn?'on':''}" onclick="toggleSound()"><div class="knob"></div></div>
        </div>
        <label class="input-label">Volume</label>
        <input type="range" min="0" max="1" step="0.05" value="${settings.volume}" oninput="setVolume(this.value)" style="width:100%;" />
      </div>

      <div class="section-title">Lainnya</div>
      <div class="card">
        <button class="btn btn-ghost btn-block" onclick="window.open('admin.html','_blank')">Buka Panel Admin (Demo)</button>
        <div style="height:10px;"></div>
        <button class="btn btn-danger btn-block" onclick="logout()">Keluar</button>
      </div>

      <div class="sim-disclaimer">
        SimTrade v1 — Aplikasi simulasi edukasi. Semua data tersimpan lokal di
        browser kamu (localStorage) dan akan hilang jika cache/data situs dibersihkan.
      </div>
    </div>
  `;
}
function toggleSound(){
  const s = SIM.getSettings();
  s.soundOn = !s.soundOn;
  SIM.saveSettings(s);
  renderProfile();
}
function setVolume(v){
  const s = SIM.getSettings();
  s.volume = Number(v);
  SIM.saveSettings(s);
}

/* ---------------- INIT ---------------- */
(function initOnLoad(){
  const session = SIM.getSession();
  if(session && SIM.getCurrentUser()){
    bootApp();
  }
})();
