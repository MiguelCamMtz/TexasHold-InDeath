const roomCode = (location.pathname.match(/\/room\/([A-Z0-9]{6})/i)?.[1] || '').toUpperCase();
const myId = (() => {
  const rand = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36));
  return 'p_' + String(rand).replace(/[^a-zA-Z0-9]/g, '').slice(0, 18);
})();
let myName = normalizeName(localStorage.getItem('dmh_name') || '');
let selectedMask = 'auto';

let ws = null;
let state = null;
let reconnectTimer = null;
let pendingTurn = null;
let activeChannel = 'chat';
let loadedHostLogs = false;
let contractSignTimer = null;
let gameEnded = false;
let roundEnded = false;
const NORMAL_PAGE_TITLE = document.title || 'Texas Hold’in Death · Sala';
const TURN_PAGE_TITLE = '[SUA VEZ] Dead Man’s Hold’em';
let turnTitleBlinkTimer = null;
let turnAlertActive = false;
let manualDisconnect = false;
let pageUnloading = false;
let commandSuggestIndex = 0;
const RED_SUITS = ['♥','♦'];
const BLIND_OPTIONS = [25, 50];
const PREFLOP_ALLIN_OPTIONS = [false, true];

const BLOCKED_NAMES = new Set(['jogador', 'jogador1', 'player', 'visitante', 'convidado', 'semnome', 'sem nome', 'anonimo', 'anônimo']);

const AVAILABLE_MASKS = [
  {
    "id": "anabelle",
    "label": "Anabelle",
    "file": "Anabelle.png",
    "src": "/static/masks/Anabelle.png"
  },
  {
    "id": "anonymous",
    "label": "Anonymous",
    "file": "Anonymous.png",
    "src": "/static/masks/Anonymous.png"
  },
  {
    "id": "apocaplipse",
    "label": "Apocaplipse",
    "file": "Apocaplipse.png",
    "src": "/static/masks/Apocaplipse.png"
  },
  {
    "id": "assaltante",
    "label": "Assaltante",
    "file": "Assaltante.png",
    "src": "/static/masks/Assaltante.png"
  },
  {
    "id": "bebebizarro",
    "label": "Bebebizarro",
    "file": "Bebebizarro.png",
    "src": "/static/masks/Bebebizarro.png"
  },
  {
    "id": "chucky",
    "label": "Chucky",
    "file": "Chucky.png",
    "src": "/static/masks/Chucky.png"
  },
  {
    "id": "collector",
    "label": "Collector",
    "file": "Collector.png",
    "src": "/static/masks/Collector.png"
  },
  {
    "id": "demonface",
    "label": "Demonface",
    "file": "Demonface.png",
    "src": "/static/masks/Demonface.png"
  },
  {
    "id": "jason",
    "label": "Jason",
    "file": "Jason.png",
    "src": "/static/masks/Jason.png"
  },
  {
    "id": "jasonsaco",
    "label": "JasonSaco",
    "file": "JasonSaco.png",
    "src": "/static/masks/JasonSaco.png"
  },
  {
    "id": "jigsaw",
    "label": "Jigsaw",
    "file": "Jigsaw.png",
    "src": "/static/masks/Jigsaw.png"
  },
  {
    "id": "leatherface",
    "label": "Leatherface",
    "file": "Leatherface.png",
    "src": "/static/masks/Leatherface.png"
  },
  {
    "id": "michael_myers",
    "label": "Michael Myers",
    "file": "Michael Myers.png",
    "src": "/static/masks/Michael Myers.png"
  },
  {
    "id": "penywise",
    "label": "Penywise",
    "file": "Penywise.png",
    "src": "/static/masks/Penywise.png"
  },
  {
    "id": "pigmask",
    "label": "PigMask",
    "file": "PigMask.png",
    "src": "/static/masks/PigMask.png"
  },
  {
    "id": "purger_mask",
    "label": "Purger Mask",
    "file": "Purger Mask.png",
    "src": "/static/masks/Purger Mask.png"
  },
  {
    "id": "screamer",
    "label": "Screamer",
    "file": "Screamer.png",
    "src": "/static/masks/Screamer.png"
  },
  {
    "id": "steampunk",
    "label": "Steampunk",
    "file": "Steampunk.png",
    "src": "/static/masks/Steampunk.png"
  },
  {
    "id": "terrifier",
    "label": "Terrifier",
    "file": "Terrifier.png",
    "src": "/static/masks/Terrifier.png"
  },
  {
    "id": "the_grabber",
    "label": "The Grabber",
    "file": "The Grabber.png",
    "src": "/static/masks/The Grabber.png"
  },
  {
    "id": "three_face",
    "label": "Three face",
    "file": "Three face.png",
    "src": "/static/masks/Three face.png"
  },
  {
    "id": "trapper",
    "label": "Trapper",
    "file": "Trapper.png",
    "src": "/static/masks/Trapper.png"
  }
];

function normalizeName(value){
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 16);
}

function validateName(value){
  const name = normalizeName(value);
  if(!name) return { ok: false, msg: 'Digite um nickname para entrar na sala.' };
  if(name.length < 2) return { ok: false, msg: 'Nickname precisa ter pelo menos 2 caracteres.' };
  if(BLOCKED_NAMES.has(name.toLowerCase())) return { ok: false, msg: 'Escolha um nickname próprio, não use nome genérico.' };
  return { ok: true, name };
}


