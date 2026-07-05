/* ============================================================
   SimTrade Admin Panel logic
   ============================================================ */

function toast(msg, type=''){
  const wrap = document.getElementById('toast-wrap');
  const el = document.createElement('div');
  el.className = 'toast' + (type==='err' ? ' err' : '');
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(()=>{ el.style.opacity='0'; el.style.transition='opacity .3s'; setTimeout(()=>el.remove(), 300); }, 3000);
}

function renderAll(){
  renderStats();
  renderAssetTable();
  renderUserTable();
  renderWithdrawTable();
  renderLogTable();
  const s = SIM.getSettings();
  document.getElementById('settingInitialBalance').value = s.initialBalance;
  document.getElementById('settingMinWithdraw').value = s.minWithdraw;
  document.getElementById('pauseBtn').textContent = s.marketPaused ? '▶ Resume Market' : '⏸ Pause Market';
}

function renderStats(){
  const users = SIM.getUsers();
  const assets = SIM.getAssets();
  const withdrawals = SIM.getWithdrawals();
  const tx = SIM.get(SIM.K.tx, []);
  const totalBalance = Object.values(users).reduce((s,u)=>s+u.balance,0);
  const pendingWd = withdrawals.filter(w=>w.status==='Menunggu').length;

  const cards = [
    ['Total User', Object.keys(users).length],
    ['Total Aset', assets.length],
    ['Total Transaksi', tx.length],
    ['Withdraw Menunggu', pendingWd],
    ['Total Saldo Simulasi', SIM.formatCurrency(totalBalance)],
  ];
  document.getElementById('statCards').innerHTML = cards.map(([label,val])=>`
    <div class="card">
      <div class="stat-label">${label}</div>
      <div class="stat-value" style="font-size:18px;">${val}</div>
    </div>
  `).join('');
}

function renderAssetTable(){
  const assets = SIM.getAssets();
  const rows = assets.map(a => `
    <tr>
      <td><b>${a.name}</b><br><span style="color:var(--muted); font-size:11px;">${a.symbol} · ${a.category}</span></td>
      <td>${SIM.formatCurrency(a.price)}</td>
      <td>
        <div class="mode-btns">
          <button class="mode-btn ${a.mode==='turun'?'active-turun':''}" onclick="setMode('${a.id}','turun')">🔻 Turun</button>
          <button class="mode-btn ${a.mode==='naik'?'active-naik':''}" onclick="setMode('${a.id}','naik')">🟢 Naik</button>
          <button class="mode-btn ${a.mode==='acak'?'active-acak':''}" onclick="setMode('${a.id}','acak')">🎲 Acak</button>
        </div>
      </td>
      <td style="min-width:110px;">
        <select onchange="setVolatility('${a.id}', this.value)" style="padding:6px 8px; font-size:11px;">
          <option value="rendah" ${a.volatility==='rendah'?'selected':''}>Rendah</option>
          <option value="sedang" ${a.volatility==='sedang'?'selected':''}>Sedang</option>
          <option value="tinggi" ${a.volatility==='tinggi'?'selected':''}>Tinggi</option>
        </select>
      </td>
      <td style="min-width:100px;">
        <input type="number" step="0.001" value="${a.strength}" style="width:80px; padding:6px 8px; border-radius:8px; border:1px solid var(--border); background:rgba(6,26,18,0.6); color:var(--text); font-size:11px;"
          onchange="setStrength('${a.id}', this.value)" />
      </td>
      <td>
        <button class="mode-btn" onclick="resetPrice('${a.id}')">Reset</button>
        <button class="mode-btn" style="color:var(--red);" onclick="deleteAsset('${a.id}')">Hapus</button>
      </td>
    </tr>
  `).join('');
  document.getElementById('assetTable').innerHTML = `
    <thead><tr><th>Aset</th><th>Harga</th><th>Mode</th><th>Volatilitas</th><th>Kekuatan</th><th>Aksi</th></tr></thead>
    <tbody>${rows}</tbody>
  `;
}

function setMode(id, mode){ SIM.setAssetMode(id, mode); renderAssetTable(); toast(`Mode ${id} diubah ke ${mode}`); }
function setVolatility(id, vol){ SIM.setAssetMode(id, SIM.getAssets().find(a=>a.id===id).mode, undefined, vol); renderAssetTable(); }
function setStrength(id, val){ SIM.setAssetMode(id, SIM.getAssets().find(a=>a.id===id).mode, Number(val)); }
function resetPrice(id){
  const price = prompt('Reset ke harga berapa (Rp)? Kosongkan untuk pakai harga sekarang.');
  SIM.resetAssetPrice(id, price ? Number(price) : undefined);
  renderAssetTable();
  toast('Harga aset di-reset');
}
function deleteAsset(id){
  if(!confirm('Yakin hapus aset ini? Kepemilikan user pada aset ini tidak akan terhitung lagi.')) return;
  SIM.removeAsset(id);
  renderAssetTable();
  renderStats();
}

