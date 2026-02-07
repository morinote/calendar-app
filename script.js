// Calendar App Logic

/**
 * Data Models:
 *
 * Event {
 *   id: string
 *   title: string
 *   start: string (ISO8601)
 *   end: string (ISO8601)
 *   type: 'planned' | 'actual'
 *   categoryId: string
 *   memo: string
 *   updatedAt: string (ISO8601)
 * }
 *
 * Category {
 *   id: string
 *   title: string
 *   color: string
 *   parentId: string | null
 * }
 */

const STORAGE_KEYS = {
  EVENTS: "calendar_app_events",
  CATEGORIES: "calendar_app_categories",
};

const DEFAULT_CATEGORIES = [
  { id: "cat_work", title: "仕事", color: "#3788d8", parentId: null },
  { id: "cat_mtg", title: "会議", color: "#3788d8", parentId: "cat_work" },
  { id: "cat_dev", title: "開発", color: "#009688", parentId: "cat_work" },
  { id: "cat_private", title: "プライベート", color: "#9c27b0", parentId: null },
  { id: "cat_health", title: "健康", color: "#e91e63", parentId: "cat_private" },
];

class StorageManager {
  constructor() {
    this.init();
  }

  init() {
    if (!localStorage.getItem(STORAGE_KEYS.CATEGORIES)) {
      this.saveCategories(DEFAULT_CATEGORIES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.EVENTS)) {
      localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify([]));
    }
  }

  // --- Categories ---
  getCategories() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.CATEGORIES) || "[]");
    } catch (e) {
      console.error("Failed to parse categories", e);
      return [];
    }
  }

  saveCategories(categories) {
    localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
  }

  saveCategory(category) {
    const categories = this.getCategories();
    const index = categories.findIndex((c) => c.id === category.id);

    if (index >= 0) {
      categories[index] = category;
    } else {
      categories.push(category);
    }

    this.saveCategories(categories);
  }

  deleteCategory(id) {
    const categories = this.getCategories().filter((c) => c.id !== id);
    this.saveCategories(categories);
  }

  // --- Events ---
  getEvents() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.EVENTS) || "[]");
    } catch (e) {
      console.error("Failed to parse events", e);
      return [];
    }
  }

  saveEvent(event) {
    const events = this.getEvents();
    const index = events.findIndex((e) => e.id === event.id);

    // Update timestamp
    event.updatedAt = new Date().toISOString();

    if (index >= 0) {
      events[index] = event;
    } else {
      events.push(event);
    }

    localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(events));
    return event;
  }

  deleteEvent(eventId) {
    const events = this.getEvents();
    const filtered = events.filter((e) => e.id !== eventId);
    localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(filtered));
  }

  upsertEvents(importedEvents) {
    const currentEvents = this.getEvents();
    let added = 0;
    let updated = 0;

    importedEvents.forEach((imported) => {
      const index = currentEvents.findIndex((e) => e.id === imported.id);
      if (index === -1) {
        currentEvents.push(imported);
        added++;
      } else {
        const current = currentEvents[index];
        const currentUpdate = new Date(current.updatedAt || 0).getTime();
        const importedUpdate = new Date(imported.updatedAt || 0).getTime();

        if (importedUpdate > currentUpdate) {
          currentEvents[index] = imported;
          updated++;
        }
      }
    });

    localStorage.setItem(STORAGE_KEYS.EVENTS, JSON.stringify(currentEvents));
    console.log(`Import Result: Added ${added}, Updated ${updated}`);
    return { added, updated };
  }

  // --- Utilities ---
  generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
  }
}

// Initialize global storage instance
const storage = new StorageManager();
console.log("Storage initialized. Categories:", storage.getCategories());

