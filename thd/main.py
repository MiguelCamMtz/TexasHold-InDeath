
import asyncio
import itertools
import random
import secrets
import string
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple, Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

APP_ROOT = Path(__file__).parent
FRONTEND_DIR = APP_ROOT / "frontend"

app = FastAPI(title="Texas Hold’in Death")
APP_VERSION = "thd_v8_4_server_fix"
app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

VALS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
SUITS = ["♠", "♥", "♦", "♣"]
RANK_NAMES = [
    "CARTA ALTA", "PAR", "DOIS PARES", "TRINCA", "SEQUÊNCIA",
    "FLUSH", "FULL HOUSE", "QUADRA", "STRAIGHT FLUSH"
]
CHIP_DENOMS = [1000, 500, 100, 50, 25, 10, 5, 1]
MAX_PLAYERS = 16
MIN_PLAYERS_TO_START = 2
MIN_RAISE_TARGET = 6  # raise total precisa ser maior que 5
RAISE_STEP = 5  # apostas sobem em degraus de 5 em 5
BLOCKED_NAMES = {"jogador", "jogador1", "player", "visitante", "convidado", "semnome", "sem nome", "anonimo", "anônimo"}
MASKS = [{'id': 'anabelle', 'file': 'Anabelle.png', 'label': 'Anabelle'}, {'id': 'anonymous', 'file': 'Anonymous.png', 'label': 'Anonymous'}, {'id': 'apocaplipse', 'file': 'Apocaplipse.png', 'label': 'Apocaplipse'}, {'id': 'assaltante', 'file': 'Assaltante.png', 'label': 'Assaltante'}, {'id': 'bebebizarro', 'file': 'Bebebizarro.png', 'label': 'Bebebizarro'}, {'id': 'chucky', 'file': 'Chucky.png', 'label': 'Chucky'}, {'id': 'collector', 'file': 'Collector.png', 'label': 'Collector'}, {'id': 'demonface', 'file': 'Demonface.png', 'label': 'Demonface'}, {'id': 'jason', 'file': 'Jason.png', 'label': 'Jason'}, {'id': 'jasonsaco', 'file': 'JasonSaco.png', 'label': 'JasonSaco'}, {'id': 'jigsaw', 'file': 'Jigsaw.png', 'label': 'Jigsaw'}, {'id': 'leatherface', 'file': 'Leatherface.png', 'label': 'Leatherface'}, {'id': 'michael_myers', 'file': 'Michael Myers.png', 'label': 'Michael Myers'}, {'id': 'penywise', 'file': 'Penywise.png', 'label': 'Penywise'}, {'id': 'pigmask', 'file': 'PigMask.png', 'label': 'PigMask'}, {'id': 'purger_mask', 'file': 'Purger Mask.png', 'label': 'Purger Mask'}, {'id': 'screamer', 'file': 'Screamer.png', 'label': 'Screamer'}, {'id': 'steampunk', 'file': 'Steampunk.png', 'label': 'Steampunk'}, {'id': 'terrifier', 'file': 'Terrifier.png', 'label': 'Terrifier'}, {'id': 'the_grabber', 'file': 'The Grabber.png', 'label': 'The Grabber'}, {'id': 'three_face', 'file': 'Three face.png', 'label': 'Three face'}, {'id': 'trapper', 'file': 'Trapper.png', 'label': 'Trapper'}]
VALID_MASK_IDS = {m["id"] for m in MASKS}

DARK_ELIMINATION_LINES = [
    "{name} foi executado.",
    "{name} foi enviado à forca.",
    "{name} foi condenado pela mesa.",
    "{name} teve sua alma cobrada.",
    "{name} foi arrastado para o calabouço.",
    "{name} foi julgado pelo contrato.",
]

DARK_REMOVAL_LINES = {
    "kick": [
        "{name} foi condenado pela mesa e expulso pelo host.",
        "{name} foi arrastado para o calabouço pelo host.",
        "{name} foi julgado pelo contrato e banido da mesa.",
        "{name} foi enviado à forca por ordem do host.",
    ],
    "disconnect": [
        "{name} foi tragado pelas sombras e deixou a mesa.",
        "{name} foi reclamado pela escuridão e sumiu da mesa.",
        "{name} teve sua alma arrancada do salão.",
    ],
    "manual": [
        "{name} abandonou o pacto e foi retirado da mesa pelas sombras.",
        "{name} rompeu o contrato e desapareceu do salão.",
        "{name} deixou a mesa e foi engolido pela penumbra.",
    ],
    "left": [
        "{name} foi levado para fora da mesa pelas sombras.",
        "{name} deixou o pacto e sumiu do salão.",
    ],
}


def dark_elimination_text(name: str) -> str:
    return random.choice(DARK_ELIMINATION_LINES).format(name=name)


def dark_removal_text(name: str, reason: str = "left") -> str:
    pool = DARK_REMOVAL_LINES.get(reason) or DARK_REMOVAL_LINES["left"]
    return random.choice(pool).format(name=name)


def dark_mute_text(name: str) -> str:
    return f"{name} teve a língua selada pelo host."


def dark_unmute_text(name: str) -> str:
    return f"{name} teve a voz restaurada pelo host."



def clean_player_name(name: str) -> str:
    clean = " ".join(str(name or "").split()).strip()[:16]
    if len(clean) < 2:
        return ""
    if clean.lower() in BLOCKED_NAMES:
        return ""
    return clean


def ceil_to_raise_step(value: int) -> int:
    value = int(value)
    remainder = value % RAISE_STEP
    if remainder == 0:
        return value
    return value + (RAISE_STEP - remainder)


def floor_to_raise_step(value: int) -> int:
    value = int(value)
    return value - (value % RAISE_STEP)


def chips_breakdown(amount: int) -> List[int]:
    """Greedy visual chip split for frontend animation."""
    amount = max(0, int(amount))
    out: List[int] = []
    for d in CHIP_DENOMS:
        q, amount = divmod(amount, d)
        out.extend([d] * q)
    return out


@dataclass
class Card:
    v: str
    s: str

    def to_dict(self) -> dict:
        return {"v": self.v, "s": self.s}


def new_deck() -> List[Card]:
    deck = [Card(v, s) for v in VALS for s in SUITS]
    random.shuffle(deck)
    return deck