function addNewAsset(){
  const id = document.getElementById('newAssetId').value.trim().toLowerCase();
  const name = document.getElementById('newAssetName').value.trim();
  const symbol = document.getElementById('newAssetSymbol').value.trim().toUpperCase();
  const category = document.getElementById('newAssetCategory').value;
  const price = Number(document.getElementById('newAssetPrice').value);
  const color = document.getElementById('newAssetColor').value || '#22C55E';

  if(!id || !name || !symbol || !price){ toast('Lengkapi semua kolom aset baru.', 'err'); return; }
  if(SIM.getAssets().some(a=>a.id===id)){ toast('ID aset sudah dipakai.', 'err'); return; }

  SIM.upsertAsset({ id, name, symbol, category, color, price, mode:'acak', volatility:'sedang', strength:0.006 });
  toast('Aset baru ditambahkan ✅');
  document.getElementById('newAssetId').value = '';
  document.getElementById('newAssetName').value = '';
  document.getElementById('newAssetSymbol').value = '';
  document.getElementById('newAssetPrice').value = '';
  renderAssetTable();
  renderStats();
}

function toggleMarketPause(){
  const s = SIM.getSettings();
  SIM.setMarketPaused(!s.marketPaused);
  renderAll();
}

function saveGeneralSettings(){
  const s = SIM.getSettings();
  s.initialBalance = Number(document.getElementById('settingInitialBalance').value) || s.initialBalance;
  s.minWithdraw = Number(document.getElementById('settingMinWithdraw').value) || s.minWithdraw;
  SIM.saveSettings(s);
  toast('Pengaturan umum disimpan ✅');
}

function renderUserTable(){
  const users = SIM.getUsers();
  const rows = Object.values(users).map(u => `
    <tr>
      <td><b>${u.username}</b><br><span style="color:var(--muted); font-size:11px;">${u.email}</span></td>
      <td>
        <input type="number" value="${Math.round(u.balance)}" style="width:120px; padding:6px 8px; border-radius:8px; border:1px solid var(--border); background:rgba(6,26,18,0.6); color:var(--text); font-size:11px;"
          onchange="changeBalance('${u.username}', this.value)" />
      </td>
      <td>${u.suspended ? '<span class="badge badge-reject">Suspended</span>' : '<span class="badge badge-ok">Aktif</span>'}</td>
      <td>
        <button class="mode-btn" onclick="toggleSuspend('${u.username}', ${!u.suspended})">${u.suspended?'Aktifkan':'Suspend'}</button>
      </td>
    </tr>
  `).join('');
  document.getElementById('userTable').innerHTML = `
    <thead><tr><th>User</th><th>Saldo (Rp)</th><th>Status</th><th>Aksi</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" style="text-align:center; color:var(--muted);">Belum ada user terdaftar</td></tr>'}</tbody>
  `;
}
function changeBalance(username, val){
  SIM.adminSetUserBalance(username, val);
  toast(`Saldo ${username} diperbarui`);
  renderStats();
}
function toggleSuspend(username, val){
  SIM.adminSetSuspend(username, val);
  renderUserTable();
}

function renderWithdrawTable(){
  const list = SIM.getWithdrawals();
  const rows = list.map(w => `
    <tr>
      <td><b>${w.username}</b><br><span style="color:var(--muted); font-size:11px;">${w.method} · ${w.account}</span></td>
      <td>${SIM.formatCurrency(w.amount)}</td>
      <td><span class="badge ${ {Menunggu:'badge-wait',Diproses:'badge-info',Berhasil:'badge-ok',Ditolak:'badge-reject'}[w.status] }">${w.status}</span></td>
      <td>
        <select onchange="updateWithdraw('${w.id}', this.value)" style="padding:6px 8px; font-size:11px;">
          <option value="">Ubah status...</option>
          <option value="Diproses">Diproses</option>
          <option value="Berhasil">Berhasil</option>
          <option value="Ditolak">Ditolak</option>
        </select>
      </td>
    </tr>
  `).join('');
  document.getElementById('withdrawTable').innerHTML = `
    <thead><tr><th>User</th><th>Nominal</th><th>Status</th><th>Aksi</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" style="text-align:center; color:var(--muted);">Belum ada pengajuan withdraw</td></tr>'}</tbody>
  `;
}
function updateWithdraw(id, status){
  if(!status) return;
  SIM.setWithdrawStatus(id, status);
  renderWithdrawTable();
  renderStats();
  toast('Status withdraw diperbarui');
}

function renderLogTable(){
  const log = SIM.getLog();
  const rows = log.slice(0,80).map(l => `
    <tr>
      <td>${SIM.timeAgo(l.ts)}</td>
      <td>${l.actor}</td>
      <td>${l.action}</td>
      <td style="color:var(--muted);">${l.detail||''}</td>
    </tr>
  `).join('');
  document.getElementById('logTable').innerHTML = `
    <thead><tr><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Detail</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" style="text-align:center; color:var(--muted);">Belum ada aktivitas</td></tr>'}</tbody>
  `;
}

renderAll();
setInterval(()=>{
  SIM.marketTick();
  renderAssetTable();
  renderStats();
}, 1000);
