(function () {
    const boardDataElement = document.getElementById("play-board-data");
    if (!boardDataElement) {
        return;
    }

    const gameId = boardDataElement.dataset.gameId || "";
    if (!gameId) {
        return;
    }

    let rawBoard = {};
    try {
        rawBoard = JSON.parse(boardDataElement.textContent || "{}");
    } catch (_error) {
        return;
    }

    const board = normalizeBoard(rawBoard);
    const storagePrefix = `jeopardy:${gameId}`;
    const askedStorageKey = `${storagePrefix}:asked`;
    const teamStorageKey = `${storagePrefix}:teams`;
    const turnStorageKey  = `${storagePrefix}:turn`;
    const sessionStartedKey = `${storagePrefix}:session-started`;

    const elements = {
        teamCountInput: document.getElementById("teamCountInput"),
        applyTeamCount: document.getElementById("applyTeamCount"),
        teamsContainer: document.getElementById("teamsContainer"),
        activeValue: document.getElementById("activeValue"),
        boardGrid: document.getElementById("boardGrid"),
        resetBoard: document.getElementById("resetBoard"),
        clueModal: document.getElementById("clueModal"),
        clueModalTitle: document.getElementById("clueModalTitle"),
        clueQuestion: document.getElementById("clueQuestion"),
        clueAnswer: document.getElementById("clueAnswer"),
        toggleAnswerBtn: document.getElementById("toggleAnswerBtn"),
        markCorrectBtn: document.getElementById("markCorrectBtn"),
        markWrongBtn: document.getElementById("markWrongBtn"),
        markAskedBtn: document.getElementById("markAskedBtn"),
        closeModalBtn: document.getElementById("closeModalBtn"),
        winnerOverlay: document.getElementById("winnerOverlay"),
        winnerName: document.getElementById("winnerName"),
        winnerScore: document.getElementById("winnerScore"),
        confettiContainer: document.getElementById("confettiContainer"),
        closeWinnerBtn: document.getElementById("closeWinnerBtn")
    };

    if (
        !elements.teamCountInput ||
        !elements.applyTeamCount ||
        !elements.teamsContainer ||
        !elements.activeValue ||
        !elements.boardGrid ||
        !elements.resetBoard ||
        !elements.clueModal ||
        !elements.clueModalTitle ||
        !elements.clueQuestion ||
        !elements.clueAnswer ||
        !elements.toggleAnswerBtn ||
        !elements.markCorrectBtn ||
        !elements.markWrongBtn ||
        !elements.markAskedBtn ||
        !elements.closeModalBtn ||
        !elements.winnerOverlay ||
        !elements.winnerName ||
        !elements.winnerScore ||
        !elements.confettiContainer ||
        !elements.closeWinnerBtn
    ) {
        return;
    }

    let askedSet = new Set(loadAsked());
    let teams = loadTeams();
    let activeValue = 100;
    let selectedClue = null;
    let currentTurn = loadTurn();

    normalizeTurn();
    initializeSessionScores();

    elements.teamCountInput.value = String(teams.length);

    renderTeams();
    renderBoard();
    setActiveValue(100);

    elements.applyTeamCount.addEventListener("click", handleTeamCountApply);
    elements.teamsContainer.addEventListener("click", handleTeamButtonClick);
    elements.teamsContainer.addEventListener("input", handleTeamNameInput);
    elements.boardGrid.addEventListener("click", handleBoardClick);
    elements.toggleAnswerBtn.addEventListener("click", toggleAnswerVisibility);
    elements.markCorrectBtn.addEventListener("click", markCurrentCorrect);
    elements.markWrongBtn.addEventListener("click", markCurrentWrong);
    elements.markAskedBtn.addEventListener("click", markCurrentAsAsked);
    elements.closeModalBtn.addEventListener("click", closeModal);
    elements.resetBoard.addEventListener("click", resetBoardState);
    elements.closeWinnerBtn.addEventListener("click", closeWinnerOverlay);

    elements.clueModal.addEventListener("click", (event) => {
        if (event.target === elements.clueModal) {
            closeModal();
        }
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !elements.clueModal.classList.contains("hidden")) {
            closeModal();
        }
    });

    function handleTeamCountApply() {
        const desiredCount = clampInt(elements.teamCountInput.value, 1, 8, teams.length);
        const nextTeams = teams.slice(0, desiredCount);

        for (let index = nextTeams.length; index < desiredCount; index += 1) {
            nextTeams.push({
                name: `Team ${index + 1}`,
                score: 0
            });
        }

        teams = nextTeams;
        if (currentTurn >= teams.length) {
            currentTurn = 0;
        }
        persistTeams();
        persistTurn();
        renderTeams();
    }

    function handleTeamButtonClick(event) {
        // Give-Turn button
        const giveTurnBtn = event.target.closest("button[data-give-turn]");
        if (giveTurnBtn) {
            const idx = Number.parseInt(giveTurnBtn.dataset.giveTurn || "", 10);
            if (Number.isInteger(idx) && teams[idx]) {
                currentTurn = idx;
                persistTurn();
                renderTeams();
            }
            return;
        }

        // +/- score buttons — always apply to the active team
        const button = event.target.closest("button[data-action]");
        if (!button) {
            return;
        }

        const isPlus = button.dataset.action === "plus";
        const delta = isPlus ? activeValue : -activeValue;
        teams[currentTurn].score += delta;

        persistTeams();
        renderTeams();
    }

    function handleTeamNameInput(event) {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) {
            return;
        }

        const teamIndex = Number.parseInt(target.dataset.teamIndex || "", 10);
        if (!Number.isInteger(teamIndex) || !teams[teamIndex]) {
            return;
        }

        teams[teamIndex].name = target.value;
        persistTeams();
    }

    function handleBoardClick(event) {
        const button = event.target.closest("button.clue-btn");
        if (!button) {
            return;
        }

        const col = Number.parseInt(button.dataset.col || "", 10);
        const row = Number.parseInt(button.dataset.row || "", 10);
        if (!Number.isInteger(col) || !Number.isInteger(row)) {
            return;
        }

        openClue(col, row);
    }

    function openClue(col, row) {
        const category = board.categories[col];
        const clue = category && category.clues[row];
        if (!clue) {
            return;
        }

        const key = `${col}-${row}`;
        selectedClue = { key, clue };
        setActiveValue(clue.value > 0 ? clue.value : 100);

        elements.clueModalTitle.textContent = `${category.title} - ${clue.value}`;
        elements.clueQuestion.textContent = clue.question || "Bu soru henuz yazilmamis.";
        elements.clueAnswer.textContent = clue.answer || "No answer.";
        elements.clueAnswer.classList.add("hidden");
        elements.toggleAnswerBtn.textContent = "Show Answer";

        elements.clueModal.classList.remove("hidden");
        document.body.classList.add("modal-open");
    }

    function closeModal() {
        elements.clueModal.classList.add("hidden");
        document.body.classList.remove("modal-open");
    }

    function toggleAnswerVisibility() {
        const isHidden = elements.clueAnswer.classList.contains("hidden");
        if (isHidden) {
            elements.clueAnswer.classList.remove("hidden");
            elements.toggleAnswerBtn.textContent = "Hide answer";
        } else {
            elements.clueAnswer.classList.add("hidden");
            elements.toggleAnswerBtn.textContent = "Show Answer";
        }
    }

    function markCurrentAsAsked() {
        if (!selectedClue) {
            return;
        }

        finalizeCurrentClue();
    }

    function markCurrentCorrect() {
        scoreCurrentTeamFromClue(1);
    }

    function markCurrentWrong() {
        scoreCurrentTeamFromClue(-1);
    }

    function scoreCurrentTeamFromClue(multiplier) {
        if (!selectedClue || !teams[currentTurn]) {
            return;
        }

        const points = clampInt(selectedClue.clue.value, 0, 10000, activeValue);
        teams[currentTurn].score += points * multiplier;
        persistTeams();
        renderTeams();

        finalizeCurrentClue();
    }

    function finalizeCurrentClue() {
        if (!selectedClue) {
            return;
        }

        askedSet.add(selectedClue.key);
        persistAsked();
        closeModal();
        renderBoard();
        selectedClue = null;

        // Advance turn to next team
        if (teams.length > 1) {
            currentTurn = (currentTurn + 1) % teams.length;
            persistTurn();
            renderTeams();
        }

        checkBoardComplete();
    }

    function checkBoardComplete() {
        let totalPlayable = 0;
        let askedPlayable = 0;

        for (let col = 0; col < board.cols; col += 1) {
            for (let row = 0; row < board.rows; row += 1) {
                const clue = board.categories[col].clues[row];
                if (clue.question || clue.answer) {
                    totalPlayable += 1;
                    if (askedSet.has(`${col}-${row}`)) {
                        askedPlayable += 1;
                    }
                }
            }
        }

        if (totalPlayable > 0 && askedPlayable >= totalPlayable) {
            window.setTimeout(triggerWinnerCelebration, 400);
        }
    }

    function triggerWinnerCelebration() {
        const maxScore = Math.max(...teams.map((t) => t.score));
        const winners = teams.filter((t) => t.score === maxScore);

        if (winners.length === 1) {
            elements.winnerName.textContent = winners[0].name;
            elements.winnerScore.textContent = `${winners[0].score} pts`;
        } else {
            elements.winnerName.textContent = winners.map((w) => w.name).join(" & ");
            elements.winnerScore.textContent = `${maxScore} pts — Tie!`;
        }

        elements.winnerOverlay.classList.remove("hidden");
        document.body.classList.add("modal-open");
        spawnConfetti();
        playVictoryFanfare();
    }

    function closeWinnerOverlay() {
        elements.winnerOverlay.classList.add("hidden");
        document.body.classList.remove("modal-open");
        elements.confettiContainer.innerHTML = "";
    }

    function spawnConfetti() {
        elements.confettiContainer.innerHTML = "";
        const colors = ["#ffbe0b", "#fb5607", "#3a86ff", "#8338ec", "#ff006e", "#06d6a0", "#ffffff"];
        const shapes = ["square", "circle", "strip"];

        for (let i = 0; i < 140; i += 1) {
            const piece = document.createElement("div");
            const shape = shapes[Math.floor(Math.random() * shapes.length)];
            piece.className = `confetti-piece confetti-${shape}`;
            piece.style.left = `${Math.random() * 100}%`;
            piece.style.background = colors[Math.floor(Math.random() * colors.length)];
            piece.style.animationDuration = `${2.4 + Math.random() * 2.2}s`;
            piece.style.animationDelay = `${Math.random() * 1.8}s`;
            const size = 7 + Math.random() * 8;
            piece.style.width = shape === "strip" ? `${size * 0.4}px` : `${size}px`;
            piece.style.height = shape === "strip" ? `${size * 2.5}px` : `${size}px`;
            piece.style.setProperty("--spin", `${Math.random() > 0.5 ? 1 : -1}`);
            elements.confettiContainer.append(piece);
        }
    }

    function playVictoryFanfare() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) { return; }
            const ctx = new AudioCtx();

            function note(freq, start, dur, type, vol) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.type = type;
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(vol, ctx.currentTime + start);
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur + 0.05);
                osc.start(ctx.currentTime + start);
                osc.stop(ctx.currentTime + start + dur + 0.1);
            }

            function kick(start) {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.frequency.setValueAtTime(160, ctx.currentTime + start);
                osc.frequency.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + 0.45);
                gain.gain.setValueAtTime(0.9, ctx.currentTime + start);
                gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + 0.45);
                osc.start(ctx.currentTime + start);
                osc.stop(ctx.currentTime + start + 0.5);
            }

            // Fanfare melody
            const melody = [
                [523, 0.00, 0.13], [523, 0.14, 0.13], [523, 0.28, 0.13],
                [659, 0.42, 0.32], [587, 0.80, 0.13],
                [523, 0.95, 0.13], [659, 1.10, 0.13],
                [784, 1.25, 0.65]
            ];
            melody.forEach(([f, s, d]) => note(f, s, d, "sawtooth", 0.14));

            // Harmony layer
            const harmony = [
                [330, 0.00, 0.42], [349, 0.48, 0.42], [392, 0.96, 0.95]
            ];
            harmony.forEach(([f, s, d]) => note(f, s, d, "triangle", 0.07));

            // Kick pattern
            [0.0, 0.48, 0.96, 1.44].forEach(kick);

        } catch (_e) {
            // Web Audio unavailable
        }
    }

    function resetBoardState() {
        if (!window.confirm("Clear all asked markers and reset the board?")) {
            return;
        }

        askedSet = new Set();
        teams = teams.map((team) => ({ ...team, score: 0 }));
        persistAsked();
        persistTeams();
        currentTurn = 0;
        persistTurn();
        renderTeams();
        renderBoard();
    }

    function renderTeams() {
        elements.teamsContainer.innerHTML = "";

        teams.forEach((team, index) => {
            const isActive = index === currentTurn;

            const card = document.createElement("article");
            card.className = "team-card" + (isActive ? " team-card--active" : "");

            // Name row with badge
            const nameInput = document.createElement("input");
            nameInput.className = "team-name-input";
            nameInput.type = "text";
            nameInput.value = team.name;
            nameInput.dataset.teamIndex = String(index);

            const turnBadge = document.createElement("span");
            turnBadge.className = "turn-badge" + (isActive ? " turn-badge--visible" : "");
            turnBadge.textContent = "\u25B6 Their Turn";

            const nameRow = document.createElement("div");
            nameRow.className = "team-name-row";
            nameRow.append(nameInput, turnBadge);

            const scoreBox = document.createElement("div");
            scoreBox.className = "team-score";
            scoreBox.textContent = String(team.score);

            const controls = document.createElement("div");
            controls.className = "team-score-controls";

            const plusButton = document.createElement("button");
            plusButton.type = "button";
            plusButton.className = "plus-btn";
            plusButton.dataset.action = "plus";
            plusButton.textContent = "+";

            const minusButton = document.createElement("button");
            minusButton.type = "button";
            minusButton.className = "minus-btn";
            minusButton.dataset.action = "minus";
            minusButton.textContent = "-";

            const giveTurnBtn = document.createElement("button");
            giveTurnBtn.type = "button";
            giveTurnBtn.className = "btn btn-give-turn";
            giveTurnBtn.dataset.giveTurn = String(index);
            giveTurnBtn.textContent = "Give Turn";
            if (isActive) {
                giveTurnBtn.disabled = true;
            }

            controls.append(plusButton, minusButton);
            card.append(nameRow, scoreBox, controls, giveTurnBtn);
            elements.teamsContainer.append(card);
        });

        elements.teamCountInput.value = String(teams.length);
    }

    function renderBoard() {
        elements.boardGrid.innerHTML = "";
        elements.boardGrid.style.setProperty("--col-count", String(board.cols));

        board.categories.forEach((category) => {
            const head = document.createElement("div");
            head.className = "board-header";
            head.textContent = category.title;
            elements.boardGrid.append(head);
        });

        for (let row = 0; row < board.rows; row += 1) {
            for (let col = 0; col < board.cols; col += 1) {
                const clue = board.categories[col].clues[row];
                const key = `${col}-${row}`;
                const hasContent = Boolean(clue.question || clue.answer);

                const button = document.createElement("button");
                button.type = "button";
                button.className = "clue-btn";
                button.dataset.col = String(col);
                button.dataset.row = String(row);
                button.textContent = hasContent ? String(clue.value) : "-";

                if (!hasContent) {
                    button.disabled = true;
                    button.classList.add("is-empty");
                }

                if (askedSet.has(key)) {
                    button.disabled = true;
                    button.classList.add("is-asked");
                }

                elements.boardGrid.append(button);
            }
        }
    }

    function setActiveValue(value) {
        activeValue = clampInt(value, 0, 10000, 100);
        elements.activeValue.textContent = String(activeValue);
    }

    function loadAsked() {
        const raw = localStorage.getItem(askedStorageKey);
        if (!raw) {
            return [];
        }

        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return parsed.filter((item) => typeof item === "string");
            }
        } catch (_error) {
            return [];
        }

        return [];
    }

    function persistAsked() {
        localStorage.setItem(askedStorageKey, JSON.stringify(Array.from(askedSet)));
    }

    function loadTeams() {
        const raw = localStorage.getItem(teamStorageKey);
        if (!raw) {
            return defaultTeams(2);
        }

        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed
                    .slice(0, 8)
                    .map((team, index) => ({
                        name:
                            team && typeof team.name === "string" && team.name.trim()
                                ? team.name
                                : `Team ${index + 1}`,
                        score: clampInt(team ? team.score : 0, -999999, 999999, 0)
                    }));
            }
        } catch (_error) {
            return defaultTeams(2);
        }

        return defaultTeams(2);
    }

    function persistTeams() {
        localStorage.setItem(teamStorageKey, JSON.stringify(teams));
    }

    function loadTurn() {
        const val = Number.parseInt(localStorage.getItem(turnStorageKey) || "0", 10);
        return Number.isNaN(val) ? 0 : val;
    }

    function persistTurn() {
        localStorage.setItem(turnStorageKey, String(currentTurn));
    }

    function normalizeTurn() {
        if (!Number.isInteger(currentTurn) || currentTurn < 0 || currentTurn >= teams.length) {
            currentTurn = 0;
            persistTurn();
        }
    }

    function initializeSessionScores() {
        const hasStarted = sessionStorage.getItem(sessionStartedKey) === "1";
        if (hasStarted) {
            return;
        }

        teams = teams.map((team) => ({ ...team, score: 0 }));
        currentTurn = 0;
        persistTeams();
        persistTurn();
        sessionStorage.setItem(sessionStartedKey, "1");
    }

    function defaultTeams(count) {
        const teamList = [];
        for (let index = 0; index < count; index += 1) {
            teamList.push({
                name: `Team ${index + 1}`,
                score: 0
            });
        }
        return teamList;
    }

    function normalizeBoard(sourceBoard) {
        const cols = clampInt(sourceBoard.cols, 1, 8, 5);
        const rows = clampInt(sourceBoard.rows, 1, 8, 5);
        const sourceCategories = Array.isArray(sourceBoard.categories) ? sourceBoard.categories : [];
        const categories = [];

        for (let col = 0; col < cols; col += 1) {
            const sourceCategory =
                sourceCategories[col] && typeof sourceCategories[col] === "object" ? sourceCategories[col] : {};
            const sourceClues = Array.isArray(sourceCategory.clues) ? sourceCategory.clues : [];
            const clues = [];

            for (let row = 0; row < rows; row += 1) {
                const sourceClue = sourceClues[row] && typeof sourceClues[row] === "object" ? sourceClues[row] : {};
                clues.push({
                    value: clampInt(sourceClue.value, 0, 10000, (row + 1) * 100),
                    question: typeof sourceClue.question === "string" ? sourceClue.question : "",
                    answer: typeof sourceClue.answer === "string" ? sourceClue.answer : ""
                });
            }

            categories.push({
                title:
                    typeof sourceCategory.title === "string" && sourceCategory.title.trim()
                        ? sourceCategory.title
                        : `Kategori ${col + 1}`,
                clues
            });
        }

        return { cols, rows, categories };
    }

    function clampInt(value, min, max, fallback) {
        const parsed = Number.parseInt(String(value), 10);
        if (Number.isNaN(parsed)) {
            return fallback;
        }
        return Math.min(max, Math.max(min, parsed));
    }
})();
