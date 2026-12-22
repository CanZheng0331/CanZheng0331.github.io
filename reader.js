window.ArticleReader = (() => {
  function estimateReadingTime(markdown) {
    const text = String(markdown || "")
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`[^`]*`/g, " ")
      .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
      .replace(/\[[^\]]*]\([^)]*\)/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[#>*_\-~=[\](){},.!?:;'"\\/|]/g, " ");
    const cjkMatches = text.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || [];
    const latinText = text.replace(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, " ");
    const latinWords = (latinText.match(/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g) || []).length;
    const minutes = Math.max(1, Math.ceil((latinWords / 200) + (cjkMatches.length / 500)));
    return `${minutes} min read${minutes > 1 ? "s" : ""}`;
  }

  function extractMath(md) {
    const chunks = [];
    const masked = md.replace(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?!\$)(?:\\.|[^\n$\\])+?(?<!\\)\$)/g, (match) => {
      const token = `@@MATH_${chunks.length}@@`;
      chunks.push(match);
      return token;
    });
    return { masked, chunks };
  }

  function restoreMath(html, chunks) {
    return html.replace(/@@MATH_(\d+)@@/g, (_, index) => {
      if (!(index in chunks)) return _;
      const raw = chunks[index].replaceAll("&", "&amp;").replaceAll("<", "&lt;");
      if (raw.startsWith("$$") && raw.endsWith("$$")) return `\\[${raw.slice(2, -2)}\\]`;
      if (raw.startsWith("$") && raw.endsWith("$")) return `\\(${raw.slice(1, -1)}\\)`;
      return raw;
    });
  }

  function slugifyHeading(text, fallback) {
    const slug = text
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80);
    return slug || fallback;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      if (!document.execCommand("copy")) throw new Error("Copy failed");
      return Promise.resolve();
    } catch (err) {
      return Promise.reject(err);
    } finally {
      textarea.remove();
    }
  }

  function renderHeader(root, item, markdown) {
    const body = root.querySelector(".reader-body");
    const meta = root.querySelector(".reader-meta");
    const title = root.querySelector("h1");
    const first = body.firstElementChild;
    // Keep the index title and move standalone dates/links out of the reading flow.
    const intro = first?.matches("h1") ? first.nextElementSibling : first;
    const date = intro?.matches("p") && intro.textContent.trim().match(
      /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})(\s+\d{1,2}:\d{2})?\s*-?$/
    );
    if (date && [date[1], date[2].padStart(2, "0"), date[3].padStart(2, "0")].join("-") === item.date) {
      intro.remove();
      if (date[4]) meta.querySelector("time").title = date[4].trim();
    }
    if (first?.matches("h1") && (date || first.textContent.includes(item.title))) {
      title.id = first.id || slugifyHeading(first.textContent, "article-title");
      first.remove();
    }
    for (const bilingualTitle of body.querySelectorAll(":is(.en,.zh) > h1:first-child")) {
      if (bilingualTitle.textContent.startsWith(item.title)) bilingualTitle.remove();
    }
    const link = body.querySelector(":scope > p:first-child > a:only-child");
    if (link?.textContent.trim() === "课程链接" && link.parentNode.textContent.trim() === "课程链接") {
      const paragraph = link.parentNode;
      link.insertAdjacentHTML("beforeend", ' <i class="fas fa-external-link-alt" aria-hidden="true"></i>');
      meta.querySelector(".reader-info").append(link);
      paragraph.remove();
    }
    const time = meta.querySelector("time");
    time.hidden = !item.date;
    if (item.date) {
      time.dateTime = item.date;
      time.append(" " + item.date);
    }
    meta.querySelector(".reader-duration").append(" " + estimateReadingTime(markdown).replace(/reads$/, "read"));
    meta.querySelector(".reader-tags").textContent = item.tags.join("  ·  ");
    meta.hidden = false;
  }

  function formatCode(body) {
    for (const pre of body.querySelectorAll("pre")) {
      const code = pre.querySelector("code");
      if (!code || pre.closest(".reader-code")) continue;
      const lang = code.className.match(/language-([\w+#.-]+)/)?.[1] || "Code";
      const block = document.createElement("div");
      block.className = "reader-code";
      block.innerHTML = '<div class="code-head"><i class="fas fa-code" aria-hidden="true"></i>' +
        '<span></span><button type="button"><i class="far fa-copy" aria-hidden="true"></i> Copy</button></div>';
      block.querySelector("span").textContent = lang;
      const button = block.querySelector("button");
      const original = button.innerHTML;
      button.onclick = async () => {
        try {
          await copyText(code.textContent);
          button.textContent = "Copied";
        } catch {
          button.textContent = "Copy failed";
        }
        setTimeout(() => { button.innerHTML = original; }, 1600);
      };

      const label = pre.nextElementSibling;
      const output = label?.nextElementSibling;
      pre.before(block);
      block.append(pre);
      if (label?.matches("p") && /^运行结果(节选)?[：:]$/.test(label.textContent.trim()) && output?.matches("pre")) {
        const details = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = label.textContent.trim().slice(0, -1);
        details.open = output.textContent.trim().split("\n").length <= 8;
        details.append(summary, output);
        block.append(details);
        label.remove();
      }
    }
  }

  function formatFigures(body) {
    for (const table of body.querySelectorAll("table")) {
      const wrap = document.createElement("div");
      wrap.className = "reader-table";
      table.before(wrap);
      wrap.append(table);
    }
    for (const image of body.querySelectorAll("img:not(a img)")) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "reader-zoom";
      button.setAttribute("aria-label", "Enlarge: " + (image.alt || "figure"));
      image.before(button);
      button.append(image);
      button.onclick = () => {
        const dialog = document.createElement("dialog");
        dialog.className = "reader-image";
        dialog.setAttribute("aria-label", image.alt || "Figure");
        dialog.innerHTML = '<button type="button" aria-label="Close" autofocus>×</button>';
        dialog.append(image.cloneNode());
        document.body.append(dialog);
        dialog.onclick = () => dialog.close();
        dialog.onclose = () => dialog.remove();
        dialog.showModal();
      };
    }
  }

  function setupNavigation(root) {
    const bar = root.querySelector(".reader-bar");
    const menu = bar.querySelector("details");
    const nav = menu.querySelector("nav");
    const title = root.querySelector("h1");
    const headings = Array.from(root.querySelectorAll(".reader-body :is(h1,h2,h3,h4,h5,h6)"));
    // Omit a handwritten outline only when every entry mirrors a real heading.
    const outline = root.querySelector(".reader-body > h2:first-child + ul");
    const links = outline?.querySelectorAll('li > a[href^="#"]:first-child');
    if (links?.length === headings.length && links.length > 1 &&
        Array.from(links).every((a, i) => a.textContent.trim() === headings[i].textContent.trim())) {
      outline.remove();
    }
    headings.forEach((heading, i) => {
      heading.dataset.label = heading.textContent.trim();
      if (heading.id) return;
      const slug = slugifyHeading(heading.dataset.label, "section-" + (i + 1));
      let id = slug;
      for (let n = 2; document.getElementById(id); n++) id = slug + "-" + n;
      heading.id = id;
    });

    let visible = [];
    function refresh() {
      visible = headings.filter(h => h.getClientRects().length && h.dataset.label);
      menu.hidden = !visible.length;
      nav.replaceChildren();
      for (const heading of visible) {
        const link = document.createElement("a");
        link.href = "#" + encodeURIComponent(heading.id);
        link.textContent = heading.dataset.label;
        link.className = "level-" + heading.tagName;
        nav.append(link);
      }
    }
    function sync() {
      const bottom = bar.getBoundingClientRect().bottom;
      bar.classList.toggle("compact", title.getBoundingClientRect().bottom < bottom);
      if (!menu.open) return;
      let i = 0;
      while (i + 1 < visible.length && visible[i + 1].getBoundingClientRect().top <= bottom + 32) i++;
      const link = nav.children[i];
      if (link && !link.hasAttribute("aria-current")) {
        nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
        link.setAttribute("aria-current", "location");
        nav.scrollTop = link.offsetTop - nav.clientHeight / 3;
      }
    }
    menu.ontoggle = () => {
      nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
      sync();
    };
    nav.onclick = () => { menu.open = false; };
    document.addEventListener("click", e => {
      if (!menu.contains(e.target)) menu.open = false;
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary").focus();
      }
    });
    window.addEventListener("scroll", sync, { passive: true });
    const header = document.querySelector(".header");
    new ResizeObserver(() => {
      document.documentElement.style.setProperty("--site-height", header.offsetHeight + "px");
      sync();
    }).observe(header);
    refresh();
    return refresh;
  }

  async function open(root, item, options, error) {
    if (item?.file?.toLowerCase().endsWith(".pdf")) {
      location.replace(item.file);
      return;
    }

    document.body.classList.add("reading");
    root.hidden = false;
    root.innerHTML = `
      <div class="reader-bar">
        <a><i class="fas fa-arrow-left" aria-hidden="true"></i> Back</a>
        <span class="reader-section"></span>
        <strong></strong>
        <details hidden>
          <summary><i class="fas fa-list" aria-hidden="true"></i> 目录</summary>
          <nav aria-label="Table of contents"></nav>
        </details>
      </div>
      <header class="reader-head">
        <h1></h1>
        <div class="reader-meta" hidden>
          <div class="reader-info">
            <time><i class="far fa-calendar-alt" aria-hidden="true"></i></time>
            <span class="reader-duration"><i class="far fa-clock" aria-hidden="true"></i></span>
          </div>
          <div class="reader-tags"></div>
        </div>
      </header>
      <div class="reader-body"></div>`;
    root.querySelector(".reader-bar a").href = options.back;
    root.querySelector(".reader-section").textContent = options.section;
    const body = root.querySelector(".reader-body");
    const title = item?.title || (error ? "Unable to Load Posts" : "Article Not Found");
    root.querySelector("h1").textContent = root.querySelector(".reader-bar strong").textContent = title;
    document.title = title + " · Can Zheng";
    if (!item?.file) {
      body.textContent = error || "Sorry, this article does not exist or has been removed.";
      return;
    }

    try {
      const res = await fetch(item.file);
      if (!res.ok) throw new Error("Unable to load " + item.file);
      const markdown = await res.text();
      const { masked, chunks } = extractMath(markdown);
      body.innerHTML = restoreMath(marked.parse(masked), chunks);
      renderHeader(root, item, markdown);
      formatCode(body);
      formatFigures(body);
    } catch (err) {
      body.textContent = err.message;
      return;
    }

    const buttons = body.querySelectorAll("[data-note-lang]");
    const sections = body.querySelectorAll(".zh, .en");
    const key = "reader:" + item.file;
    const target = () => location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    let lang = localStorage.getItem(key + ":lang") || "zh";
    function showLanguage() {
      for (const section of sections) {
        section.style.display = section.classList.contains(lang) ? "block" : "none";
      }
      for (const button of buttons) {
        const active = button.dataset.noteLang === lang;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", active);
      }
    }
    const refresh = setupNavigation(root);
    if (buttons.length) {
      const section = target()?.closest(".zh,.en");
      if (section) lang = section.matches(".en") ? "en" : "zh";
      showLanguage();
      refresh();
    }
    for (const button of buttons) {
      button.onclick = () => {
        lang = button.dataset.noteLang;
        localStorage.setItem(key + ":lang", lang);
        if (location.hash) history.replaceState(null, "", location.pathname + location.search);
        showLanguage();
        refresh();
      };
    }

    if (window.MathJax?.startup?.promise) {
      try {
        await MathJax.startup.promise;
        await MathJax.typesetPromise([body]);
      } catch (err) {
        console.warn("Unable to render all formulas", err);
      }
    }

    // A linked section takes precedence over the previous reading position.
    const positionKey = () => key + ":" + lang;
    const images = Array.from(body.querySelectorAll("img"), img => img.decode());
    await Promise.allSettled([document.fonts.ready, ...images]);
    if (window.scrollY === 0) {
      if (location.hash) target()?.scrollIntoView({ behavior: "instant" });
      else window.scrollTo({ top: Number(localStorage.getItem(positionKey())), behavior: "instant" });
    }
    window.addEventListener("pagehide", () => localStorage.setItem(positionKey(), window.scrollY));
  }

  return { open, estimateReadingTime };
})();
