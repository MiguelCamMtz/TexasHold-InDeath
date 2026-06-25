const nameInput = document.getElementById('playerName');
const codeInput = document.getElementById('roomCodeInput');
const err = document.getElementById('homeError');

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
let selectedMask = 'auto'; // Máscara sorteada automaticamente pelo servidor, sem repetir na sala.

const savedName = localStorage.getItem('dmh_name') || '';
if (savedName) nameInput.value = savedName;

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

function saveIdentity(){
  const valid = validateName(nameInput.value);
  if(!valid.ok){ fail(valid.msg); return null; }
  localStorage.setItem('dmh_name', valid.name);
  localStorage.setItem('dmh_mask', 'auto');
  return valid.name;
}

function fail(msg){ if(err) err.textContent = msg; else console.warn(msg); }

async function createRoom(){
  try{
    if(!saveIdentity()) return;
    const r = await fetch('/api/rooms', {method:'POST'});
    if(!r.ok) throw new Error('Falha ao criar sala.');
    const d = await r.json();
    location.href = `/room/${d.room_code}`;
  }catch(e){ fail(e.message || 'Erro ao criar sala.'); }
}

function enterRoom(){
  if(!saveIdentity()) return;
  const code = codeInput.value.trim().toUpperCase();
  if(!/^[A-Z0-9]{6}$/.test(code)) return fail('Código precisa ter 6 letras/números.');
  location.href = `/room/${code}`;
}


function maskButton(mask){
  return `<button type="button" class="mask-slot mask-preview" title="${mask.label}" disabled><img src="${encodeURI(mask.src)}" alt="${mask.label}"></button>`;
}

function renderHomeMasks(){
  const grid = document.getElementById('homeMaskGrid');
  if(!grid) return;
  grid.classList.remove('placeholder');
  grid.innerHTML = AVAILABLE_MASKS.map(maskButton).join('');
}

renderHomeMasks();

nameInput.addEventListener('input', () => { if(err && err.textContent) err.textContent = ''; });

document.getElementById('createBtn').addEventListener('click', createRoom);
document.getElementById('joinBtn').addEventListener('click', enterRoom);
codeInput.addEventListener('keydown', e => { if(e.key === 'Enter') enterRoom(); });
nameInput.addEventListener('keydown', e => { if(e.key === 'Enter') createRoom(); });
