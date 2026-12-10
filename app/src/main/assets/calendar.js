(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./vendor/lunar.js").Solar);
  } else {
    root.CalendarModel = factory(root.Solar);
  }
})(typeof globalThis === "object" ? globalThis : this, function (Solar) {
  "use strict";

  const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
  const pad = number => String(number).padStart(2, "0");

  function dateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function timeText(date) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function monthDates(today, weekStartsOnMonday, showAdjacentDays) {
    const first = new Date(today.getFullYear(), today.getMonth(), 1, 12);
    const offset = (first.getDay() + (weekStartsOnMonday ? 6 : 0)) % 7;
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0, 12).getDate();
    const count = Math.ceil((offset + lastDay) / 7) * 7;
    return Array.from({ length: count }, (_, index) => {
      const date = new Date(today.getFullYear(), today.getMonth(), index - offset + 1, 12);
      const inMonth = date.getMonth() === today.getMonth();
      return { date, inMonth, visible: inMonth || showAdjacentDays };
    });
  }

  function weekdayNames(weekStartsOnMonday) {
    return weekStartsOnMonday ? weekdays.slice(1).concat(weekdays[0]) : weekdays.slice();
  }

  function lunarInfo(date) {
    const solar = Solar.fromYmd(date.getFullYear(), date.getMonth() + 1, date.getDate());
    const lunar = solar.getLunar();
    const festivals = [...lunar.getFestivals(), ...solar.getFestivals()];
    if (lunar.getJieQi() === "清明") festivals.push("清明节");
    const month = `${lunar.getMonthInChinese()}月`;
    const day = lunar.getDayInChinese();
    return {
      full: `农历${month}${day}`,
      short: lunar.getDay() === 1 ? month : day,
      festivals: [...new Set(festivals)]
    };
  }

  function holidayIndex(data, year) {
    if (data.year !== year || data.region !== "CN" || !Array.isArray(data.dates)) {
      throw new Error(`${year} 年节假日文件格式无效`);
    }
    const index = {};
    for (const entry of data.dates) {
      const match = typeof entry.date === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(entry.date);
      const date = match && new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
      if (!match || Number(match[1]) !== year || dateKey(date) !== entry.date ||
          typeof entry.name !== "string" || !entry.name.trim() ||
          !["public_holiday", "transfer_workday"].includes(entry.type) || index[entry.date]) {
        throw new Error(`${year} 年节假日文件含无效或重复日期`);
      }
      index[entry.date] = { name: entry.name, type: entry.type };
    }
    return index;
  }

  function quoteForDate(date, quotes) {
    if (!Array.isArray(quotes) || quotes.length < 50) throw new Error("每日一句至少需要 50 条");
    const days = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
    return quotes[((days % quotes.length) + quotes.length) % quotes.length];
  }

  function weatherDescription(code) {
    const descriptions = {
      0: "晴", 1: "大致晴朗", 2: "多云", 3: "阴",
      45: "雾", 48: "雾凇", 51: "小毛毛雨", 53: "毛毛雨", 55: "大毛毛雨",
      56: "冻毛毛雨", 57: "冻毛毛雨", 61: "小雨", 63: "中雨", 65: "大雨",
      66: "冻雨", 67: "强冻雨", 71: "小雪", 73: "中雪", 75: "大雪",
      77: "雪粒", 80: "小阵雨", 81: "阵雨", 82: "强阵雨", 85: "阵雪",
      86: "强阵雪", 95: "雷暴", 96: "雷暴伴冰雹", 99: "强雷暴伴冰雹"
    };
    return descriptions[code] || "未知天气";
  }

  function isValidCity(city) {
    return !!city && typeof city.name === "string" && !!city.name.trim() && city.name.length <= 160 &&
      (city.label === undefined || (typeof city.label === "string" && city.label.length <= 160)) &&
      Number.isFinite(city.latitude) && city.latitude >= -90 && city.latitude <= 90 &&
      Number.isFinite(city.longitude) && city.longitude >= -180 && city.longitude <= 180;
  }

  function validateConfig(config) {
    if (!config || !isValidCity({ name: config.cityName, latitude: config.latitude, longitude: config.longitude }) ||
        typeof config.weekStartsOnMonday !== "boolean" ||
        typeof config.showAdjacentDays !== "boolean" ||
        typeof config.showDailyQuote !== "boolean" ||
        !Number.isFinite(config.weatherRefreshMinutes) ||
        config.weatherRefreshMinutes < 30 || config.weatherRefreshMinutes > 60) {
      throw new Error("config.json 配置无效，请检查城市、坐标、开关和天气刷新间隔");
    }
    return config;
  }

  return { dateKey, timeText, monthDates, weekdayNames, lunarInfo, holidayIndex, quoteForDate, weatherDescription, isValidCity, validateConfig };
});