// --- UI Helpers ---
const UI = {
  modal: document.getElementById("event-modal"),
  form: document.getElementById("event-form"),
  categoryModal: document.getElementById("category-modal"),
  categoryForm: document.getElementById("category-form"),
  categoryList: document.getElementById("category-list"),
  categorySelect: document.getElementById("event-category"),
  chartInstance: null,

  openModal: (mode, eventData = {}) => {
    const titleEl = document.getElementById("modal-title");
    const deleteBtn = document.getElementById("btn-delete");

    // Reset form
    UI.form.reset();
    document.getElementById("event-id").value = "";

    // Populate Categories
    UI.renderCategorySelect();

    if (mode === "create") {
      titleEl.textContent = "予定の登録";
      deleteBtn.style.display = "none";

      // Set default dates
      const start = eventData.startStr ? new Date(eventData.startStr) : new Date();
      const end = eventData.endStr ? new Date(eventData.endStr) : new Date(start.getTime() + 60 * 60 * 1000);

      document.getElementById("event-start").value = UI.formatDateForInput(start);
      document.getElementById("event-end").value = UI.formatDateForInput(end);
    } else if (mode === "edit") {
      titleEl.textContent = "予定の編集";
      deleteBtn.style.display = "block";

      const event = eventData.event;
      const props = event.extendedProps;

      document.getElementById("event-id").value = event.id;
      document.getElementById("event-title").value = event.title;
      document.getElementById("event-start").value = UI.formatDateForInput(event.start);
      document.getElementById("event-end").value = event.end ? UI.formatDateForInput(event.end) : "";
      document.getElementById("event-type").value = props.type;
      document.getElementById("event-category").value = props.categoryId;
      document.getElementById("event-memo").value = props.memo || "";
    }

    UI.modal.classList.remove("hidden");
  },

  closeModal: () => {
    UI.modal.classList.add("hidden");
  },

  openCategoryModal: (mode = "create", category = null) => {
    UI.categoryForm.reset();
    const idInput = document.getElementById("cat-id");
    const titleInput = document.getElementById("cat-title");
    const colorInput = document.getElementById("cat-color");
    const parentSelect = document.getElementById("cat-parent");
    const deleteBtn = document.getElementById("btn-delete-category");
    const modalTitle = UI.categoryModal.querySelector("h2");

    idInput.value = "";
    deleteBtn.style.display = "none";

    if (mode === "edit" && category) {
      modalTitle.textContent = "カテゴリー編集";
      idInput.value = category.id;
      titleInput.value = category.title;
      colorInput.value = category.color;
      deleteBtn.style.display = "block";
    } else {
      modalTitle.textContent = "カテゴリー追加";
    }

    // Populate Parent Categories (Only root categories can be parents to maintain 2 levels)
    parentSelect.innerHTML = '<option value="">なし (ルート)</option>';

    const categories = storage.getCategories();
    categories
      .filter((c) => !c.parentId)
      .forEach((c) => {
        const option = document.createElement("option");
        option.value = c.id;
        option.textContent = c.title;
        parentSelect.appendChild(option);
      });

    // Set parent value after populating options
    if (mode === "edit" && category) {
      parentSelect.value = category.parentId || "";

      // If this category has children, it cannot become a child (prevent 3 levels)
      const hasChildren = categories.some((c) => c.parentId === category.id);
      if (hasChildren) {
        parentSelect.disabled = true;
        parentSelect.title = "サブカテゴリーを持つカテゴリーは親を変更できません";
      } else {
        parentSelect.disabled = false;
        parentSelect.title = "";
      }
    } else {
      parentSelect.disabled = false;
    }

    UI.categoryModal.classList.remove("hidden");
  },

  closeCategoryModal: () => {
    UI.categoryModal.classList.add("hidden");
  },

  formatDateForInput: (date) => {
    if (!date) return "";
    // Adjust for timezone offset to keep local time in ISO string
    const tzOffset = date.getTimezoneOffset() * 60000;
    const localISOTime = new Date(date - tzOffset).toISOString().slice(0, 16);
    return localISOTime;
  },

  renderCategoryList: () => {
    const categories = storage.getCategories();
    const container = UI.categoryList;
    container.innerHTML = "";

    const ul = document.createElement("ul");

    // Root categories
    categories
      .filter((c) => !c.parentId)
      .forEach((parent) => {
        const li = document.createElement("li");
        li.innerHTML = `
        <div class="category-item" data-id="${parent.id}">
          <div class="category-color" style="background-color: ${parent.color}"></div>
          <span>${parent.title}</span>
        </div>
      `;

        // Children
        const children = categories.filter((c) => c.parentId === parent.id);
        if (children.length > 0) {
          const childUl = document.createElement("ul");
          childUl.className = "category-children";
          children.forEach((child) => {
            const childLi = document.createElement("li");
            childLi.innerHTML = `
            <div class="category-item" data-id="${child.id}">
              <div class="category-color" style="background-color: ${child.color}"></div>
              <span>${child.title}</span>
            </div>
          `;
            childUl.appendChild(childLi);
          });
          li.appendChild(childUl);
        }
        ul.appendChild(li);
      });

    container.appendChild(ul);

    // Add click listeners for editing
    container.querySelectorAll(".category-item").forEach((item) => {
      item.addEventListener("click", () => {
        const id = item.dataset.id;
        const category = storage.getCategories().find((c) => c.id === id);
        if (category) {
          UI.openCategoryModal("edit", category);
        }
      });
    });
  },

  renderCategorySelect: () => {
    const categories = storage.getCategories();
    const select = UI.categorySelect;
    select.innerHTML = "";

    // 親カテゴリーを先に処理
    categories
      .filter((c) => !c.parentId)
      .forEach((parent) => {
        const option = document.createElement("option");
        option.value = parent.id;
        option.textContent = parent.title;
        select.appendChild(option);

        // 子カテゴリーをインデント付きで追加
        categories
          .filter((c) => c.parentId === parent.id)
          .forEach((child) => {
            const childOption = document.createElement("option");
            childOption.value = child.id;
            childOption.textContent = `\u00A0\u00A0\u00A0\u00A0${child.title}`; // インデント
            select.appendChild(childOption);
          });
      });
  },

  renderSearchResults: (query) => {
    const container = document.getElementById("search-results");
    container.innerHTML = "";

    if (!query) return;

    const events = storage.getEvents();
    const categories = storage.getCategories();
    const lowerQuery = query.toLowerCase();

    const filtered = events
      .filter((event) => {
        const category = categories.find((c) => c.id === event.categoryId);
        const categoryName = category ? category.title.toLowerCase() : "";
        return event.title.toLowerCase().includes(lowerQuery) || (event.memo && event.memo.toLowerCase().includes(lowerQuery)) || categoryName.includes(lowerQuery) || (event.type === "planned" ? "予定" : "行動").includes(lowerQuery);
      })
      .sort((a, b) => new Date(b.start) - new Date(a.start));

    if (filtered.length === 0) {
      container.innerHTML = '<p style="color: #666; font-size: 0.9rem;">該当する予定はありません</p>';
      return;
    }

    const ul = document.createElement("ul");
    ul.className = "search-result-list";

    filtered.forEach((event) => {
      const category = categories.find((c) => c.id === event.categoryId);
      const color = category ? category.color : "#ccc";

      const li = document.createElement("li");
      li.className = "search-result-item";
      li.style.borderLeft = `4px solid ${color}`;
      li.innerHTML = `<strong>${event.title}</strong><br><span style="font-size: 0.85rem; color: #666;">${new Date(event.start).toLocaleDateString()} - ${category ? category.title : ""}</span>`;

      li.addEventListener("click", () => UI.openModal("edit", { event: { ...event, extendedProps: { type: event.type, categoryId: event.categoryId, memo: event.memo } } })); // Mocking event object structure for modal
      ul.appendChild(li);
    });
    container.appendChild(ul);
  },

  renderStats: () => {
    const ctx = document.getElementById("stats-chart");
    if (!ctx) return;

    const events = storage.getEvents();
    const categories = storage.getCategories();

    // Aggregate data
    const stats = {};
    events.forEach((event) => {
      if (!event.start || !event.end) return;
      const start = new Date(event.start);
      const end = new Date(event.end);
      const durationHours = (end - start) / (1000 * 60 * 60);

      if (durationHours > 0) {
        const catId = event.categoryId || "uncategorized";
        stats[catId] = (stats[catId] || 0) + durationHours;
      }
    });

    const labels = [];
    const data = [];
    const backgroundColors = [];

    // Sort by duration desc
    const sortedCatIds = Object.keys(stats).sort((a, b) => stats[b] - stats[a]);

    sortedCatIds.forEach((catId) => {
      const category = categories.find((c) => c.id === catId);
      labels.push(category ? category.title : "未分類");
      data.push(stats[catId].toFixed(1));
      backgroundColors.push(category ? category.color : "#cccccc");
    });

    if (UI.chartInstance) {
      UI.chartInstance.destroy();
    }

    UI.chartInstance = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: labels,
        datasets: [{ data: data, backgroundColor: backgroundColors, borderWidth: 1 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "right" },
          title: { display: true, text: "カテゴリー別合計時間 (時間)" },
        },
      },
    });
  },
};

