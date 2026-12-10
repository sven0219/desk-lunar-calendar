const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const model = require("../app/src/main/assets/calendar.js");

const assets = path.join(__dirname, "../app/src/main/assets");
const json = file => JSON.parse(fs.readFileSync(path.join(assets, file), "utf8"));
const date = (year, month, day) => new Date(year, month - 1, day, 12);

test("month grid respects first weekday, whole weeks and adjacent dates", () => {
  const monday = model.monthDates(date(2026, 2, 1), true, true);
  assert.equal(monday.length, 35);
  assert.equal(model.dateKey(monday[0].date), "2026-01-26");
  assert.equal(model.dateKey(monday.at(-1).date), "2026-03-01");
  assert.equal(model.weekdayNames(true)[0], "一");
  const sunday = model.monthDates(date(2026, 2, 1), false, false);
  assert.equal(sunday.length, 28);
  assert.equal(model.dateKey(sunday[0].date), "2026-02-01");
  assert.equal(model.weekdayNames(false)[0], "日");
  assert.ok(model.monthDates(date(2026, 1, 1), true, false).some(item => !item.visible));
});

test("lunar dates correctly identify leap months and traditional festivals", () => {
  assert.equal(model.lunarInfo(date(2025, 7, 25)).full, "农历闰六月初一");
  assert.equal(model.lunarInfo(date(2025, 6, 25)).full, "农历六月初一");
  assert.ok(model.lunarInfo(date(2026, 6, 19)).festivals.includes("端午节"));
  assert.ok(model.lunarInfo(date(2026, 9, 25)).festivals.includes("中秋节"));
  assert.ok(model.lunarInfo(date(2027, 2, 5)).festivals.includes("除夕"));
  assert.ok(model.lunarInfo(date(2006, 7, 31)).festivals.includes("七夕节"));
  assert.ok(!model.lunarInfo(date(2006, 8, 30)).festivals.includes("七夕节"));
});

test("holiday and makeup-work data matches the announced 2025–2027 schedules", () => {
  const schedules = {
    2025: [
      ["01-01", "01-01"], ["01-28", "02-04"], ["04-04", "04-06"],
      ["05-01", "05-05"], ["05-31", "06-02"], ["10-01", "10-08"]
    ],
    2026: [
      ["01-01", "01-03"], ["02-15", "02-23"], ["04-04", "04-06"],
      ["05-01", "05-05"], ["06-19", "06-21"], ["09-25", "09-27"], ["10-01", "10-07"]
    ],
    2027: [
      ["01-01", "01-03"], ["02-05", "02-13"], ["04-03", "04-05"],
      ["05-01", "05-05"], ["06-09", "06-09"], ["09-15", "09-15"], ["10-01", "10-07"]
    ]
  };
  const workdays = {
    2025: ["01-26", "02-08", "04-27", "09-28", "10-11"],
    2026: ["01-04", "02-14", "02-28", "05-09", "09-20", "10-10"],
    2027: ["01-31", "02-14", "05-08", "09-26", "10-09"]
  };
  for (const year of [2025, 2026, 2027]) {
    const index = model.holidayIndex(json(`holidays/holidays-${year}.json`), year);
    const expected = [];
    for (const [start, end] of schedules[year]) {
      const current = new Date(`${year}-${start}T12:00:00`);
      const last = `${year}-${end}`;
      while (model.dateKey(current) <= last) {
        expected.push(model.dateKey(current));
        current.setDate(current.getDate() + 1);
      }
    }
    assert.deepEqual(Object.keys(index).filter(key => index[key].type === "public_holiday").sort(), expected.sort());
    assert.deepEqual(Object.keys(index).filter(key => index[key].type === "transfer_workday").sort(),
      workdays[year].map(day => `${year}-${day}`).sort());
    assert.ok(Object.values(index).every(entry => entry.name));
  }
});

test("invalid or duplicate holiday data is rejected instead of displayed as authoritative", () => {
  const entry = { date: "2026-02-30", name: "错误", type: "public_holiday" };
  assert.throws(() => model.holidayIndex({ year: 2026, region: "CN", dates: [entry] }, 2026));
  entry.date = "2026-02-14";
  assert.throws(() => model.holidayIndex({ year: 2026, region: "CN", dates: [entry, entry] }, 2026));
});

