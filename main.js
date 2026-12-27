const { Plugin, MarkdownView, Notice, PluginSettingTab, Setting } = require("obsidian");

class Options extends PluginSettingTab {
  display() {
    this.containerEl.empty();
    const sample = this.containerEl.ownerDocument.createElement("span");
    const preview = () => {
      this.plugin.applyFont(sample);
      sample.replaceChildren();
      for (const [i, ch] of [..."Пример"].entries()) {
        this.plugin.showLetter(sample, ch, i * 95);
      }
    };
    for (const [key, label, hint] of [
      ["family", "Шрифт", "Название установленного шрифта, например Courier New. Пустое поле возвращает шрифт Obsidian."],
      ["size", "Размер шрифта", "От 12 до 60 пикселей. Оставьте пустым для размера из темы."]
    ]) {
      new Setting(this.containerEl).setName(label).setDesc(hint).addText(field => {
        const get = () => this.plugin.options[key] === "auto" ? "" : this.plugin.options[key];
        field.setPlaceholder("Как в Obsidian").setValue(get());
        if (key === "size") field.inputEl.inputMode = "decimal";
        field.onChange(async raw => {
          let value = raw.trim();
          if (key === "size" && value) {
            value = value.replace(",", ".");
            if (!/^\d+(\.\d+)?$/.test(value) || +value < 12 || +value > 60) return;
          }
          this.plugin.options[key] = value || "auto";
          this.plugin.applyStyle();
          this.plugin.applyFont(sample);
          await this.plugin.saveData(this.plugin.options);
        });
        field.inputEl.addEventListener("blur", () => field.setValue(get()));
      });
    }
    for (const [key, name, choices] of [
      ["face", "Начертание", { normal: "Обычное", light: "Светлое", medium: "Среднее",
        bold: "Жирное", italic: "Курсив", boldItalic: "Жирный курсив" }],
      ["shape", "Форма каретки", { bar: "Черта", block: "Блок", underline: "Подчёркивание", frame: "Рамка" }],
      ["motion", "Анимация каретки", { blink: "Мигание", pulse: "Пульсация", still: "Без анимации" }],
      ["letters", "Появление букв", { ink: "Проявление", focus: "Фокус", lift: "Подъём", drop: "Опущение", off: "Без анимации" }],
      ["fade", "Затухание текста слева", { off: "Выключено", soft: "Слабое", normal: "Среднее", strong: "Сильное" }]
    ]) {
      new Setting(this.containerEl).setName(name).addDropdown(menu =>
        menu.addOptions(choices).setValue(this.plugin.options[key]).onChange(async value => {
          this.plugin.options[key] = value;
          this.plugin.applyStyle();
          preview();
          await this.plugin.saveData(this.plugin.options);
        }));
    }
    for (const [key, label, fallback] of [
      ["textColor", "Цвет текста", "#292722"],
      ["paperColor", "Цвет фона", "#faf6eb"],
      ["caretColor", "Цвет курсора", "#8657dd"]
    ]) {
      const row = new Setting(this.containerEl).setName(label);
      const picker = sample.ownerDocument.createElement("input");
      picker.type = "color";
      picker.setAttribute("aria-label", label);
      picker.style.cssText = "width:48px;height:30px;cursor:pointer";
      row.controlEl.append(picker);
      const refresh = () => {
        const color = this.plugin.options[key];
        row.setDesc(color || "Из темы Obsidian");
        this.plugin.applyFont(sample);
        this.plugin.applyStyle();
      };
      const reset = () => {
        const probe = sample.ownerDocument.createElement("span");
        probe.style.color = key === "caretColor" ? "var(--text-accent)" : key === "textColor" ? "var(--text-normal)" : "var(--background-primary)";
        row.controlEl.append(probe);
        const rgb = probe.ownerDocument.defaultView.getComputedStyle(probe).color;
        probe.remove();
        const channels = rgb.match(/^rgba?[(](\d+), (\d+), (\d+)/);
        picker.value = channels ? "#" + channels.slice(1).map(n => Number(n).toString(16).padStart(2, "0")).join("") : fallback;
      };
      if (this.plugin.options[key]) picker.value = this.plugin.options[key];
      else reset();
      refresh();
      picker.oninput = () => {
        this.plugin.options[key] = picker.value;
        refresh();
      };
      picker.onchange = () => this.plugin.saveData(this.plugin.options);
      row.addButton(b => b.setButtonText("Из темы").onClick(async () => {
        delete this.plugin.options[key];
        reset();
        refresh();
        await this.plugin.saveData(this.plugin.options);
      }));
    }
    new Setting(this.containerEl).setName("Проверка эффекта")
      .addButton(b => b.setButtonText("Повторить").onClick(preview));
    sample.className = "lt-preview";
    sample.style.cssText = "display:block;padding:16px;border-radius:8px;text-align:center;line-height:1.6;overflow-wrap:anywhere";
    this.containerEl.append(sample);
    if (sample.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      new Setting(this.containerEl).setName("Разрешить анимацию букв при уменьшении движения")
        .setDesc("Система ограничивает движение. Включите, чтобы увидеть выбранный эффект.")
        .addToggle(t => t.setValue(!!this.plugin.options.allowMotion).onChange(async value => {
          this.plugin.options.allowMotion = value;
          preview();
          await this.plugin.saveData(this.plugin.options);
        }));
    }
    preview();
    for (const [key, name] of [
      ["fadeDelete", "Плавное исчезновение при удалении"],
      ["normalShape", "Использовать форму каретки в обычном режиме"],
      ["normalCaret", "Использовать цвет курсора в обычном режиме"],
      ["normalLetters", "Использовать появление букв в обычном режиме"],
      ["erase", "Разрешить Backspace в текущем абзаце"],
      ["paste", "Разрешить вставку простого текста"]
    ]) {
      new Setting(this.containerEl).setName(name).addToggle(toggle =>
        toggle.setValue(this.plugin.options[key]).onChange(async value => {
          this.plugin.options[key] = value;
          if (key === "normalCaret" || key === "normalShape") this.plugin.applyStyle();
          await this.plugin.saveData(this.plugin.options);
        }));
    }
  }
}

module.exports = class Typewriter extends Plugin {
  editors = new Set();

  updateCaret(dom) {
    if (this.options.normalShape) dom.dataset.ltShape = this.options.shape;
    else delete dom.dataset.ltShape;
    dom.classList.toggle("lt-normal-caret", !!this.options.normalCaret);
    if (this.options.normalCaret) dom.style.setProperty("--lt-normal-color", this.options.caretColor || "var(--text-accent)");
    else dom.style.removeProperty("--lt-normal-color");
  }

  async onload() {
    this.options = { normalShape: false, normalCaret: false, fadeDelete: true, size: "auto", family: "auto", face: "normal", erase: true, paste: true, shape: "bar", motion: "still", letters: "ink", fade: "normal", ...await this.loadData() };
    if (this.options.shape === "machine") this.options.shape = "bar";
    if (this.options.motion === "strike") this.options.motion = "still";
    const oldNames = new Map([["Courier", "Courier New"], ["Times", "Times New Roman"], ["sans", "sans-serif"], ["mono", "monospace"]]);
    this.options.family = oldNames.get(this.options.family) || this.options.family;
    this.registerEditorExtension(this.letterExtension());
    this.addSettingTab(new Options(this.app, this));
    for (const [id, name, key, action] of [
      ["toggle", "Линейный набор", "l", () => this.session ? this.stop() : this.start()],
      ["clean", "Чистый лист", "f", () => this.clean()]
    ]) {
      this.addCommand({ id, name, hotkeys: [{ modifiers: ["Mod", "Alt", "Shift"], key }], callback: action });
    }
    this.addRibbonIcon("type", "Линейный набор", () => this.session ? this.stop() : this.start());
    const ws = this.app.workspace;
    for (const event of ["active-leaf-change", "file-open", "layout-change", "resize", "editor-change"]) {
      this.registerEvent(ws.on(event, () => {
        const s = this.session;
        if (!s) return;
        if (!this.valid(s)) this.stop(false);
        else if (event === "editor-change") {
          if (!s.writing && s.editor.getValue() !== s.expected) this.conflict();
        } else s.fit();
      }));
    }
  }

  valid(s) {
    return this.app.workspace.getActiveViewOfType(MarkdownView) === s.view &&
      s.view.file === s.file && s.view.getMode() === "source";
  }

  start() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view?.file || view.getMode() !== "source") {
      new Notice("Откройте заметку Markdown в режиме редактирования.");
      return;
    }
    const doc = view.contentEl.ownerDocument;
    const paper = doc.createElement("div");
    paper.className = "lt-paper";
    const line = doc.createElement("div");
    line.className = "lt-line";
    const input = doc.createElement("textarea");
    input.className = "lt-input";
    input.setAttribute("aria-label", "Линейный набор");
    input.spellcheck = false;
    input.autocomplete = "off";
    const strip = doc.createElement("div");
    strip.className = "lt-strip";
    strip.append(line);
    const caret = doc.createElement("div");
    caret.className = "lt-caret";
    paper.append(strip, caret, input);
    doc.body.append(paper);
    const editor = view.editor;
    const row = editor.getCursor().line;
    const current = editor.getLine(row);
    const offset = editor.posToOffset({ line: row, ch: current.length });
    line.textContent = current;
    const s = this.session = {
      view, file: view.file, editor, paper, line, input, caret,
      expected: editor.getValue(), current, offset, floor: offset, prefix: "", composing: false,
      fit() {
        const r = view.contentEl.getBoundingClientRect();
        for (const k of ["top", "left", "width", "height"]) paper.style[k] = r[k] + "px";
      }
    };
    this.applyStyle();
    s.fit();
    s.observer = new doc.defaultView.ResizeObserver(s.fit);
    s.observer.observe(view.contentEl);
    const focus = () => input.focus({ preventScroll: true });
    paper.onpointerdown = e => { e.preventDefault(); focus(); };
    for (const type of ["wheel", "dragover", "drop", "contextmenu", "selectstart", "auxclick"]) {
      paper.addEventListener(type, e => e.preventDefault(), { passive: false });
    }
    input.onkeydown = e => {
      if (s.composing || e.isComposing || e.keyCode === 229) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.altKey && e.shiftKey && ["KeyL", "KeyF"].includes(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === "KeyL") this.stop();
        else this.clean();
        return;
      }
      if (mod && e.code === "KeyP") return;
      e.stopPropagation();
      if (mod && e.code === "KeyV") return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (paper.classList.contains("lt-clean")) paper.classList.remove("lt-clean");
        else this.stop();
      } else if (e.key === "Enter") {
        e.preventDefault();
        this.append("\n");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        if (!mod && !e.altKey && this.options.erase && s.current) this.erase();
      } else if ((mod && !e.getModifierState("AltGraph")) ||
        /^(Arrow.*|PageUp|PageDown|Home|End|Tab|Delete|Insert)$/.test(e.key)) e.preventDefault();
    };
    input.onpaste = e => {
      e.preventDefault();
      e.stopPropagation();
      if (this.options.paste) this.append(e.clipboardData.getData("text/plain"));
    };
    input.onbeforeinput = e => {
      if (!s.composing && !e.isComposing && e.inputType !== "insertText") e.preventDefault();
    };
    input.oncompositionstart = () => { s.composing = true; };
    input.oncompositionend = () => {
      s.composing = false;
      input.oninput();
    };
    input.oninput = () => {
      if (s.composing) {
        line.textContent = s.current + input.value;
        return;
      }
      const value = input.value;
      input.value = "";
      if (line.textContent !== s.current) line.textContent = s.current;
      if (value && this.session === s) this.append(value);
    };
    focus();
  }

  canFade(doc) {
    return this.options.fadeDelete && (this.options.allowMotion ||
      !doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  fadeGlyph(host, text, position) {
    host.querySelector(".lt-deleted")?.remove();
    const glyph = host.ownerDocument.createElement("span");
    glyph.className = "lt-deleted";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = text;
    Object.assign(glyph.style, {
      position: "absolute", pointerEvents: "none", userSelect: "none",
      whiteSpace: "pre", zIndex: "2", ...position
    });
    host.append(glyph);
    const fade = glyph.animate([{ opacity: .9 }, { opacity: 0 }],
      { duration: 185, easing: "ease-out", fill: "forwards" });
    fade.onfinish = fade.oncancel = () => glyph.remove();
  }

  fadeEditorDeletion(update) {
    const { view, startState, transactions } = update;
    if (transactions.length !== 1 || !(transactions[0].isUserEvent("delete") || transactions[0].isUserEvent("input.type")) ||
        !startState.selection.main.empty || startState.selection.ranges.length !== 1 ||
        !this.canFade(view.dom.ownerDocument)) return;
    update.changes.iterChanges((a, b, from, to) => {
      if (from !== to || b <= a || b - a > 32) return;
      const text = startState.sliceDoc(a, b);
      if (!text.trim() || new Intl.Segmenter().segment(text).containing(0).segment !== text) return;
      view.requestMeasure({
        read: v => {
          if (v.state.doc !== update.state.doc || !v.hasFocus) return;
          const point = v.coordsAtPos(from);
          if (!point) return;
          const box = v.dom.getBoundingClientRect();
          const node = v.domAtPos(from).node;
          const style = v.dom.ownerDocument.defaultView.getComputedStyle(
            node.nodeType === 1 ? node : node.parentElement);
          return { left: point.left - box.left + "px", top: point.top - box.top + "px",
            font: style.font, color: style.color, lineHeight: point.bottom - point.top + "px" };
        },
        write: pos => { if (pos) this.fadeGlyph(view.dom, text, pos); }
      });
    });
  }

  letterExtension() {
    const { ViewPlugin, Decoration, layer, RectangleMarker } = require("@codemirror/view");
    const plugin = this;
    const cursors = layer({
      above: true,
      class: "lt-cursor-layer",
      update: u => u.focusChanged || u.selectionSet || u.geometryChanged || u.viewportChanged || u.docChanged,
      markers: view => view.hasFocus ? view.state.selection.ranges.flatMap(range =>
        range.empty ? RectangleMarker.forRange(view, "lt-editor-cursor", range) : []) : []
    });
    return [cursors, ViewPlugin.fromClass(class {
      constructor(view) {
        this.dom = view.dom;
        plugin.editors.add(this.dom);
        plugin.updateCaret(this.dom);
      }
      decorations = Decoration.none;
      serial = 0;
      update(update) {
        const view = update.view;
        const now = performance.now();
        this.decorations = this.decorations.map(update.changes);
        if (this.decorations.size) {
          this.decorations = this.decorations.update({
            filter: (from, to, mark) => from < to && mark.spec.until > now
          });
        }
        if (!update.docChanged || !plugin.options.normalLetters || plugin.session ||
            view.composing || !view.hasFocus) return;
        plugin.fadeEditorDeletion(update);
        if (!plugin.letterStart(view.dom.ownerDocument)) return;
        const add = [];
        for (const tr of update.transactions) {
          if (tr.state !== update.state) continue;
          if (!tr.isUserEvent("input.type") || tr.isUserEvent("input.type.compose")) continue;
          tr.changes.iterChanges((a, b, from, to, inserted) => {
            if (from === to || to - from > 12 || inserted.lines !== 1 || !inserted.toString().trim()) return;
            const id = String(++this.serial);
            const mark = Decoration.mark({
              attributes: { "data-lt-letter": id, style: "position:relative" }, until: now + 350
            });
            add.push(mark.range(from, to));
          });
        }
        if (!add.length) return;
        this.decorations = this.decorations.update({ add, sort: true });
        queueMicrotask(() => {
          for (const range of add) {
            const id = range.value.spec.attributes["data-lt-letter"];
            for (const el of view.contentDOM.querySelectorAll('[data-lt-letter="' + id + '"]')) {
              const start = plugin.letterStart(el.ownerDocument, true);
              if (!start) continue;
              el.animate([start, { opacity: 1, top: "0px", filter: "none" }], plugin.timing());
            }
          }
        });
        clearTimeout(this.timer);
        this.timer = setTimeout(() => view.dispatch({}), 400);
      }
      destroy() {
        clearTimeout(this.timer);
        plugin.editors.delete(this.dom);
        delete this.dom.dataset.ltShape;
        this.dom.classList.remove("lt-normal-caret");
        this.dom.style.removeProperty("--lt-normal-color");
      }
    }, { decorations: instance => instance.decorations })];
  }

  timing(delay = 0) {
    return { duration: 330, delay, fill: "backwards", easing: "cubic-bezier(.22,.45,.32,1)" };
  }

  letterStart(doc, inline = false) {
    const start = {
      ink: { opacity: 0 },
      focus: { opacity: .35, filter: "blur(.29em)" },
      drop: { opacity: .2, ...(inline ? { top: "-.52em" } : { transform: "translateY(-.52em)" }) },
      lift: { opacity: .2, ...(inline ? { top: ".52em" } : { transform: "translateY(.52em)" }) }
    }[this.options.letters];
    if (!start || (!this.options.allowMotion &&
        doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches)) return null;
    return start;
  }

  showLetter(line, text, delay = 0) {
    const doc = line.ownerDocument;
    const start = this.letterStart(doc);
    if (!start) {
      line.append(text);
      line.normalize();
      return;
    }
    const letter = doc.createElement("span");
    letter.style.display = "inline-block";
    letter.textContent = text;
    line.append(letter);
    const finish = () => {
      if (letter.parentNode !== line) return;
      letter.replaceWith(doc.createTextNode(text));
      line.normalize();
    };
    try {
      const animation = letter.animate([start, { opacity: 1, filter: "none", transform: "none" }],
        this.timing(delay));
      animation.onfinish = animation.oncancel = finish;
    } catch { finish(); }
  }

  applyFont(element) {
    element.style.setProperty("--lt-caret-color", this.options.caretColor || "var(--text-accent)");
    element.style.color = this.options.textColor || "var(--text-normal)";
    element.style.backgroundColor = this.options.paperColor || "var(--background-primary)";
    const { size, family, face } = this.options;
    const fallback = "var(--font-text, serif)";
    element.style.fontFamily = !family || family === "auto" ? fallback :
      ["serif", "sans-serif", "monospace", "system-ui"].includes(family) ? family :
      JSON.stringify(family) + ", " + fallback;
    element.style.fontSize = Number(size) ? size + "px" : "var(--font-text-size, 18px)";
    element.style.fontWeight = String(({ light: 300, medium: 500, bold: 700, boldItalic: 700 })[face] || 400);
    element.style.fontStyle = ["italic", "boldItalic"].includes(face) ? "italic" : "normal";
  }

  applyStyle() {
    for (const dom of this.editors) this.updateCaret(dom);
    const s = this.session;
    if (!s) return;

    this.applyFont(s.paper);
    for (const key of ["shape", "motion", "fade", "letters"]) s.paper.dataset[key] = this.options[key];
  }

  clean() {
    if (!this.session) this.start();
    const s = this.session;
    if (!s) return;
    if (s.paper.classList.contains("lt-clean")) return this.stop();
    s.paper.classList.add("lt-clean");
    s.input.focus({ preventScroll: true });
  }

  append(value) {
    const s = this.session;
    if (!s) return;
    let base = s.expected.slice(0, s.offset), current = s.current, prefix = s.prefix, commit = false;
    for (const part of value.split(/(\r\n|[\r\n\u2028\u2029])/)) {
      if (!part) continue;
      if (/^[\r\n\u2028\u2029]/.test(part)) {
        if (current) { current = ""; prefix = ""; commit = true; }
        continue;
      }
      if (!current && (commit || s.offset > s.floor)) {
        prefix = !base || base.endsWith("\n\n") ? "" : base.endsWith("\n") ? "\n" : "\n\n";
        base += prefix;
      }
      current += part;
      base += part;
    }
    if (this.write(s, 0, base.slice(s.offset), current, prefix) && commit) this.save(s);
  }

  erase() {
    const s = this.session;
    if (s.offset <= s.floor) return;
    const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s.current);
    const current = s.current.slice(0, Math.max(s.current.length - (s.offset - s.floor), segments.containing(s.current.length - 1).index));
    const removed = s.current.slice(current.length);
    const fade = this.canFade(s.paper.ownerDocument);
    const width = fade ? s.line.getBoundingClientRect().width : 0;
    if (!this.write(s, removed.length + (current ? 0 : s.prefix.length),
      "", current, current ? s.prefix : "")) return;
    if (!fade) return;
    const dx = width - s.line.getBoundingClientRect().width;
    s.slide?.cancel();
    s.slide = s.line.animate([{ translate: -dx + "px" }, { translate: "0px" }],
      { duration: 185, easing: "ease-in" });
    this.fadeGlyph(s.paper, removed, { right: "50%", top: "50%", transform: "translateY(-50%)" });
  }

  write(s, remove, add, current, prefix) {
    const ed = s.editor;
    if (!this.valid(s) || ed.getValue() !== s.expected) return this.conflict();
    const end = s.offset;
    const next = s.expected.slice(0, end - remove) + add + s.expected.slice(end);
    s.writing = true;
    try {
      if (remove || add) ed.replaceRange(add, ed.offsetToPos(end - remove), ed.offsetToPos(end));
      if (ed.getValue() !== next) return this.conflict();
      if (next !== s.expected) s.changed = true;
      s.expected = next;
      s.offset = end - remove + add.length;
      s.current = current;
      s.prefix = prefix;
      if (add || !current) {
        s.slide?.cancel();
        s.paper.querySelector(".lt-deleted")?.remove();
      }
      if (add && add.length <= 12 && current === s.line.textContent + add) {
        this.showLetter(s.line, add);
      } else {
        s.line.textContent = current;
      }
      return true;
    } catch (error) {
      console.error(error);
      this.conflict();
    } finally { s.writing = false; }
  }

  conflict() {
    this.stop(false);
    new Notice("Набор остановлен. Содержимое редактора изменилось или запись не удалась. Проверьте редактируемую строку.", 9000);
  }

  save(s) {
    s.view.save().catch(error => {
      console.error(error);
      new Notice("Не удалось сохранить заметку. Проверьте файл.", 10000);
    });
  }

  stop(restore = true) {
    const s = this.session;
    if (!s) return;
    this.session = null;
    s.observer.disconnect();
    s.paper.remove();
    if (restore && this.valid(s) && s.editor.getValue() === s.expected) {
      s.editor.focus();
      s.editor.setCursor(s.editor.offsetToPos(s.offset));
      if (s.changed) this.save(s);
    }
  }

  onunload() { this.stop(); }
};
