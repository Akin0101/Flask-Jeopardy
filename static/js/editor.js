(function () {
    const boardDataElement = document.getElementById("editor-board-data");
    if (!boardDataElement) {
        return;
    }

    let rawBoard = {};
    try {
        rawBoard = JSON.parse(boardDataElement.textContent || "{}");
    } catch (_error) {
        return;
    }

    const maxCols = 8;
    const maxRows = 8;

    const form = document.getElementById("editorForm");
    const editorGrid = document.getElementById("editorGrid");
    const payloadInput = document.getElementById("boardPayloadInput");
    const colsInput = document.getElementById("colsInput");
    const rowsInput = document.getElementById("rowsInput");
    const rebuildButton = document.getElementById("rebuildBoard");

    if (!form || !editorGrid || !payloadInput || !colsInput || !rowsInput || !rebuildButton) {
        return;
    }

    let state = normalizeBoard(rawBoard);

    colsInput.value = String(state.cols);
    rowsInput.value = String(state.rows);

    renderEditor();
    payloadInput.value = JSON.stringify(state);

    rebuildButton.addEventListener("click", () => {
        const nextCols = clampInt(colsInput.value, 1, maxCols, state.cols);
        const nextRows = clampInt(rowsInput.value, 1, maxRows, state.rows);
        resizeBoard(nextCols, nextRows);
        renderEditor();
    });

    editorGrid.addEventListener("input", (event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
            return;
        }

        const col = Number.parseInt(target.dataset.col || "", 10);
        const row = Number.parseInt(target.dataset.row || "", 10);
        const field = target.dataset.field;

        if (field === "title" && Number.isInteger(col) && state.categories[col]) {
            state.categories[col].title = target.value;
            payloadInput.value = JSON.stringify(state);
            return;
        }

        if (!Number.isInteger(col) || !Number.isInteger(row) || !state.categories[col]) {
            return;
        }

        const clue = state.categories[col].clues[row];
        if (!clue) {
            return;
        }

        if (field === "value") {
            clue.value = clampInt(target.value, 0, 10000, clue.value);
        }

        if (field === "question") {
            clue.question = target.value;
        }

        if (field === "answer") {
            clue.answer = target.value;
        }

        payloadInput.value = JSON.stringify(state);
    });

    form.addEventListener("submit", () => {
        payloadInput.value = JSON.stringify(state);
    });

    function renderEditor() {
        editorGrid.innerHTML = "";

        const wrapper = document.createElement("div");
        wrapper.className = "editor-col-grid";
        wrapper.style.setProperty("--col-count", String(state.cols));

        // --- Kategori baslik satirini olustur ---
        for (let col = 0; col < state.cols; col += 1) {
            const headerDiv = document.createElement("div");
            headerDiv.className = "editor-col-header";

            const titleInput = document.createElement("input");
            titleInput.type = "text";
            titleInput.value = state.categories[col].title;
            titleInput.placeholder = `Kategori ${col + 1}`;
            titleInput.dataset.col = String(col);
            titleInput.dataset.field = "title";

            headerDiv.append(titleInput);
            wrapper.append(headerDiv);
        }

        // --- Her kategorinin soru hücrelerini kendi sütununa yerlestir ---
        for (let col = 0; col < state.cols; col += 1) {
            const colBody = document.createElement("div");
            colBody.className = "editor-col-body";

            for (let row = 0; row < state.rows; row += 1) {
                const clue = state.categories[col].clues[row];

                const clueDiv = document.createElement("div");
                clueDiv.className = "editor-clue-cell";

                const valueLabel = document.createElement("label");
                valueLabel.textContent = "Puan";
                const valueInput = document.createElement("input");
                valueInput.type = "number";
                valueInput.min = "0";
                valueInput.max = "10000";
                valueInput.value = String(clue.value);
                valueInput.dataset.col = String(col);
                valueInput.dataset.row = String(row);
                valueInput.dataset.field = "value";
                valueLabel.append(valueInput);

                const questionLabel = document.createElement("label");
                questionLabel.textContent = "Soru";
                const questionInput = document.createElement("textarea");
                questionInput.rows = 3;
                questionInput.value = clue.question;
                questionInput.dataset.col = String(col);
                questionInput.dataset.row = String(row);
                questionInput.dataset.field = "question";
                questionLabel.append(questionInput);

                const answerLabel = document.createElement("label");
                answerLabel.textContent = "Cevap";
                const answerInput = document.createElement("textarea");
                answerInput.rows = 2;
                answerInput.value = clue.answer;
                answerInput.dataset.col = String(col);
                answerInput.dataset.row = String(row);
                answerInput.dataset.field = "answer";
                answerLabel.append(answerInput);

                clueDiv.append(valueLabel, questionLabel, answerLabel);
                colBody.append(clueDiv);
            }

            wrapper.append(colBody);
        }

        editorGrid.append(wrapper);
        payloadInput.value = JSON.stringify(state);
    }

    function resizeBoard(nextCols, nextRows) {
        const resized = {
            cols: nextCols,
            rows: nextRows,
            categories: []
        };

        for (let col = 0; col < nextCols; col += 1) {
            const oldCategory = state.categories[col];
            const category = {
                title: oldCategory ? oldCategory.title : `Kategori ${col + 1}`,
                clues: []
            };

            for (let row = 0; row < nextRows; row += 1) {
                if (oldCategory && oldCategory.clues[row]) {
                    const oldClue = oldCategory.clues[row];
                    category.clues.push({
                        value: clampInt(oldClue.value, 0, 10000, (row + 1) * 100),
                        question: typeof oldClue.question === "string" ? oldClue.question : "",
                        answer: typeof oldClue.answer === "string" ? oldClue.answer : ""
                    });
                } else {
                    category.clues.push(defaultClue(row));
                }
            }

            resized.categories.push(category);
        }

        state = resized;
        colsInput.value = String(state.cols);
        rowsInput.value = String(state.rows);
        payloadInput.value = JSON.stringify(state);
    }

    function normalizeBoard(board) {
        const cols = clampInt(board.cols, 1, maxCols, 5);
        const rows = clampInt(board.rows, 1, maxRows, 5);
        const sourceCategories = Array.isArray(board.categories) ? board.categories : [];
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

            const title =
                typeof sourceCategory.title === "string" && sourceCategory.title.trim()
                    ? sourceCategory.title
                    : `Kategori ${col + 1}`;

            categories.push({ title, clues });
        }

        return { cols, rows, categories };
    }

    function defaultClue(rowIndex) {
        return {
            value: (rowIndex + 1) * 100,
            question: "",
            answer: ""
        };
    }

    function clampInt(value, min, max, fallback) {
        const parsed = Number.parseInt(String(value), 10);
        if (Number.isNaN(parsed)) {
            return fallback;
        }
        return Math.min(max, Math.max(min, parsed));
    }
})();
