# Flask-Jeopardy

A fully customizable Jeopardy-style web app built with Flask.

This project lets you:
- create a game board with your own categories and questions,
- protect editing with a password,
- share a public play link that does not require a password,
- run team-based scoring with automatic turn flow,
- celebrate the winner with animation and sound when all clues are done.

## Features

- Home page with two entry points: **Play** and **Create**
- Password-protected game setup and editing
- Separate links for each game:
  - **Edit link** (requires password)
  - **Play link** (public)
- Flexible board editor:
  - configurable rows and columns
  - per-cell value, question, and answer
- Team game mode:
  - editable team count and names
  - active team highlighting
  - automatic next-turn progression
  - manual turn handoff via **Give Turn** button
- Scoring options in clue modal:
  - **Correct** (adds points to active team)
  - **Wrong** (subtracts points from active team)
  - **Mark as Asked** (marks clue without changing score)
- End-of-game winner celebration overlay with confetti and fanfare sound

## Tech Stack

- Python 3.10+ (tested with Python 3.13)
- Flask
- SQLite
- Vanilla HTML, CSS, JavaScript

## Project Structure

```text
jeopardy/
  app.py
  requirements.txt
  .gitignore
  data/
    jeopardy.db
  templates/
    base.html
    index.html
    join.html
    setup_password.html
    edit_login.html
    edit_board.html
    setup_done.html
    play.html
    not_found.html
  static/
    css/
      style.css
    js/
      editor.js
      play.js
      copy_links.js
```

## Setup

1. Clone the repository.
2. Open the project folder.
3. (Recommended) Create and activate a virtual environment.
4. Install dependencies:

```bash
pip install -r requirements.txt
```

5. Optionally set environment variables:

- `SECRET_KEY` (recommended in production)
- `FLASK_DEBUG=1` for debug mode

6. Run the app:

```bash
python app.py
```

7. Open in browser:

- `http://127.0.0.1:5000`

## How to Use

### 1) Create a game

- Click **Create** on the home page.
- Set a password.
- Build your board (categories, values, questions, answers).
- Click **Finish** to get:
  - an edit link,
  - a play link.

### 2) Edit a game later

- Open the edit link.
- Enter the password.
- Update the board and save.

### 3) Play a game

- Open the play link (no password needed).
- Set team count and names.
- Select clues, reveal answers, and score with **Correct/Wrong**.
- Use turn controls as needed.
- When all clues are marked, winner celebration appears automatically.

## Data and Security Notes

- Game data is stored in SQLite at `data/jeopardy.db`.
- Edit access is protected by hashed passwords (`werkzeug.security`).
- `.gitignore` excludes local database, virtual env, cache, and `.env` files.
- For production, always set a strong `SECRET_KEY` environment variable.

## Development Notes

- Main backend logic: `app.py`
- Board editor behavior: `static/js/editor.js`
- Play screen logic (turns, scoring, winner): `static/js/play.js`
- UI styles: `static/css/style.css`

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE).
