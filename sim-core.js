/* ============================================================
   SimTrade Core Engine
   Semua data disimpan di localStorage (browser). Ini SIMULASI
   murni untuk belajar — tidak ada uang, aset, atau transaksi nyata.
   ============================================================ */

const SIM = (() => {

  const K = {
    users: 'sim_users',
    session: 'sim_session',
    assets: 'sim_assets',
    holdings: 'sim_holdings',
    tx: 'sim_transactions',
    withdrawals: 'sim_withdrawals',
    notifications: 'sim_notifications',
    targets: 'sim_targets',
    log: 'sim_activity_log',
    settings: 'sim_settings',
    lastTick: 'sim_last_tick'
  };

  const DEFAULT_ASSETS = [
    { id:'btc', name:'Bitcoin', symbol:'BTC', category:'crypto', color:'#F7931A', price: 950000000, mode:'acak', volatility:'sedang', strength:0.006, history:[] },
    { id:'eth', name:'Ethereum', symbol:'ETH', category:'crypto', color:'#627EEA', price: 48000000, mode:'acak', volatility:'sedang', strength:0.006, history:[] },
    { id:'sol', name:'Solana', symbol:'SOL', category:'crypto', color:'#14F195', price: 2350000, mode:'acak', volatility:'tinggi', strength:0.01, history:[] },
    { id:'bnb', name:'BNB', symbol:'BNB', category:'crypto', color:'#F0B90B', price: 9200000, mode:'acak', volatility:'sedang', strength:0.006, history:[] },
    { id:'emas24', name:'Emas 24K', symbol:'AU24', category:'emas', color:'#FFD700', price: 1450000, mode:'acak', volatility:'rendah', strength:0.002, history:[] },
    { id:'antam', name:'Emas Antam', symbol:'ANTM', category:'emas', color:'#E5C158', price: 1465000, mode:'acak', volatility:'rendah', strength:0.002, history:[] },
    { id:'emasdig', name:'Emas Digital', symbol:'EDIG', category:'emas', color:'#C9A227', price: 1440000, mode:'acak', volatility:'rendah', strength:0.002, history:[] },
  ];

  const DEFAULT_SETTINGS = {
    initialBalance: 1000000, // saldo awal simulasi (bisa diubah admin)
    minWithdraw: 50000,
    marketPaused: false,
    soundOn: true,
    volume: 0.5
  };

  function seedHistory(a){
    const h = [];
    let p = a.price;
    for(let i=0;i<30;i++){
      p = p * (1 + (Math.random()-0.5)*0.004);
      h.push(p);
    }
    a.history = h;
    a.price = h[h.length-1];
    a.prevPrice = h[h.length-2] || a.price;
    return a;
  }

  function init(){
    if(!localStorage.getItem(K.assets)){
      const seeded = DEFAULT_ASSETS.map(a => seedHistory({...a}));
      localStorage.setItem(K.assets, JSON.stringify(seeded));
    }
    if(!localStorage.getItem(K.users)) localStorage.setItem(K.users, JSON.stringify({}));
    if(!localStorage.getItem(K.holdings)) localStorage.setItem(K.holdings, JSON.stringify({}));
    if(!localStorage.getItem(K.tx)) localStorage.setItem(K.tx, JSON.stringify([]));
    if(!localStorage.getItem(K.withdrawals)) localStorage.setItem(K.withdrawals, JSON.stringify([]));
    if(!localStorage.getItem(K.notifications)) localStorage.setItem(K.notifications, JSON.stringify({}));
    if(!localStorage.getItem(K.targets)) localStorage.setItem(K.targets, JSON.stringify({}));
    if(!localStorage.getItem(K.log)) localStorage.setItem(K.log, JSON.stringify([]));
    if(!localStorage.getItem(K.settings)) localStorage.setItem(K.settings, JSON.stringify(DEFAULT_SETTINGS));
  }

  // ---------- generic storage helpers ----------
  const get = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch(e){ return fallback; } };
  const set = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const getAssets = () => get(K.assets, []);
  const saveAssets = (a) => set(K.assets, a);
  const getUsers = () => get(K.users, {});
  const saveUsers = (u) => set(K.users, u);
  const getHoldings = () => get(K.holdings, {});
  const saveHoldings = (h) => set(K.holdings, h);
  const getTx = () => get(K.tx, []);
  const saveTx = (t) => set(K.tx, t);
  const getWithdrawals = () => get(K.withdrawals, []);
  const saveWithdrawals = (w) => set(K.withdrawals, w);
  const getNotifs = () => get(K.notifications, {});
  const saveNotifs = (n) => set(K.notifications, n);
  const getTargets = () => get(K.targets, {});
  const saveTargets = (t) => set(K.targets, t);
  const getLog = () => get(K.log, []);
  const saveLog = (l) => set(K.log, l);
  const getSettings = () => get(K.settings, DEFAULT_SETTINGS);
  const saveSettings = (s) => set(K.settings, s);

  function logActivity(actor, action, detail){
    const log = getLog();
    log.unshift({ actor, action, detail, ts: Date.now() });
    if(log.length > 300) log.length = 300;
    saveLog(log);
  }

  // ---------- auth ----------
  async function hash(text){
    if(window.crypto?.subtle){
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
    }
    // fallback sederhana kalau subtle crypto tak tersedia
    let h = 0;
    for(let i=0;i<text.length;i++){ h = (h*31 + text.charCodeAt(i)) | 0; }
    return 'fallback_' + h;
  }

  async function register(username, email, password){
    username = username.trim();
    email = email.trim().toLowerCase();
    const users = getUsers();
    if(!username || !email || !password) return { ok:false, message:'Semua kolom wajib diisi.' };
    if(users[username]) return { ok:false, message:'Username sudah dipakai.' };
    const emailUsed = Object.values(users).some(u => u.email === email);
    if(emailUsed) return { ok:false, message:'Email sudah terdaftar.' };
    const passwordHash = await hash(password);
    const settings = getSettings();
    users[username] = {
      username, email, passwordHash,
      balance: settings.initialBalance,
      suspended: false,
      createdAt: Date.now()
    };
    saveUsers(users);
    set(K.session, { username });
    logActivity(username, 'Registrasi akun', `Akun baru dibuat, saldo awal Rp${settings.initialBalance.toLocaleString('id-ID')}`);
    return { ok:true };
  }

  async function login(username, password){
    const users = getUsers();
    const u = users[username?.trim()];
    if(!u) return { ok:false, message:'Username tidak ditemukan.' };
    if(u.suspended) return { ok:false, message:'Akun ini di-suspend admin.' };
    const passwordHash = await hash(password);
    if(passwordHash !== u.passwordHash) return { ok:false, message:'Password salah.' };
    set(K.session, { username: u.username });
    logActivity(u.username, 'Login', 'Masuk ke akun');
    return { ok:true };
  }

  function logout(){
    const s = get(K.session, null);
    if(s) logActivity(s.username, 'Logout', 'Keluar dari akun');
    localStorage.removeItem(K.session);
  }

  function getSession(){ return get(K.session, null); }
  function getCurrentUser(){
    const s = getSession();
    if(!s) return null;
    return getUsers()[s.username] || null;
  }

  // ---------- market simulation ----------
  function randSigned(){
    // pseudo-normal antara -1 dan 1, lebih sering di tengah
    return (Math.random()+Math.random()+Math.random()-1.5)/1.5;
  }

  const VOL_MAP = { rendah:0.0025, sedang:0.006, tinggi:0.015 };

  function marketTick(force){
    const settings = getSettings();
    if(settings.marketPaused && !force) return false;

    const now = Date.now();
    const last = Number(localStorage.getItem(K.lastTick) || 0);
    if(!force && now - last < 900) return false;
    localStorage.setItem(K.lastTick, String(now));

    const assets = getAssets();
    assets.forEach(a => {
      const vol = VOL_MAP[a.volatility] ?? 0.006;
      const strength = a.strength ?? vol;
      let changePct;
      if(a.mode === 'naik'){
        changePct = (0.35 + Math.abs(randSigned())*0.65) * strength;
      } else if(a.mode === 'turun'){
        changePct = -(0.35 + Math.abs(randSigned())*0.65) * strength;
      } else {
        changePct = randSigned() * vol;
      }
      a.prevPrice = a.price;
      a.price = Math.max(a.price * (1 + changePct), a.price * 0.02);
      a.history.push(a.price);
      if(a.history.length > 60) a.history.shift();
    });
    saveAssets(assets);
    checkTargets(assets);
    return true;
  }

  function checkTargets(assets){
    const targets = getTargets();
    let changed = false;
    Object.keys(targets).forEach(username => {
      const list = targets[username] || [];
      const remaining = [];
      list.forEach(t => {
        const asset = assets.find(a => a.id === t.assetId);
        if(!asset){ return; }
        const hit = t.direction === 'above' ? asset.price >= t.targetPrice : asset.price <= t.targetPrice;
        if(hit){
          addNotification(username, 'Target Harga Tercapai', `${asset.name} mencapai ${formatCurrency(asset.price)} (target ${formatCurrency(t.targetPrice)})`);
          changed = true;
        } else {
          remaining.push(t);
        }
      });
      targets[username] = remaining;
    });
    if(changed) saveTargets(targets);
  }

  function setTargetPrice(username, assetId, targetPrice, direction){
    const targets = getTargets();
    targets[username] = targets[username] || [];
    targets[username].push({ assetId, targetPrice, direction, ts: Date.now() });
    saveTargets(targets);
  }

  function getUserTargets(username){
    return getTargets()[username] || [];
  }

  // ---------- notifications ----------
  function addNotification(username, title, message){
    const all = getNotifs();
    all[username] = all[username] || [];
    all[username].unshift({ title, message, ts: Date.now(), read:false });
    if(all[username].length > 60) all[username].length = 60;
    saveNotifs(all);
  }
  function getUserNotifs(username){ return getNotifs()[username] || []; }
  function markAllRead(username){
    const all = getNotifs();
    (all[username]||[]).forEach(n => n.read = true);
    saveNotifs(all);
  }
  function unreadCount(username){
    return (getNotifs()[username]||[]).filter(n=>!n.read).length;
  }

  // ---------- trading ----------
  function buyAsset(username, assetId, qty){
    qty = Number(qty);
    if(!qty || qty <= 0) return { ok:false, message:'Jumlah tidak valid.' };
    const users = getUsers();
    const user = users[username];
    const assets = getAssets();
    const asset = assets.find(a=>a.id===assetId);
    if(!asset) return { ok:false, message:'Aset tidak ditemukan.' };
    const cost = asset.price * qty;
    if(user.balance < cost) return { ok:false, message:'Saldo tidak cukup.' };

    user.balance -= cost;
    saveUsers(users);

    const holdings = getHoldings();
    holdings[username] = holdings[username] || {};
    const h = holdings[username][assetId] || { qty:0, avgBuyPrice:0 };
    const totalCost = h.qty * h.avgBuyPrice + cost;
    h.qty += qty;
    h.avgBuyPrice = totalCost / h.qty;
    holdings[username][assetId] = h;
    saveHoldings(holdings);

    addTx({ username, assetId, assetName: asset.name, type:'beli', qty, price: asset.price, total: cost, ts: Date.now() });
    logActivity(username, 'Beli aset', `${qty} ${asset.symbol} @ ${formatCurrency(asset.price)}`);
    return { ok:true, cost };
  }

  function sellAsset(username, assetId, qty){
    qty = Number(qty);
    if(!qty || qty <= 0) return { ok:false, message:'Jumlah tidak valid.' };
    const users = getUsers();
    const user = users[username];
    const assets = getAssets();
    const asset = assets.find(a=>a.id===assetId);
    if(!asset) return { ok:false, message:'Aset tidak ditemukan.' };

    const holdings = getHoldings();
    const h = holdings[username]?.[assetId];
    if(!h || h.qty < qty) return { ok:false, message:'Jumlah kepemilikan tidak cukup.' };

    const proceeds = asset.price * qty;
    h.qty -= qty;
    if(h.qty <= 0.00000001){ delete holdings[username][assetId]; }
    saveHoldings(holdings);

    user.balance += proceeds;
    saveUsers(users);

    addTx({ username, assetId, assetName: asset.name, type:'jual', qty, price: asset.price, total: proceeds, ts: Date.now() });
    logActivity(username, 'Jual aset', `${qty} ${asset.symbol} @ ${formatCurrency(asset.price)}`);
    return { ok:true, proceeds };
  }

  function addTx(t){
    const list = getTx();
    list.unshift(t);
    if(list.length > 500) list.length = 500;
    saveTx(list);
  }
  function getUserTx(username){ return getTx().filter(t=>t.username===username); }

  function getUserHoldings(username){ return getHoldings()[username] || {}; }

  // ---------- withdraw (SIMULASI — bukan transfer uang nyata) ----------
  function requestWithdraw(username, method, account, name, amount){
    amount = Number(amount);
    const settings = getSettings();
    const users = getUsers();
    const user = users[username];
    if(amount < settings.minWithdraw) return { ok:false, message:`Minimal withdraw ${formatCurrency(settings.minWithdraw)}.` };
    if(user.balance < amount) return { ok:false, message:'Saldo tidak cukup.' };
    if(!account || !name) return { ok:false, message:'Lengkapi data penerima.' };

    user.balance -= amount;
    saveUsers(users);

    const list = getWithdrawals();
    const item = { id: 'wd_' + Date.now() + '_' + Math.floor(Math.random()*1000), username, method, account, name, amount, status:'Menunggu', ts: Date.now() };
    list.unshift(item);
    saveWithdrawals(list);
    logActivity(username, 'Ajukan withdraw', `${formatCurrency(amount)} via ${method} (simulasi)`);
    return { ok:true };
  }

  function setWithdrawStatus(id, status, actor='admin'){
    const list = getWithdrawals();
    const item = list.find(w=>w.id===id);
    if(!item) return { ok:false };
    const prevStatus = item.status;
    item.status = status;
    // kalau ditolak, kembalikan saldo (karena tadi sudah dipotong saat request)
    if(status === 'Ditolak' && prevStatus !== 'Ditolak'){
      const users = getUsers();
      if(users[item.username]){
        users[item.username].balance += item.amount;
        saveUsers(users);
      }
    }
    saveWithdrawals(list);
    addNotification(item.username, 'Status Withdraw Diperbarui', `Withdraw ${formatCurrency(item.amount)} kini: ${status}`);
    logActivity(actor, 'Update status withdraw', `${item.username} → ${status}`);
    return { ok:true };
  }

  function getUserWithdrawals(username){ return getWithdrawals().filter(w=>w.username===username); }

  // ---------- admin: asset management ----------
  function upsertAsset(asset){
    const assets = getAssets();
    const idx = assets.findIndex(a=>a.id===asset.id);
    if(idx>=0){ assets[idx] = { ...assets[idx], ...asset }; }
    else { assets.push(seedHistory({ history:[], ...asset })); }
    saveAssets(assets);
    logActivity('admin', 'Kelola aset', `Simpan aset ${asset.name || asset.id}`);
  }
  function removeAsset(assetId){
    saveAssets(getAssets().filter(a=>a.id!==assetId));
    logActivity('admin', 'Hapus aset', assetId);
  }
  function resetAssetPrice(assetId, basePrice){
    const assets = getAssets();
    const a = assets.find(x=>x.id===assetId);
    if(a){
      a.price = basePrice ?? a.price;
      a.history = [a.price];
      saveAssets(assets);
      logActivity('admin', 'Reset harga', assetId);
    }
  }
  function setAssetMode(assetId, mode, strength, volatility){
    const assets = getAssets();
    const a = assets.find(x=>x.id===assetId);
    if(a){
      a.mode = mode;
      if(strength !== undefined) a.strength = strength;
      if(volatility !== undefined) a.volatility = volatility;
      saveAssets(assets);
    }
  }

  function setMarketPaused(paused){
    const s = getSettings(); s.marketPaused = paused; saveSettings(s);
    logActivity('admin', paused ? 'Pause market' : 'Resume market', '');
  }

  function adminSetUserBalance(username, balance){
    const users = getUsers();
    if(users[username]){ users[username].balance = Number(balance); saveUsers(users); logActivity('admin','Ubah saldo user', `${username} → ${formatCurrency(balance)}`); }
  }
  function adminSetSuspend(username, suspended){
    const users = getUsers();
    if(users[username]){ users[username].suspended = suspended; saveUsers(users); logActivity('admin', suspended?'Suspend user':'Aktifkan user', username); }
  }

  // ---------- formatting ----------
  function formatCurrency(v){
    return 'Rp' + Math.round(v).toLocaleString('id-ID');
  }
  function formatPercent(v){
    const sign = v > 0 ? '+' : '';
    return sign + v.toFixed(2) + '%';
  }
  function timeAgo(ts){
    const diff = Math.floor((Date.now()-ts)/1000);
    if(diff < 60) return diff + 'd lalu';
    if(diff < 3600) return Math.floor(diff/60) + 'm lalu';
    if(diff < 86400) return Math.floor(diff/3600) + 'j lalu';
    return Math.floor(diff/86400) + 'h lalu';
  }

  // ---------- sound (sintesis Web Audio — 100% orisinal, bukan file audio) ----------
  let actx = null;
  function ensureAudio(){
    if(!actx){
      try{ actx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){ return null; }
    }
    return actx;
  }
  function playTone(freq, dur, type='sine', gainMul=1){
    const settings = getSettings();
    if(!settings.soundOn) return;
    const ctx = ensureAudio();
    if(!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.0001;
    osc.connect(gain); gain.connect(ctx.destination);
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, settings.volume * gainMul);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }
  const sound = {
    up: () => playTone(880, 0.12, 'sine', 0.5),
    down: () => playTone(220, 0.16, 'sine', 0.5),
    buy: () => { playTone(660,0.08,'triangle'); setTimeout(()=>playTone(990,0.12,'triangle'),70); },
    sell: () => { playTone(520,0.08,'triangle'); setTimeout(()=>playTone(330,0.14,'triangle'),70); },
    withdraw: () => { playTone(440,0.1,'square',0.35); setTimeout(()=>playTone(300,0.14,'square',0.3),90); },
    login: () => { playTone(523,0.08,'sine'); setTimeout(()=>playTone(659,0.08,'sine'),90); setTimeout(()=>playTone(784,0.16,'sine'),180); },
    target: () => { [700,900,1100].forEach((f,i)=>setTimeout(()=>playTone(f,0.14,'sine',0.6), i*90)); }
  };

  init();

  return {
    K, get, set,
    getAssets, saveAssets, getUsers, saveUsers, getHoldings, saveHoldings,
    getTx, getUserTx, getWithdrawals, getUserWithdrawals, getUserNotifs, getUserTargets,
    getSettings, saveSettings, getLog,
    register, login, logout, getSession, getCurrentUser,
    marketTick, setTargetPrice, addNotification, markAllRead, unreadCount,
    buyAsset, sellAsset, getUserHoldings,
    requestWithdraw, setWithdrawStatus,
    upsertAsset, removeAsset, resetAssetPrice, setAssetMode, setMarketPaused,
    adminSetUserBalance, adminSetSuspend,
    formatCurrency, formatPercent, timeAgo,
    sound
  };
})();
