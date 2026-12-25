// ==UserScript==
// @name         Ekko Steam Sheet Writer
// @namespace    https://github.com/YiFanChen99/game-watchlist-keeper
// @version      3.5.0
// @description  On a Steam store page, add the game to the watchlist sheet, or refresh its row
// @author       YiFanChen99
// @match        *://store.steampowered.com/app/*
// @match        https://yifanchen99.github.io/game-watchlist-keeper/setup.html
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_setClipboard
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @connect      store.steampowered.com
// @connect      api.steampowered.com
// @connect      api.isthereanydeal.com
// @icon         https://store.steampowered.com/favicon.ico
// @downloadURL  https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/steam/Script.user.js
// ==/UserScript==

"use strict";
(() => {
  // ../core/src/fetch.ts
  var HttpStatusError = class extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
      this.name = "HttpStatusError";
    }
  };

  // ../core/src/steam/urls.ts
  var storeOrigin = "https://store.steampowered.com";
  function storePageUrl(appId) {
    return `${storeOrigin}/app/${appId}/`;
  }
  function extractAppId(text) {
    const matched = /\/app\/(\d+)/i.exec(text);
    return matched ? Number(matched[1]) : null;
  }

  // ../sheet-api/src/index.ts
  var deployedWebAppUrl = "https://script.google.com/macros/s/AKfycbyLkj1F4DL_h8QTn1-jXGPJpVBoo0w5M5nwhuzzlmquqRFvkr6w69nD63Otl6pmOIZS/exec";
  var SheetApiError = class extends Error {
    constructor(code, message) {
      super(message ? `Sheet API: ${code}: ${message}` : `Sheet API: ${code}`);
      this.code = code;
      this.name = "SheetApiError";
    }
  };
  var SheetApiUnauthorizedError = class extends SheetApiError {
    constructor() {
      super("unauthorized");
      this.name = "SheetApiUnauthorizedError";
    }
  };
  function parseResponse(body) {
    const data = JSON.parse(body);
    if (data.error === "unauthorized") {
      throw new SheetApiUnauthorizedError();
    }
    if (data.error) {
      throw new SheetApiError(data.error, data.message);
    }
    return data;
  }
  function createSheetApi({ webAppUrl, token, postText: postText2 }) {
    async function send(request2) {
      const body = { token, ...request2 };
      return parseResponse(await postText2(webAppUrl, JSON.stringify(body)));
    }
    const api = {
      async fetchDump() {
        const data = await send({ action: "dump" });
        if (!Array.isArray(data.games)) {
          throw new Error("Sheet dump has no games array");
        }
        return { games: data.games, labelMap: data.labelMap ?? {} };
      },
      readRow: (appId, columns) => send({ action: "row", appId, columns }),
      readRowByNumber: (row, columns) => send({ action: "row", row, columns }),
      findRow: (appId) => send({ action: "find", appId }),
      readTagRules: async () => (await send({ action: "tagRules" })).tagRules,
      updateRow: (appId, values) => send({ action: "update", appId, values }),
      updateRowByNumber: (row, appId, values) => send({ action: "update", appId, values, row }),
      appendRow: (appId, values) => send({ action: "append", appId, values })
    };
    return api;
  }

  // ../tampermonkey-requests/src/storageKeys.ts
  var tokenKey = "sheetApiToken";
  var itadApiKeyKey = "itadApiKey";

  // ../tampermonkey-requests/src/setupPage.ts
  var setupPageUrl = "https://yifanchen99.github.io/game-watchlist-keeper/setup.html";
  var secretLabels = {
    [tokenKey]: "Sheet token",
    [itadApiKeyKey]: "ITAD key"
  };
  var setupPageIds = {
    save: "save",
    /** The list each installed script adds its status line to. */
    scripts: "scripts",
    /** Shown until a script adds its line. */
    noScripts: "no-scripts"
  };
  function statusOf(secrets) {
    return secrets.map((secret) => `${secretLabels[secret]}${GM_getValue(secret, "") ? "已存" : "未存"}`).join("、");
  }
  function runSetupPage(scriptName2, secrets, pageUrl = location.href) {
    const url = new URL(pageUrl);
    if (`${url.origin}${url.pathname}` !== setupPageUrl) {
      return false;
    }
    const list = document.getElementById(setupPageIds.scripts);
    const save = document.getElementById(setupPageIds.save);
    if (!list || !save) {
      console.warn(`${scriptName2}: the setup page has no #${setupPageIds.scripts} or #${setupPageIds.save}`);
      return true;
    }
    document.getElementById(setupPageIds.noScripts)?.remove();
    const line = document.createElement("li");
    line.textContent = `${scriptName2}：${statusOf(secrets)}`;
    list.append(line);
    save.addEventListener("click", () => {
      const inputs = secrets.flatMap((secret) => {
        const input = document.getElementById(secret);
        return input instanceof HTMLInputElement ? [{ secret, input }] : [];
      });
      for (const { secret, input } of inputs) {
        const value = input.value.trim();
        if (value) {
          GM_setValue(secret, value);
        }
      }
      line.textContent = `${scriptName2}：已儲存（${statusOf(secrets)}）`;
      setTimeout(() => {
        for (const { input } of inputs) {
          input.value = "";
        }
      });
    });
    return true;
  }

  // ../tampermonkey-requests/src/index.ts
  function storedSecret(storageKey, promptMessage) {
    return {
      get: () => {
        const saved = GM_getValue(storageKey, "");
        if (saved) {
          return saved;
        }
        const entered = window.prompt(promptMessage)?.trim();
        if (!entered) {
          return null;
        }
        GM_setValue(storageKey, entered);
        return entered;
      },
      forget: () => {
        GM_deleteValue(storageKey);
      }
    };
  }
  function request(details) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        ...details,
        headers: {
          ...details.headers,
          ...details.data === void 0 ? {} : { "Content-Type": "text/plain;charset=utf-8" }
        },
        onload: (response) => {
          if (response.status < 200 || response.status >= 300) {
            reject(new HttpStatusError(`Failed to ${details.method} ${details.url}: ${response.status}`, response.status));
            return;
          }
          resolve(response.responseText);
        },
        onerror: (error) => {
          reject(new Error(`Failed to ${details.method} ${details.url}: ${error.error}`));
        }
      });
    });
  }
  var fetchText = (url, headers) => request({ method: "GET", url, headers });
  var postText = (url, body) => request({ method: "POST", url, data: body });
  function createWithSheetApi(scriptName2) {
    const token = storedSecret(tokenKey, `${scriptName2}: 請輸入 Sheet API 的 token（Apps Script 的 API_TOKEN）`);
    return async (run) => {
      for (let attempt = 1; ; attempt++) {
        const saved = token.get();
        if (!saved) {
          throw new Error("沒有輸入 Sheet API 的 token");
        }
        try {
          return await run(createSheetApi({ webAppUrl: deployedWebAppUrl, token: saved, postText }));
        } catch (error) {
          if (!(error instanceof SheetApiUnauthorizedError)) {
            throw error;
          }
          token.forget();
          if (attempt >= 2) {
            throw error;
          }
        }
      }
    };
  }
  var refusedKeyStatuses = /* @__PURE__ */ new Set([401, 403]);
  function createItadApiKey(scriptName2) {
    const key = storedSecret(itadApiKeyKey, `${scriptName2}: 請輸入 IsThereAnyDeal 的 API key（最低off 用；取消的話只看 SteamDB 區塊）`);
    return {
      get: () => key.get() ?? void 0,
      forgetIfRefused: (error) => {
        const isRefused = error instanceof HttpStatusError && refusedKeyStatuses.has(error.status);
        if (isRefused) {
          key.forget();
        }
        return isRefused;
      }
    };
  }

  // ../game-record-writer/src/columns.ts
  var Column = {
    /** `=HYPERLINK("<store url>","<name>")`; the name may pack aliases separated by `/`. */
    name: "名稱",
    /** TWD, base game before discount. */
    originalPrice: "原價",
    lowestOff: "最低off",
    releaseDate: "上市",
    /** Positive review percent: an integer 0–100. */
    reviewScore: "評價度",
    updatedOn: "更新日",
    /** Computed by a sheet formula from 原價 and 最低off; never write it. */
    lowestPrice: "最低$",
    /** 1–5, `?` for a game not rated yet, or an owned mark. */
    wantLevel: "購買/期待度1~5",
    /** Hand-kept; read only: exactly `已有` marks an owned game, which the dump shows as e.g. `4-已有`. */
    anyDeal: "AnyDeal",
    /** The user's own filter tag categories, space-separated, from the tag rules (`matchTagRules`). */
    mode: "模式",
    /** Space-separated tags: the language mark, `Demo`, and any hand-written ones. */
    special: "特",
    /** `<features>。[<date>EA。]中位<n>H，PR84 <n>H。` plus any hand-written notes. */
    detail: "備註",
    /** The cuts of past sales, `, `-separated; waitlist-sale-recorder appends a Waitlist notification's. */
    sale: "特賣"
  };
  var todoPlaceholder = "TODO";
  var updatableColumns = /* @__PURE__ */ new Set([
    Column.originalPrice,
    Column.lowestOff,
    Column.releaseDate,
    Column.reviewScore,
    Column.updatedOn,
    Column.wantLevel,
    Column.mode,
    Column.special,
    Column.detail,
    Column.sale
  ]);

  // ../steam-info-scraper/src/urls.ts
  function storePageFetchUrl(appId) {
    return `${storePageUrl(appId)}?l=tchinese&cc=tw`;
  }
  var reviewSampleSize = 40;
  var reviewSampleMinimumRatio = 0.8;
  var reviewSampleQueries = [
    { filter: "all", dayRange: 30 },
    { filter: "all", dayRange: 365 },
    { filter: "recent" }
  ];
  var getAppReviewsUrl = "https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/";
  var reviewFilterValues = { all: 0, recent: 1 };
  var allReviewTypes = 0;
  var purchaseTypeValues = { steam: 0, all: 1 };
  var unfilteredReviewInput = {
    playtime_min_hours: 0,
    playtime_max_hours: 0,
    primarily_steam_deck: false
  };
  function reviewsUrl(input) {
    return `${getAppReviewsUrl}?input_json=${encodeURIComponent(JSON.stringify(input))}`;
  }
  function appReviewsUrl(appId, sampleQuery = reviewSampleQueries[0]) {
    return reviewsUrl({
      appid: appId,
      filter: reviewFilterValues[sampleQuery.filter],
      ...sampleQuery.filter === "all" ? { day_range: sampleQuery.dayRange } : {},
      ...unfilteredReviewInput,
      languages: ["all"],
      review_type: allReviewTypes,
      purchase_type: purchaseTypeValues.all,
      filter_offtopic_activity: false,
      use_review_quality: true,
      num_per_page: reviewSampleSize
    });
  }
  function reviewSummaryUrl(appId, purchaseType) {
    return reviewsUrl({
      appid: appId,
      filter: reviewFilterValues.all,
      ...unfilteredReviewInput,
      languages: ["all"],
      review_type: allReviewTypes,
      purchase_type: purchaseTypeValues[purchaseType],
      filter_offtopic_activity: true,
      num_per_page: 1
    });
  }

  // ../steam-info-scraper/src/releaseDate.ts
  var monthByName = {
    jan: 1,
    january: 1,
    feb: 2,
    february: 2,
    mar: 3,
    march: 3,
    apr: 4,
    april: 4,
    may: 5,
    jun: 6,
    june: 6,
    jul: 7,
    july: 7,
    aug: 8,
    august: 8,
    sep: 9,
    sept: 9,
    september: 9,
    oct: 10,
    october: 10,
    nov: 11,
    november: 11,
    dec: 12,
    december: 12
  };
  function calendarDate(year, month, day) {
    return month === void 0 ? null : { year: Number(year), month: Number(month), day: Number(day) };
  }
  function parseCalendarDate(text) {
    const numeric = /^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?$/.exec(text) ?? /^(\d{4})[-/]\s*(\d{1,2})[-/]\s*(\d{1,2})$/.exec(text);
    if (numeric) {
      return calendarDate(numeric[1], numeric[2], numeric[3]);
    }
    const dayFirst = /^(\d{1,2})\s+([A-Za-z]{3,})\s*,?\s*(\d{4})$/.exec(text);
    if (dayFirst) {
      return calendarDate(dayFirst[3], monthByName[dayFirst[2].toLowerCase()], dayFirst[1]);
    }
    const monthFirst = /^([A-Za-z]{3,})\s+(\d{1,2})\s*,?\s*(\d{4})$/.exec(text);
    if (monthFirst) {
      return calendarDate(monthFirst[3], monthByName[monthFirst[1].toLowerCase()], monthFirst[2]);
    }
    return null;
  }
  function parseReleaseDate(text) {
    const trimmed = text.trim();
    return { text: trimmed, date: parseCalendarDate(trimmed) };
  }

  // ../steam-info-scraper/src/storePage.ts
  function textOf(element) {
    const value = element?.textContent?.replace(/\s+/g, " ").trim();
    return value === void 0 || value === "" ? null : value;
  }
  var demoSelector = ".demo_above_purchase, #demoGameBtn, .download_demo_button";
  var purchaseBlockSelector = ".game_area_purchase_game:not(.game_area_purchase_game_dropdown_subscription):not(.demo_above_purchase)";
  var blockPriceSelector = ".game_purchase_action .discount_original_price, .game_purchase_action .game_purchase_price";
  function parseOriginalPrice(doc, name) {
    const blocks = Array.from(doc.querySelectorAll(purchaseBlockSelector), (block) => ({
      // Drop the verb: `購買 `, `預購 `, …
      title: textOf(block.querySelector(".title"))?.replace(/^\S+\s+/, ""),
      priceText: textOf(block.querySelector(blockPriceSelector))
    })).filter((block) => block.priceText !== null);
    const priceText = (blocks.find((block) => name !== null && block.title === name) ?? blocks[0])?.priceText;
    if (!priceText) {
      return null;
    }
    if (/free|免費/i.test(priceText)) {
      return 0;
    }
    const digits = priceText.replace(/[^\d.]/g, "");
    const price = Number(digits);
    return digits && Number.isFinite(price) ? price : null;
  }
  function findReleaseDate(doc) {
    const dateText = textOf(doc.querySelector(".release_date .date")) ?? textOf(doc.querySelector(".game_area_release_date .date")) ?? doc.querySelector('[itemprop="datePublished"]')?.getAttribute("content");
    return dateText ? parseReleaseDate(dateText) : null;
  }
  function parseInterfaceLanguages(doc) {
    const table = doc.querySelector("#languageTable");
    if (!table) {
      return null;
    }
    const supported = [];
    for (const nameCell of table.querySelectorAll("tr > td:first-child")) {
      const name = textOf(nameCell);
      if (name && nameCell.nextElementSibling?.textContent?.includes("✔")) {
        supported.push(name);
      }
    }
    return supported;
  }
  function isDelisted(doc) {
    return textOf(doc.querySelector("#purchase_note"))?.includes("不再於 Steam 商店中提供") ?? false;
  }
  function textsOf(doc, selector) {
    const texts = Array.from(doc.querySelectorAll(selector), textOf).filter((text) => text !== null);
    return [...new Set(texts)];
  }
  function matchesFetchedStorePage(doc) {
    if (doc.documentElement.lang.toLowerCase() !== "zh-tw") {
      return false;
    }
    const currency = doc.querySelector('meta[itemprop="priceCurrency"]')?.getAttribute("content");
    return currency === "TWD" || currency == null && parseOriginalPrice(doc, null) === null;
  }
  function parseStorePage(doc) {
    const name = textOf(doc.querySelector(".apphub_AppName"));
    return {
      name,
      originalPrice: parseOriginalPrice(doc, name),
      releaseDate: findReleaseDate(doc),
      isEarlyAccess: doc.querySelector(".early_access_header") !== null,
      hasDemo: doc.querySelector(demoSelector) !== null,
      interfaceLanguages: parseInterfaceLanguages(doc),
      tags: textsOf(doc, ".popular_tags a.app_tag"),
      categories: textsOf(doc, "#category_block a.game_area_details_specs_ctn .label"),
      genres: textsOf(doc, '#genresAndManufacturer a[href*="/genre/"]'),
      isDelisted: isDelisted(doc)
    };
  }

  // ../steam-info-scraper/src/appReviews.ts
  function parseResponse2(json) {
    const { response } = JSON.parse(json);
    if (!response.query_summary) {
      throw new Error("GetAppReviews returned no query_summary");
    }
    return { query_summary: response.query_summary, reviews: response.reviews ?? [] };
  }
  function parseReviewSummary(json) {
    const { query_summary: summary } = parseResponse2(json);
    return { totalPositive: summary.total_positive, totalReviews: summary.total_reviews };
  }
  function parseReviewSample(json) {
    return parseResponse2(json).reviews.map((review) => review.author.playtime_forever);
  }

  // ../steam-info-scraper/src/steamDb.ts
  var steamDbPricesSelector = ".steamdb_prices_top";
  function parseSteamDbPrices(text) {
    const matched = /\$\s*([\d,]+(?:\.\d+)?)/.exec(text);
    return { lowestPrice: matched ? Number(matched[1].replace(/,/g, "")) : null };
  }
  function readSteamDbPrices(doc) {
    const text = doc.querySelector(steamDbPricesSelector)?.textContent;
    return typeof text === "string" ? parseSteamDbPrices(text) : null;
  }

  // ../steam-info-scraper/src/snapshot.ts
  var parseWithDomParser = (html) => new DOMParser().parseFromString(html, "text/html");
  async function fetchPlaytimeSample(appId, fetchText2) {
    let sample = [];
    for (const sampleQuery of reviewSampleQueries) {
      const minutes = parseReviewSample(await fetchText2(appReviewsUrl(appId, sampleQuery)));
      if (minutes.length > sample.length) {
        sample = minutes;
      }
      if (sample.length >= reviewSampleSize * reviewSampleMinimumRatio) {
        break;
      }
    }
    return sample;
  }
  async function fetchSteamSnapshot(appId, fetchText2, parseHtml = parseWithDomParser, openPage) {
    const pagePromise = openPage && matchesFetchedStorePage(openPage) ? Promise.resolve(parseStorePage(openPage)) : fetchText2(storePageFetchUrl(appId)).then((html) => parseStorePage(parseHtml(html)));
    const summaryPromise = pagePromise.then(async (page2) => parseReviewSummary(await fetchText2(reviewSummaryUrl(appId, page2.originalPrice === 0 ? "all" : "steam"))));
    const [page, summary, playtimeMinutes] = await Promise.all([
      pagePromise,
      summaryPromise,
      fetchPlaytimeSample(appId, fetchText2)
    ]);
    return { page, reviews: { ...summary, playtimeMinutes } };
  }

  // ../steam-info-scraper/src/itad.ts
  var itadSteamShopId = 61;
  var itadApiUrl = "https://api.isthereanydeal.com";
  var itadHistorySince = "2010-01-01T00:00:00Z";
  function itadApiKeyHeaders(apiKey) {
    return { "ITAD-API-Key": apiKey };
  }
  function itadLookupUrl(appId) {
    return `${itadApiUrl}/games/lookup/v1?appid=${appId}`;
  }
  function itadHistoryUrl(gameId) {
    const query = new URLSearchParams({ id: gameId, country: "TW", shops: String(itadSteamShopId), since: itadHistorySince });
    return `${itadApiUrl}/games/history/v2?${query}`;
  }
  function parseItadLookup(json) {
    const data = JSON.parse(json);
    return data.found && data.game ? data.game.id : null;
  }
  function parseItadHistory(json) {
    return JSON.parse(json).map((record) => ({
      time: new Date(record.timestamp),
      price: record.deal.price.amount,
      regular: record.deal.regular.amount
    }));
  }
  async function fetchItadPriceHistory(appId, fetchText2, apiKey) {
    const headers = itadApiKeyHeaders(apiKey);
    const gameId = parseItadLookup(await fetchText2(itadLookupUrl(appId), headers));
    return gameId === null ? null : parseItadHistory(await fetchText2(itadHistoryUrl(gameId), headers));
  }

  // ../game-record-writer/src/date.ts
  function formatSheetDate(date) {
    return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
  }
  function formatReleaseDate({ text, date }) {
    return date ? `${date.year}/${date.month}/${date.day}` : text;
  }
  function parseSheetDate(value) {
    const text = String(value).trim();
    const date = parseReleaseDate(text).date;
    if (date) {
      return new Date(date.year, date.month - 1, date.day);
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(text)) {
      const parsed = new Date(text);
      if (!Number.isNaN(parsed.getTime())) {
        return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
      }
    }
    return null;
  }

  // ../game-record-writer/src/playtime.ts
  var playtimePercentRank = 84;
  function computePlaytimeStats(minutes) {
    const hours = minutes.map((value) => value / 60).sort((a, b) => a - b);
    if (!hours.length) {
      return { medianHours: null, percentRankHours: null };
    }
    const half = Math.floor(hours.length / 2);
    const median = hours.length % 2 ? hours[half] : (hours[half - 1] + hours[half]) / 2;
    const reviewersBelow = Math.ceil(hours.length * playtimePercentRank / 100);
    return {
      medianHours: Math.round(median),
      percentRankHours: reviewersBelow < hours.length ? Math.round(hours[reviewersBelow]) : null
    };
  }

  // ../game-record-writer/src/detail.ts
  var playtimePattern = /中位[^，。]*，(?:3rd\.高|PR\d+ )[^。]*。/;
  var earlyAccessMark = "EA";
  var endsWithFullWidthSymbol = /[\u3000-\u303F\uFF01-\uFF0F\uFF1A-\uFF20\uFF3B-\uFF40\uFF5B-\uFF65]$/;
  function formatPlaytime(stats) {
    return `中位${stats.medianHours ?? "-"}H，PR${playtimePercentRank} ${stats.percentRankHours ?? "-"}H。`;
  }
  function formatEarlyAccessDate(releaseDate) {
    if (!releaseDate?.date) {
      return releaseDate?.text ?? "";
    }
    const pad = (value) => String(value).padStart(2, "0");
    return `${pad(releaseDate.date.year % 100)}/${pad(releaseDate.date.month)}`;
  }
  function formatEarlyAccess(page) {
    return page.isEarlyAccess ? `${formatEarlyAccessDate(page.releaseDate)}EA。` : "";
  }
  function buildDetail(page, playtime, features = []) {
    const description = `${features.length > 0 ? features.join(" ") : todoPlaceholder}。`;
    return `${description}${formatEarlyAccess(page)}${formatPlaytime(playtime)}`;
  }
  function prependFeatures(detail, features) {
    return features.length > 0 ? `${features.join(" ")}。${detail}` : detail;
  }
  function extractPlaytime(detail) {
    return playtimePattern.exec(detail)?.[0] ?? null;
  }
  function mergeDetail(oldDetail, page, playtime) {
    const earlyAccess = oldDetail.includes(earlyAccessMark) ? "" : formatEarlyAccess(page);
    const fresh = `${earlyAccess}${formatPlaytime(playtime)}`;
    return playtimePattern.test(oldDetail) ? oldDetail.replace(playtimePattern, fresh) : `${oldDetail}${oldDetail && !endsWithFullWidthSymbol.test(oldDetail) ? "。" : ""}${fresh}`;
  }

  // ../game-record-writer/src/special.ts
  var preferredLanguages = [
    ["繁體中文", "繁"],
    ["簡體中文", "簡"],
    ["英文", "英"]
  ];
  var noLanguageMark = "X";
  var unknownLanguageMark = "!";
  var demoTag = "Demo";
  function languageRank(language) {
    const preferred = preferredLanguages.findIndex(([, mark]) => mark === language);
    if (preferred >= 0) return preferred;
    if (language === noLanguageMark || language === "無") return preferredLanguages.length + 1;
    if (language === unknownLanguageMark) return preferredLanguages.length + 2;
    return preferredLanguages.length;
  }
  function languageMark(interfaceLanguages) {
    if (!interfaceLanguages) {
      return null;
    }
    return preferredLanguages.find(([language]) => interfaceLanguages.includes(language))?.[1] ?? noLanguageMark;
  }
  function mergeSpecial(oldSpecial, page) {
    const oldLanguage = oldSpecial.split(/\s+/).filter((token) => token && token !== demoTag).join(" ");
    const mark = languageMark(page.interfaceLanguages);
    let language;
    if (!oldLanguage) {
      language = mark ?? unknownLanguageMark;
    } else if (mark !== null && languageRank(mark) < languageRank(oldLanguage)) {
      language = mark;
    } else {
      language = oldLanguage;
    }
    return page.hasDemo ? `${language} ${demoTag}` : language;
  }

  // ../game-record-writer/src/refresh.ts
  function formatChange({ column, oldValue, newValue, delta }) {
    const unit = column === Column.releaseDate ? " 天" : "";
    const signed = delta === null ? "" : `（${delta > 0 ? "+" : ""}${delta}${unit}）`;
    return `${column} ${oldValue ?? "（無）"} → ${newValue}${signed}`;
  }
  var refreshReadColumns = [
    Column.originalPrice,
    Column.lowestOff,
    Column.releaseDate,
    Column.reviewScore,
    Column.mode,
    Column.special,
    Column.detail
  ];
  var unknownPricePlaceholder = 1e4;
  var delistedMark = "-";
  var msPerDay = 24 * 60 * 60 * 1e3;
  function reviewScore({ totalPositive, totalReviews }) {
    return totalReviews > 0 ? Math.floor(totalPositive / totalReviews * 100) : null;
  }
  var unreliableScorePrefix = "!";
  function markOutdated(oldValue) {
    const old = String(oldValue ?? "").trim();
    return /^\d+$/.test(old) ? `${unreliableScorePrefix}${old}` : null;
  }
  var minReviews = 50;
  var minReviewsAfterAYear = 100;
  function isAYearOld(releaseDate, today) {
    const date = releaseDate?.date;
    return !!date && new Date(date.year + 1, date.month - 1, date.day) <= today;
  }
  function planReviewScore(reviews, releaseDate, oldValue, today) {
    const score = reviewScore(reviews);
    if (score === null) {
      return markOutdated(oldValue);
    }
    const required = isAYearOld(releaseDate, today) ? minReviewsAfterAYear : minReviews;
    return reviews.totalReviews < required ? `${unreliableScorePrefix}${score}` : score;
  }
  function isBlank(value) {
    return value === void 0 || String(value).trim() === "";
  }
  function isModeBlank(oldRow) {
    return isBlank(oldRow[Column.mode]);
  }
  function priceChange(oldValue, newValue) {
    if (isBlank(oldValue)) {
      return null;
    }
    const digits = String(oldValue).replace(/[^\d.]/g, "");
    const oldPrice = digits ? Number(digits) : NaN;
    if (oldPrice === newValue || oldPrice === unknownPricePlaceholder) {
      return null;
    }
    const delta = Number.isFinite(oldPrice) ? Math.round((newValue - oldPrice) * 100) / 100 : null;
    return { column: Column.originalPrice, oldValue, newValue, delta };
  }
  var maxUnreportedReviewScoreShift = 5;
  function reviewScoreNumber(value) {
    const match = /^!?(\d+)$/.exec(String(value ?? "").trim());
    return match ? Number(match[1]) : null;
  }
  function reviewScoreChange(oldValue, newValue) {
    const oldScore = reviewScoreNumber(oldValue);
    const newScore = reviewScoreNumber(newValue);
    if (oldScore === null || newScore === null) {
      return null;
    }
    const delta = newScore - oldScore;
    return Math.abs(delta) <= maxUnreportedReviewScoreShift ? null : { column: Column.reviewScore, oldValue: oldValue ?? null, newValue, delta };
  }
  var maxUnreportedReleaseShiftDays = 30;
  function releaseDateChange(oldValue, newValue) {
    if (isBlank(oldValue)) {
      return null;
    }
    const oldDate = parseSheetDate(oldValue);
    const newDate = parseSheetDate(newValue);
    if (oldDate && newDate) {
      const delta = Math.round((newDate.getTime() - oldDate.getTime()) / msPerDay);
      return Math.abs(delta) <= maxUnreportedReleaseShiftDays ? null : { column: Column.releaseDate, oldValue, newValue, delta };
    }
    return String(oldValue).trim() === newValue ? null : { column: Column.releaseDate, oldValue, newValue, delta: null };
  }
  function specialChange(oldValue, newValue) {
    if (isBlank(oldValue) || String(oldValue).trim() === newValue) {
      return null;
    }
    return { column: Column.special, oldValue, newValue, delta: null };
  }
  function detailChange(oldValue, newValue) {
    if (isBlank(oldValue)) {
      return null;
    }
    const oldPlaytime = extractPlaytime(String(oldValue));
    const newPlaytime = extractPlaytime(newValue);
    if (newPlaytime === null || oldPlaytime === newPlaytime) {
      return null;
    }
    return { column: Column.detail, oldValue: oldPlaytime, newValue: newPlaytime, delta: null };
  }
  function delistedChange(oldValue) {
    const old = String(oldValue ?? "").trim();
    if (old === "" || old === delistedMark || Number(old) === unknownPricePlaceholder) {
      return null;
    }
    return { column: Column.originalPrice, oldValue: oldValue ?? null, newValue: delistedMark, delta: null };
  }
  function formatPrice(price) {
    return Math.round(price);
  }
  function planRefresh(snapshot, oldRow, today, options = {}) {
    const { page, reviews } = snapshot;
    const playtime = computePlaytimeStats(reviews.playtimeMinutes);
    const updates = {};
    const changes = [];
    if (page.isDelisted) {
      updates[Column.originalPrice] = delistedMark;
      const change = delistedChange(oldRow[Column.originalPrice]);
      if (change) changes.push(change);
    } else if (page.originalPrice !== null) {
      const price = formatPrice(page.originalPrice);
      updates[Column.originalPrice] = price;
      const change = priceChange(oldRow[Column.originalPrice], price);
      if (change) changes.push(change);
    }
    const score = planReviewScore(reviews, page.releaseDate, oldRow[Column.reviewScore], today);
    if (score !== null) {
      const change = reviewScoreChange(oldRow[Column.reviewScore], score);
      if (change) changes.push(change);
    }
    if (options.lowestOff != null) {
      updates[Column.lowestOff] = options.lowestOff;
    }
    if (page.releaseDate !== null) {
      const releaseDate = formatReleaseDate(page.releaseDate);
      updates[Column.releaseDate] = releaseDate;
      const change = releaseDateChange(oldRow[Column.releaseDate], releaseDate);
      if (change) changes.push(change);
    }
    if (score !== null) {
      updates[Column.reviewScore] = score;
    }
    updates[Column.updatedOn] = formatSheetDate(today);
    const tagMatch = isModeBlank(oldRow) ? options.tagMatch : void 0;
    if (tagMatch) {
      const outputs = tagMatch[Column.mode];
      const mode = outputs.length > 0 ? outputs.join(" ") : todoPlaceholder;
      updates[Column.mode] = mode;
      changes.push({ column: Column.mode, oldValue: null, newValue: mode, delta: null });
    }
    const oldSpecial = oldRow[Column.special];
    const special = mergeSpecial(String(oldSpecial ?? ""), page);
    updates[Column.special] = special;
    const oldDetail = oldRow[Column.detail];
    const features = tagMatch?.[Column.detail] ?? [];
    const detail = isBlank(oldDetail) ? buildDetail(page, playtime, features) : prependFeatures(mergeDetail(String(oldDetail).trim(), page, playtime), features);
    updates[Column.detail] = detail;
    for (const change of [specialChange(oldSpecial, special), detailChange(oldDetail, detail)]) {
      if (change) changes.push(change);
    }
    return { updates, changes };
  }

  // ../game-record-writer/src/lowestOff.ts
  var defaultLowestOff = 0;
  var freeLowestOff = 100;
  var recentLowestPriceMonths = 30;
  var keptLowestPriceMonths = 60;
  var releaseRecordedWithinDays = 30;
  function monthsBefore(today, months) {
    return new Date(today.getFullYear(), today.getMonth() - months, today.getDate());
  }
  function offOf(lowestPrice, originalPrice) {
    return Math.max(0, Math.round((1 - lowestPrice / originalPrice) * 100));
  }
  function lowestRecordSince(history, since) {
    const inEffectAtStart = history.findIndex((record) => record.time <= since);
    const records = inEffectAtStart === -1 ? history : history.slice(0, inEffectAtStart + 1);
    return records.reduce((lowest, record) => lowest === null || record.price < lowest.price ? record : lowest, null);
  }
  function coversMonths(history, months, page, today) {
    const first = history.at(-1);
    if (!first) {
      return false;
    }
    const release = page.releaseDate?.date;
    const recordedAfterRelease = release ? first.time <= new Date(release.year, release.month - 1, release.day + releaseRecordedWithinDays) : false;
    return first.time <= monthsBefore(today, months) || recordedAfterRelease;
  }
  function planFreshLowestOff(originalPrice, { itadHistory, steamDb }, today) {
    const steamDbPrice = steamDb?.lowestPrice ?? null;
    const itadLowest = itadHistory && lowestRecordSince(itadHistory, monthsBefore(today, recentLowestPriceMonths));
    if (itadHistory && itadLowest) {
      const price = formatPrice(originalPrice);
      const lowest = formatPrice(itadLowest.price);
      const regularThen = formatPrice(itadLowest.regular);
      const regularNow = formatPrice(itadHistory[0].regular);
      const doubts = [];
      if (steamDbPrice !== null && steamDbPrice < itadLowest.price) {
        doubts.push(`SteamDB 區塊的最低價 ${formatPrice(steamDbPrice)} 比 ITAD 近 2.5 年的 ${lowest} 低`);
      }
      if (price > regularThen) {
        doubts.push(`ITAD 的最低價 ${lowest} 是原價 ${regularThen} 時的價格，之後漲到 ${price}`);
      }
      if (price !== regularNow) {
        doubts.push(`ITAD 現在的原價是 ${regularNow}，不是商店頁的 ${price}，可能追蹤別的方案`);
      }
      return { off: offOf(itadLowest.price, originalPrice), lowestPrice: itadLowest.price, isDoubtful: doubts.length > 0, doubts };
    }
    return steamDbPrice === null ? null : { off: offOf(steamDbPrice, originalPrice), lowestPrice: steamDbPrice, isDoubtful: true, doubts: [] };
  }
  function oldLowestPrice(oldRow) {
    const oldPrice = Number(String(oldRow[Column.originalPrice] ?? "").trim() || NaN);
    const oldOff = /^!?(\d+)$/.exec(String(oldRow[Column.lowestOff] ?? "").trim())?.[1];
    if (!Number.isFinite(oldPrice) || oldPrice <= 0 || oldPrice === unknownPricePlaceholder || oldOff === void 0) {
      return null;
    }
    const off = Number(oldOff);
    return { price: oldPrice * (1 - off / 100), highest: oldPrice * (1 - (off - 0.5) / 100), originalPrice: oldPrice, off };
  }
  var plainPlan = (cell) => ({ cell, doubts: [] });
  var freshPlan = ({ off, isDoubtful, doubts }) => ({ cell: isDoubtful ? `${unreliableScorePrefix}${off}` : off, doubts });
  function planLowestOff(page, sources, oldRow, today) {
    if (page.isDelisted) {
      return plainPlan(delistedMark);
    }
    const { originalPrice } = page;
    if (originalPrice === 0) {
      return plainPlan(freeLowestOff);
    }
    const fresh = originalPrice === null ? null : planFreshLowestOff(originalPrice, sources, today);
    if (oldRow === null) {
      return originalPrice === null ? plainPlan(null) : fresh ? freshPlan(fresh) : plainPlan(defaultLowestOff);
    }
    if (originalPrice === null || fresh === null) {
      return plainPlan(markOutdated(oldRow[Column.lowestOff]));
    }
    const old = oldLowestPrice(oldRow);
    if (old === null || old.highest >= fresh.lowestPrice) {
      return freshPlan(fresh);
    }
    const { itadHistory } = sources;
    const keptLowest = itadHistory && lowestRecordSince(itadHistory, monthsBefore(today, keptLowestPriceMonths));
    const isCovered = !!itadHistory && coversMonths(itadHistory, keptLowestPriceMonths, page, today);
    if (isCovered && keptLowest && keptLowest.price > old.highest) {
      return freshPlan(fresh);
    }
    const why = !itadHistory?.length ? "沒有 ITAD 的紀錄可以排除它" : isCovered && keptLowest ? `ITAD 5 年內有到 ${formatPrice(keptLowest.price)}` : "ITAD 的紀錄不到 5 年，無法排除它";
    const oldOne = `舊值 ${old.off}（原價 ${formatPrice(old.originalPrice)} 時約 ${formatPrice(old.price)}）`;
    return {
      cell: `${unreliableScorePrefix}${offOf(old.price, originalPrice)}`,
      doubts: [`保留${oldOne}，比新的最低價 ${formatPrice(fresh.lowestPrice)} 低，${why}`]
    };
  }

  // ../game-record-writer/src/newRow.ts
  var noTagMatch = { [Column.mode]: [], [Column.detail]: [] };
  var unratedWantLevel = "?";
  function buildNameFormula(appId, name) {
    const quote = (text) => `"${text.replace(/"/g, '""')}"`;
    return `=HYPERLINK(${quote(storePageUrl(appId))},${quote(name)})`;
  }
  var MissingValueError = class extends Error {
    constructor(column) {
      super(`商店頁讀不到「${column}」，沒有新增。`);
      this.column = column;
      this.name = "MissingValueError";
    }
  };
  function planNewRow({ appId, snapshot, lowestOff, today, tagMatch }) {
    const { name, releaseDate } = snapshot.page;
    if (name === null) {
      throw new MissingValueError(Column.name);
    }
    if (releaseDate === null) {
      throw new MissingValueError(Column.releaseDate);
    }
    return {
      [Column.name]: buildNameFormula(appId, name),
      [Column.originalPrice]: unknownPricePlaceholder,
      ...planRefresh(snapshot, {}, today, { lowestOff, tagMatch: tagMatch ?? noTagMatch }).updates,
      [Column.wantLevel]: unratedWantLevel
    };
  }

  // ../game-record-writer/src/tagRules.ts
  var tagRulesWorksheetId = 143895865;
  var TagRuleColumn = {
    /** What a matching rule writes. */
    output: "輸出",
    /** `模式` or `備註`. */
    target: "目標欄",
    /** Keywords, each equal to a whole user tag. */
    userTags: "User Tags",
    /** Keywords, each found anywhere in a category, e.g. `分割螢幕` in `共享 / 分割螢幕合作`. */
    categories: "Categories",
    /** Keywords, each equal to a whole genre. */
    genres: "Genres",
    /**
     * Optional. Outputs of the same target column this rule takes out when it matches, whatever
     * other rules matched them.
     */
    excludedOutputs: "排除輸出"
  };
  var optionalColumns = /* @__PURE__ */ new Set([TagRuleColumn.excludedOutputs]);
  var keywordSeparator = "、";
  var targets = [Column.mode, Column.detail];
  function splitKeywords(cell) {
    return (cell ?? "").split(keywordSeparator).map((keyword) => keyword.trim()).filter(Boolean);
  }
  function parseTagRules(cells) {
    if (cells === null) {
      return { rules: [], problems: [`Sheet 沒有標籤規則的分頁（gid ${tagRulesWorksheetId}），模式和遊戲特點寫 TODO。`] };
    }
    const [header = [], ...rows] = cells;
    const index = new Map(header.map((name, column) => [name.trim(), column]));
    const missing = Object.values(TagRuleColumn).filter((name) => !index.has(name) && !optionalColumns.has(name));
    if (missing.length > 0) {
      return { rules: [], problems: [`標籤規則分頁沒有${missing.map((name) => `「${name}」`).join("")}欄，模式和遊戲特點寫 TODO。`] };
    }
    const cell = (row, name) => {
      const column = index.get(name);
      return column === void 0 ? "" : row[column]?.trim() ?? "";
    };
    const rules = [];
    const problems = [];
    const seen = /* @__PURE__ */ new Set();
    const blank = rows.findIndex((cells2) => cells2.every((value) => value.trim() === ""));
    rows.slice(0, blank === -1 ? rows.length : blank).forEach((cells2, offset) => {
      const row = offset + 2;
      const where = `標籤規則第 ${row} 列`;
      const output = cell(cells2, TagRuleColumn.output);
      const target = cell(cells2, TagRuleColumn.target);
      const rule = {
        row,
        output,
        target,
        userTags: splitKeywords(cell(cells2, TagRuleColumn.userTags)),
        categories: splitKeywords(cell(cells2, TagRuleColumn.categories)),
        genres: splitKeywords(cell(cells2, TagRuleColumn.genres)),
        excludedOutputs: splitKeywords(cell(cells2, TagRuleColumn.excludedOutputs))
      };
      if (!targets.includes(target)) {
        problems.push(`${where}的目標欄「${target}」不是${targets.map((name) => `「${name}」`).join("或")}，略過。`);
        return;
      }
      if (output === "") {
        problems.push(`${where}沒有輸出，略過。`);
        return;
      }
      if (rule.userTags.length + rule.categories.length + rule.genres.length === 0) {
        problems.push(`${where}沒有關鍵字，略過。`);
        return;
      }
      const key = `${target}
${output}`;
      if (seen.has(key)) {
        problems.push(`${where}：${target}的「${output}」不只一列，順序看先對到的那列，建議合併成一列。`);
      }
      seen.add(key);
      rules.push(rule);
    });
    for (const rule of rules) {
      for (const excluded of rule.excludedOutputs) {
        if (!seen.has(`${rule.target}
${excluded}`)) {
          problems.push(`標籤規則第 ${rule.row} 列排除的「${excluded}」不是${rule.target}的任何輸出，不會有作用。`);
        }
      }
    }
    return { rules, problems };
  }
  function matches(rule, page) {
    return rule.userTags.some((keyword) => page.tags.includes(keyword)) || rule.genres.some((keyword) => page.genres.includes(keyword)) || rule.categories.some((keyword) => page.categories.some((category) => category.includes(keyword)));
  }
  function matchTagRules(rules, page) {
    const match = { [Column.mode]: [], [Column.detail]: [] };
    const excluded = { [Column.mode]: /* @__PURE__ */ new Set(), [Column.detail]: /* @__PURE__ */ new Set() };
    for (const rule of rules) {
      if (!matches(rule, page)) {
        continue;
      }
      const outputs = match[rule.target];
      if (!outputs.includes(rule.output)) {
        outputs.push(rule.output);
      }
      for (const output of rule.excludedOutputs) {
        excluded[rule.target].add(output);
      }
    }
    return {
      [Column.mode]: match[Column.mode].filter((output) => !excluded[Column.mode].has(output)),
      [Column.detail]: match[Column.detail].filter((output) => !excluded[Column.detail].has(output))
    };
  }

  // ../game-record-writer/src/flows.ts
  function sheetApiRowStore(api) {
    return {
      read: async (appId, columns) => (await api.readRow(appId, columns)).values,
      write: async (appId, values) => {
        await api.updateRow(appId, values);
      },
      append: async (appId, values) => {
        await api.appendRow(appId, values);
      },
      readTagRules: () => api.readTagRules()
    };
  }
  async function fetchItad(appId, deps) {
    if (deps.itadApiKey === void 0) {
      return { itadHistory: null, itadError: null };
    }
    try {
      return { itadHistory: await fetchItadPriceHistory(appId, deps.fetchText, deps.itadApiKey), itadError: null };
    } catch (error) {
      return { itadHistory: null, itadError: error instanceof Error ? error : new Error(String(error)) };
    }
  }
  function formatNoItadNote({ itadHistory, itadError }, { action, hasItadApiKey, isItadApiKeyRefused, hasSteamDb }) {
    if (itadHistory !== null && itadHistory.length > 0) {
      return null;
    }
    const reason = isItadApiKeyRefused ? "ITAD 拒絕了 API key（下次會重新詢問）" : itadError ? `ITAD 沒有回應（${itadError.message}）` : itadHistory ? "ITAD 沒有這個遊戲在 Steam TW 的價格紀錄" : hasItadApiKey ? "ITAD 沒有這個遊戲" : "沒有 ITAD 的 API key";
    if (hasSteamDb) {
      return `${reason}，最低off 只看 SteamDB 區塊，前面加上 !。`;
    }
    return action === "add" ? `${reason}，也沒有 SteamDB 區塊，最低off 寫 ${defaultLowestOff}。` : `${reason}，也沒有 SteamDB 區塊，最低off 沒有更新（原本是數字的話前面加上 !，表示可能過時）。`;
  }
  function formatLowestOffNotes(outcome, context) {
    const noItad = formatNoItadNote(outcome, context);
    const doubts = outcome.lowestOffDoubts.length === 0 ? null : `最低off 加上 !：${outcome.lowestOffDoubts.join("；")}。`;
    return [noItad, doubts].filter((note) => note !== null);
  }
  async function readOldRow(appId, store) {
    const oldRow = await store.read(appId, refreshReadColumns);
    return { oldRow, tagRules: isModeBlank(oldRow) ? parseTagRules(await store.readTagRules()) : null };
  }
  async function refreshGame(appId, deps) {
    const [snapshot, { oldRow, tagRules }, itad] = await Promise.all([
      fetchSteamSnapshot(appId, deps.fetchText, deps.parseHtml, deps.openStorePage),
      readOldRow(appId, deps.store),
      fetchItad(appId, deps)
    ]);
    const today = deps.now?.() ?? /* @__PURE__ */ new Date();
    const lowestOff = planLowestOff(snapshot.page, { itadHistory: itad.itadHistory, steamDb: deps.steamDb ?? null }, oldRow, today);
    const plan = planRefresh(snapshot, oldRow, today, {
      lowestOff: lowestOff.cell,
      ...tagRules && { tagMatch: matchTagRules(tagRules.rules, snapshot.page) }
    });
    await deps.store.write(appId, plan.updates);
    return { ...plan, ...itad, lowestOffDoubts: lowestOff.doubts, tagRuleProblems: tagRules?.problems ?? [] };
  }
  async function addGame(appId, deps) {
    const [snapshot, itad] = await Promise.all([
      fetchSteamSnapshot(appId, deps.fetchText, deps.parseHtml, deps.openStorePage),
      fetchItad(appId, deps)
    ]);
    const today = deps.now?.() ?? /* @__PURE__ */ new Date();
    const lowestOff = planLowestOff(snapshot.page, { itadHistory: itad.itadHistory, steamDb: deps.steamDb ?? null }, null, today);
    const tagMatch = matchTagRules(deps.tagRules ?? [], snapshot.page);
    const row = planNewRow({ appId, snapshot, lowestOff: lowestOff.cell, today, tagMatch });
    await deps.store.append(appId, row);
    return { row, ...itad, lowestOffDoubts: lowestOff.doubts };
  }
  async function fetchPlaytime(appId, fetchText2) {
    return formatPlaytime(computePlaytimeStats(await fetchPlaytimeSample(appId, fetchText2)));
  }

  // src/tampermonkey.ts
  var scriptName = "Steam Sheet Writer";
  var withApi = createWithSheetApi(scriptName);
  var itadApiKey = createItadApiKey(scriptName);
  function copyText(text) {
    GM_setClipboard(text, "text");
  }

  // src/panel.ts
  var labels = {
    checking: "查詢 Sheet…",
    add: "＋ 新增",
    update: "⭳ 更新",
    busy: "",
    error: "重試"
  };
  var playtimeLabel = "時長";
  var messageLifetimeMs = 6e4;
  var StatusLine = class {
    /** @param name Set as `data-status`, telling the lines apart. */
    constructor(name) {
      this.element = document.createElement("div");
      this.element.dataset.status = name;
      Object.assign(this.element.style, {
        maxWidth: "320px",
        padding: "2px 6px",
        whiteSpace: "pre-line",
        textAlign: "right",
        fontSize: "12px",
        color: "#fff",
        background: "rgba(0, 0, 0, 0.7)",
        borderRadius: "3px",
        cursor: "pointer"
      });
      this.element.title = "點一下關閉";
      this.element.addEventListener("click", () => {
        this.show("", false);
      });
      this.show("", false);
    }
    /**
     * @param message `''` hides the line.
     * @param persist Keep the message until clicked instead of hiding it after a minute.
     */
    show(message, persist) {
      clearTimeout(this.hideTimer);
      this.element.textContent = message;
      this.element.style.display = message ? "" : "none";
      if (message && !persist) {
        this.hideTimer = setTimeout(() => {
          this.show("", false);
        }, messageLifetimeMs);
      }
    }
  };
  var Panel = class {
    /**
     * @param onClick The sheet button: add, update or retry.
     * @param onPlaytime The playtime button; works whatever the sheet button's state.
     */
    constructor(onClick, onPlaytime) {
      this.button = document.createElement("button");
      this.playtimeButton = document.createElement("button");
      this.status = new StatusLine("sheet");
      this.playtimeStatus = new StatusLine("playtime");
      const area = document.createElement("div");
      area.id = "EkkoSteamSheetWriter";
      Object.assign(area.style, {
        position: "fixed",
        right: "25px",
        top: "20px",
        zIndex: "50",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: "4px"
      });
      const buttons = document.createElement("div");
      Object.assign(buttons.style, { display: "flex", gap: "6px" });
      Object.assign(this.button.style, { height: "32px", minWidth: "86px", padding: "0 12px", cursor: "pointer" });
      Object.assign(this.playtimeButton.style, { height: "32px", minWidth: "48px", padding: "0 6px", cursor: "pointer" });
      this.playtimeButton.textContent = playtimeLabel;
      this.playtimeButton.title = "只抓遊戲時長，複製到剪貼簿";
      this.button.addEventListener("click", onClick);
      this.playtimeButton.addEventListener("click", onPlaytime);
      buttons.append(this.button, this.playtimeButton);
      area.append(buttons, this.status.element, this.playtimeStatus.element);
      document.body.append(area);
      this.setState({ kind: "checking" });
    }
    /**
     * @param persist Keep the message until clicked instead of hiding it after a minute.
     *   Defaults to true in the error state, so a failure is not missed.
     */
    setState(state, message = "", persist = state.kind === "error") {
      this.button.textContent = state.kind === "busy" ? state.label : labels[state.kind];
      this.button.disabled = state.kind === "checking" || state.kind === "busy";
      this.showMessage(message, persist);
    }
    /** Disable the playtime button while it fetches. */
    setPlaytimeBusy(busy) {
      this.playtimeButton.textContent = busy ? "…" : playtimeLabel;
      this.playtimeButton.disabled = busy;
    }
    /** The sheet button's message. @param persist Keep it until clicked instead of hiding it after a minute. */
    showMessage(message, persist) {
      this.status.show(message, persist);
    }
    /** The playtime button's message, on its own line. @param persist As `showMessage`. */
    showPlaytimeMessage(message, persist) {
      this.playtimeStatus.show(message, persist);
    }
  };

  // src/sheetWriter.ts
  var isSheetError = (error, code) => error instanceof SheetApiError && error.code === code;
  function startSheetWriter() {
    const appId = extractAppId(window.location.pathname);
    if (appId === null) {
      console.warn(`Steam Sheet Writer: no app id in ${window.location.pathname}`);
      return;
    }
    let action = "check";
    const panel = new Panel(() => {
      void run(action);
    }, () => {
      void copyPlaytime();
    });
    async function copyPlaytime() {
      panel.setPlaytimeBusy(true);
      try {
        const playtime = await fetchPlaytime(appId, fetchText);
        copyText(playtime);
        panel.showPlaytimeMessage(`已複製：${playtime}`, false);
      } catch (error) {
        console.error("Steam Sheet Writer:", error);
        panel.showPlaytimeMessage(error instanceof Error ? error.message : String(error), true);
      } finally {
        panel.setPlaytimeBusy(false);
      }
    }
    let tagRules = null;
    async function check() {
      const found = await withApi((api) => api.findRow(appId));
      tagRules = found.row === null ? parseTagRules(found.tagRules) : null;
      action = found.row === null ? "add" : "update";
      panel.setState({ kind: action });
    }
    function readLowestOffSources() {
      return { steamDb: readSteamDbPrices(document), itadApiKey: itadApiKey.get() };
    }
    function lowestOffNotes(action2, sources, outcome) {
      return formatLowestOffNotes(outcome, {
        action: action2,
        hasItadApiKey: sources.itadApiKey !== void 0,
        isItadApiKeyRefused: itadApiKey.forgetIfRefused(outcome.itadError),
        hasSteamDb: sources.steamDb !== null
      });
    }
    async function add() {
      const sources = readLowestOffSources();
      panel.setState({ kind: "busy", label: "新增中…" });
      let notes;
      try {
        const outcome = await withApi((api) => addGame(appId, {
          fetchText,
          store: sheetApiRowStore(api),
          ...sources,
          openStorePage: document,
          tagRules: tagRules?.rules ?? []
        }));
        notes = [...tagRules?.problems ?? [], ...lowestOffNotes("add", sources, outcome)];
      } catch (error) {
        if (error instanceof MissingValueError) {
          panel.setState({ kind: "add" }, error.message, true);
          return;
        }
        if (!isSheetError(error, "duplicate")) {
          throw error;
        }
        action = "update";
        panel.setState({ kind: "update" }, "Sheet 已經有這個遊戲，請改用更新。");
        return;
      }
      action = "update";
      panel.setState({ kind: "update" }, ["已新增。", ...notes].join("\n"));
    }
    async function update() {
      const sources = readLowestOffSources();
      panel.setState({ kind: "busy", label: "更新中…" });
      try {
        const result = await withApi((api) => refreshGame(appId, { fetchText, store: sheetApiRowStore(api), ...sources, openStorePage: document }));
        const lines = [
          "已更新。",
          ...result.changes.map(formatChange),
          ...result.tagRuleProblems,
          ...lowestOffNotes("refresh", sources, result)
        ];
        panel.setState({ kind: "update" }, lines.join("\n"));
      } catch (error) {
        if (!isSheetError(error, "not-found")) {
          throw error;
        }
        await check();
        if (action === "add") {
          panel.setState({ kind: "add" }, "Sheet 找不到這個遊戲了，可以重新新增。");
        }
      }
    }
    async function run(current) {
      try {
        await { check, add, update }[current]();
      } catch (error) {
        console.error("Steam Sheet Writer:", error);
        action = current;
        panel.setState({ kind: "error" }, error instanceof Error ? error.message : String(error));
      }
    }
    void run("check");
  }

  // src/main.ts
  if (!runSetupPage(scriptName, [tokenKey, itadApiKeyKey])) {
    startSheetWriter();
  }
})();
