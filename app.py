import json
import os
import re
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from flask import Flask, abort, flash, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "data" / "jeopardy.db"

MAX_COLS = 8
MAX_ROWS = 8
MIN_PASSWORD_LEN = 4

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY") or secrets.token_urlsafe(32)


def now_utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def get_db_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_db_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS games (
                id TEXT PRIMARY KEY,
                password_hash TEXT NOT NULL,
                board_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.commit()


def generate_game_id() -> str:
    while True:
        candidate = secrets.token_hex(4)
        with get_db_connection() as conn:
            exists = conn.execute("SELECT 1 FROM games WHERE id = ?", (candidate,)).fetchone()
        if not exists:
            return candidate


def default_clue(row_index: int) -> dict:
    return {
        "value": (row_index + 1) * 100,
        "question": "",
        "answer": "",
    }


def create_default_board(cols: int = 5, rows: int = 5) -> dict:
    categories = []
    for col_index in range(cols):
        clues = [default_clue(row_index) for row_index in range(rows)]
        categories.append({"title": f"Kategori {col_index + 1}", "clues": clues})
    return {"cols": cols, "rows": rows, "categories": categories}


def sanitize_board(payload: dict) -> dict:
    cols = int(payload.get("cols", 5))
    rows = int(payload.get("rows", 5))
    cols = max(1, min(MAX_COLS, cols))
    rows = max(1, min(MAX_ROWS, rows))

    incoming_categories = payload.get("categories")
    if not isinstance(incoming_categories, list):
        incoming_categories = []

    categories = []
    for col_index in range(cols):
        source_category = {}
        if col_index < len(incoming_categories) and isinstance(incoming_categories[col_index], dict):
            source_category = incoming_categories[col_index]

        title = str(source_category.get("title", "")).strip()
        if not title:
            title = f"Kategori {col_index + 1}"

        source_clues = source_category.get("clues")
        if not isinstance(source_clues, list):
            source_clues = []

        clues = []
        for row_index in range(rows):
            source_clue = {}
            if row_index < len(source_clues) and isinstance(source_clues[row_index], dict):
                source_clue = source_clues[row_index]

            try:
                value = int(source_clue.get("value", (row_index + 1) * 100))
            except (TypeError, ValueError):
                value = (row_index + 1) * 100

            value = max(0, min(10000, value))
            question = str(source_clue.get("question", "")).strip()
            answer = str(source_clue.get("answer", "")).strip()

            clues.append(
                {
                    "value": value,
                    "question": question,
                    "answer": answer,
                }
            )

        categories.append({"title": title, "clues": clues})

    return {"cols": cols, "rows": rows, "categories": categories}


def get_game(game_id: str):
    with get_db_connection() as conn:
        return conn.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()


def must_get_game(game_id: str):
    game = get_game(game_id)
    if not game:
        abort(404)
    return game


def save_game_board(game_id: str, board: dict) -> None:
    with get_db_connection() as conn:
        conn.execute(
            """
            UPDATE games
            SET board_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (json.dumps(board), now_utc_iso(), game_id),
        )
        conn.commit()


def get_auth_games() -> List[str]:
    games = session.get("auth_games", [])
    if isinstance(games, list):
        return games
    return []


def is_authorized_for_edit(game_id: str) -> bool:
    return game_id in get_auth_games()


def authorize_edit(game_id: str) -> None:
    games = get_auth_games()
    if game_id not in games:
        games.append(game_id)
        session["auth_games"] = games


def extract_game_id(raw_value: str) -> Optional[str]:
    value = raw_value.strip().lower()
    if not value:
        return None

    full_match = re.fullmatch(r"[0-9a-f]{8}", value)
    if full_match:
        return value

    path_match = re.search(r"/(?:play|edit)/([0-9a-f]{8})", value)
    if path_match:
        return path_match.group(1)

    return None


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/join", methods=["GET", "POST"])
def join_game():
    if request.method == "POST":
        raw_reference = request.form.get("game_reference", "")
        game_id = extract_game_id(raw_reference)
        if not game_id:
            flash("Gecerli bir oyun kodu veya link girin.", "error")
            return redirect(url_for("join_game"))

        if not get_game(game_id):
            flash("Bu oyun kodu bulunamadi.", "error")
            return redirect(url_for("join_game"))

        return redirect(url_for("play_game", game_id=game_id))

    return render_template("join.html")


@app.route("/setup/new", methods=["GET", "POST"])
def setup_new():
    if request.method == "POST":
        password = request.form.get("password", "")
        password_confirm = request.form.get("password_confirm", "")

        if len(password) < MIN_PASSWORD_LEN:
            flash(f"Sifre en az {MIN_PASSWORD_LEN} karakter olmali.", "error")
            return redirect(url_for("setup_new"))

        if password != password_confirm:
            flash("Sifreler ayni olmali.", "error")
            return redirect(url_for("setup_new"))

        game_id = generate_game_id()
        timestamp = now_utc_iso()
        board = create_default_board()

        with get_db_connection() as conn:
            conn.execute(
                """
                INSERT INTO games (id, password_hash, board_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    game_id,
                    generate_password_hash(password),
                    json.dumps(board),
                    timestamp,
                    timestamp,
                ),
            )
            conn.commit()

        authorize_edit(game_id)
        flash("Oyun olusturuldu. Simdi kategori ve sorulari duzenleyin.", "success")
        return redirect(url_for("edit_game", game_id=game_id))

    return render_template("setup_password.html")


@app.route("/edit/<game_id>", methods=["GET"])
def edit_game(game_id: str):
    game = must_get_game(game_id)
    if not is_authorized_for_edit(game_id):
        return render_template("edit_login.html", game=game)

    board = sanitize_board(json.loads(game["board_json"]))
    play_url = url_for("play_game", game_id=game_id, _external=True)
    return render_template("edit_board.html", game=game, board=board, play_url=play_url)


@app.route("/edit/<game_id>/login", methods=["POST"])
def edit_login(game_id: str):
    game = must_get_game(game_id)
    password = request.form.get("password", "")
    if check_password_hash(game["password_hash"], password):
        authorize_edit(game_id)
        flash("Sifre dogru. Duzenleme paneline gecildi.", "success")
        return redirect(url_for("edit_game", game_id=game_id))

    flash("Sifre hatali.", "error")
    return redirect(url_for("edit_game", game_id=game_id))


@app.route("/edit/<game_id>/save", methods=["POST"])
def edit_save(game_id: str):
    must_get_game(game_id)
    if not is_authorized_for_edit(game_id):
        flash("Duzenleme icin once sifreyle giris yapin.", "error")
        return redirect(url_for("edit_game", game_id=game_id))

    board_payload = request.form.get("board_payload", "")
    if not board_payload:
        flash("Tahta verisi bos geldi, tekrar deneyin.", "error")
        return redirect(url_for("edit_game", game_id=game_id))

    try:
        board = sanitize_board(json.loads(board_payload))
    except (json.JSONDecodeError, TypeError):
        flash("Tahta verisi gecersiz.", "error")
        return redirect(url_for("edit_game", game_id=game_id))

    save_game_board(game_id, board)

    action = request.form.get("action", "save")
    if action == "finish":
        return redirect(url_for("setup_done", game_id=game_id))

    flash("Oyun kaydedildi.", "success")
    return redirect(url_for("edit_game", game_id=game_id))


@app.route("/setup/done/<game_id>")
def setup_done(game_id: str):
    must_get_game(game_id)
    if not is_authorized_for_edit(game_id):
        flash("Linkleri gormek icin sifreyle giris yapin.", "error")
        return redirect(url_for("edit_game", game_id=game_id))

    edit_url = url_for("edit_game", game_id=game_id, _external=True)
    play_url = url_for("play_game", game_id=game_id, _external=True)
    return render_template("setup_done.html", game_id=game_id, edit_url=edit_url, play_url=play_url)


@app.route("/play/<game_id>")
def play_game(game_id: str):
    game = must_get_game(game_id)
    board = sanitize_board(json.loads(game["board_json"]))
    return render_template("play.html", game=game, board=board)


@app.errorhandler(404)
def not_found(_error):
    return render_template("not_found.html"), 404


init_db()

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=os.environ.get("FLASK_DEBUG", "0") == "1",
    )
