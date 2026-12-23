// The layout replaces its keyed InputFile after every open. Always resolve
// the live input so dropping and picking a file use the same Blazor stream.
const inputSelector = "input[type=file][data-drawing-open]";
let timer;

function clear() {
    clearTimeout(timer);
    const cue = document.querySelector("[data-drawing-drop]");
    if (cue) cue.hidden = true;
}

function show(message, error = false) {
    const cue = document.querySelector("[data-drawing-drop]");
    if (!cue) return;
    if (cue.hidden || cue.textContent.trim() !== message) {
        cue.querySelector("span").textContent = message;
        cue.toggleAttribute("data-error", error);
        cue.hidden = false;
    }
    clearTimeout(timer);
    timer = setTimeout(clear, error ? 3500 : 1500);
}

function fileDrag(event) {
    return event.dataTransfer?.types.includes("Files");
}

function openInput() {
    if (document.querySelector('dialog[open], [aria-modal="true"]')) {
        clear();
        return null;
    }
    const input = document.querySelector(inputSelector);
    if (!input || !document.querySelector("canvas.drawing-canvas[data-entity-count]")) {
        show("Drawing workspace is loading.", true);
        return null;
    }
    if (input.disabled) {
        show("A drawing is already opening.", true);
        return null;
    }
    return input;
}

function over(event) {
    if (!fileDrag(event)) return;
    event.preventDefault();
    const allowed = !!openInput();
    event.dataTransfer.dropEffect = allowed ? "copy" : "none";
    if (allowed) show("Open drawing");
}

function drop(event) {
    if (!fileDrag(event)) return;
    // A rejected file must not replace the workbench with a browser tab.
    event.preventDefault();
    clear();
    const input = openInput();
    if (!input) return;
    const { files, items } = event.dataTransfer;
    if (files.length !== 1) {
        show("Open one file at a time.", true);
        return;
    }
    if (items?.[0]?.webkitGetAsEntry?.()?.isDirectory) {
        show("Folders cannot be opened as drawings.", true);
        return;
    }
    const name = files[0].name.toLowerCase();
    if (!input.accept.split(",").some(ext => name.endsWith(ext.trim().toLowerCase()))) {
        show("Unsupported file. Expected DXF or DWG.", true);
        return;
    }
    input.files = files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
}

window.addEventListener("dragenter", over, true);
window.addEventListener("dragover", over, true);
window.addEventListener("drop", drop, true);
window.addEventListener("dragleave", event => {
    if (!event.relatedTarget) clear();
}, true);
window.addEventListener("dragend", clear);
window.addEventListener("blur", clear);
window.addEventListener("change", event => {
    if (!event.target.matches?.(inputSelector) || !event.target.files.length) return;
    // A second change on the same input invalidates the first file's stream.
    // OpenHeaderFileAsync renders a fresh enabled input in its finally block.
    event.target.disabled = true;
    clear();
}, true);
