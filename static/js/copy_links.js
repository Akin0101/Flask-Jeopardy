document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy-target]");
    if (!button) {
        return;
    }

    const inputId = button.getAttribute("data-copy-target");
    const input = document.getElementById(inputId);
    if (!input) {
        return;
    }

    const textToCopy = input.value;
    const originalLabel = button.textContent;

    try {
        await navigator.clipboard.writeText(textToCopy);
    } catch (_error) {
        input.focus();
        input.select();
        document.execCommand("copy");
    }

    button.textContent = "Kopyalandi";
    window.setTimeout(() => {
        button.textContent = originalLabel;
    }, 1200);
});
