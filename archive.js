// Shared by the blog, annotated papers and course note indexes.
const Archive = (() => {
  const month = new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", timeZone: "UTC" });

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, char => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
  }

  function initSearch(render) {
    const input = document.getElementById("search");
    const toggle = document.querySelector(".archive-search-toggle");
    const heading = toggle.closest(".archive-heading");
    function setOpen(open) {
      heading.classList.toggle("search-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      if (open) input.focus();
      else toggle.focus();
    }
    toggle.onclick = () => {
      if (heading.classList.contains("search-open")) {
        input.value = "";
        render();
        setOpen(false);
      } else setOpen(true);
    };
    input.oninput = render;
    input.onkeydown = event => {
      if (event.key === "Escape" && !input.value && toggle.offsetWidth) setOpen(false);
    };
    return input;
  }

  function initFilters(render) {
    const active = {};
    const search = initSearch(render);
    const groups = document.querySelectorAll("[data-filter-group]");
    groups.forEach(group => {
      const name = group.dataset.filterGroup;
      const buttons = group.querySelectorAll(".filter-chip");
      active[name] = "all";
      buttons.forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.value === "all"));
        button.onclick = () => {
          active[name] = button.dataset.value;
          buttons.forEach(chip => {
            chip.classList.toggle("active", chip === button);
            chip.setAttribute("aria-pressed", String(chip === button));
          });
          render();
        };
      });
    });
    return {
      matches(title, tags) {
        const query = search.value.trim().toLowerCase();
        return [title, ...tags.map(t => t.label)].some(t => String(t).toLowerCase().includes(query))
          && Object.entries(active).every(([key, value]) =>
            value === "all" || tags.some(t => t.group === key && t.value === value));
      },
      select(tag) {
        const group = Array.from(groups).find(el => el.dataset.filterGroup === tag.group);
        const value = active[tag.group] === tag.value ? "all" : tag.value;
        Array.from(group.querySelectorAll("button")).find(b => b.dataset.value === value)?.click();
      }
    };
  }

  function render(list, items, onTag, emptyText) {
    const years = new Map();
    for (const item of items) {
      const year = item.date?.slice(0, 4) || "Undated";
      if (!years.has(year)) years.set(year, []);
      years.get(year).push(item);
    }
    list.replaceChildren();
    if (!items.length) {
      list.textContent = emptyText;
      return;
    }
    for (const [year, entries] of years) {
      const section = document.createElement("section");
      section.className = "archive-year";
      section.innerHTML = "<h2></h2><ul></ul>";
      section.querySelector("h2").textContent = year;
      const rows = section.querySelector("ul");
      for (const item of entries) {
        const row = document.createElement("li");
        row.className = "archive-entry";
        row.innerHTML = `
          <time></time>
          <div class="archive-details">
            <a class="archive-title"></a>
            <div class="archive-tags"></div>
          </div>
          <div class="archive-actions"></div>`;
        if (item.date) {
          const time = row.querySelector("time");
          time.dateTime = time.title = item.date;
          time.textContent = month.format(new Date(item.date));
        }
        const title = row.querySelector(".archive-title");
        title.textContent = item.title;
        title.href = item.href;
        if (item.newTab) {
          title.target = "_blank";
          title.rel = "noopener";
        }
        const tags = row.querySelector(".archive-tags");
        item.tags.forEach(tag => {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = tag.label;
          button.onclick = () => onTag(tag);
          tags.append(button);
        });
        const actions = row.querySelector(".archive-actions");
        if (item.pdf) {
          actions.innerHTML = '<i class="far fa-file-pdf" aria-hidden="true"></i>PDF';
        } else if (item.readingTime) {
          actions.innerHTML = '<i class="far fa-clock" aria-hidden="true"></i>';
          actions.append(item.readingTime.replace(/reads$/, "read"));
        }
        if (item.source) {
          const source = document.createElement("a");
          source.href = item.source;
          source.target = "_blank";
          source.rel = "noopener";
          source.title = "Open original paper";
          source.setAttribute("aria-label", source.title);
          source.innerHTML = '<i class="fas fa-external-link-alt" aria-hidden="true"></i>';
          actions.append(source);
        }
        if (item.references) {
          const panel = document.createElement("div");
          panel.className = "course-references";
          panel.id = "refs-" + item.id;
          panel.hidden = true;
          panel.innerHTML = item.references;
          row.querySelector(".archive-details").append(panel);
          const toggle = document.createElement("button");
          toggle.type = "button";
          toggle.className = "course-toggle";
          toggle.setAttribute("aria-controls", panel.id);
          toggle.innerHTML = '<i class="fas fa-chevron-down" aria-hidden="true"></i>';
          function setExpanded(open) {
            panel.hidden = !open;
            toggle.setAttribute("aria-expanded", String(open));
            toggle.title = open ? "Hide references" : "Show references";
            toggle.setAttribute("aria-label", toggle.title + ": " + item.title);
          }
          setExpanded(false);
          toggle.onclick = () => setExpanded(panel.hidden);
          actions.append(toggle);
        }
        rows.append(row);
      }
      list.append(section);
    }
  }
  return { escapeHtml, initSearch, initFilters, render };
})();