test("daily quote is stable and changes on consecutive days including year boundaries", () => {
  const quotes = json("quotes.json");
  assert.ok(quotes.length >= 50);
  assert.equal(new Set(quotes.map(quote => quote.text)).size, quotes.length);
  assert.ok(quotes.every(quote => /^[A-Za-z][A-Za-z ',.-]*[.!?]$/.test(quote.text)));
  let current = date(2025, 12, 1);
  for (let i = 0; i < 800; i++) {
    const next = new Date(current);
    next.setDate(next.getDate() + 1);
    assert.deepEqual(model.quoteForDate(current, quotes), model.quoteForDate(current, quotes));
    assert.notEqual(model.quoteForDate(current, quotes).text, model.quoteForDate(next, quotes).text);
    current = next;
  }
});

test("configuration and weather conditions are validated", () => {
  const config = json("config.json");
  assert.equal(model.validateConfig(config).cityName, "上海");
  assert.throws(() => model.validateConfig({ ...config, latitude: NaN }));
  assert.throws(() => model.validateConfig({ ...config, weatherRefreshMinutes: 10 }));
  assert.equal(model.weatherDescription(0), "晴");
  assert.equal(model.weatherDescription(95), "雷暴");
  assert.equal(model.weatherDescription(999), "未知天气");
  assert.equal(model.timeText(new Date(2026, 0, 1, 3, 4, 5)), "03:04:05");
  assert.equal(model.isValidCity({ name: "杭州", latitude: 30.27, longitude: 120.15 }), true);
  assert.equal(model.isValidCity({ name: "杭州", latitude: 999, longitude: 120.15 }), false);
});

class Element {
  constructor() {
    this.children = [];
    this.attributes = {};
    this.dataset = {};
    this.listeners = {};
    this.hidden = false;
    this.value = "";
    this.textContent = "";
    this.className = "";
    this.classList = {
      add: name => { this.className = [...new Set([...this.className.split(/\s+/), name])].join(" ").trim(); },
      remove: name => { this.className = this.className.split(/\s+/).filter(item => item !== name).join(" "); },
      contains: name => this.className.split(/\s+/).includes(name)
    };
  }
  appendChild(child) { this.children.push(child); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, listener) { this.listeners[name] = listener; }
  focus() {}
}

function applicationHarness(initialTime, savedStorage = new Map()) {
  let now = initialTime.getTime();
  let nextTimer = 1;
  let weatherRequests = 0;
  let failWeather = false;
  let failCitySearch = false;
  const weatherUrls = [];
  const elements = new Map();
  const intervals = new Map();
  const timeouts = new Map();
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element());
      return elements.get(id);
    },
    createElement() { return new Element(); }
  };
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const window = {
    CalendarModel: model,
    localStorage: {
      getItem(key) { return savedStorage.has(key) ? savedStorage.get(key) : null; },
      setItem(key, value) { savedStorage.set(key, value); }
    }
  };
  const context = vm.createContext({
    window, document, Date: Clock, URLSearchParams, AbortController,
    console: { error() {} },
    setInterval(callback) { const id = nextTimer++; intervals.set(id, callback); return id; },
    clearInterval(id) { intervals.delete(id); },
    setTimeout(callback) { const id = nextTimer++; timeouts.set(id, callback); return id; },
    clearTimeout(id) { timeouts.delete(id); },
    async fetch(url) {
      if (String(url).startsWith("https://api.open-meteo.com/")) {
        weatherRequests++;
        weatherUrls.push(String(url));
        if (failWeather) throw new Error("offline");
        return { ok: true, async json() { return { current: { temperature_2m: 21.3, weather_code: 2 } }; } };
      }
      if (String(url).startsWith("https://geocoding-api.open-meteo.com/")) {
        if (failCitySearch) throw new Error("offline");
        return {
          ok: true, async json() {
            return { results: [{ name: "杭州", admin1: "浙江", country: "中国", latitude: 30.27, longitude: 120.15 }] };
          }
        };
      }
      const file = path.join(assets, String(url));
      if (!fs.existsSync(file)) return { ok: false, status: 404 };
      return { ok: true, async json() { return json(String(url)); } };
    }
  });
  vm.runInContext(fs.readFileSync(path.join(assets, "app.js"), "utf8"), context);
  return {
    app: window.calendarApp, elements, intervals, savedStorage, weatherUrls,
    setTime(value) { now = value.getTime(); },
    failWeather(value) { failWeather = value; },
    failCitySearch(value) { failCitySearch = value; },
    weatherRequests() { return weatherRequests; },
    tick() { for (const callback of [...intervals.values()]) callback(); }
  };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test("foreground lifecycle refreshes across midnight, respects cache and handles offline weather", async () => {
  const app = applicationHarness(new Date(2026, 11, 31, 23, 59));
  app.app.onResume();
  await settle();
  assert.equal(app.elements.get("today-date").textContent, "2026年 12月 31日");
  assert.match(app.elements.get("weather").textContent, /上海 · 21°C · 多云/);
  const previousQuote = app.elements.get("quote-text").textContent;
  assert.equal(app.weatherRequests(), 1);
  assert.equal(app.intervals.size, 1);
  assert.equal(app.elements.get("clock").textContent, "23:59:00");

  app.setTime(new Date(2026, 11, 31, 23, 59, 1));
  app.tick();
  assert.equal(app.elements.get("clock").textContent, "23:59:01");

  app.setTime(new Date(2027, 0, 1, 0, 0));
  app.tick();
  await settle();
  assert.equal(app.elements.get("today-date").textContent, "2027年 1月 1日");
  assert.notEqual(app.elements.get("quote-text").textContent, previousQuote);
  assert.equal(app.weatherRequests(), 1);
  assert.ok(app.elements.get("today-festivals").children.some(tag => tag.textContent.includes("休")));

  app.app.onPause();
  assert.equal(app.intervals.size, 0);
  app.setTime(new Date(2027, 0, 1, 1, 0));
  app.failWeather(true);
  app.app.onResume();
  await settle();
  assert.equal(app.weatherRequests(), 2);
  assert.equal(app.elements.get("weather").textContent, "上海 · 天气暂不可用");
  app.app.onPause();
});

test("date selection and month navigation show details while preserving today's highlight", async () => {
  const app = applicationHarness(new Date(2026, 11, 10, 12));
  app.app.onResume();
  await settle();
  const cells = app.elements.get("calendar").children;
  const christmas = cells.find(day => day.attributes["aria-label"]?.startsWith("2026-12-25 "));
  christmas.onclick();
  await settle();
  assert.equal(app.elements.get("details-heading").textContent, "日期详情");
  assert.equal(app.elements.get("today-date").textContent, "2026年 12月 25日");
  assert.ok(app.elements.get("today-festivals").children.some(tag => tag.textContent === "圣诞节"));
  const today = app.elements.get("calendar").children.find(day => day.attributes["aria-current"] === "date");
  assert.match(today.attributes["aria-label"], /^2026-12-10 /);
  assert.equal(today.attributes["aria-pressed"], "false");

  const nextYear = app.elements.get("calendar").children.find(day => day.attributes["aria-label"]?.startsWith("2027-01-01 "));
  nextYear.onclick();
  await settle();
  assert.equal(app.elements.get("month-title").textContent, "1月");
  assert.equal(app.elements.get("year-title").textContent, 2027);
  assert.equal(app.elements.get("today-date").textContent, "2027年 1月 1日");
  assert.ok(app.elements.get("today-festivals").children.some(tag => tag.textContent.includes("休")));
  app.elements.get("prev-month").onclick();
  await settle();
  assert.equal(app.elements.get("today-date").textContent, "2026年 12月 1日");
  app.elements.get("go-today").onclick();
  await settle();
  assert.equal(app.elements.get("details-heading").textContent, "今日");
  assert.equal(app.elements.get("today-date").textContent, "2026年 12月 10日");
  app.app.onPause();
});

test("simple view shows the live clock and returns to the selected calendar date", async () => {
  const app = applicationHarness(new Date(2026, 11, 10, 9, 8, 7));
  app.app.onResume();
  await settle();
  const cell = app.elements.get("calendar").children.find(day => day.attributes["aria-label"]?.startsWith("2026-12-25 "));
  cell.onclick();
  await settle();
  app.elements.get("simple-open").onclick();
  assert.equal(app.elements.get("calendar-view").hidden, true);
  assert.equal(app.elements.get("simple-view").hidden, false);
  assert.equal(app.elements.get("simple-weekday").textContent, "周四");
  assert.equal(app.elements.get("simple-date").textContent, "12月10日");
  const digits = id => app.elements.get(id).children.map(digit => digit.dataset.value).join("");
  assert.equal(digits("simple-hours"), "09");
  assert.equal(digits("simple-minutes"), "08");
  assert.equal(digits("simple-seconds"), "07");
  app.setTime(new Date(2026, 11, 10, 9, 8, 8));
  app.tick();
  assert.equal(digits("simple-seconds"), "08");
  const lastSecond = app.elements.get("simple-seconds").children[1];
  assert.equal(lastSecond.classList.contains("flipping"), true);
  assert.equal(lastSecond.children[3].dataset.digit, "7");
  assert.equal(lastSecond.children[4].dataset.digit, "8");
  lastSecond.children[4].listeners.animationend();
  assert.equal(lastSecond.classList.contains("flipping"), false);
  app.setTime(new Date(2026, 11, 10, 9, 59, 59));
  app.tick();
  app.setTime(new Date(2026, 11, 10, 10, 0, 0));
  app.tick();
  assert.equal(digits("simple-hours"), "10");
  assert.equal(digits("simple-minutes"), "00");
  assert.equal(digits("simple-seconds"), "00");
  assert.ok(app.elements.get("simple-hours").children.every(digit => digit.classList.contains("flipping")));
  assert.ok(app.elements.get("simple-minutes").children.every(digit => digit.classList.contains("flipping")));
  assert.ok(app.elements.get("simple-seconds").children.every(digit => digit.classList.contains("flipping")));
  app.elements.get("simple-close").onclick();
  assert.equal(app.elements.get("simple-view").hidden, true);
  assert.equal(app.elements.get("calendar-view").hidden, false);
  assert.equal(app.elements.get("today-date").textContent, "2026年 12月 25日");
  app.app.onPause();
});

test("city search saves the selected coordinates, refreshes weather and survives restart", async () => {
  const app = applicationHarness(new Date(2026, 11, 10, 12));
  app.app.onResume();
  await settle();
  app.elements.get("city-open").onclick();
  app.elements.get("city-input").value = "杭州";
  await app.elements.get("city-form").onsubmit({ preventDefault() {} });
  assert.equal(app.elements.get("city-results").children[0].textContent, "杭州 · 浙江 · 中国");
  app.elements.get("city-results").children[0].onclick();
  await settle();
  assert.equal(app.elements.get("city-modal").hidden, true);
  assert.match(app.elements.get("weather").textContent, /^杭州 · 21°C/);
  assert.match(app.weatherUrls.at(-1), /latitude=30.27&longitude=120.15/);
  app.app.onPause();

  const reopened = applicationHarness(new Date(2026, 11, 10, 12), app.savedStorage);
  reopened.app.onResume();
  await settle();
  assert.match(reopened.weatherUrls[0], /latitude=30.27&longitude=120.15/);
  assert.match(reopened.elements.get("weather").textContent, /^杭州 · 21°C/);
  reopened.elements.get("city-open").onclick();
  assert.equal(reopened.elements.get("city-status").textContent, "当前城市：杭州 · 浙江 · 中国");
  reopened.app.onPause();
});

test("city search reports network failures without replacing the existing city", async () => {
  const app = applicationHarness(new Date(2026, 11, 10, 12));
  app.app.onResume();
  await settle();
  app.failCitySearch(true);
  app.elements.get("city-open").onclick();
  app.elements.get("city-input").value = "杭州";
  await app.elements.get("city-form").onsubmit({ preventDefault() {} });
  assert.match(app.elements.get("city-status").textContent, /搜索失败/);
  assert.match(app.elements.get("weather").textContent, /^上海/);
  app.app.onPause();
});

test("missing holiday years are explicitly flagged without stopping the calendar", async () => {
  const app = applicationHarness(new Date(2028, 0, 10, 12));
  app.app.onResume();
  await settle();
  assert.match(app.elements.get("holiday-warning").textContent, /2028.*数据缺失或无效/);
  assert.equal(app.elements.get("today-date").textContent, "2028年 1月 10日");
  app.app.onPause();
});