// Event Listeners for Modal
document.querySelector(".close-modal").addEventListener("click", UI.closeModal);
window.addEventListener("click", (e) => {
  if (e.target === UI.modal) UI.closeModal();
  if (e.target === UI.categoryModal) UI.closeCategoryModal();
});
document.querySelector(".close-category-modal").addEventListener("click", () => {
  UI.closeCategoryModal();
});

// Initial Render
UI.renderCategoryList();
UI.renderStats();

// Utility: Debounce
const debounce = (func, wait) => {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), wait);
  };
};

// --- CSV Manager ---
const CSVManager = {
  exportEvents: () => {
    const events = storage.getEvents();
    if (events.length === 0) {
      alert("エクスポートするデータがありません。");
      return;
    }

    const headers = ["id", "title", "start", "end", "type", "categoryId", "memo", "updatedAt"];
    const csvRows = [headers.join(",")];

    events.forEach((event) => {
      const values = headers.map((header) => {
        const val = event[header] || "";
        const stringVal = String(val);
        // Escape quotes and wrap in quotes if necessary
        if (stringVal.includes(",") || stringVal.includes('"') || stringVal.includes("\n")) {
          return `"${stringVal.replace(/"/g, '""')}"`;
        }
        return stringVal;
      });
      csvRows.push(values.join(","));
    });

    const csvString = csvRows.join("\n");
    // Add BOM (\uFEFF) to ensure Excel opens the file as UTF-8
    const blob = new Blob(["\uFEFF" + csvString], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `calendar_events_${new Date().toISOString().slice(0, 10)}.csv`);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  importEvents: (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      try {
        const events = CSVManager.parseCSV(text);
        const result = storage.upsertEvents(events);
        alert(`インポート完了:\n追加: ${result.added}件\n更新: ${result.updated}件`);
        location.reload(); // Refresh app
      } catch (err) {
        console.error(err);
        alert("CSVの読み込みに失敗しました。フォーマットを確認してください。");
      }
    };
    reader.readAsText(file);
  },

  parseCSV: (text) => {
    // Simple CSV Parser handling quotes
    const rows = [];
    let currentRow = [];
    let currentVal = "";
    let insideQuote = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (char === '"') {
        if (insideQuote && nextChar === '"') {
          currentVal += '"';
          i++;
        } else {
          insideQuote = !insideQuote;
        }
      } else if (char === "," && !insideQuote) {
        currentRow.push(currentVal);
        currentVal = "";
      } else if ((char === "\r" || char === "\n") && !insideQuote) {
        if (char === "\r" && nextChar === "\n") i++;
        currentRow.push(currentVal);
        if (currentRow.length > 0) rows.push(currentRow);
        currentRow = [];
        currentVal = "";
      } else {
        currentVal += char;
      }
    }
    if (currentVal || currentRow.length > 0) {
      currentRow.push(currentVal);
      rows.push(currentRow);
    }

    const headers = rows[0];
    return rows
      .slice(1)
      .filter((r) => r.length === headers.length)
      .map((row) => {
        const obj = {};
        headers.forEach((h, index) => {
          obj[h] = row[index];
        });
        return obj;
      });
  },
};