def score_five_cards(cards: List[Card]) -> Tuple[int, List[int]]:
    values = sorted([VALS.index(c.v) for c in cards], reverse=True)
    suits = [c.s for c in cards]
    is_flush = len(set(suits)) == 1

    unique = sorted(set(values), reverse=True)
    straight_high = None
    for i in range(len(unique) - 4):
        window = unique[i:i + 5]
        if window[0] - window[4] == 4:
            straight_high = window[0]
            break
    if straight_high is None and {12, 3, 2, 1, 0}.issubset(set(values)):
        straight_high = 3  # A-2-3-4-5, five high
    is_straight = straight_high is not None

    counts: Dict[int, int] = {}
    for v in values:
        counts[v] = counts.get(v, 0) + 1

    groups = sorted(counts.items(), key=lambda item: (item[1], item[0]), reverse=True)
    group_counts = [c for _, c in groups]
    tiebreak = []
    for v, c in groups:
        tiebreak.extend([v] * c)

    if is_flush and is_straight:
        return 8, [straight_high]
    if group_counts[0] == 4:
        return 7, tiebreak
    if group_counts[0] == 3 and len(group_counts) > 1 and group_counts[1] == 2:
        return 6, tiebreak
    if is_flush:
        return 5, values
    if is_straight:
        return 4, [straight_high]
    if group_counts[0] == 3:
        return 3, tiebreak
    if group_counts[0] == 2 and len(group_counts) > 1 and group_counts[1] == 2:
        return 2, tiebreak
    if group_counts[0] == 2:
        return 1, tiebreak
    return 0, values


def evaluate_hand(cards: List[Card]) -> Tuple[int, List[int]]:
    if len(cards) < 5:
        return 0, []
    best_rank, best_tb = -1, []
    for combo in itertools.combinations(cards, 5):
        rank, tb = score_five_cards(list(combo))
        if rank > best_rank or (rank == best_rank and tb > best_tb):
            best_rank, best_tb = rank, tb
    return best_rank, best_tb


@dataclass
class Player:
    id: str
    name: str
    chips: int
    mask: str = "placeholder"
    ws: Optional[WebSocket] = None
    cards: List[Card] = field(default_factory=list)
    bet: int = 0
    folded: bool = False
    all_in: bool = False
    active: bool = True
    connected: bool = True
    eliminated: bool = False
    muted: bool = False
    forced_all_in_short: bool = False
    forced_all_in_stack: int = 0
    last_chat_at: float = 0.0
    joined_at: float = field(default_factory=time.time)

    def public_dict(self, reveal_cards: bool = False, viewer_id: Optional[str] = None) -> dict:
        should_show_cards = reveal_cards or self.id == viewer_id
        if should_show_cards:
            cards = [c.to_dict() for c in self.cards]
        else:
            cards = [None for _ in self.cards]
        return {
            "id": self.id,
            "name": self.name,
            "mask": self.mask,
            "chips": self.chips,
            "bet": self.bet,
            "folded": self.folded,
            "all_in": self.all_in,
            "active": self.active,
            "connected": self.connected,
            "eliminated": self.eliminated,
            "muted": self.muted,
            "cards": cards,
            "visual_chips": {
                "stack": chips_breakdown(self.chips),
                "bet": chips_breakdown(self.bet),
            },
        }