function el(id){ return document.getElementById(id); }
function esc(s){ return String(s ?? '').replace(/[&<>\"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function send(obj){
  if(ws && ws.readyState === WebSocket.OPEN){
    ws.send(JSON.stringify(obj));
    return true;
  }
  showEventFeed('Sem conexão com o servidor. Reabrindo o pacto...', 'warning', '✦');
  connect();
  return false;
}


function isMyActionTurn(){
  const current = state?.players?.[state?.action_idx];
  return !!(state && state.phase === 'playing' && !roundEnded && current?.id === myId);
}

function setTurnAlert(active){
  const shouldShow = !!active;
  const banner = el('turnBanner');
  if(banner) banner.classList.toggle('active', shouldShow);
  document.body.classList.toggle('my-turn-alert', shouldShow);

  if(shouldShow && !turnAlertActive){
    turnAlertActive = true;
    let showAlertTitle = true;
    document.title = TURN_PAGE_TITLE;
    clearInterval(turnTitleBlinkTimer);
    turnTitleBlinkTimer = setInterval(() => {
      showAlertTitle = !showAlertTitle;
      document.title = showAlertTitle ? TURN_PAGE_TITLE : NORMAL_PAGE_TITLE;
    }, 850);
  } else if(!shouldShow && turnAlertActive){
    turnAlertActive = false;
    clearInterval(turnTitleBlinkTimer);
    turnTitleBlinkTimer = null;
    document.title = NORMAL_PAGE_TITLE;
  } else if(!shouldShow){
    document.title = NORMAL_PAGE_TITLE;
  }
}

function updateHeaderTurn(){
  setTurnAlert(isMyActionTurn());
}

function showEventFeed(message, tone='normal', sigil='✦'){
  const feed = el('eventFeed');
  if(!feed || !message) return;
  const item = document.createElement('div');
  item.className = `event-feed-item tone-${tone}`;
  item.innerHTML = `<span class="event-feed-sigil">${esc(sigil)}</span><span class="event-feed-text">${esc(message)}</span>`;
  feed.appendChild(item);
  setTimeout(() => item.classList.add('show'), 20);
  setTimeout(() => {
    item.classList.remove('show');
    item.classList.add('hide');
  }, 4600);
  setTimeout(() => item.remove(), 5400);
}

function pushFeedFromEvent(e){
  if(!e || !e.event) return;

  if(e.event === 'player_left' && e.player_name){
    const leftMsg = e.reason === 'manual'
      ? `Jogador ${e.player_name} rompeu o contrato e desapareceu do salão`
      : e.reason === 'disconnect'
        ? `Jogador ${e.player_name} foi tragado pelas sombras`
        : `Jogador ${e.player_name} foi levado para fora da mesa pelas sombras`;
    showEventFeed(leftMsg, 'danger', '☠');
    return;
  }

  if(e.event === 'player_fold' && e.player_id){
    const player = state?.players?.find(p => p.id === e.player_id);
    const name = e.player_name || player?.name;
    if(name) showEventFeed(`Jogador ${name} deu fold`, 'warning', '✦');
    return;
  }

  if(e.event === 'player_bet' && e.player_id){
    const player = state?.players?.find(p => p.id === e.player_id);
    const name = e.player_name || player?.name || '???';
    const amount = Number(e.amount || 0);
    const totalBet = Number(e.total_bet || 0);
    if(e.kind === 'raise'){
      showEventFeed(`Jogador ${name} aumentou para ${totalBet || amount}`, 'important', '✦');
      return;
    }
    if(e.kind === 'call'){
      showEventFeed(`Jogador ${name} pagou ${amount}`, 'normal', '✦');
      return;
    }
    if(e.kind === 'small_blind'){
      showEventFeed(`Jogador ${name} pagou small blind ${amount}`, 'normal', '✦');
      return;
    }
    if(e.kind === 'big_blind'){
      showEventFeed(`Jogador ${name} pagou big blind ${amount}`, 'normal', '✦');
      return;
    }
    if(e.kind === 'all_in'){
      showEventFeed(`Jogador ${name} foi all-in com ${totalBet || amount}`, 'danger', '✦');
      return;
    }
    if(e.kind === 'forced_all_in'){
      showEventFeed(`Jogador ${name} não tinha valor para cobrir e foi all-in`, 'danger', '✦');
      return;
    }
  }

  if(e.event === 'player_became_spectator' && e.player_name){
    showEventFeed(`Jogador ${e.player_name} agora está assistindo como espectador`, 'warning', '✦');
    return;
  }

  if(e.event === 'player_eliminated' && e.player_name){
    showEventFeed(`Jogador ${e.player_name} foi executado`, 'danger', '☠');
    return;
  }

  if(e.event === 'player_kicked' && e.player_name){
    showEventFeed(`Jogador ${e.player_name} foi julgado pelo contrato e expulso pelo host`, 'danger', '☠');
    return;
  }

  if(e.event === 'player_muted' && e.player_name){
    showEventFeed(`Jogador ${e.player_name} teve a língua selada pelo host`, 'warning', '✦');
    return;
  }

  if((e.event === 'player_unmuted' || e.event === 'voice_restored') && e.player_name){
    showEventFeed(`Jogador ${e.player_name} teve a voz restaurada`, 'normal', '✦');
    return;
  }

  if(e.event === 'chat_timeout_set'){
    const seconds = Number(e.seconds || 0);
    showEventFeed(seconds > 0 ? `Timeout do chat definido: ${seconds}s` : 'Timeout do chat removido', 'important', '✦');
    return;
  }
}

function disconnectAndReturnHome(){
  manualDisconnect = true;
  pageUnloading = true;
  clearTimeout(reconnectTimer);
  setTurnAlert(false);
  try{ send({type:'leave'}); }catch(e){}
  setTimeout(() => {
    try{
      if(ws){
        ws.onclose = null;
        ws.close();
        ws = null;
      }
    }catch(e){}
    location.href = '/';
  }, 120);
}

function connect(){
  if(ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  if(!roomCode){ location.href = '/'; return; }
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}/ws/${roomCode}/${myId}`);
  ws.onopen = () => {
    send({type:'join', name: myName, mask: selectedMask});
  };
  ws.onmessage = ev => handleMessage(JSON.parse(ev.data));
  ws.onclose = () => {
    if(manualDisconnect || pageUnloading) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, 1200);
  };
}

function handleMessage(d){
  if(d.type === 'state'){ state = d; render(); renderPanels(); }
  else if(d.type === 'your_turn'){ pendingTurn = d; renderTurn(d); setTurnAlert(true); }
  else if(d.type === 'host_log'){ addHostLog(d.msg, d.cls); }
  else if(d.type === 'chat'){ addChat(d.player_name, d.text, 'chat'); }
  else if(d.type === 'event'){ handleEvent(d); }
  else if(d.type === 'round_over'){
    roundEnded = true;
    updateHeaderTurn();
    showVictoryBanner(d);
    el('turnText').textContent = 'Fim de round.';
    el('actionButtons').innerHTML = '';
  }
  else if(d.type === 'join_required'){ if(ws){ ws.onclose = null; try{ ws.close(); }catch(e){} ws = null; } showJoinGate(d.msg || 'Digite um nickname para entrar.'); renderMaskGrid('gateMaskGrid', null); }
  else if(d.type === 'error'){ showEventFeed(d.msg || 'Ação bloqueada.', 'warning', '✦'); addHostLog(`ERRO: ${d.msg}`, 'danger'); const re = el('renameError'); if(re) re.textContent = d.msg || ''; }
  else if(d.type === 'local_notice'){ showEventFeed(d.msg || 'Aguarde para tentar de novo.', d.tone || 'warning', '✦'); }
  else if(d.type === 'info'){ addHostLog(d.msg, 'important'); }
  else if(d.type === 'kicked'){
    manualDisconnect = true;
    pageUnloading = true;
    showEventFeed(d.msg || 'O host julgou sua alma. Você foi enviado à forca.', 'danger', '☠');
    setTimeout(() => { location.href = '/'; }, 900);
  }
  else if(d.type === 'room_closed'){
    manualDisconnect = true;
    pageUnloading = true;
    clearTimeout(reconnectTimer);
    setTurnAlert(false);
    showEventFeed(d.msg || 'A sala foi fechada pelo dono.', 'danger', '☠');
    try{ if(ws){ ws.onclose = null; } }catch(e){}
    setTimeout(() => { location.href = '/'; }, 1200);
  }
}


function rotatePlayers(players){
  const idx = players.findIndex(p => p.id === myId);
  if(idx < 0) return players;
  return players.slice(idx).concat(players.slice(0, idx));
}

function playerIndex(playerId){ return state?.players?.findIndex(p => p.id === playerId) ?? -1; }
function visualPlayers(){ return rotatePlayers(state?.players || []); }

function seatCoordinates(visualIndex, total){
  if(visualIndex === 0) return [50, 92];
  const others = Math.max(total - 1, 1);
  const t = (visualIndex - 1) / Math.max(others - 1, 1);
  // arc across the far side of the oval; local player is in first-person HUD instead of a normal seat
  const angle = Math.PI * (0.045 + 0.91 * t);
  // Mesa maior: assentos mais espalhados nas bordas para reduzir poluição visual.
  const x = 50 + Math.cos(angle) * 46;
  const y = 50 - Math.sin(angle) * 43;
  return [x, y];
}

function roleFor(player){
  if(!state) return '';
  const i = playerIndex(player.id);
  const roles = [];
  if(i === state.dealer_idx) roles.push('D');
  if(i === ((state.dealer_idx + 1) % state.players.length)) roles.push('SB');
  if(i === ((state.dealer_idx + 2) % state.players.length)) roles.push('BB');
  return roles.join(' · ');
}

function cardMaskMarkup(maskId, side='front'){
  const mask = maskInfo(maskId);
  if(!mask) return '';
  const src = mask.src || `/static/masks/${mask.file}`;
  const label = esc(mask.label || mask.id || 'Máscara');
  return `<span class="card-mask-mark ${side}" aria-hidden="true"><img src="${encodeURI(src)}" alt="${label}"></span>`;
}

function cardPrivacyMarkup(enabled=false){
  if(!enabled) return '';
  return `<span class="card-privacy-cover" aria-hidden="true"><span class="card-privacy-hint">PASSAR O CURSOR</span></span>`;
}

function cardHtml(card, isBack=false, extra='', maskId=null, privacy=false){
  const classes = ['card'];
  if(isBack || !card) classes.push('back');
  if(card && RED_SUITS.includes(card.s)) classes.push('red');
  if(extra) classes.push(extra);
  if(privacy) classes.push('privacy-enabled');
  if(isBack || !card){
    return `<div class="${classes.join(' ')}">${cardMaskMarkup(maskId, 'back')}<span class="card-back-symbol">☠</span>${cardPrivacyMarkup(privacy)}</div>`;
  }
  const value = `${esc(card.v)}${esc(card.s)}`;
  return `<div class="${classes.join(' ')}">${cardMaskMarkup(maskId, 'front')}<span class="card-corner tl">${value}</span><span class="card-face-value">${value}</span><span class="card-corner br">${value}</span>${cardPrivacyMarkup(privacy)}</div>`;
}

function chipClass(v){ return `chip v${v}`; }

function groupChips(chips, limit=24){
  const counts = new Map();
  for(const raw of (chips || [])){
    const v = Number(raw);
    if(!Number.isFinite(v)) continue;
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a,b)=>Number(b[0])-Number(a[0]))
    .slice(0, limit)
    .map(([value,count]) => ({ value, count }));
}

function chipStackHtml(value, count){
  const depth = Math.min(count, 5);
  const label = count > 1 ? `x${count}` : '';
  const title = count > 1 ? `${count} fichas de ${value}` : `1 ficha de ${value}`;
  return `<span class="chip-stack stack-${depth}" title="${title}" data-count="${count}">
    <span class="${chipClass(value)}">${value}</span>
    ${label ? `<span class="chip-count">${label}</span>` : ''}
  </span>`;
}

function chipsHtml(chips, limit=24){
  return groupChips(chips, limit).map(c => chipStackHtml(c.value, c.count)).join('');
}

function maskInfo(id){
  const list = state?.available_masks?.length ? state.available_masks.map(m => ({...m, src: `/static/masks/${m.file}`})) : AVAILABLE_MASKS;
  return list.find(m => m.id === id) || list[0] || null;
}

function maskHtml(id, cls=''){
  const mask = maskInfo(id);
  if(!mask) return `<span class="player-mask ${cls}">☠</span>`;
  const src = mask.src || `/static/masks/${mask.file}`;
  return `<span class="player-mask ${cls}" title="${esc(mask.label || mask.id)}"><img src="${encodeURI(src)}" alt="${esc(mask.label || mask.id)}"></span>`;
}

function renderMaskGrid(gridId, selectedId){
  const grid = el(gridId);
  if(!grid) return;
  const list = state?.available_masks?.length ? state.available_masks.map(m => ({...m, src: `/static/masks/${m.file}`})) : AVAILABLE_MASKS;
  grid.classList.remove('placeholder');
  grid.innerHTML = list.map(mask => `<button type="button" class="mask-slot mask-preview ${mask.id === selectedId ? 'selected' : ''}" title="${esc(mask.label)}" disabled><img src="${encodeURI(mask.src)}" alt="${esc(mask.label)}"></button>`).join('');
}

function syncMyAssignedMask(){
  const me = state?.players?.find(p => p.id === myId) || state?.spectators?.find(p => p.id === myId);
  if(me?.mask){
    selectedMask = me.mask;
    localStorage.setItem('dmh_mask', me.mask);
  }
}



function countFromState(listName, explicitName){
  const explicit = Number(state?.[explicitName]);
  if(Number.isFinite(explicit)) return explicit;
  const list = state?.[listName];
  return Array.isArray(list) ? list.length : 0;
}

function playerCount(){ return countFromState('players', 'player_count'); }
function spectatorCount(){ return countFromState('spectators', 'spectator_count'); }
function roomCount(){
  const explicit = Number(state?.room_count);
  if(Number.isFinite(explicit)) return explicit;
  return playerCount() + spectatorCount();
}

function connectedCount(){
  const explicit = Number(state?.connected_count);
  if(Number.isFinite(explicit)) return explicit;
  return roomCount();
}

function pluralizePt(count, singular, plural){
  return `${count} ${count === 1 ? singular : plural}`;
}


function render(){
  if(!state) return;
  syncMyAssignedMask();
  el('roomCodeBtn').textContent = state.room_code;
  el('cfgChips').value = state.start_chips;
  setBlindValue(state.small_blind || 25);
  setPreFlopAllinValue(!!state.allow_pre_flop_all_in);
  el('stageText').textContent = state.phase === 'lobby' ? 'LOBBY' : `${state.stage_name} · RODADA ${state.round}`;
  el('potText').textContent = `Aposta total: ${state.pot}`;
  el('potChips').innerHTML = chipsHtml(state.visual_pot_chips, 30);

  const community = [...state.community];
  while(community.length < 5) community.push(null);
  el('communityCards').innerHTML = community.map(c => cardHtml(c, !c)).join('');

  renderLobby();
  renderIdentityPanel();
  renderSeats();
  renderLocalHud();
  renderSpectators();
  updateHeaderTurn();
}

function renderLobby(){
  const lobby = el('lobbyOverlay');
  const inLobby = state.phase === 'lobby';
  lobby.classList.toggle('hidden', !inLobby);
  const seated = playerCount();
  const totalInRoom = connectedCount();
  el('lobbyCount').textContent = `${seated}/${state.max_players} players na mesa · ${totalInRoom} conectados · mínimo ${state.min_players}`;
  el('lobbyPlayers').innerHTML = state.players.map(p => `<div class="lobby-player ${p.muted ? 'muted-player' : ''}">${maskHtml(p.mask, 'small')}<span>${esc(p.name)}${p.id===state.host_id?' ★':''}${p.muted?' · MUTADO':''}</span></div>`).join('');
  const isHost = state.host_id === myId;
  const canStart = isHost && seated >= state.min_players;
  el('cfgChips').disabled = !isHost;
  el('chipsMinus').disabled = !isHost;
  el('chipsPlus').disabled = !isHost;
  setBlindControlEnabled(isHost);
  setPreFlopAllinControlEnabled(isHost);
  el('saveConfigBtn').disabled = !isHost;
  el('startBtn').disabled = !canStart;
  el('resetBtn').disabled = !isHost;
  if(el('closeRoomBtn')) el('closeRoomBtn').disabled = !isHost;
  if(el('closeRoomBtn')) el('closeRoomBtn').classList.toggle('hidden', !isHost);
  el('configBox').classList.toggle('locked', !isHost);
  el('configBox').classList.toggle('unavailable', !isHost);
  el('configOwnerLine').textContent = isHost ? 'HOST: defina as fichas iniciais de todos' : 'CONFIGURAÇÃO BLOQUEADA';
  el('configLockNote').classList.toggle('hidden', isHost);
  el('resetBtn').classList.toggle('unavailable', !isHost);
  if(el('closeRoomBtn')) el('closeRoomBtn').classList.toggle('unavailable', !isHost);
  el('startBtn').classList.toggle('unavailable', !canStart);
  el('saveConfigBtn').classList.toggle('unavailable', !isHost);
}


function renderIdentityPanel(){
  const input = el('lobbyNameInput');
  if(!input || !state) return;
  const me = state.players.find(p => p.id === myId) || state.spectators?.find(p => p.id === myId);
  const canRename = state.phase === 'lobby' && !!me;
  const box = el('identityBox');
  if(box) box.classList.toggle('hidden', !canRename);
  if(canRename && document.activeElement !== input) input.value = me.name || myName || '';
  renderMaskGrid('lobbyMaskGrid', me?.mask);
  const btn = el('renameBtn');
  if(btn) btn.disabled = !canRename;
}

function renameMe(){
  const input = el('lobbyNameInput');
  const out = el('renameError');
  const valid = validateName(input?.value || '');
  if(out) out.textContent = '';
  if(!valid.ok){ if(out) out.textContent = valid.msg; return; }
  myName = valid.name;
  localStorage.setItem('dmh_name', myName);
  localStorage.setItem('dmh_mask', selectedMask);
  send({type:'rename', name: myName, mask: selectedMask});
}

function renderSpectators(){
  const players = state?.players || [];
  const spectators = state?.spectators || [];
  const seated = playerCount();
  const watching = spectatorCount();
  const totalInRoom = connectedCount();
  const toggle = el('spectatorToggle');
  const list = el('spectatorList');
  if(toggle){
    toggle.textContent = `${pluralizePt(seated, 'player', 'players')} na mesa · ${totalInRoom} conectados ▾`;
    toggle.title = `${seated} player(s) na mesa + ${watching} espectador(es)/fila`;
  }
  if(list){
    const playerRows = players.length
      ? `<div class="spectator-section-title">JOGADORES NA MESA</div>` + players.map(p => `<div class="spectator-line"><span>${maskHtml(p.mask, 'tiny')} ${esc(p.name)}${p.id===state.host_id?' ★':''}</span><span class="spectator-badge">jogando</span></div>`).join('')
      : '';
    const spectatorRows = spectators.length
      ? `<div class="spectator-section-title">ESPECTADORES / FILA</div>` + spectators.map(p => `<div class="spectator-line"><span>${maskHtml(p.mask, 'tiny')} ${esc(p.name)}</span><span class="spectator-badge">assistindo</span></div>`).join('')
      : `<div class="spectator-empty">Ninguém assistindo agora.</div>`;
    list.innerHTML = playerRows + spectatorRows;
  }

  const meInTable = !!state?.players?.some(p => p.id === myId);
  let box = document.getElementById('spectatorMode');
  if(!meInTable && state?.phase !== 'lobby'){
    if(!box){
      box = document.createElement('div');
      box.id = 'spectatorMode';
      box.className = 'spectator-mode';
      document.querySelector('.table-zone')?.appendChild(box);
    }
    box.innerHTML = `<h2>FILA DE ESPERA</h2><p>Você está assistindo. Quando a mesa terminar e reiniciar, você entra automaticamente.</p>`;
    el('actionButtons').innerHTML = '';
    el('turnText').textContent = 'Assistindo a mesa...';
    el('myCards').innerHTML = `${cardHtml(null,true)}${cardHtml(null,true)}`;
  } else if(box){
    box.remove();
  }
}

function renderSeats(){
  document.querySelectorAll('.seat, .table-mask-figure').forEach(s => s.remove());
  const players = visualPlayers();
  const total = Math.max(players.length, 2);
  players.forEach((p, vi) => {
    if(p.id === myId) return;
    const [x,y] = seatCoordinates(vi, total);
    const isTurn = state.players[state.action_idx]?.id === p.id;
    const seat = document.createElement('div');
    seat.className = 'seat' + (isTurn ? ' turn' : '') + (p.folded ? ' folded' : '') + (p.eliminated ? ' eliminated' : '');
    seat.dataset.pid = p.id;
    seat.style.left = `${x}%`;
    seat.style.top = `${y}%`;
    const sideNorm = Math.max(-1, Math.min(1, (x - 50) / 43));
    const backNorm = Math.max(0, Math.min(1, (50 - y) / 38));
    const faceDeg = (sideNorm * 42).toFixed(2);
    const backDeg = (backNorm * 34).toFixed(2);
    const skewDeg = (sideNorm * 8).toFixed(2);
    const depthY = (backNorm * 12).toFixed(2);
    const sideLean = (sideNorm * -10).toFixed(2);
    const scaleX = (1 - Math.abs(sideNorm) * .22 - backNorm * .08).toFixed(3);
    const scaleY = (1 + backNorm * .10).toFixed(3);
    seat.style.setProperty('--mask-face', `${faceDeg}deg`);
    seat.style.setProperty('--mask-back', `${backDeg}deg`);
    seat.style.setProperty('--mask-skew', `${skewDeg}deg`);
    seat.style.setProperty('--mask-depth-y', `${depthY}px`);
    seat.style.setProperty('--mask-side-lean', `${sideLean}deg`);
    seat.style.setProperty('--mask-scale-x', scaleX);
    seat.style.setProperty('--mask-scale-y', scaleY);
    const cards = (p.cards || []).length ? p.cards.map(c => cardHtml(c, !c, '', p.mask, false)).join('') : `${cardHtml(null,true,'',p.mask,false)}${cardHtml(null,true,'',p.mask,false)}`;
    seat.innerHTML = `
      <div class="role">${p.folded ? '<span class="fold-badge">FOLD</span>' : roleFor(p)}</div>
      <div class="seat-identity">${maskHtml(p.mask, 'small')}<div class="name">${esc(p.name)}</div></div>
      <div class="chips">${p.eliminated ? 'ELIMINADO' : `${p.chips} · ${p.bet}`}</div>
      <div class="seat-bet">${chipsHtml(p.visual_chips?.bet || [], 7)}</div>
      <div class="seat-cards">${cards}</div>
    `;
    el('table').appendChild(seat);
  });
}

function renderLocalHud(){
  const me = state.players.find(p => p.id === myId);
  if(!me){
    el('myStackName').textContent = 'ESPECTADOR';
    el('myStackAmount').textContent = '0';
    el('myBetAmount').textContent = '0';
    el('myStackChips').innerHTML = '';
    el('myCards').innerHTML = `${cardHtml(null,true)}${cardHtml(null,true)}`;
    el('turnText').textContent = 'Você está como espectador. Aguarde a próxima partida.';
    el('actionButtons').innerHTML = '';
    return;
  }
  el('myStackName').innerHTML = `${maskHtml(me.mask, 'small')}<span>${esc(me.name.toUpperCase())}</span>`;
  el('myStackAmount').textContent = me.chips;
  el('myBetAmount').textContent = me.bet;
  el('myStackText').textContent = `${me.name} · ${me.chips} fichas · aposta ${me.bet}`;
  el('myStackChips').innerHTML = chipsHtml(me.visual_chips?.stack || [], 60);
  const cards = (me.cards || []).length ? me.cards.map(c => cardHtml(c, !c, 'private-hole-card', me.mask, true)).join('') : `${cardHtml(null,true,'private-hole-card',me.mask,true)}${cardHtml(null,true,'private-hole-card',me.mask,true)}`;
  el('myCards').innerHTML = cards;
  el('myCards').onclick = () => {
    el('myCards').classList.add('peek');
    setTimeout(()=>el('myCards').classList.remove('peek'), 350);
  };
  if(!isMyActionTurn()) pendingTurn = null;
  if(state.phase !== 'playing'){
    el('turnText').textContent = state.phase === 'lobby' ? 'Aguardando início da mesa...' : 'Mesa finalizada.';
    el('actionButtons').innerHTML = '';
  } else if(me.folded) {
    el('turnText').textContent = 'FOLD · aguardando o fim da rodada';
    el('actionButtons').innerHTML = '';
  } else if(!pendingTurn) {
    const current = state.players[state.action_idx];
    el('turnText').textContent = roundEnded ? 'Fim de round.' : (current?.id === myId ? '▶ SUA VEZ' : `Aguardando ${current?.name || 'jogador'}...`);
    if(current?.id !== myId) el('actionButtons').innerHTML = '';
  }
}

function renderTurn(d){
  const mustAllin = !!d.must_allin_to_call;
  el('turnText').textContent = mustAllin ? `▶ SUA VEZ · sem fichas para cobrir · ALL-IN obrigatório` : `▶ SUA VEZ · pagar ${d.to_call}`;
  const raiseStep = Math.max(5, Number(d.raise_step || 5));
  const minRaise = snapRaiseUp(Math.max(6, Number(d.min_raise_to || 6)), raiseStep);
  const maxRaise = snapRaiseDown(Number(d.max_raise_to || 0), raiseStep);
  const canRaise = !mustAllin && maxRaise >= minRaise;
  const raiseValue = canRaise ? minRaise : '';
  const allinAllowed = !!d.allin_allowed;
  const checkOrCall = mustAllin
    ? `<button disabled title="Você não tem fichas para cobrir.">CALL BLOQUEADO</button>`
    : d.to_call === 0
      ? `<button onclick="act('check')">CHECK</button>`
      : `<button onclick="act('call')">CALL ${d.to_call}</button>`;
  const foldButton = mustAllin
    ? `<button class="danger" disabled title="Sem fichas para cobrir: all-in obrigatório.">FOLD</button>`
    : `<button class="danger" onclick="act('fold')">FOLD</button>`;
  const allinText = mustAllin ? 'ALL-IN OBRIGATÓRIO' : 'ALL-IN';
  el('actionButtons').innerHTML = `
    ${checkOrCall}
    ${foldButton}
    <input id="raiseTo" class="raise-input" type="number" value="${raiseValue}" placeholder="${minRaise}" min="${minRaise}" max="${Math.max(maxRaise, minRaise)}" step="${raiseStep}" inputmode="numeric" ${canRaise ? '' : 'disabled'}>
    <button id="raiseBtn" ${canRaise ? '' : 'disabled title="Raise indisponível agora."'} onclick="raiseAct()">RAISE</button>
    <button class="danger" ${allinAllowed ? '' : 'disabled title="All-in antes do flop está desativado nesta sala."'} onclick="act('allin')">${allinText}</button>
  `;
  setupRaiseInputLock(minRaise, maxRaise, canRaise, raiseStep);
}

function snapRaiseUp(value, step=5){
  value = Math.ceil(Number(value || 0));
  step = Math.max(1, Math.floor(Number(step || 5)));
  const remainder = value % step;
  return remainder === 0 ? value : value + (step - remainder);
}

function snapRaiseDown(value, step=5){
  value = Math.floor(Number(value || 0));
  step = Math.max(1, Math.floor(Number(step || 5)));
  return value - (value % step);
}

function setupRaiseInputLock(minRaise, maxRaise, canRaise, raiseStep=5){
  const input = document.getElementById('raiseTo');
  const btn = document.getElementById('raiseBtn');
  if(!input || !btn || !canRaise) return;

  input.step = String(raiseStep);

  const normalize = (clamp=false) => {
    const raw = input.value.trim();
    if(raw === ''){
      input.classList.remove('invalid');
      btn.disabled = false;
      btn.title = `Valor vazio usa o mínimo: ${minRaise}`;
      return;
    }
    let value = Number(raw);
    if(!Number.isFinite(value)){
      input.value = '';
      input.classList.remove('invalid');
      btn.disabled = false;
      return;
    }
    value = Math.floor(value);
    if(clamp){
      value = snapRaiseUp(value, raiseStep);
      value = Math.max(minRaise, Math.min(value, maxRaise));
      value = snapRaiseDown(value, raiseStep);
      if(value < minRaise) value = minRaise;
      input.value = String(value);
    }
    const invalid = value < minRaise || value > maxRaise || value % raiseStep !== 0;
    input.classList.toggle('invalid', invalid);
    btn.disabled = invalid;
    btn.title = invalid ? `O aumento precisa ser de ${raiseStep} em ${raiseStep}. Mínimo: ${minRaise}.` : '';
  };

  input.addEventListener('input', () => normalize(false));
  input.addEventListener('change', () => normalize(true));
  input.addEventListener('blur', () => normalize(true));
}


function act(action){
  if(action === 'allin' && pendingTurn && !pendingTurn.allin_allowed){
    showEventFeed('All-in antes do flop está desativado nesta sala.', 'warning', '✦');
    return;
  }
  pendingTurn = null;
  setTurnAlert(false);
  send({type:'action', action});
  el('actionButtons').innerHTML = '';
}
function raiseAct(){
  const raiseInput = document.getElementById('raiseTo');
  const raiseStep = Math.max(5, Number(pendingTurn?.raise_step || 5));
  const minRaise = snapRaiseUp(Math.max(6, Number(pendingTurn?.min_raise_to || 6)), raiseStep);
  const rawAmount = raiseInput?.value?.trim();
  let amount = rawAmount === '' ? minRaise : Number(rawAmount || 0);
  if(Number.isFinite(amount)) amount = snapRaiseUp(amount, raiseStep);
  const currentBet = Number(pendingTurn?.current_bet || 0);
  const yourBet = Number(pendingTurn?.your_bet || 0);
  const maxRaise = snapRaiseDown(Number(pendingTurn?.max_raise_to || 0), raiseStep);
  const rawMaxRaise = Number(pendingTurn?.raw_max_raise_to || maxRaise);

  if(!Number.isFinite(amount) || amount <= 5 || amount <= currentBet || amount <= yourBet || amount > rawMaxRaise || amount % raiseStep !== 0){
    showEventFeed(amount % raiseStep !== 0 ? `O aumento precisa subir de ${raiseStep} em ${raiseStep}.` : 'O aumento precisa ser maior que 5 e maior que a aposta atual.', 'warning', '✦');
    return;
  }

  if(pendingTurn && !pendingTurn.allin_allowed && amount >= rawMaxRaise){
    showEventFeed('All-in antes do flop está desativado nesta sala.', 'warning', '✦');
    return;
  }

  if(amount > maxRaise){
    showEventFeed('O aumento precisa ser maior que 5 e maior que a aposta atual.', 'warning', '✦');
    return;
  }

  if(raiseInput) raiseInput.value = String(amount);
  pendingTurn = null;
  setTurnAlert(false);
  send({type:'action', action:'raise', amount});
  el('actionButtons').innerHTML = '';
}
function startGame(){ send({type:'start'}); }
function setBlindValue(value){
  const normalized = Number(value) === 50 ? 50 : 25;
  el('cfgSb').value = String(normalized);
  el('blindValue').textContent = String(normalized);
}

function cycleBlind(direction=1){
  if(el('blindToggle').classList.contains('disabled')) return;
  const current = Number(el('cfgSb').value || 25);
  const idx = BLIND_OPTIONS.indexOf(current);
  const nextIdx = idx < 0 ? 0 : (idx + direction + BLIND_OPTIONS.length) % BLIND_OPTIONS.length;
  setBlindValue(BLIND_OPTIONS[nextIdx]);
  saveConfig();
}

function setBlindControlEnabled(enabled){
  el('blindToggle').classList.toggle('disabled', !enabled);
  el('blindPrev').disabled = !enabled;
  el('blindNext').disabled = !enabled;
}

function setPreFlopAllinValue(value){
  const enabled = !!value;
  if(el('cfgPreFlopAllin')) el('cfgPreFlopAllin').value = enabled ? 'true' : 'false';
  if(el('preFlopAllinValue')) el('preFlopAllinValue').textContent = enabled ? 'Sim' : 'Não';
}

function cyclePreFlopAllin(direction=1){
  if(el('preFlopAllinToggle')?.classList.contains('disabled')) return;
  const current = el('cfgPreFlopAllin')?.value === 'true';
  const idx = PREFLOP_ALLIN_OPTIONS.indexOf(current);
  const nextIdx = idx < 0 ? 0 : (idx + direction + PREFLOP_ALLIN_OPTIONS.length) % PREFLOP_ALLIN_OPTIONS.length;
  setPreFlopAllinValue(PREFLOP_ALLIN_OPTIONS[nextIdx]);
  saveConfig();
}

function setPreFlopAllinControlEnabled(enabled){
  if(el('preFlopAllinToggle')) el('preFlopAllinToggle').classList.toggle('disabled', !enabled);
  if(el('preFlopAllinPrev')) el('preFlopAllinPrev').disabled = !enabled;
  if(el('preFlopAllinNext')) el('preFlopAllinNext').disabled = !enabled;
}

function stepStartingChips(delta){
  if(state?.host_id !== myId) return;
  const input = el('cfgChips');
  const current = Number(input.value || state?.start_chips || 5000);
  const next = Math.max(100, Math.min(100000, current + delta));
  input.value = String(next);
  saveConfig();
}

function saveConfig(){
  if(state?.host_id !== myId) return;
  send({type:'config', start_chips: Number(el('cfgChips').value || 5000), small_blind: Number(el('cfgSb').value || 25), allow_pre_flop_all_in: el('cfgPreFlopAllin')?.value === 'true'});
}
function nextRound(){ pendingTurn = null; roundEnded = false; send({type:'next_round'}); el('actionButtons').innerHTML = ''; }
function resetLobby(){
  if(state?.host_id !== myId) return;
  pendingTurn = null;
  send({type:'reset_to_lobby'});
}
function closeRoom(){
  if(state?.host_id !== myId) return;
  send({type:'close_room'});
}

function addLine(panelId, prefix, msg, cls=''){
  const panel = el(panelId);
  if(!panel) return;
  const line = document.createElement('div');
  line.className = `log-line ${cls}`;
  line.textContent = prefix ? `${prefix}: ${msg}` : `> ${msg}`;
  panel.appendChild(line);
  panel.scrollTop = panel.scrollHeight;
}

function addChat(name, msg, cls=''){ addLine('chatPanel', name, msg, cls); }
function addHostLog(msg, cls=''){ addLine('hostLogPanel', '', msg, cls); }
function addLog(msg, cls=''){ if(state?.is_host) addHostLog(msg, cls); }

function switchChannel(channel){
  activeChannel = channel === 'log' && state?.is_host ? 'log' : 'chat';
  el('chatTab').classList.toggle('active', activeChannel === 'chat');
  el('hostLogTab').classList.toggle('active', activeChannel === 'log');
  el('chatPanel').classList.toggle('active', activeChannel === 'chat');
  el('hostLogPanel').classList.toggle('active', activeChannel === 'log');
}

function renderPanels(){
  const isHost = !!state?.is_host;
  el('hostBadge').classList.toggle('hidden', !isHost);
  if(el('closeRoomBtn')) el('closeRoomBtn').classList.toggle('hidden', !isHost);
  el('hostLogTab').classList.toggle('hidden', !isHost);
  el('hostLogPanel').classList.toggle('hidden', !isHost);
  if(!isHost && activeChannel === 'log') switchChannel('chat');
  if(isHost && !loadedHostLogs && Array.isArray(state.logs)){
    loadedHostLogs = true;
    el('hostLogPanel').innerHTML = '';
    state.logs.forEach(item => addHostLog(item.msg, item.cls));
  }
}

function toggleCommPanel(){
  el('commPanel').classList.toggle('collapsed');
  el('gameLayout').classList.toggle('left-collapsed');
}

function toggleWikiPanel(){
  el('wikiPanel').classList.toggle('collapsed');
  el('gameLayout').classList.toggle('wiki-collapsed');
}

function seatRect(playerId){
  if(playerId === myId) return el('myCards').getBoundingClientRect();
  const seat = document.querySelector(`.seat[data-pid="${playerId}"]`);
  return (seat || el('centerArea')).getBoundingClientRect();
}
function centerRect(){ return el('centerArea').getBoundingClientRect(); }

function animateCard(fromId, toId){
  const from = seatRect(fromId), to = seatRect(toId);
  const card = document.createElement('div');
  card.className = 'card back flying-card';
  card.textContent = '☠';
  card.style.left = `${from.left + from.width/2 - 37}px`;
  card.style.top = `${from.top + from.height/2 - 52}px`;
  document.body.appendChild(card);
  requestAnimationFrame(() => {
    const dx = (to.left + to.width/2 - 37) - (from.left + from.width/2 - 37);
    const dy = (to.top + to.height/2 - 52) - (from.top + from.height/2 - 52);
    card.style.transform = `translate(${dx}px, ${dy}px) rotate(${(Math.random()*24-12).toFixed(1)}deg) scale(.82)`;
    card.style.opacity = '0.15';
  });
  setTimeout(()=>card.remove(), 520);
}

function animateChips(playerId, chips){
  const from = seatRect(playerId), to = centerRect();
  const grouped = groupChips(chips || [25], 8);
  grouped.forEach((item, i) => {
    const wrap = document.createElement('span');
    wrap.className = `chip-stack stack-${Math.min(item.count,5)} flying-chip-stack`;
    wrap.dataset.count = item.count;
    wrap.innerHTML = `<span class="${chipClass(item.value)} flying-chip">${item.value}</span>${item.count > 1 ? `<span class="chip-count">x${item.count}</span>` : ''}`;
    wrap.style.left = `${from.left + from.width/2 - 22 + (i%3)*7}px`;
    wrap.style.top = `${from.top + from.height/2 - 22 + (i%2)*7}px`;
    document.body.appendChild(wrap);
    setTimeout(() => requestAnimationFrame(() => {
      const dx = (to.left + to.width/2 - 22 + (Math.random()*80-40)) - (from.left + from.width/2 - 22);
      const dy = (to.top + to.height/2 - 22 + (Math.random()*40-20)) - (from.top + from.height/2 - 22);
      wrap.style.transform = `translate(${dx}px, ${dy}px) rotate(${Math.random()*110|0}deg) scale(.78)`;
      wrap.style.opacity = '.15';
    }), i * 45);
    setTimeout(()=>wrap.remove(), 860 + i*45);
  });
}


function showDeathOverlay(deathText){
  let box = document.getElementById('deathOverlay');
  if(!box){
    box = document.createElement('div');
    box.id = 'deathOverlay';
    box.className = 'death-overlay';
    document.body.appendChild(box);
  }
  box.innerHTML = `<div class="death-card"><div class="death-title">VOCÊ MORREU</div><div class="death-reason">Você morreu por: ${esc(deathText)}</div></div>`;
  box.classList.remove('hidden');
  box.classList.add('show');
  clearTimeout(showDeathOverlay._t);
  showDeathOverlay._t = setTimeout(() => box.classList.remove('show'), 5200);
}

function eliminationAnimation(targetId, shooterId, targetName, deathText){
  const gun = el('gunOverlay'), flash = el('muzzleFlash');
  const target = document.querySelector(`.seat[data-pid="${targetId}"]`);
  const text = deathText || `${targetName || 'Uma alma'} foi julgado pelo contrato.`;
  gun.classList.add('show');
  setTimeout(() => {
    flash.classList.add('show');
    document.body.classList.add('elim-shake');
    if(target) target.classList.add('elim-shake', 'eliminated');
  }, 260);
  setTimeout(() => { flash.classList.remove('show'); document.body.classList.remove('elim-shake'); }, 650);
  setTimeout(() => gun.classList.remove('show'), 1200);
  if(targetId === myId) showDeathOverlay(text);
}

function signatureFor(name){
  const clean = String(name || 'Alma').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if(parts.length >= 2) return `${parts[0]} ${parts[parts.length-1][0]}.`;
  return clean;
}

function animateMyContractSignature(){
  clearTimeout(contractSignTimer);
  const mine = document.querySelector('.contract-signature.mine');
  const btn = el('contractCloseBtn');
  if(!mine || !btn) return;
  btn.disabled = true;
  btn.textContent = 'ASSINANDO CONTRATO...';
  mine.classList.remove('signed');
  setTimeout(() => mine.classList.add('writing'), 260);
  contractSignTimer = setTimeout(() => {
    mine.classList.remove('writing');
    mine.classList.add('signed');
    btn.disabled = false;
    btn.textContent = 'ASSINAR E SENTAR À MESA';
  }, 1850);
}

function showSoulContract(data){
  const overlay = el('contractOverlay');
  if(!overlay) return;
  const players = Array.isArray(data.players) && data.players.length ? data.players : (state?.players || []);
  el('contractTitle').textContent = data.title || 'CONTRATO DAS ALMAS';
  el('contractText').textContent = data.text || 'Ao sentar nesta mesa, cada alma declara sua entrada no pacto da mesa.';
  el('contractChips').textContent = `FICHAS: ${data.start_chips ?? state?.start_chips ?? '—'}`;
  el('contractBlinds').textContent = `BLINDS: ${data.small_blind ?? state?.small_blind ?? '—'} / ${data.big_blind ?? state?.big_blind ?? '—'}`;
  el('contractRoom').textContent = `SALA: ${roomCode}`;
  if(el('contractAllIn')) el('contractAllIn').textContent = `ALL-IN PRÉ-FLOP: ${(data.allow_pre_flop_all_in ?? state?.allow_pre_flop_all_in) ? 'SIM' : 'NÃO'}`;
  el('contractSignatures').innerHTML = players.map((p, i) => {
    const isMe = p.id === myId;
    const sign = signatureFor(p.name);
    return `<div class="contract-signature ${isMe ? 'mine' : ''} ${!isMe ? 'signed' : ''}" style="--i:${i}">
      <span class="sig-name"><span class="sig-ink">${esc(sign)}</span>${isMe ? '<span class="sig-pen">✒</span>' : ''}</span>
      <span class="sig-role">${isMe ? 'SUA ASSINATURA' : 'ALMA VINCULADA'}</span>
    </div>`;
  }).join('');
  overlay.classList.remove('hidden');
  overlay.classList.remove('closing');
  overlay.classList.remove('ready');
  setTimeout(()=>overlay.classList.add('ready'), 40);
  animateMyContractSignature();
}

function closeSoulContract(){
  const overlay = el('contractOverlay');
  if(!overlay) return;
  clearTimeout(contractSignTimer);
  overlay.classList.add('closing');
  overlay.classList.remove('ready');
  setTimeout(()=>{ overlay.classList.add('hidden'); overlay.classList.remove('closing'); }, 360);
}

function handleEvent(e){
  pushFeedFromEvent(e);
  if(e.event === 'soul_contract') showSoulContract(e);
  if(e.event === 'new_round'){
    gameEnded = false;
    roundEnded = false;
    hideRoundCountdown();
    updateHeaderTurn();
  }
  if(e.event === 'next_round_countdown') showRoundCountdown(e.seconds, !!e.first);
  if(e.event === 'deal_private_card') animateCard(e.from_player_id, e.to_player_id);
  if(e.event === 'player_bet') animateChips(e.player_id, e.chips);
  if(e.event === 'flop' || e.event === 'turn' || e.event === 'river') animateCard(state?.players?.[state?.dealer_idx]?.id || myId, 'center');
  if(e.event === 'player_eliminated') eliminationAnimation(e.player_id, e.by_player_id, e.player_name, e.death_text);
  if(e.event === 'waiting_entered_table'){
    const names = (e.players || []).map(p => p.name).join(', ');
  }
}

function showVictoryBanner(data){
  let box = document.getElementById('victoryBanner');
  if(!box){
    box = document.createElement('div');
    box.id = 'victoryBanner';
    box.className = 'victory-banner';
    document.body.appendChild(box);
  }
  const winnerId = data?.winner_id;
  const winnerName = data?.winner_name || 'A mesa';
  const isWinner = winnerId === myId || String(winnerName).split(',').map(x => x.trim()).includes(myName);
  box.innerHTML = `<div class="victory-banner-inner"><span>✦</span><strong>${isWinner ? 'VOCÊ GANHOU' : `${esc(winnerName)} GANHOU!`}</strong><span>✦</span></div>`;
  box.classList.add('show');
  clearTimeout(showVictoryBanner._t);
  showVictoryBanner._t = setTimeout(() => box.classList.remove('show'), 1400);
}

function showRoundCountdown(seconds, first=false){
  document.getElementById('victoryBanner')?.classList.remove('show');
  let box = document.getElementById('roundCountdownBanner');
  if(!box){
    box = document.createElement('div');
    box.id = 'roundCountdownBanner';
    box.className = 'round-countdown-banner';
    document.body.appendChild(box);
  }
  const value = Math.max(1, Number(seconds || 1));
  const main = first ? `PRÓXIMA RODADA EM ${value}` : String(value);
  box.innerHTML = `<div class="round-countdown-inner"><span>✦</span><strong>${esc(main)}</strong><span>✦</span></div>`;
  box.classList.add('show');
}

function hideRoundCountdown(){
  const box = document.getElementById('roundCountdownBanner');
  if(box) box.classList.remove('show');
}

function showJoinGate(msg=''){
  const gate = el('joinGateOverlay');
  if(!gate) return;
  gate.classList.remove('hidden');
  const input = el('gateNameInput');
  if(input && !input.value) input.value = myName || '';
  const error = el('joinGateError');
  if(error) error.textContent = msg;
  setTimeout(() => input?.focus(), 30);
}

function hideJoinGate(){
  el('joinGateOverlay')?.classList.add('hidden');
}

function submitJoinGate(){
  const input = el('gateNameInput');
  const error = el('joinGateError');
  const valid = validateName(input?.value || '');
  if(error) error.textContent = '';
  if(!valid.ok){ if(error) error.textContent = valid.msg; return; }
  myName = valid.name;
  localStorage.setItem('dmh_name', myName);
  localStorage.setItem('dmh_mask', selectedMask);
  hideJoinGate();
  connect();
}

function bootRoomEntry(){
  const input = el('gateNameInput');
  if(input) input.value = myName || '';
  if(validateName(myName).ok){
    hideJoinGate();
    connect();
  } else {
    showJoinGate('Digite um nickname para entrar nessa sala.');
  }
}


const HOST_COMMANDS = ['/expulsar', '/mute', '/unmute', '/timeout set'];
const TIMEOUT_SUGGESTIONS = ['0', '3', '5', '10', '15', '30', '60', '120'];

function commandTargets(){
  const people = [...(state?.players || []), ...(state?.spectators || [])];
  return people
    .filter(p => p.id !== myId)
    .map(p => p.name)
    .filter(Boolean);
}

function ensureCommandSuggestBox(){
  let box = document.getElementById('commandSuggestBox');
  if(box) return box;
  box = document.createElement('div');
  box.id = 'commandSuggestBox';
  box.className = 'command-suggest-box hidden';
  el('chatForm')?.appendChild(box);
  return box;
}

function commandSuggestions(value){
  if(!state?.is_host) return [];
  const raw = String(value || '');
  if(!raw.startsWith('/')) return [];
  const lower = raw.toLowerCase();
  const parts = raw.split(/\s+/);

  if(!raw.includes(' ')){
    return HOST_COMMANDS.filter(cmd => cmd.startsWith(lower)).map(cmd => ({label: cmd, value: cmd + (cmd === '/timeout set' ? ' ' : ' ')}));
  }

  if(lower.startsWith('/timeout')){
    if(lower.startsWith('/timeout set ')){
      const typed = parts.slice(2).join('');
      return TIMEOUT_SUGGESTIONS
        .filter(v => !typed || v.startsWith(typed))
        .map(v => ({label: `/timeout set ${v}s`, value: `/timeout set ${v}`}));
    }
    if('/timeout set'.startsWith(lower.trim())) return [{label:'/timeout set X', value:'/timeout set '}];
    return [];
  }

  const command = parts[0].toLowerCase();
  if(!['/expulsar','/mute','/unmute'].includes(command)) return [];
  const typedName = parts.slice(1).join(' ').toLowerCase();
  return commandTargets()
    .filter(name => !typedName || name.toLowerCase().includes(typedName))
    .slice(0, 8)
    .map(name => ({label: `${command} ${name}`, value: `${command} ${name}`}));
}

function renderCommandSuggestions(){
  const input = el('chatInput');
  const box = ensureCommandSuggestBox();
  if(!input || !box){ return []; }
  const suggestions = commandSuggestions(input.value);
  if(!suggestions.length){
    box.classList.add('hidden');
    box.innerHTML = '';
    commandSuggestIndex = 0;
    return [];
  }
  commandSuggestIndex = Math.max(0, Math.min(commandSuggestIndex, suggestions.length - 1));
  box.classList.remove('hidden');
  box.innerHTML = suggestions.map((s, i) => `<button type="button" class="command-suggest-item ${i === commandSuggestIndex ? 'active' : ''}" data-value="${esc(s.value)}"><span>${esc(s.label)}</span><small>${i === commandSuggestIndex ? 'TAB' : ''}</small></button>`).join('');
  [...box.querySelectorAll('.command-suggest-item')].forEach(btn => {
    btn.onclick = () => {
      input.value = btn.dataset.value || '';
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      renderCommandSuggestions();
    };
  });
  return suggestions;
}

function acceptCommandSuggestion(){
  const input = el('chatInput');
  const suggestions = renderCommandSuggestions();
  if(!input || !suggestions.length) return false;
  input.value = suggestions[commandSuggestIndex]?.value || input.value;
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
  renderCommandSuggestions();
  return true;
}

function handleChatInputKeydown(ev){
  if(ev.key === 'Tab'){
    const suggestions = renderCommandSuggestions();
    if(suggestions.length){
      ev.preventDefault();
      if(ev.shiftKey){
        commandSuggestIndex = (commandSuggestIndex - 1 + suggestions.length) % suggestions.length;
        renderCommandSuggestions();
      } else {
        acceptCommandSuggestion();
      }
    }
  } else if(ev.key === 'ArrowDown'){
    const suggestions = renderCommandSuggestions();
    if(suggestions.length){
      ev.preventDefault();
      commandSuggestIndex = (commandSuggestIndex + 1) % suggestions.length;
      renderCommandSuggestions();
    }
  } else if(ev.key === 'ArrowUp'){
    const suggestions = renderCommandSuggestions();
    if(suggestions.length){
      ev.preventDefault();
      commandSuggestIndex = (commandSuggestIndex - 1 + suggestions.length) % suggestions.length;
      renderCommandSuggestions();
    }
  } else if(ev.key === 'Escape'){
    ensureCommandSuggestBox().classList.add('hidden');
  }
}


const RANKING = [
  ['Royal Flush', ['10♠','J♠','Q♠','K♠','A♠'], 'Sequência máxima do mesmo naipe.'],
  ['Straight Flush', ['5♣','6♣','7♣','8♣','9♣'], 'Sequência do mesmo naipe.'],
  ['Quadra', ['A♦','A♣','A♥','A♠','8♣'], 'Quatro cartas iguais.'],
  ['Full House', ['K♣','K♥','K♠','10♣','10♠'], 'Trinca + par.'],
  ['Flush', ['Q♣','8♣','6♣','4♣','3♣'], 'Cinco cartas do mesmo naipe.'],
  ['Sequência', ['2♦','3♣','4♠','5♦','6♣'], 'Cinco valores em ordem.'],
  ['Trinca', ['J♦','J♣','J♥','5♣','8♦'], 'Três cartas iguais.'],
  ['Dois Pares', ['6♠','6♣','10♣','10♦','K♦'], 'Dois pares diferentes.'],
  ['Um Par', ['A♥','A♣','2♦','6♥','8♠'], 'Um par.'],
  ['Carta Alta', ['K♥','J♠','10♣','6♥','3♦'], 'Sem combinação. Vale a maior carta.'],
];

function renderWikiRanking(){
  const box = el('handRanking');
  if(!box) return;
  box.innerHTML = RANKING.map((r, i) => {
    const cards = r[1].map(txt => `<span class="wiki-mini-card ${txt.includes('♥')||txt.includes('♦')?'red':''}">${txt}</span>`).join('');
    return `<div class="rank-row"><div class="rank-num">${i+1}</div><div class="rank-main"><div class="rank-name">${r[0]}</div><div class="rank-cards">${cards}</div><div class="rank-desc">${r[2]}</div></div></div>`;
  }).join('');
}

el('roomCodeBtn').onclick = () => navigator.clipboard?.writeText(roomCode);
el('copyLinkBtn').onclick = () => navigator.clipboard?.writeText(location.href).then(()=>{ el('copyLinkBtn').textContent = 'copiado'; setTimeout(()=>el('copyLinkBtn').textContent='copiar', 900); });
el('saveConfigBtn').onclick = saveConfig;
el('chipsMinus').onclick = () => stepStartingChips(-500);
el('chipsPlus').onclick = () => stepStartingChips(500);
el('cfgChips').addEventListener('change', saveConfig);
el('blindPrev').onclick = () => cycleBlind(-1);
el('blindNext').onclick = () => cycleBlind(1);
el('blindToggle').addEventListener('keydown', ev => { if(ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); cycleBlind(1); } });
el('preFlopAllinPrev').onclick = () => cyclePreFlopAllin(-1);
el('preFlopAllinNext').onclick = () => cyclePreFlopAllin(1);
el('preFlopAllinToggle').addEventListener('keydown', ev => { if(ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); cyclePreFlopAllin(1); } });
el('startBtn').onclick = startGame;
el('resetBtn').onclick = resetLobby;
el('closeRoomBtn').onclick = closeRoom;
el('spectatorToggle').onclick = () => el('spectatorList').classList.toggle('hidden');
el('chatTab').onclick = () => switchChannel('chat');
el('hostLogTab').onclick = () => switchChannel('log');
el('toggleCommBtn').onclick = toggleCommPanel;
el('toggleWikiBtn').onclick = toggleWikiPanel;
el('disconnectBtn').onclick = disconnectAndReturnHome;
el('contractCloseBtn').onclick = closeSoulContract;
el('joinGateBtn').onclick = submitJoinGate;
el('gateNameInput').addEventListener('keydown', ev => { if(ev.key === 'Enter') submitJoinGate(); });
el('renameBtn').onclick = renameMe;
el('lobbyNameInput').addEventListener('keydown', ev => { if(ev.key === 'Enter') renameMe(); });

el('chatForm').addEventListener('submit', ev => {
  ev.preventDefault();
  const text = el('chatInput').value.trim();
  if(text){ send({type:'chat', text}); el('chatInput').value = ''; renderCommandSuggestions(); }
});
el('chatInput').addEventListener('input', renderCommandSuggestions);
el('chatInput').addEventListener('keydown', handleChatInputKeydown);


window.addEventListener('beforeunload', () => {
  pageUnloading = true;
  manualDisconnect = true;
  try{ send({type:'leave'}); }catch(e){}
});

renderWikiRanking();
bootRoomEntry();