// --- Calendar Initialization ---
document.addEventListener("DOMContentLoaded", function () {
  const calendarEl = document.getElementById("calendar");

  const calendar = new FullCalendar.Calendar(calendarEl, {
    initialView: "dayGridMonth",
    locale: "ja",
    height: "100%", // 親要素の高さいっぱいに表示
    selectable: true, // 日付選択可能
    editable: false, // ドラッグ&ドロップ無効 (要件)
    allDaySlot: false, // 終日スロットを非表示
    views: {
      timeGridWeek: {
        dayHeaderContent: function (arg) {
          const weekday = arg.date.toLocaleDateString("ja-JP", { weekday: "short" });
          return { html: `<span class="fc-header-date">${arg.date.getDate()}</span> <span class="fc-header-day">(${weekday})</span>` };
        },
      },
    },
    headerToolbar: {
      left: "prev,next today",
      center: "title",
      right: "dayGridMonth,timeGridWeek,timeGridDay,listMonth",
    },
    buttonText: {
      today: "今日",
      month: "月",
      week: "週",
      day: "日",
      list: "リスト",
    },
    // Load events from StorageManager
    events: function (info, successCallback, failureCallback) {
      try {
        const events = storage.getEvents();
        const categories = storage.getCategories();
        const query = document.getElementById("search-input").value.trim().toLowerCase();

        // Filter events based on search query
        const filteredEvents = query
          ? events.filter((event) => {
              const category = categories.find((c) => c.id === event.categoryId);
              const categoryName = category ? category.title.toLowerCase() : "";
              return event.title.toLowerCase().includes(query) || (event.memo && event.memo.toLowerCase().includes(query)) || categoryName.includes(query);
            })
          : events;

        const mappedEvents = filteredEvents.map((event) => {
          const category = categories.find((c) => c.id === event.categoryId);
          const color = category ? category.color : "#3788d8";
          const isPlanned = event.type === "planned";

          return {
            id: event.id,
            title: event.title,
            start: event.start,
            end: event.end,
            // Visual properties
            backgroundColor: isPlanned ? "transparent" : color,
            borderColor: color,
            textColor: isPlanned ? color : "#ffffff",
            classNames: [isPlanned ? "event-planned" : "event-actual"],
            extendedProps: {
              type: event.type,
              memo: event.memo,
              categoryId: event.categoryId,
            },
          };
        });
        successCallback(mappedEvents);
      } catch (error) {
        console.error("Error loading events:", error);
        failureCallback(error);
      }
    },
    // Custom rendering for "Actual" events (add checkmark)
    eventContent: function (arg) {
      const { type } = arg.event.extendedProps;

      const container = document.createElement("div");
      container.className = "fc-event-custom-content";

      if (type === "actual") {
        const icon = document.createElement("span");
        icon.className = "event-icon";
        icon.textContent = "✔ ";
        icon.style.marginRight = "4px";
        container.appendChild(icon);
      }

      const title = document.createElement("span");
      title.textContent = arg.event.title;
      container.appendChild(title);

      return { domNodes: [container] };
    },
    // Interactions
    dateClick: function (info) {
      UI.openModal("create", { startStr: info.dateStr });
    },
    eventClick: function (info) {
      UI.openModal("edit", { event: info.event });
    },
    select: function (info) {
      UI.openModal("create", { startStr: info.startStr, endStr: info.endStr });
    },
  });

  calendar.render();
  window.calendar = calendar; // Export for other modules

  // --- Search Handling ---
  const searchInput = document.getElementById("search-input");
  const handleSearch = debounce(() => {
    calendar.refetchEvents();
    UI.renderSearchResults(searchInput.value.trim());
  }, 500);
  searchInput.addEventListener("input", handleSearch);

  // --- Form Handling ---
  document.getElementById("event-form").addEventListener("submit", function (e) {
    e.preventDefault();

    const id = document.getElementById("event-id").value;
    const eventData = {
      id: id || storage.generateId(),
      title: document.getElementById("event-title").value,
      start: document.getElementById("event-start").value,
      end: document.getElementById("event-end").value || null,
      type: document.getElementById("event-type").value,
      categoryId: document.getElementById("event-category").value,
      memo: document.getElementById("event-memo").value,
    };

    storage.saveEvent(eventData);
    UI.closeModal();
    calendar.refetchEvents(); // Refresh calendar
    UI.renderStats(); // Refresh stats

    // Refresh search results if active
    if (document.getElementById("search-input").value.trim()) {
      UI.renderSearchResults(document.getElementById("search-input").value.trim());
    }
  });

  document.getElementById("btn-delete").addEventListener("click", function () {
    const id = document.getElementById("event-id").value;
    if (id && confirm("本当に削除しますか？")) {
      storage.deleteEvent(id);
      UI.closeModal();
      calendar.refetchEvents();
      UI.renderStats();

      if (document.getElementById("search-input").value.trim()) {
        UI.renderSearchResults(document.getElementById("search-input").value.trim());
      }
    }
  });

  // --- Category Handling ---
  document.getElementById("btn-add-category").addEventListener("click", function () {
    UI.openCategoryModal();
  });

  document.getElementById("category-form").addEventListener("submit", function (e) {
    e.preventDefault();
    const id = document.getElementById("cat-id").value;
    const newCategory = {
      id: id || storage.generateId(),
      title: document.getElementById("cat-title").value,
      color: document.getElementById("cat-color").value,
      parentId: document.getElementById("cat-parent").value || null,
    };

    storage.saveCategory(newCategory);
    UI.closeCategoryModal();
    UI.renderCategoryList();
    calendar.refetchEvents(); // Refresh calendar colors
    UI.renderStats();
  });

  document.getElementById("btn-delete-category").addEventListener("click", function () {
    const id = document.getElementById("cat-id").value;
    if (id && confirm("このカテゴリーを削除しますか？\n（含まれる予定は削除されませんが、色は未設定になります）")) {
      storage.deleteCategory(id);
      UI.closeCategoryModal();
      UI.renderCategoryList();
      calendar.refetchEvents();
      UI.renderStats();
    }
  });

  // --- CSV Handling ---
  document.getElementById("btn-export").addEventListener("click", function () {
    CSVManager.exportEvents();
  });

  document.getElementById("btn-import").addEventListener("click", function () {
    document.getElementById("csv-file-input").click();
  });

  document.getElementById("csv-file-input").addEventListener("change", function (e) {
    if (e.target.files.length > 0) {
      CSVManager.importEvents(e.target.files[0]);
      e.target.value = ""; // Reset input
    }
  });
});