class GameRoom:
    def __init__(self, code: str, host_id: str, start_chips: int = 5000, small_blind: int = 25, allow_pre_flop_all_in: bool = False):
        self.code = code
        self.host_id = host_id
        self.players: List[Player] = []
        self.waiting_players: List[Player] = []
        self.phase = "lobby"  # lobby, playing, finished
        self.round = 0
        self.deck: List[Card] = []
        self.community: List[Card] = []
        self.pot = 0
        self.stage = 0
        self.dealer_idx = -1
        self.action_idx = -1
        self.current_bet = 0
        self.last_raiser_idx = -1
        self.start_chips = start_chips
        self.small_blind = small_blind
        self.big_blind = small_blind * 2
        self.allow_pre_flop_all_in = bool(allow_pre_flop_all_in)
        self.logs: List[dict] = []
        self.chat_timeout_seconds = 0
        self.created_at = time.time()
        self.round_transition = False
        self.closed = False
        self.closed_at = 0.0

    def player_by_id(self, player_id: str) -> Optional[Player]:
        return next((p for p in self.players if p.id == player_id), None)

    def waiting_by_id(self, player_id: str) -> Optional[Player]:
        return next((p for p in self.waiting_players if p.id == player_id), None)

    def participant_by_id(self, player_id: str) -> Optional[Player]:
        return self.player_by_id(player_id) or self.waiting_by_id(player_id)

    def all_participants(self) -> List[Player]:
        return self.players + self.waiting_players

    def name_taken(self, name: str, current_id: Optional[str] = None) -> bool:
        wanted = name.lower()
        return any(p.id != current_id and p.name.lower() == wanted for p in self.all_participants())

    def used_masks(self, current_id: Optional[str] = None) -> set:
        return {p.mask for p in self.all_participants() if p.id != current_id and p.mask in VALID_MASK_IDS}

    def assign_mask(self, requested: str = "auto", current_id: Optional[str] = None, keep_existing: Optional[str] = None) -> str:
        # Máscaras reais em frontend/masks. O servidor distribui aleatoriamente sem repetir para evitar atrito.
        # O jogador só precisa escolher nickname agora; futuramente pode voltar a exigir nickname + máscara manual.
        used = self.used_masks(current_id=current_id)
        if keep_existing in VALID_MASK_IDS and keep_existing not in used:
            return keep_existing
        requested = str(requested or "auto")[:80]
        if requested in VALID_MASK_IDS and requested not in used:
            return requested
        free = [m["id"] for m in MASKS if m["id"] not in used]
        if free:
            return random.choice(free)
        return random.choice([m["id"] for m in MASKS]) if MASKS else "placeholder"

    def move_waiting_to_table(self):
        if not self.waiting_players:
            return []
        moved = []
        while self.waiting_players and len(self.players) < MAX_PLAYERS:
            p = self.waiting_players.pop(0)
            p.chips = self.start_chips
            p.cards = []
            p.bet = 0
            p.folded = False
            p.all_in = False
            p.forced_all_in_short = False
            p.forced_all_in_stack = 0
            p.active = True
            p.eliminated = False
            self.players.append(p)
            moved.append(p)
        return moved

    def seated_players(self) -> List[Player]:
        return self.players

    def active_unfolded(self) -> List[Player]:
        return [p for p in self.players if p.active and p.chips >= 0 and not p.folded]

    def can_act_players(self) -> List[Player]:
        return [p for p in self.players if p.active and p.chips > 0 and not p.folded and not p.all_in]

    async def send_to(self, player: Player, payload: dict):
        if player.ws:
            await player.ws.send_json(payload)

    async def send_error(self, player: Player, msg: str, cls: str = "danger"):
        if player and player.ws:
            await player.ws.send_json({"type": "error", "msg": msg})
        if player:
            await self.log(f"Ação bloqueada para {player.name}: {msg}", cls)

    async def send_local_notice(self, player: Player, msg: str, tone: str = "warning"):
        # Aviso local: aparece só para o jogador que tentou a ação.
        # Não vai para chat público e não vira log privado do host.
        if player and player.ws:
            await player.ws.send_json({"type": "local_notice", "msg": msg, "tone": tone})

    async def broadcast(self, payload: dict):
        for p in list(self.all_participants()):
            if p.ws:
                try:
                    await p.ws.send_json(payload)
                except Exception:
                    p.connected = False
                    p.ws = None

    async def broadcast_state(self, reveal_all: bool = False):
        for viewer in list(self.all_participants()):
            if viewer.ws:
                await self.send_to(viewer, self.state_for(viewer.id, reveal_all=reveal_all))

    async def event(self, name: str, **data):
        payload = {"type": "event", "event": name, "room_code": self.code, **data}
        await self.broadcast(payload)

    async def log(self, msg: str, cls: str = ""):
        # Log da partida é privado do host. Jogadores comuns veem apenas o chat público.
        item = {"msg": msg, "cls": cls, "ts": time.time()}
        self.logs.append(item)
        self.logs = self.logs[-120:]
        host = self.participant_by_id(self.host_id)
        if host and host.ws:
            await self.send_to(host, {"type": "host_log", **item})

    def state_for(self, viewer_id: Optional[str], reveal_all: bool = False) -> dict:
        return {
            "type": "state",
            "room_code": self.code,
            "closed": self.closed,
            "host_id": self.host_id,
            "viewer_id": viewer_id,
            "is_host": viewer_id == self.host_id,
            "phase": self.phase,
            "round": self.round,
            "stage": self.stage,
            "stage_name": ["PRÉ-FLOP", "FLOP", "TURN", "RIVER", "SHOWDOWN"][min(self.stage, 4)],
            "pot": self.pot,
            "visual_pot_chips": chips_breakdown(self.pot),
            "community": [c.to_dict() for c in self.community],
            "players": [p.public_dict(reveal_cards=reveal_all or self.stage >= 4, viewer_id=viewer_id) for p in self.players],
            "spectators": [{"id": p.id, "name": p.name, "mask": p.mask, "connected": p.connected, "muted": p.muted} for p in self.waiting_players],
            # Contadores explícitos para o frontend não depender só do tamanho das listas.
            # Isso evita a tela ficar mostrando 0 quando o layout precisa do total da sala.
            "player_count": len(self.players),
            "spectator_count": len(self.waiting_players),
            "room_count": len(self.players) + len(self.waiting_players),
            "connected_player_count": sum(1 for p in self.players if p.connected),
            "connected_spectator_count": sum(1 for p in self.waiting_players if p.connected),
            "connected_count": sum(1 for p in self.all_participants() if p.connected),
            "dealer_idx": self.dealer_idx,
            "action_idx": self.action_idx,
            "current_bet": self.current_bet,
            "small_blind": self.small_blind,
            "big_blind": self.big_blind,
            "start_chips": self.start_chips,
            "allow_pre_flop_all_in": self.allow_pre_flop_all_in,
            "min_players": MIN_PLAYERS_TO_START,
            "max_players": MAX_PLAYERS,
            "available_masks": MASKS,
            "chat_timeout_seconds": self.chat_timeout_seconds,
            "logs": self.logs[-40:] if viewer_id == self.host_id else [],
        }

    async def join(self, player_id: str, name: str, ws: WebSocket, mask: str = "auto"):
        if self.closed:
            await ws.send_json({"type": "room_closed", "msg": "A sala foi fechada pelo dono."})
            return False
        clean_name = clean_player_name(name)
        if not clean_name:
            await ws.send_json({"type": "join_required", "msg": "Digite um nickname válido para entrar na sala."})
            return False
        if self.name_taken(clean_name, current_id=player_id):
            await ws.send_json({"type": "join_required", "msg": "Esse nickname já está sendo usado nessa sala."})
            return False

        player = self.player_by_id(player_id)
        waiting = self.waiting_by_id(player_id)
        if player:
            player.name = clean_name
            player.mask = self.assign_mask(mask, current_id=player_id, keep_existing=player.mask)
            player.ws = ws
            player.connected = True
            await self.log(f"{player.name} reconectou.", "important")
        elif waiting:
            waiting.name = clean_name
            waiting.mask = self.assign_mask(mask, current_id=player_id, keep_existing=waiting.mask)
            waiting.ws = ws
            waiting.connected = True
            await self.log(f"{waiting.name} voltou para a fila de espera.", "important")
        else:
            clean_mask = self.assign_mask(mask, current_id=player_id)
            new_player = Player(player_id, clean_name, self.start_chips, mask=clean_mask, ws=ws)
            if self.phase == "lobby" and len(self.players) < MAX_PLAYERS:
                self.players.append(new_player)
                if len(self.players) == 1:
                    self.host_id = new_player.id
                await self.log(f"{new_player.name} entrou na mesa.", "important")
                await self.event("player_joined", player_id=new_player.id, player_name=new_player.name)
            else:
                new_player.active = False
                new_player.eliminated = True
                self.waiting_players.append(new_player)
                await self.log(f"{new_player.name} entrou como espectador e ficou na fila de espera.", "important")
                await self.event("spectator_joined", player_id=new_player.id, player_name=new_player.name)
                await ws.send_json({"type": "info", "msg": "A partida já começou. Você entrou na fila de espera e jogará quando a mesa reiniciar."})
        await self.broadcast_state()
        return True

    async def rename_player(self, player_id: str, name: str, mask: str = "placeholder"):
        if self.phase != "lobby":
            p = self.participant_by_id(player_id)
            if p:
                await self.send_error(p, "Nickname só pode ser trocado antes da partida começar.")
            return
        p = self.participant_by_id(player_id)
        if not p:
            return
        clean_name = clean_player_name(name)
        clean_mask = self.assign_mask(mask, current_id=player_id, keep_existing=p.mask)
        if not clean_name:
            await self.send_error(p, "Digite um nickname válido.")
            return
        if self.name_taken(clean_name, current_id=player_id):
            await self.send_error(p, "Esse nickname já está sendo usado nessa sala.")
            return
        old_name = p.name
        p.name = clean_name
        p.mask = clean_mask
        await self.event("player_renamed", player_id=p.id, old_name=old_name, new_name=p.name)
        await self.log(f"{old_name} trocou o nome para {p.name}.", "important")
        await self.broadcast_state()

    async def set_config(self, player_id: str, start_chips: int, small_blind: int, allow_pre_flop_all_in: bool = False):
        if player_id != self.host_id or self.phase != "lobby":
            return
        self.start_chips = max(100, min(100000, int(start_chips)))
        self.small_blind = max(1, min(5000, int(small_blind)))
        self.big_blind = self.small_blind * 2
        self.allow_pre_flop_all_in = bool(allow_pre_flop_all_in)
        self.move_waiting_to_table()
        for p in self.players:
            p.chips = self.start_chips
        await self.event(
            "config_updated",
            start_chips=self.start_chips,
            small_blind=self.small_blind,
            big_blind=self.big_blind,
            allow_pre_flop_all_in=self.allow_pre_flop_all_in,
        )
        await self.log(
            "All-in antes do flop liberado nesta sala." if self.allow_pre_flop_all_in else "All-in antes do flop desativado nesta sala.",
            "important",
        )
        await self.broadcast_state()

    async def start(self, player_id: str):
        if player_id != self.host_id:
            await self.broadcast({"type": "error", "msg": "Só o host pode iniciar a mesa."})
            return
        if self.phase != "lobby":
            return
        if len(self.players) < MIN_PLAYERS_TO_START:
            await self.broadcast({"type": "error", "msg": "Precisa de pelo menos 2 jogadores para iniciar."})
            return
        self.phase = "playing"
        for p in self.players:
            p.eliminated = False
            p.chips = self.start_chips
        self.dealer_idx = random.randrange(len(self.players))
        await self.broadcast_state()
        await self.event(
            "soul_contract",
            title="CONTRATO DE VIDA, ALMA E SANGUE",
            text="Nesta mesa, não se aposta dinheiro. Aposta-se a vida, a alma e o sangue em troca de fichas. Perder não significa só cair da partida; significa ser tomado pela mesa.",
            players=[{"id": p.id, "name": p.name} for p in self.players],
            start_chips=self.start_chips,
            small_blind=self.small_blind,
            big_blind=self.big_blind,
            allow_pre_flop_all_in=self.allow_pre_flop_all_in,
        )
        await asyncio.sleep(1.35)
        await self.log("Contrato de vida, alma e sangue assinado. Texas Hold’in Death começou.", "important")
        await self.new_round()

    def reset_player_round_state(self):
        for p in self.players:
            p.bet = 0
            p.folded = False
            p.all_in = False
            p.forced_all_in_short = False
            p.forced_all_in_stack = 0
            p.cards = []
            p.active = p.chips > 0 and not p.eliminated

    def next_active_idx(self, start_idx: int, require_can_act: bool = False) -> int:
        n = len(self.players)
        idx = start_idx % n
        for _ in range(n):
            p = self.players[idx]
            if p.active and not p.folded and (not require_can_act or not p.all_in):
                return idx
            idx = (idx + 1) % n
        return -1

    def ensure_host_exists(self):
        if self.host_id and self.participant_by_id(self.host_id):
            return
        if self.players:
            self.host_id = self.players[0].id
        elif self.waiting_players:
            self.host_id = self.waiting_players[0].id
        else:
            self.host_id = ""

    def normalize_indices_after_player_removal(self, removed_idx: int):
        if not self.players:
            self.dealer_idx = -1
            self.action_idx = -1
            self.last_raiser_idx = -1
            return

        def adjust(idx: int) -> int:
            if idx < 0:
                return -1
            if idx > removed_idx:
                return idx - 1
            if idx == removed_idx:
                return removed_idx % len(self.players)
            return idx

        self.dealer_idx = adjust(self.dealer_idx)
        self.action_idx = adjust(self.action_idx)
        self.last_raiser_idx = adjust(self.last_raiser_idx)

    async def remove_participant(self, player_id: str, reason: str = "left"):
        participant = self.participant_by_id(player_id)
        if not participant:
            return

        old_host_id = self.host_id
        removed_from = "queue"
        removed_idx = -1
        removed_was_turn = False

        if participant in self.players:
            removed_from = "table" if self.phase == "playing" else "lobby"
            removed_idx = self.players.index(participant)
            removed_was_turn = self.phase == "playing" and self.action_idx == removed_idx
            self.players.remove(participant)
            self.normalize_indices_after_player_removal(removed_idx)
        elif participant in self.waiting_players:
            self.waiting_players.remove(participant)

        participant.ws = None
        participant.connected = False
        participant.active = False
        participant.cards = []
        participant.bet = 0
        participant.all_in = False
        participant.folded = False
        participant.eliminated = True

        self.ensure_host_exists()

        if reason == "kick":
            await self.event("player_kicked", player_id=participant.id, player_name=participant.name, reason=reason, removed_from=removed_from)
            await self.log(dark_removal_text(participant.name, "kick"), "danger")
        else:
            await self.event("player_left", player_id=participant.id, player_name=participant.name, reason=reason, removed_from=removed_from)
            await self.log(dark_removal_text(participant.name, reason), "danger")

        if old_host_id != self.host_id and self.host_id:
            new_host = self.participant_by_id(self.host_id)
            if new_host:
                await self.event("host_changed", player_id=new_host.id, player_name=new_host.name)
                await self.log(f"{new_host.name} agora é o dono da sala.", "important")

        if self.phase == "playing":
            if not self.players:
                self.phase = "lobby"
                self.round = 0
                self.stage = 0
                self.deck = []
                self.community = []
                self.pot = 0
                self.current_bet = 0
                self.dealer_idx = -1
                self.action_idx = -1
                self.last_raiser_idx = -1
                await self.broadcast_state()
                return

            survivors = self.active_unfolded()
            if len(survivors) == 1:
                await self.resolve_single_winner(survivors[0])
                return

            can_act = self.can_act_players()
            if len(can_act) <= 1:
                await self.broadcast_state()
                await asyncio.sleep(0.15)
                await self.next_stage()
                return

            current_valid = (
                0 <= self.action_idx < len(self.players)
                and self.players[self.action_idx].active
                and not self.players[self.action_idx].folded
                and not self.players[self.action_idx].all_in
            )

            if removed_was_turn or not current_valid:
                start_idx = removed_idx if removed_idx >= 0 else 0
                self.action_idx = self.next_active_idx(start_idx, require_can_act=True)
                await self.broadcast_state()
                await self.send_turn()
                return

        await self.broadcast_state()

    async def close_room(self, player_id: str):
        if player_id != self.host_id or self.closed:
            return
        self.closed = True
        self.closed_at = time.time()
        notice = "A sala foi fechada pelo dono."
        participants = list(self.all_participants())
        for participant in participants:
            if participant.ws:
                try:
                    await participant.ws.send_json({"type": "room_closed", "msg": notice})
                except Exception:
                    pass
        await asyncio.sleep(0.08)
        for participant in participants:
            ws = participant.ws
            participant.ws = None
            participant.connected = False
            participant.active = False
            if ws:
                try:
                    await ws.close()
                except Exception:
                    pass
        self.players.clear()
        self.waiting_players.clear()
        rooms.rooms.pop(self.code, None)

    async def move_player_to_spectator(self, target: Player, reason: str = "zero"):
        if target not in self.players:
            return
        target_idx = self.players.index(target)
        self.players.remove(target)
        self.normalize_indices_after_player_removal(target_idx)
        target.active = False
        target.folded = False
        target.all_in = False
        target.cards = []
        target.bet = 0
        target.eliminated = True
        target.forced_all_in_short = False
        target.forced_all_in_stack = 0
        if target not in self.waiting_players:
            self.waiting_players.append(target)
        await self.event("player_became_spectator", player_id=target.id, player_name=target.name, reason=reason)
        if target.ws:
            await self.send_to(target, {"type": "local_notice", "msg": "Você está como espectador. Aguarde a próxima partida.", "tone": "warning"})
        await self.log(f"{target.name} agora está assistindo como espectador.", "danger")

    async def apply_forced_allin_losses(self, winners: List[Player]):
        winner_ids = {p.id for p in winners}
        for p in list(self.players):
            if p.forced_all_in_short and p.id not in winner_ids:
                base = max(p.chips, p.forced_all_in_stack)
                penalty = max(1, base // 2) if base > 0 else 0
                p.chips = max(0, p.chips - penalty)
                await self.log(f"{p.name} não tinha valor para cobrir, foi all-in e perdeu metade.", "danger")
            p.forced_all_in_short = False
            p.forced_all_in_stack = 0

    def find_participant_by_name(self, query: str) -> Optional[Player]:
        wanted = " ".join(str(query or "").split()).strip().lower()
        if not wanted:
            return None
        exact = [p for p in self.all_participants() if p.name.lower() == wanted]
        if exact:
            return exact[0]
        starts = [p for p in self.all_participants() if p.name.lower().startswith(wanted)]
        if len(starts) == 1:
            return starts[0]
        contains = [p for p in self.all_participants() if wanted in p.name.lower()]
        if len(contains) == 1:
            return contains[0]
        return None

    async def handle_host_command(self, host_id: str, raw_text: str):
        host = self.participant_by_id(host_id)
        if not host:
            return
        if host_id != self.host_id:
            await self.send_error(host, "Só o dono da sala pode usar comandos de host.")
            return

        text = str(raw_text or "").strip()
        parts = text.split()
        command = parts[0].lower() if parts else ""
        arg = " ".join(parts[1:]).strip()

        if command == "/timeout":
            if len(parts) >= 3 and parts[1].lower() == "set":
                raw_seconds = " ".join(parts[2:]).strip().strip('"\'`').lower()
                raw_seconds = raw_seconds.replace("segundos", "").replace("segundo", "").replace("secs", "").replace("sec", "").rstrip("s").strip()
                try:
                    seconds = max(0, min(3600, int(float(raw_seconds.replace(',', '.')))))
                except ValueError:
                    await self.send_error(host, "Use /timeout set 0 ou /timeout set X em segundos.")
                    return
                self.chat_timeout_seconds = seconds
                # Reinicia a contagem de todos ao trocar a regra, evitando herdar timer velho.
                for participant in self.all_participants():
                    participant.last_chat_at = 0.0
                await self.event("chat_timeout_set", seconds=seconds)
                if seconds > 0:
                    await self.log(f"Timeout do chat definido para {seconds}s.", "important")
                else:
                    await self.log("Timeout do chat removido.", "important")
                await self.broadcast_state()
                return
            await self.send_error(host, "Uso: /timeout set X. Para remover: /timeout set 0.")
            return

        target = self.find_participant_by_name(arg)
        if not target:
            await self.send_error(host, "Jogador não encontrado. Use Tab para autocompletar o nome.")
            return
        if target.id == self.host_id and command in {"/expulsar", "/mute"}:
            await self.send_error(host, "O host não pode expulsar ou silenciar a si mesmo.")
            return

        if command == "/expulsar":
            if target.ws:
                await self.send_to(target, {"type": "kicked", "msg": "O host julgou sua alma. Você foi enviado à forca."})
            await self.remove_participant(target.id, reason="kick")
            return

        if command == "/mute":
            target.muted = True
            await self.event("player_muted", player_id=target.id, player_name=target.name, by_player_id=host.id, by_player_name=host.name)
            await self.log(dark_mute_text(target.name), "danger")
            await self.broadcast_state()
            return

        if command == "/unmute":
            target.muted = False
            target.last_chat_at = 0.0
            await self.event("player_unmuted", player_id=target.id, player_name=target.name, by_player_id=host.id, by_player_name=host.name)
            await self.log(dark_unmute_text(target.name), "important")
            await self.broadcast_state()
            return

        await self.send_error(host, "Comando desconhecido.")

    async def handle_chat_message(self, player_id: str, raw_text: str):
        p = self.participant_by_id(player_id)
        text = str(raw_text or "")[:240].strip()
        if not p or not text:
            return
        if text.startswith('/'):
            await self.handle_host_command(player_id, text)
            return
        if p.muted:
            await self.send_error(p, "Sua língua foi selada pelo host.")
            return
        now = time.time()
        if self.chat_timeout_seconds > 0:
            remaining = self.chat_timeout_seconds - (now - p.last_chat_at)
            if remaining > 0:
                await self.send_local_notice(p, f"Aguarde {max(1, int(remaining + 0.999))}s para falar de novo.")
                return
        p.last_chat_at = now
        await self.broadcast({"type": "chat", "player_id": p.id, "player_name": p.name, "text": text, "ts": time.time()})

    def pay_bet(self, idx: int, requested_amount: int) -> int:
        p = self.players[idx]
        amount = max(0, min(p.chips, int(requested_amount)))
        p.chips -= amount
        p.bet += amount
        self.pot += amount
        if p.chips == 0:
            p.all_in = True
        if p.bet > self.current_bet:
            self.current_bet = p.bet
        return amount

    async def new_round(self):
        # Espectadores não voltam automaticamente entre rodadas.
        # Eles só retornam quando a partida inteira é reiniciada/resetada pelo host.
        self.round += 1
        self.stage = 0
        self.deck = new_deck()
        self.community = []
        self.pot = 0
        self.current_bet = 0
        self.last_raiser_idx = -1
        self.reset_player_round_state()

        live = [p for p in self.players if p.chips > 0 and not p.eliminated]
        if len(live) < 2:
            winner = live[0] if live else None
            self.phase = "finished"
            await self.broadcast_state(reveal_all=True)
            if winner:
                await self.event("game_over", winner_id=winner.id, winner_name=winner.name)
                await self.log(f"{winner.name} venceu a mesa inteira!", "win")
            return

        for p in live:
            p.cards = [self.deck.pop(), self.deck.pop()]

        self.dealer_idx = self.next_active_idx(self.dealer_idx + 1)
        sb_idx = self.next_active_idx(self.dealer_idx + 1)
        bb_idx = self.next_active_idx(sb_idx + 1)
        self.current_bet = self.big_blind

        sb_paid = self.pay_bet(sb_idx, self.small_blind)
        bb_paid = self.pay_bet(bb_idx, self.big_blind)
        self.last_raiser_idx = bb_idx
        self.action_idx = self.next_active_idx(bb_idx + 1, require_can_act=True)

        dealer = self.players[self.dealer_idx]
        small_blind_player = self.players[sb_idx]
        big_blind_player = self.players[bb_idx]

        await self.broadcast_state()
        await self.event(
            "new_round",
            round=self.round,
            dealer_id=dealer.id,
            small_blind_id=small_blind_player.id,
            big_blind_id=big_blind_player.id,
        )
        # V4: real visual deal events. The frontend animates a card leaving the dealer and flying to each player.
        for card_index in range(2):
            for p in live:
                await self.event(
                    "deal_private_card",
                    from_player_id=dealer.id,
                    to_player_id=p.id,
                    card_index=card_index,
                )
                await asyncio.sleep(0.08)
        await self.event("player_bet", player_id=small_blind_player.id, amount=sb_paid, chips=chips_breakdown(sb_paid), kind="small_blind")
        await self.event("player_bet", player_id=big_blind_player.id, amount=bb_paid, chips=chips_breakdown(bb_paid), kind="big_blind")
        await self.log(f"Rodada {self.round}: dealer {dealer.name}, blinds {self.small_blind}/{self.big_blind}.", "important")
        await self.broadcast_state()
        await self.send_turn()

    def allin_allowed_now(self) -> bool:
        # stage 0 = pré-flop. O host decide se all-in inicial é liberado.
        return self.allow_pre_flop_all_in or self.stage >= 1

    def min_valid_raise_to(self, player: Player) -> int:
        base = max(MIN_RAISE_TARGET, self.current_bet + 1, player.bet + 1)
        return ceil_to_raise_step(base)

    def max_valid_raise_to(self, player: Player) -> int:
        max_to = player.bet + player.chips
        if not self.allin_allowed_now():
            # Antes do flop, raise não pode consumir todas as fichas, pois isso vira all-in disfarçado.
            max_to -= 1
        return floor_to_raise_step(max_to)

    async def send_turn(self):
        if self.phase != "playing" or self.action_idx < 0:
            return
        p = self.players[self.action_idx]
        to_call = max(0, self.current_bet - p.bet)
        must_allin_to_call = to_call > p.chips
        if not p.ws:
            if must_allin_to_call:
                await self.handle_action(p.id, "allin")
            else:
                await self.handle_action(p.id, "check" if self.current_bet <= p.bet else "fold")
            return
        await self.send_to(p, {
            "type": "your_turn",
            "room_code": self.code,
            "player_id": p.id,
            "to_call": to_call,
            "current_bet": self.current_bet,
            "pot": self.pot,
            "your_chips": p.chips,
            "your_bet": p.bet,
            "big_blind": self.big_blind,
            "min_raise_to": self.min_valid_raise_to(p),
            "raise_step": RAISE_STEP,
            "max_raise_to": self.max_valid_raise_to(p),
            "raw_max_raise_to": p.chips + p.bet,
            "allin_allowed": self.allin_allowed_now() or must_allin_to_call,
            "must_allin_to_call": must_allin_to_call,
        })

    def betting_over(self) -> bool:
        survivors = self.active_unfolded()
        if len(survivors) <= 1:
            return True
        can_act = self.can_act_players()
        if not can_act:
            return True
        for p in can_act:
            if p.bet < self.current_bet:
                return False
        next_idx = self.next_active_idx(self.action_idx + 1, require_can_act=True)
        return next_idx == -1 or next_idx == self.last_raiser_idx

    def move_action(self):
        self.action_idx = self.next_active_idx(self.action_idx + 1, require_can_act=True)

    async def handle_action(self, player_id: str, action: str, amount: int = 0):
        participant = self.participant_by_id(player_id)
        if participant and participant in self.waiting_players:
            await self.send_to(participant, {"type": "local_notice", "msg": "Você está como espectador. Aguarde a próxima partida.", "tone": "warning"})
            await self.log(f"Tentativa bloqueada: {participant.name} está como espectador e tentou agir.", "danger")
            return
        if self.phase != "playing" or self.action_idx < 0:
            return
        player = self.players[self.action_idx]
        if player.id != player_id:
            return
        to_call = max(0, self.current_bet - player.bet)
        must_allin_to_call = to_call > player.chips

        if must_allin_to_call and action != "allin":
            await self.send_error(player, "Você não tem fichas para cobrir. Precisa ir all-in.")
            await self.log(f"Tentativa bloqueada: {player.name} não tinha fichas para cobrir e precisava ir all-in.", "danger")
            await self.send_turn()
            return

        if action == "fold":
            player.folded = True
            await self.event("player_fold", player_id=player.id)
            await self.log(f"{player.name} deu FOLD.")
        elif action == "check":
            if to_call > 0:
                await self.send_error(player, "Não pode dar CHECK. Precisa pagar ou foldar.")
                await self.send_turn()
                return
            await self.event("player_check", player_id=player.id)
            await self.log(f"{player.name} deu CHECK.")
        elif action == "call":
            if to_call > player.chips:
                await self.send_error(player, "Você não tem fichas para cobrir. Precisa ir all-in.")
                await self.log(f"Tentativa bloqueada: {player.name} tentou CALL sem fichas suficientes.", "danger")
                await self.send_turn()
                return
            paid = self.pay_bet(self.action_idx, to_call)
            await self.event("player_bet", player_id=player.id, amount=paid, chips=chips_breakdown(paid), kind="call")
            await self.log(f"{player.name} deu CALL {paid}.")
        elif action == "raise":
            try:
                target_bet = int(float(amount))
            except (TypeError, ValueError):
                await self.send_error(player, "O aumento precisa ser maior que 5 e maior que a aposta atual.")
                await self.send_turn()
                return

            raw_max_raise_to = player.chips + player.bet
            min_raise_to = self.min_valid_raise_to(player)
            max_raise_to = self.max_valid_raise_to(player)

            if target_bet % RAISE_STEP != 0:
                await self.send_error(player, "O aumento precisa subir de 5 em 5.")
                await self.send_turn()
                return

            if target_bet <= 5 or target_bet <= self.current_bet or target_bet <= player.bet or target_bet < min_raise_to:
                await self.send_error(player, "O aumento precisa ser maior que 5 e maior que a aposta atual.")
                await self.send_turn()
                return

            if target_bet > raw_max_raise_to or target_bet > max_raise_to:
                await self.send_error(player, "O aumento precisa ser maior que 5 e maior que a aposta atual.")
                await self.send_turn()
                return

            if not self.allin_allowed_now() and target_bet >= raw_max_raise_to:
                await self.send_error(player, "All-in antes do flop está desativado nesta sala.")
                await self.send_turn()
                return

            paid = self.pay_bet(self.action_idx, target_bet - player.bet)
            self.last_raiser_idx = self.action_idx
            await self.event("player_bet", player_id=player.id, amount=paid, total_bet=player.bet, chips=chips_breakdown(paid), kind="raise")
            await self.log(f"{player.name} deu RAISE para {player.bet}.", "important")
        elif action == "allin":
            if not self.allin_allowed_now() and not must_allin_to_call:
                await self.send_error(player, "All-in antes do flop está desativado nesta sala.")
                await self.log(f"All-in antes do flop desativado nesta sala para {player.name}.", "danger")
                await self.send_turn()
                return
            if must_allin_to_call:
                player.forced_all_in_short = True
                player.forced_all_in_stack = player.chips
            paid = self.pay_bet(self.action_idx, player.chips)
            if player.bet >= self.current_bet:
                self.last_raiser_idx = self.action_idx
            await self.event("player_bet", player_id=player.id, amount=paid, total_bet=player.bet, chips=chips_breakdown(paid), kind="forced_all_in" if must_allin_to_call else "all_in")
            await self.log(f"{player.name} {'foi obrigado ao ALL-IN' if must_allin_to_call else 'deu ALL-IN'} ({player.bet}).", "danger")
        else:
            return

        if self.betting_over():
            await self.next_stage()
        else:
            self.move_action()
            await self.broadcast_state()
            await self.send_turn()

    async def next_stage(self):
        for p in self.players:
            p.bet = 0
        self.current_bet = 0

        survivors = self.active_unfolded()
        if len(survivors) == 1:
            await self.resolve_single_winner(survivors[0])
            return

        self.stage += 1
        if self.stage == 1:
            self.community.extend([self.deck.pop(), self.deck.pop(), self.deck.pop()])
            await self.event("flop", cards=[c.to_dict() for c in self.community])
            await self.log("FLOP revelado.", "important")
        elif self.stage == 2:
            card = self.deck.pop()
            self.community.append(card)
            await self.event("turn", card=card.to_dict())
            await self.log("TURN revelado.", "important")
        elif self.stage == 3:
            card = self.deck.pop()
            self.community.append(card)
            await self.event("river", card=card.to_dict())
            await self.log("RIVER revelado.", "important")
        else:
            await self.resolve_showdown()
            return

        can_act = self.can_act_players()
        if len(can_act) <= 1:
            await self.broadcast_state()
            await asyncio.sleep(0.4)
            await self.next_stage()
            return

        self.action_idx = self.next_active_idx(self.dealer_idx + 1, require_can_act=True)
        self.last_raiser_idx = self.action_idx
        await self.broadcast_state()
        await self.send_turn()

    def schedule_next_round_countdown(self):
        if self.phase != "playing" or self.round_transition:
            return
        self.round_transition = True
        self.action_idx = -1
        asyncio.create_task(self.auto_next_round_countdown())

    async def auto_next_round_countdown(self):
        await asyncio.sleep(1.35)
        if self.phase != "playing" or getattr(self, "closed", False):
            self.round_transition = False
            return
        for seconds in range(5, 0, -1):
            if self.phase != "playing" or getattr(self, "closed", False):
                self.round_transition = False
                return
            await self.event("next_round_countdown", seconds=seconds, first=(seconds == 5))
            await asyncio.sleep(1)
        if self.phase == "playing" and not getattr(self, "closed", False):
            self.round_transition = False
            await self.log("Próxima rodada iniciada automaticamente.", "important")
            await self.new_round()
        else:
            self.round_transition = False

    async def resolve_single_winner(self, winner: Player):
        won = self.pot
        winner.chips += won
        self.pot = 0
        await self.event("pot_to_winner", winner_id=winner.id, amount=won, chips=chips_breakdown(won))
        await self.apply_forced_allin_losses([winner])
        await self.eliminate_broke_players(by_player=winner)
        await self.broadcast_state(reveal_all=True)
        self.action_idx = -1
        await self.broadcast({"type": "round_over", "winner_id": winner.id, "winner_name": winner.name, "hand_name": "ÚLTIMO SOBREVIVENTE", "amount": won})
        await self.log(f"{winner.name} ganhou {won} fichas.", "win")
        self.schedule_next_round_countdown()

    async def resolve_showdown(self):
        self.stage = 4
        survivors = self.active_unfolded()
        scored = []
        for p in survivors:
            rank, tb = evaluate_hand(p.cards + self.community)
            scored.append((rank, tb, p))
        scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
        best_rank, best_tb, _ = scored[0]
        winners = [p for rank, tb, p in scored if rank == best_rank and tb == best_tb]
        split = self.pot // len(winners)
        remainder = self.pot % len(winners)
        won_total = self.pot
        for i, p in enumerate(winners):
            p.chips += split + (1 if i < remainder else 0)
        self.pot = 0
        await self.event("showdown", winners=[p.id for p in winners], hand_name=RANK_NAMES[best_rank])
        await self.event("pot_to_winner", winner_id=winners[0].id, amount=won_total, chips=chips_breakdown(won_total))
        await self.apply_forced_allin_losses(winners)
        await self.eliminate_broke_players(by_player=winners[0])
        await self.broadcast_state(reveal_all=True)
        self.action_idx = -1
        await self.broadcast({
            "type": "round_over",
            "winner_id": winners[0].id,
            "winner_name": ", ".join(p.name for p in winners),
            "hand_name": RANK_NAMES[best_rank],
            "amount": won_total,
            "split": len(winners) > 1,
        })
        await self.log(f"{', '.join(p.name for p in winners)} ganhou com {RANK_NAMES[best_rank]}.", "win")
        self.schedule_next_round_countdown()


    async def eliminate_broke_players(self, by_player: Optional[Player] = None):
        """V4 cinematic elimination: a broke player leaves the table with a stylized gunshot event."""
        shooter = by_player or next((p for p in self.players if p.chips > 0 and not p.eliminated), None)
        for target in list(self.players):
            if target.chips <= 0 and not target.eliminated:
                target.eliminated = True
                target.active = False
                target.folded = True
                target.cards = []
                death_text = dark_elimination_text(target.name)
                await self.event(
                    "player_eliminated",
                    player_id=target.id,
                    player_name=target.name,
                    by_player_id=shooter.id if shooter else None,
                    by_player_name=shooter.name if shooter else "A mesa",
                    death_text=death_text,
                )
                await self.log(death_text, "danger")
                await self.move_player_to_spectator(target, reason="zero")
                await asyncio.sleep(0.35)

    async def next_round(self, player_id: str):
        if player_id != self.host_id or self.phase != "playing" or self.round_transition:
            return
        await self.new_round()

    async def reset_to_lobby(self, player_id: str):
        if player_id != self.host_id:
            return
        self.phase = "lobby"
        self.round = 0
        self.deck = []
        self.community = []
        self.pot = 0
        self.stage = 0
        self.dealer_idx = -1
        self.action_idx = -1
        self.current_bet = 0
        self.move_waiting_to_table()
        for p in self.players:
            p.chips = self.start_chips
            p.cards = []
            p.bet = 0
            p.folded = False
            p.all_in = False
            p.forced_all_in_short = False
            p.forced_all_in_stack = 0
            p.active = True
            p.eliminated = False
        await self.event("reset_to_lobby")
        await self.broadcast_state()


class RoomManager:
    def __init__(self):
        self.rooms: Dict[str, GameRoom] = {}

    def make_code(self) -> str:
        alphabet = string.ascii_uppercase + string.digits
        while True:
            code = "".join(secrets.choice(alphabet) for _ in range(6))
            if code not in self.rooms:
                return code

    def create_room(self, host_id: str, start_chips: int = 5000, small_blind: int = 25, allow_pre_flop_all_in: bool = False) -> GameRoom:
        code = self.make_code()
        room = GameRoom(code, host_id, start_chips, small_blind, allow_pre_flop_all_in)
        self.rooms[code] = room
        return room

    def get(self, code: str) -> Optional[GameRoom]:
        return self.rooms.get(code.upper())


rooms = RoomManager()


@app.get("/")
async def index():
    return HTMLResponse((FRONTEND_DIR / "index.html").read_text(encoding="utf-8"), headers={"Cache-Control": "no-store"})


@app.get("/room/{code}")
async def room_page(code: str):
    return HTMLResponse((FRONTEND_DIR / "room.html").read_text(encoding="utf-8"), headers={"Cache-Control": "no-store"})


@app.post("/api/rooms")
async def create_room():
    # provisional host id comes from frontend on websocket join; host_id fixed on first join if different
    code = rooms.make_code()
    room = GameRoom(code, host_id="")
    rooms.rooms[code] = room
    return JSONResponse({"room_code": code, "room_url": f"/room/{code}"})


@app.get("/api/rooms/{code}")
async def room_info(code: str):
    room = rooms.get(code)
    if not room or room.closed:
        return JSONResponse({"exists": False}, status_code=404)
    return JSONResponse({
        "exists": True,
        "room_code": room.code,
        "phase": room.phase,
        "players": len(room.players),
        "player_count": len(room.players),
        "spectators": len(room.waiting_players),
        "spectator_count": len(room.waiting_players),
        "room_count": len(room.players) + len(room.waiting_players),
        "connected_count": sum(1 for p in room.all_participants() if p.connected),
        "max_players": MAX_PLAYERS,
        "min_players": MIN_PLAYERS_TO_START,
        "allow_pre_flop_all_in": room.allow_pre_flop_all_in,
        "version": APP_VERSION,
    })


@app.websocket("/ws/{room_code}/{player_id}")
async def websocket_endpoint(websocket: WebSocket, room_code: str, player_id: str):
    await websocket.accept()
    room = rooms.get(room_code)
    if not room or room.closed:
        await websocket.send_json({"type": "error", "msg": "Sala não encontrada."})
        await websocket.close()
        return

    current_player: Optional[Player] = None
    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")
            if msg_type == "join":
                ok = await room.join(player_id, data.get("name", ""), websocket, data.get("mask", "placeholder"))
                if ok and not room.host_id:
                    room.host_id = player_id
                current_player = room.participant_by_id(player_id)
            elif msg_type == "rename":
                await room.rename_player(player_id, data.get("name", ""), data.get("mask", "placeholder"))
            elif msg_type == "config":
                await room.set_config(player_id, data.get("start_chips", 5000), data.get("small_blind", 25), data.get("allow_pre_flop_all_in", False))
            elif msg_type == "start":
                await room.start(player_id)
            elif msg_type == "action":
                await room.handle_action(player_id, data.get("action", ""), data.get("amount", 0))
            elif msg_type == "next_round":
                await room.next_round(player_id)
            elif msg_type == "reset_to_lobby":
                await room.reset_to_lobby(player_id)
            elif msg_type == "close_room":
                await room.close_room(player_id)
                current_player = None
                break
            elif msg_type == "chat":
                await room.handle_chat_message(player_id, data.get("text", ""))
            elif msg_type == "peek_cards":
                # Peek/espiar cartas é uma animação local do cliente.
                # Não gera evento, log ou mensagem para outros jogadores.
                pass
            elif msg_type == "ping":
                await websocket.send_json({"type": "pong", "ts": time.time()})
            elif msg_type == "leave":
                await room.remove_participant(player_id, reason="manual")
                current_player = None
                await websocket.close()
                break
    except WebSocketDisconnect:
        pass
    finally:
        p = current_player or room.participant_by_id(player_id)
        if p and p.ws is websocket:
            await room.remove_participant(player_id, reason="disconnect")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
