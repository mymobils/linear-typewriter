const { Plugin, MarkdownView, Notice, PluginSettingTab, Setting } = require("obsidian");

class Options extends PluginSettingTab {
  display() {
    this.containerEl.empty();
    const group = (title, open = false) => {
      const section = this.containerEl.createEl("details", { cls: "lt-section" });
      section.createEl("summary", { text: title });
      section.open = open;
      return section;
    };
    const flow = group("Исчезающий текст", true);
    const type = group("Шрифт и цвета линейного режима");
    const cursor = group("Каретка и анимация");
    const linear = group("Линейный набор и ввод");
    const normal = group("Обычный редактор");
    const opts = this.plugin.options;
    const save = () => {
      this.plugin.activeFlow?.refresh();
      return this.plugin.saveData(opts);
    };
    const choice = (key, name, values) => new Setting(flow).setName(name).addDropdown(menu =>
      menu.addOptions(values).setValue(opts[key]).onChange(value => {
        opts[key] = value;
        syncRows();
        return save();
      }));
    const range = (key, label, low, high, step, unit) => {
      const row = new Setting(flow);
      const refresh = () => row.setName(label + " · " + opts[key] + unit);
      refresh();
      row.addSlider(slider => slider.setLimits(low, high, step).setValue(opts[key])
        .setDynamicTooltip().onChange(value => {
          opts[key] = value;
          refresh();
          return save();
        }));
      return row;
    };
    choice("direction", "Где гасить текст", { both: "С обеих сторон", before: "До курсора", after: "После курсора" });
    choice("finish", "Старый текст", { hide: "Полностью скрывать", tint: "Менять цвет", dim: "Оставлять полупрозрачным" });
    const colorRow = new Setting(flow).setName("Цвет старого текста");
    const colorInput = colorRow.controlEl.createEl("input", { type: "color" });
    colorInput.setAttribute("aria-label", "Цвет старого текста");
    colorInput.style.cssText = "width:48px;height:30px;cursor:pointer";
    const updateColor = () => {
      colorInput.value = opts.oldColor;
      colorRow.setDesc(opts.oldColor);
      colorRow.descEl.style.color = opts.oldColor;
    };
    colorInput.oninput = () => {
      opts.oldColor = colorInput.value;
      updateColor();
      this.plugin.activeFlow?.refresh();
    };
    colorInput.onchange = save;
    colorRow.addButton(b => b.setButtonText("Серый").onClick(() => {
      opts.oldColor = "#888888";
      updateColor();
      return save();
    }));
    updateColor();
    choice("pause", "При остановке", { hold: "Держать", vanish: "Продолжать затухание" });
    const duration = range("seconds", "Время затухания", 1, 30, 1, " с");
    duration.settingEl.hidden = opts.pause !== "vanish";
    range("clearChars", "Без затухания", 0, 50, 1, " знаков");
    range("trail", "Полное затухание через", 10, 300, 5, " знаков");
    const dimRow = range("residual", "Остаточная видимость", 0, 50, 5, "%");
    const syncRows = () => {
      duration.settingEl.hidden = opts.pause !== "vanish";
      dimRow.settingEl.hidden = opts.finish !== "dim";
      colorRow.settingEl.hidden = opts.finish !== "tint";
    };
    syncRows();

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
      new Setting(type).setName(label).setDesc(hint).addText(field => {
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
      new Setting(key === "face" ? type : key === "fade" ? linear : cursor).setName(name).addDropdown(menu =>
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
      const row = new Setting(type).setName(label);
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
    new Setting(cursor).setName("Проверка эффекта")
      .addButton(b => b.setButtonText("Повторить").onClick(preview));
    sample.className = "lt-preview";
    sample.style.cssText = "display:block;padding:16px;border-radius:8px;text-align:center;line-height:1.6;overflow-wrap:anywhere";
    type.querySelector("summary").after(sample);
    const guide = this.containerEl.createDiv({cls:"lt-guide"});
    this.containerEl.prepend(guide);
    guide.createEl("strong", {text:"Два режима набора"});
    guide.createEl("p", {text:"Линейный набор — одна строка движется влево, каретка остаётся в центре. «Чистый лист» скрывает панели."});
    guide.createEl("p", {text:"Исчезающий текст — обычный редактор с затуханием вокруг каретки. Переносы, выравнивание и положение текста сохраняются."});
    if (sample.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      new Setting(cursor).setName("Разрешить анимацию букв при уменьшении движения")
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
      new Setting(key.startsWith("normal") ? normal : key === "fadeDelete" ? cursor : linear).setName(name).addToggle(toggle =>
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
    this.options = { direction: "both", clearChars: 10, pause: "hold", trail: 90, seconds: 5, residual: 0, normalShape: false, normalCaret: false, fadeDelete: true, size: "auto", family: "auto", face: "normal", erase: true, paste: true, shape: "bar", motion: "still", letters: "ink", fade: "normal", ...await this.loadData() };
    this.options.finish ??= this.options.residual ? "dim" : "hide";
    if (!/^#[0-9a-f]{6}$/i.test(this.options.oldColor)) this.options.oldColor = "#888888";
    if (this.options.shape === "machine") this.options.shape = "bar";
    if (this.options.motion === "strike") this.options.motion = "still";
    const oldNames = new Map([["Courier", "Courier New"], ["Times", "Times New Roman"], ["sans", "sans-serif"], ["mono", "monospace"]]);
    this.options.family = oldNames.get(this.options.family) || this.options.family;
    this.registerEditorExtension([this.letterExtension(), this.flowExtension()]);
    this.addSettingTab(new Options(this.app, this));
    for (const [id, name, key, action] of [
      ["flow", "Исчезающий текст", "d", () => this.flow()],
      ["toggle", "Линейный набор", "l", () => this.session ? this.stop() : this.start()],
      ["clean", "Чистый лист", "f", () => this.clean()]
    ]) {
      this.addCommand({ id, name, hotkeys: [{ modifiers: ["Mod", "Alt", "Shift"], key }], callback: action });
    }
    this.addRibbonIcon("type", "Линейный набор", () => this.session ? this.stop() : this.start());
    const ws = this.app.workspace;
    this.registerEvent(ws.on("css-change", () => this.activeFlow?.native && this.activeFlow.queuePaint()));
    for (const event of ["active-leaf-change", "file-open", "layout-change", "resize", "editor-change"]) {
      this.registerEvent(ws.on(event, () => {
        if (this.activeFlow && !this.valid(this.activeFlow)) this.stopFlow();
        const s = this.session;
        if (!s) return;
        if (!this.valid(s)) this.stop(false);
        else if (event === "editor-change") {
          if (!s.writing && !this.unchanged(s)) this.conflict();
        } else s.fit();
      }));
    }
  }

  valid(s) {
    return this.app.workspace.getActiveViewOfType(MarkdownView) === s.view &&
      s.view.file === s.file && s.view.getMode() === "source";
  }

  segmenter = new Intl.Segmenter();

  flowViews = new Set();

  flow() {
    if (this.activeFlow) return this.stopFlow();
    if (this.session) this.stop();
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const target = [...this.flowViews].find(item => view?.contentEl.contains(item.cm.dom));
    if (!target || view.getMode() !== "source") {
      new Notice("Откройте заметку Markdown в режиме редактирования.");
      return;
    }
    this.activeFlow = target;
    target.file = view.file;
    target.view = view;
    target.refresh();
    target.cm.focus();
  }

  stopFlow() {
    const target = this.activeFlow;
    this.activeFlow = null;
    target?.refresh();
  }

  flowExtension() {
    const { Decoration, ViewPlugin } = require("@codemirror/view");
    const plugin = this;
    const steps = 24;
    return ViewPlugin.fromClass(class {
      decorations = Decoration.none;
      constructor(cm) {
        this.cm = cm;
        this.win = cm.dom.ownerDocument.defaultView;
        this.native = !!(this.win.CSS.highlights && this.win.Highlight &&
          this.win.CSS.supports("color","color-mix(in srgb, red 50%, transparent)"));
        plugin.flowViews.add(this);
      }
      clear() {
        clearTimeout(this.timer);
        clearTimeout(this.frame);
        this.cm.dom.style.removeProperty("--lt-idle");
      }
      removePaint() {
        for (const key of this.keys || []) this.win.CSS.highlights.delete(key);
        this.keys = [];
        this.sheet?.remove();
        this.sheet = null;
      }
      paint() {
        if (plugin.activeFlow !== this) return;
        const cm = this.cm, doc = cm.dom.ownerDocument;
        const { finish, oldColor } = plugin.options;
        const residual = finish === "dim" ? plugin.options.residual : 0;
        const target = finish === "tint" ? oldColor : "transparent";
        // Highlight currentColor can resolve to black instead of the originating text.
        // Read actual theme colors without changing the editor DOM or its metrics.
        const groups = new Map(), colors = new Map(), palette = new Map();
        const walker = doc.createTreeWalker(cm.contentDOM, 4);
        let cursor = 0;
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const el = node.parentElement;
          if (!node.length || !el.isContentEditable) continue;
          const start = cm.posAtDOM(node, 0), end = start + node.length;
          while (cursor < this.ranges.length && this.ranges[cursor].to <= start) cursor++;
          for (let n = cursor; n < this.ranges.length; n++) {
            const { from, to, light } = this.ranges[n];
            if (from >= end) break;
            if (light === 1 && plugin.options.pause === "hold") continue;
            const i = Math.round(light * steps);
            let source = "transparent";
            if (i || residual) {
              if (!colors.has(el)) colors.set(el, this.win.getComputedStyle(el).color);
              source = colors.get(el);
            }
            if (!palette.has(source)) palette.set(source, palette.size);
            const key = "lt-trail-" + palette.get(source) + "-" + i;
            const range = new this.win.StaticRange({
              startContainer: node, startOffset: Math.max(0, from - start),
              endContainer: node, endOffset: Math.min(node.length, to - start)
            });
            if (!groups.has(key)) groups.set(key, new this.win.Highlight());
            groups.get(key).add(range);
          }
        }
        const signature = JSON.stringify([...palette.keys()]);
        if (!this.sheet || signature !== this.palette) {
          this.palette = signature;
          const rules = [];
          for (const [source, id] of palette) {
            for (let i = 0; i <= steps; i++) {
              const amount = (100 - residual) * i / steps;
              const alpha = "calc(" + residual + "% + " + amount + "% * var(--lt-idle, 1))";
              const mix = "color-mix(in srgb, " + source + " " + alpha + ", " + target + ")";
              rules.push("::highlight(lt-trail-" + id + "-" + i + "){color:" + mix + ";text-shadow:none}");
            }
          }
          this.sheet ??= doc.createElement("style");
          this.sheet.textContent = rules.join("\n");
          if (!this.sheet.isConnected) doc.head.append(this.sheet);
        }
        for (const key of this.keys || []) if (!groups.has(key)) this.win.CSS.highlights.delete(key);
        this.keys = [...groups.keys()];
        for (const [key, group] of groups) this.win.CSS.highlights.set(key,group);
      }
      rebuild() {
        const ranges = this.build();
        if (!this.native) {
          this.decorations = Decoration.set(ranges,true);
          return;
        }
        this.ranges = ranges;
        this.queuePaint();
      }
      queuePaint() {
        if (this.pending) return;
        this.pending = true;
        queueMicrotask(() => { this.pending = false; this.paint(); });
      }
      refresh() {
        this.clear();
        this.levels = new Map();
        this.removePaint();
        this.decorations = Decoration.none;
        if (plugin.activeFlow === this) this.rebuild();
        this.cm.dispatch({});
        if (plugin.activeFlow === this) this.schedule();
      }
      schedule() {
        this.clear();
        this.factor = 1;
        if (plugin.options.pause !== "vanish") return;
        this.timer = setTimeout(() => {
          const start = performance.now();
          const duration = plugin.options.seconds * 1000;
          const interval = Math.max(50, duration / 100);
          const draw = () => {
            const remaining = Math.max(0, duration - (performance.now() - start));
            this.factor = remaining / duration;
            this.cm.dom.style.setProperty("--lt-idle", String(this.factor));
            if (remaining) this.frame = setTimeout(draw, Math.min(interval, remaining));
          };
          this.frame = setTimeout(draw, interval);
        }, 700);
      }
      update(u) {
        if (plugin.activeFlow !== this) return;
        if (u.docChanged || u.selectionSet) {
          const next = new Map();
          if (u.docChanged && plugin.options.pause === "vanish") {
            for (const [pos, level] of this.levels) {
              next.set(u.changes.mapPos(pos, 1), level * this.factor);
            }
          }
          this.levels = next;
          this.schedule();
        }
        if (u.docChanged || u.selectionSet) this.rebuild();
        else if (this.native) this.queuePaint();
      }
      build() {
        const { doc, selection } = this.cm.state;
        const { trail, residual, direction, clearChars } = plugin.options;
        const head = selection.main.head;
        const left = direction !== "after", right = direction !== "before";
        const start = Math.max(0, head - trail * 8);
        const end = Math.min(doc.length, head + trail * 8);
        // Fast path for plain Cyrillic and Latin. Preserve combined characters elsewhere.
        const split = (from, to, backwards) => {
          const text = doc.sliceString(from, to);
          if (/[^\x00-\u02ff\u0400-\u0482\u048a-\u052f\u2010-\u2026]/.test(text)) {
            const parts = Array.from(plugin.segmenter.segment(text));
            return backwards ? parts.slice(-trail) : parts.slice(0, trail);
          }
          const count = Math.min(trail, text.length);
          const offset = backwards ? text.length - count : 0;
          const parts = [];
          for (let i = offset; i < offset + count; i++) parts.push({ index: i, segment: text[i] });
          return parts;
        };
        const before = left ? split(start, head, true) : [];
        const after = right ? split(head, end, false) : [];
        const ranges = [];
        const min = plugin.options.finish === "dim" ? residual / 100 : 0;
        const mark = (from, to, light) => {
          if (from >= to) return;
          if (this.native) {
            const bucket = Math.round(light * steps);
            const prev = ranges.at(-1);
            if (prev && prev.to === from && prev.bucket === bucket && (prev.light === 1) === (light === 1)) {
              prev.to = to;
            } else ranges.push({from,to,light,bucket});
            return;
          }
          const style = plugin.options.finish === "tint"
            ? "color:color-mix(in srgb,currentColor calc(" + (100*light) + "% * var(--lt-idle,1))," + plugin.options.oldColor + ");"
            : "opacity:calc(" + min + " + " + ((1-min)*light) + " * var(--lt-idle, 1));";
          ranges.push(Decoration.mark({class:"lt-distance",attributes:{style}}).range(from,to));
        };
        const old = this.levels;
        this.levels = new Map();
        const near = (pos, part, distance) => {
          const full = Math.min(clearChars, trail - 1);
          const light = Math.min(1, (trail-distance)/(trail-full), old.get(pos) ?? 1);
          this.levels.set(pos, light);
          if (part.segment !== "\n") mark(pos, pos + part.segment.length, light);
        };
        if (left) mark(0, before.length ? start + before[0].index : head, 0);
        before.forEach((part,i) => near(start+part.index,part,before.length-i-1));
        after.forEach((part,i) => near(head+part.index,part,i));
        if (right) mark(head + (after.length ? after.at(-1).index + after.at(-1).segment.length : 0), doc.length, 0);
        return ranges;
      }
      destroy() {
        this.clear();
        this.removePaint();
        plugin.flowViews.delete(this);
        if (plugin.activeFlow === this) plugin.activeFlow = null;
      }
    }, {
      decorations: item => item.decorations,
      eventHandlers: {
        keydown(e, view) {
          if (plugin.activeFlow?.cm === view && e.key === "Escape" && !e.isComposing) {
            plugin.stopFlow();
            return true;
          }
          return false;
        }
      }
    });
  }

  start() {
    this.stopFlow();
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
      if (mod && e.altKey && e.shiftKey && ["KeyL", "KeyF", "KeyD"].includes(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.code === "KeyD") this.flow();
        else if (e.code === "KeyL") this.stop();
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
        if (!this.decorations.size && (!update.docChanged || !plugin.options.normalLetters || plugin.session)) return;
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
    const tail = s.expected.slice(Math.max(0, s.offset - 2), s.offset);
    let base = tail, current = s.current, prefix = s.prefix, commit = false;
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
    if (this.write(s, 0, base.slice(tail.length), current, prefix) && commit) this.save(s);
  }

  erase() {
    const s = this.session;
    if (s.offset <= s.floor) return;
    const segments = this.segmenter.segment(s.current);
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

  unchanged(s) {
    // CodeMirror documents are immutable. Recheck the text whenever identity changes.
    return (s.verifiedDoc && s.verifiedDoc === s.editor.cm?.state?.doc) ||
      s.editor.getValue() === s.expected;
  }

  write(s, remove, add, current, prefix) {
    const ed = s.editor;
    if (!this.valid(s) || !this.unchanged(s)) return this.conflict();
    const end = s.offset;
    const next = s.expected.slice(0, end - remove) + add + s.expected.slice(end);
    s.writing = true;
    try {
      if (remove || add) ed.replaceRange(add, ed.offsetToPos(end - remove), ed.offsetToPos(end));
      if (ed.getValue() !== next) return this.conflict();
      s.verifiedDoc = ed.cm?.state?.doc;
      if (remove || add) s.changed = true;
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
