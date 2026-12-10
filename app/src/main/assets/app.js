(function () {
  "use strict";

  const model = window.CalendarModel;
  const byId = id => document.getElementById(id);
  const cityStorageKey = "desk-calendar.city.v1";
  const state = {
    active: false,
    lifecycle: 0,
    renderId: 0,
    timer: null,
    config: null,
    city: null,
    quotes: null,
    initialization: null,
    todayKey: null,
    selectedDate: null,
    viewMonth: null,
    holidays: new Map(),
    weatherController: null,
    lastWeatherAttempt: 0,
    citySearchController: null,
    citySearchId: 0
  };

  async function loadJson(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path}：HTTP ${response.status}`);
    return response.json();
  }

  function showError(message) {
    const element = byId("error");
    element.textContent = message;
    element.hidden = false;
  }

  async function initialize() {
    if (state.config) return;
    if (!state.initialization) {
      state.initialization = Promise.all([loadJson("config.json"), loadJson("quotes.json")])
        .then(([config, quotes]) => {
          model.validateConfig(config);
          if (!Array.isArray(quotes) || quotes.length < 50 ||
              quotes.some(quote => !quote || typeof quote.text !== "string" ||
                !quote.text.trim() || typeof quote.source !== "string" || !quote.source.trim())) {
            throw new Error("quotes.json 至少需要 50 条包含 text 和 source 的内容");
          }
          state.config = config;
          state.city = { name: config.cityName, latitude: config.latitude, longitude: config.longitude };
          try {
            const saved = window.localStorage.getItem(cityStorageKey);
            if (saved !== null) {
              const city = JSON.parse(saved);
              if (!model.isValidCity(city)) throw new Error("城市数据无效");
              state.city = city;
            }
            byId("error").hidden = true;
          } catch (error) {
            console.error("读取城市设置失败", error);
            showError("无法读取已保存城市，当前使用配置城市；请重新设置城市");
          }
          state.quotes = quotes;
          byId("quote-box").hidden = !config.showDailyQuote;
          byId("weather").textContent = `${state.city.name} · 天气加载中`;
          byId("city-open").disabled = false;
        })
        .catch(error => {
          state.initialization = null;
          console.error("初始化失败", error);
          throw error;
        });
    }
    return state.initialization;
  }

  async function holidaysForYear(year) {
    if (state.holidays.has(year)) return state.holidays.get(year);
    const data = await loadJson(`holidays/holidays-${year}.json`);
    const index = model.holidayIndex(data, year);
    state.holidays.set(year, index);
    return index;
  }

  function addTag(parent, text) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = text;
    parent.appendChild(tag);
  }

  async function renderDate(today) {
    const renderId = ++state.renderId;
    const selected = state.selectedDate;
    const viewMonth = state.viewMonth;
    const dates = model.monthDates(viewMonth, state.config.weekStartsOnMonday, state.config.showAdjacentDays);
    const years = [...new Set(dates.filter(item => item.visible).map(item => item.date.getFullYear()))];
    const missingYears = [];
    const holidays = {};
    await Promise.all(years.map(async year => {
      try {
        Object.assign(holidays, await holidaysForYear(year));
      } catch (error) {
        console.error(`${year} 年节假日加载失败`, error);
        missingYears.push(year);
      }
    }));
    if (!state.active || renderId !== state.renderId) return;

    const selectedKey = model.dateKey(selected);
    const todayKey = model.dateKey(today);
    byId("month-title").textContent = `${viewMonth.getMonth() + 1}月`;
    byId("year-title").textContent = viewMonth.getFullYear();
    byId("details-heading").textContent = selectedKey === todayKey ? "今日" : "日期详情";
    byId("today-day").textContent = selected.getDate();
    byId("today-date").textContent = `${selected.getFullYear()}年 ${selected.getMonth() + 1}月 ${selected.getDate()}日`;
    byId("today-weekday").textContent = `星期${"日一二三四五六"[selected.getDay()]}`;
    const selectedInfo = model.lunarInfo(selected);
    byId("today-lunar").textContent = selectedInfo.full;
    const todayTags = byId("today-festivals");
    todayTags.replaceChildren();
    for (const festival of selectedInfo.festivals) addTag(todayTags, festival);
    const selectedHoliday = holidays[selectedKey];
    if (selectedHoliday) {
      addTag(todayTags, selectedHoliday.type === "public_holiday" ? `${selectedHoliday.name} · 休` : `${selectedHoliday.name} · 班`);
    }
    if (state.config.showDailyQuote) {
      const quote = model.quoteForDate(today, state.quotes);
      byId("quote-text").textContent = quote.text;
      byId("quote-source").textContent = `— ${quote.source}`;
    }

    const weekContainer = byId("weekdays");
    weekContainer.replaceChildren();
    for (const name of model.weekdayNames(state.config.weekStartsOnMonday)) {
      const label = document.createElement("div");
      label.textContent = `周${name}`;
      weekContainer.appendChild(label);
    }

    const calendar = byId("calendar");
    calendar.replaceChildren();
    for (const item of dates) {
      const day = document.createElement(item.visible ? "button" : "div");
      day.className = "day";
      if (!item.visible) {
        day.classList.add("empty");
        calendar.appendChild(day);
        continue;
      }
      day.type = "button";
      if (!item.inMonth) day.classList.add("adjacent");
      const itemKey = model.dateKey(item.date);
      if (itemKey === todayKey) {
        day.classList.add("today");
        day.setAttribute("aria-current", "date");
      }
      if (itemKey === selectedKey) day.classList.add("selected");
      day.setAttribute("aria-pressed", String(itemKey === selectedKey));
      day.onclick = () => selectDate(item.date);
      const lunar = model.lunarInfo(item.date);
      const holiday = holidays[model.dateKey(item.date)];
      const number = document.createElement("div");
      number.className = "day-number";
      number.textContent = item.date.getDate();
      const label = document.createElement("div");
      const festival = lunar.festivals[0];
      label.className = `day-label${festival || holiday ? " festival" : ""}`;
      label.textContent = festival || (holiday && holiday.type === "public_holiday" ? `${holiday.name}假期` : lunar.short);
      day.append(number, label);
      if (holiday) {
        const marker = document.createElement("span");
        marker.className = `day-marker ${holiday.type === "public_holiday" ? "rest" : "work"}`;
        marker.textContent = holiday.type === "public_holiday" ? "休" : "班";
        marker.setAttribute("aria-label", holiday.name);
        day.appendChild(marker);
      }
      day.setAttribute("aria-label", `${model.dateKey(item.date)} ${lunar.full}${festival ? ` ${festival}` : ""}${holiday ? ` ${holiday.name}` : ""}`);
      calendar.appendChild(day);
    }

    const warning = byId("holiday-warning");
    missingYears.sort();
    warning.hidden = missingYears.length === 0;
    warning.textContent = missingYears.length ? `${missingYears.join("、")} 年调休数据缺失或无效，请更新内置文件` : "";
  }

  function updateCalendar(today) {
    renderDate(today).catch(error => {
      console.error("月历更新失败", error);
      showError(`月历更新失败：${error.message}`);
    });
  }

  function selectDate(date) {
    state.selectedDate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    state.viewMonth = new Date(date.getFullYear(), date.getMonth(), 1, 12);
    updateCalendar(new Date());
  }

  function moveMonth(offset) {
    const month = new Date(state.viewMonth.getFullYear(), state.viewMonth.getMonth() + offset, 1, 12);
    const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12).getDate();
    selectDate(new Date(month.getFullYear(), month.getMonth(), Math.min(state.selectedDate.getDate(), lastDay), 12));
  }

  async function refreshWeather(now) {
    const interval = state.config.weatherRefreshMinutes * 60000;
    const elapsed = now - state.lastWeatherAttempt;
    if (state.weatherController || (state.lastWeatherAttempt && elapsed >= 0 && elapsed < interval)) return;
    state.lastWeatherAttempt = now;
    const controller = new AbortController();
    state.weatherController = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    const params = new URLSearchParams({
      latitude: String(state.city.latitude),
      longitude: String(state.city.longitude),
      current: "temperature_2m,weather_code"
    });
    try {
      const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data.current || !Number.isFinite(data.current.temperature_2m) ||
          !Number.isInteger(data.current.weather_code)) throw new Error("天气数据格式无效");
      if (state.active && state.weatherController === controller) {
        byId("weather").textContent = `${state.city.name} · ${Math.round(data.current.temperature_2m)}°C · ${model.weatherDescription(data.current.weather_code)}`;
      }
    } catch (error) {
      if (state.active && state.weatherController === controller) {
        console.error("天气更新失败", error);
        byId("weather").textContent = `${state.city.name} · 天气暂不可用`;
      }
    } finally {
      clearTimeout(timeout);
      if (state.weatherController === controller) state.weatherController = null;
    }
  }

  function closeCityDialog() {
    if (state.citySearchController) state.citySearchController.abort();
    state.citySearchController = null;
    state.citySearchId++;
    byId("city-modal").hidden = true;
  }

  function chooseCity(city) {
    try {
      window.localStorage.setItem(cityStorageKey, JSON.stringify(city));
    } catch (error) {
      console.error("保存城市设置失败", error);
      byId("city-status").textContent = "无法保存城市，请检查应用存储后重试";
      return;
    }
    if (state.weatherController) state.weatherController.abort();
    state.weatherController = null;
    state.lastWeatherAttempt = 0;
    state.city = city;
    if (byId("error").textContent.startsWith("无法读取已保存城市")) byId("error").hidden = true;
    byId("weather").textContent = `${city.name} · 天气加载中`;
    closeCityDialog();
    refreshWeather(Date.now());
  }

  async function searchCities(event) {
    event.preventDefault();
    const name = byId("city-input").value.trim();
    const results = byId("city-results");
    results.replaceChildren();
    if (state.citySearchController) state.citySearchController.abort();
    state.citySearchController = null;
    state.citySearchId++;
    if (!name) {
      byId("city-status").textContent = "请输入城市名称";
      return;
    }
    const controller = new AbortController();
    state.citySearchController = controller;
    const searchId = ++state.citySearchId;
    const timeout = setTimeout(() => controller.abort(), 12000);
    byId("city-status").textContent = "正在搜索…";
    const params = new URLSearchParams({ name, count: "8", language: "zh", format: "json" });
    try {
      const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.results !== undefined && !Array.isArray(data.results)) throw new Error("城市搜索结果格式无效");
      if (!state.active || searchId !== state.citySearchId) return;
      const cities = (data.results || []).map(result => {
        const parts = [result.name, result.admin1, result.country]
          .filter(part => typeof part === "string" && part.trim());
        return {
          name: result.name,
          label: [...new Set(parts)].join(" · "),
          latitude: result.latitude,
          longitude: result.longitude
        };
      }).filter(model.isValidCity);
      byId("city-status").textContent = cities.length ? "请选择城市" : "没有找到城市，请尝试其他名称";
      for (const city of cities) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "city-result";
        button.textContent = city.label;
        button.onclick = () => chooseCity(city);
        results.appendChild(button);
      }
    } catch (error) {
      if (state.active && searchId === state.citySearchId) {
        console.error("城市搜索失败", error);
        byId("city-status").textContent = "城市搜索失败，请检查网络后重试";
      }
    } finally {
      clearTimeout(timeout);
      if (state.citySearchController === controller) state.citySearchController = null;
    }
  }

  function createFlipDigit() {
    const digit = document.createElement("span");
    digit.className = "flip-digit";
    digit.setAttribute("aria-hidden", "true");
    for (const className of [
      "flip-face flip-top", "flip-face flip-bottom", "flip-face flip-bottom flip-old-bottom",
      "flip-face flip-top flip-flap", "flip-face flip-bottom flip-flap"
    ]) {
      const face = document.createElement("span");
      face.className = className;
      digit.appendChild(face);
    }
    digit.children[4].addEventListener("animationend", () => digit.classList.remove("flipping"));
    return digit;
  }

  function updateFlipGroup(id, value, label) {
    const group = byId(id);
    group.setAttribute("aria-label", `${label}${value}`);
    for (let i = 0; i < value.length; i++) {
      const digit = group.children[i];
      const previous = digit.dataset.value;
      if (previous === value[i]) continue;
      digit.classList.remove("flipping");
      digit.children[0].dataset.digit = value[i];
      digit.children[1].dataset.digit = value[i];
      digit.children[2].dataset.digit = previous || value[i];
      digit.children[3].dataset.digit = previous || value[i];
      digit.children[4].dataset.digit = value[i];
      digit.dataset.value = value[i];
      if (previous !== undefined && !byId("simple-view").hidden) {
        void digit.offsetWidth;
        digit.classList.add("flipping");
      }
    }
  }

  function tick(forceDate) {
    const now = new Date();
    const key = model.dateKey(now);
    const time = model.timeText(now);
    byId("clock").textContent = time;
    const [hours, minutes, seconds] = time.split(":");
    updateFlipGroup("simple-hours", hours, "时");
    updateFlipGroup("simple-minutes", minutes, "分");
    updateFlipGroup("simple-seconds", seconds, "秒");
    byId("simple-weekday").textContent = `周${"日一二三四五六"[now.getDay()]}`;
    byId("simple-date").textContent = `${now.getMonth() + 1}月${now.getDate()}日`;
    if (!state.selectedDate || (state.todayKey !== key && model.dateKey(state.selectedDate) === state.todayKey)) {
      state.selectedDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
      state.viewMonth = new Date(now.getFullYear(), now.getMonth(), 1, 12);
    }
    if (forceDate || key !== state.todayKey) {
      state.todayKey = key;
      updateCalendar(now);
    }
    refreshWeather(now.getTime());
  }

  byId("city-open").onclick = () => {
    byId("city-modal").hidden = false;
    byId("city-input").value = "";
    byId("city-results").replaceChildren();
    byId("city-status").textContent = `当前城市：${state.city.label || state.city.name}`;
    byId("city-input").focus();
  };
  byId("city-close").onclick = closeCityDialog;
  byId("city-form").onsubmit = searchCities;
  byId("simple-open").onclick = () => {
    byId("calendar-view").hidden = true;
    byId("simple-view").hidden = false;
  };
  byId("simple-close").onclick = () => {
    byId("simple-view").hidden = true;
    byId("calendar-view").hidden = false;
    for (const id of ["simple-hours", "simple-minutes", "simple-seconds"]) {
      for (const digit of byId(id).children) digit.classList.remove("flipping");
    }
  };
  byId("prev-month").onclick = () => { if (state.selectedDate) moveMonth(-1); };
  byId("next-month").onclick = () => { if (state.selectedDate) moveMonth(1); };
  byId("go-today").onclick = () => { if (state.config) selectDate(new Date()); };

  for (const id of ["simple-hours", "simple-minutes", "simple-seconds"]) {
    byId(id).replaceChildren(createFlipDigit(), createFlipDigit());
  }

  window.calendarApp = {
    onResume() {
      state.active = true;
      const lifecycle = ++state.lifecycle;
      initialize().then(() => {
        if (!state.active || lifecycle !== state.lifecycle) return;
        if (state.timer) clearInterval(state.timer);
        tick(true);
        state.timer = setInterval(() => tick(false), 1000);
      }).catch(error => {
        if (state.active && lifecycle === state.lifecycle) showError(`初始化失败：${error.message}`);
      });
    },
    onPause() {
      state.active = false;
      state.lifecycle++;
      state.renderId++;
      if (state.timer) clearInterval(state.timer);
      state.timer = null;
      if (state.weatherController) {
        state.weatherController.abort();
        state.weatherController = null;
        state.lastWeatherAttempt = 0;
      }
      if (state.citySearchController) {
        state.citySearchController.abort();
        state.citySearchController = null;
        state.citySearchId++;
        byId("city-status").textContent = "搜索已取消，请重试";
      }
    }
  };
})();
