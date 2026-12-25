// ==UserScript==
// @name         Ekko SteamGifts Helper
// @namespace    https://github.com/YiFanChen99/game-watchlist-keeper
// @version      3.20.0
// @description  Annotate SteamGifts giveaways with wishlist rating (from Google Sheet) and region-restriction count, show a game's sheet prices on request, refresh a game's sheet row from Steam, filter the giveaway list by wishlist rating, required account level (raised by a short time to enter, a region restriction and several copies) and entered state with presets, let SteamGifts' quick-entry button enter a giveaway without opening its description first, and enter or leave every shown giveaway at once within the points and their 400 cap
// @author       YiFanChen99
// @match        *://www.steamgifts.com/giveaways/search*
// @match        *://www.steamgifts.com/giveaway/*
// @match        https://yifanchen99.github.io/game-watchlist-keeper/setup.html
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @connect      www.steamgifts.com
// @connect      store.steampowered.com
// @connect      api.steampowered.com
// @connect      api.isthereanydeal.com
// @icon         https://yifanchen99.github.io/game-watchlist-keeper/steamgifts/favicon.ico
// @downloadURL  https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/steamgifts/Script.user.js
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

  // ../core/src/names.ts
  function normalizeName(name) {
    return name.replace(/[™®©]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  }
  function splitAliases(cell) {
    return cell.split("/").map(normalizeName).filter(Boolean);
  }
  function removeEditionSuffix(name) {
    return name.replace(/[\s:-]+\w+\s+edition$/i, "");
  }
  function createNameMatcher(rows, getName) {
    const prepared = rows.map((row) => {
      const cell = getName(row);
      return { row, name: normalizeName(cell), aliases: splitAliases(cell) };
    });
    return (rawName) => {
      const name = normalizeName(rawName);
      const nameWithoutEdition = normalizeName(removeEditionSuffix(rawName));
      const candidates = prepared.filter((item) => item.name.includes(nameWithoutEdition));
      const isExact = (target) => (item) => item.name === target || item.aliases.includes(target);
      const exact = candidates.filter(isExact(name));
      if (exact.length) {
        return exact.map((item) => item.row);
      }
      const exactWithoutEdition = candidates.filter(isExact(nameWithoutEdition));
      return (exactWithoutEdition.length ? exactWithoutEdition : candidates).map((item) => item.row);
    };
  }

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
  var ownedMark = "已有";
  function toDumpRow({ name = "", updatedOn, want = "", anyDeal = "", appId }) {
    if (name === "" || want === "" || Number(want) === 0) {
      return null;
    }
    const wantLevel = typeof want === "number" ? want : String(want);
    return {
      B: String(name),
      G: updatedOn,
      K: String(anyDeal) === ownedMark ? `${wantLevel}-${ownedMark}` : wantLevel,
      ...appId === null ? {} : { appId }
    };
  }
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
  function storedSecret(storageKey2, promptMessage) {
    return {
      get: () => {
        const saved = GM_getValue(storageKey2, "");
        if (saved) {
          return saved;
        }
        const entered = window.prompt(promptMessage)?.trim();
        if (!entered) {
          return null;
        }
        GM_setValue(storageKey2, entered);
        return entered;
      },
      forget: () => {
        GM_deleteValue(storageKey2);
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

  // src/page/regionCount.ts
  var regionCountDataKey = "ekkoRegions";
  function writeRegionCount(row, count) {
    row.dataset[regionCountDataKey] = String(count);
  }
  function readRegionCount(row) {
    const value = row.dataset[regionCountDataKey];
    if (value === void 0) {
      return null;
    }
    const count = Number(value);
    return Number.isInteger(count) ? count : null;
  }

  // src/page/wantLevel.ts
  var wantLevelDataKey = "ekkoWant";
  function writeWantLevel(row, level) {
    if (level === null) {
      delete row.dataset[wantLevelDataKey];
    } else {
      row.dataset[wantLevelDataKey] = String(level);
    }
  }
  function readWantLevel(row) {
    const value = row.dataset[wantLevelDataKey];
    if (value === void 0) {
      return null;
    }
    const level = Number(value);
    return Number.isInteger(level) ? level : null;
  }
  var wantTextDataKey = "ekkoWantText";
  var wantTooltipDataKey = "ekkoWantTooltip";
  function writeWantLabel(row, label) {
    if (label === null) {
      delete row.dataset[wantTextDataKey];
      delete row.dataset[wantTooltipDataKey];
    } else {
      row.dataset[wantTextDataKey] = label.text;
      row.dataset[wantTooltipDataKey] = label.tooltip;
    }
  }
  function readWantLabel(row) {
    const text = row.dataset[wantTextDataKey];
    return text === void 0 ? null : { text, tooltip: row.dataset[wantTooltipDataKey] ?? "" };
  }

  // src/page/giveawayRows.ts
  var rowSelector = ".giveaway__row-outer-wrap";
  var featuredBoxSelector = ".pinned-giveaways";
  var featuredHeaderSelector = ".pinned-giveaways-header";
  var headingTitleSelector = ".page__heading > .page__heading__breadcrumbs";
  function listRowOf(element) {
    return element.closest(rowSelector);
  }
  function listHeadingTitle(root) {
    return root.querySelector(headingTitleSelector);
  }
  function featuredBoxParts(root) {
    return [...root.querySelectorAll(`${featuredHeaderSelector}, ${featuredBoxSelector}`)];
  }
  function isEntered(row) {
    return row.querySelector(".giveaway__row-inner-wrap.is-faded") !== null;
  }
  function readGiveawayRows(root) {
    const rows = [];
    for (const element of root.querySelectorAll(rowSelector)) {
      if (element.querySelector(".giveaway__heading__name") === null) {
        continue;
      }
      const row = {
        featured: element.closest(featuredBoxSelector) !== null,
        entered: isEntered(element),
        accountLevel: readAccountLevel(element),
        durationMinutes: readDurationMinutes(element),
        copies: readCopies(element),
        regionCount: readRegionCount(element),
        wantLevel: readWantLevel(element)
      };
      rows.push({ element, row });
    }
    return rows;
  }
  function readAccountLevel(row) {
    const text = row.querySelector(".giveaway__column--contributor-level")?.textContent ?? "";
    const digits = /\d+/.exec(text);
    return digits ? Number(digits[0]) : 0;
  }
  function readCopies(row) {
    for (const thin of row.querySelectorAll(".giveaway__heading__thin")) {
      const match = /\(([\d,]+) Copies\)/.exec(thin.textContent);
      if (match?.[1]) {
        return Number(match[1].replaceAll(",", ""));
      }
    }
    return 1;
  }
  function readDurationMinutes(row) {
    const [end, created] = [...row.querySelectorAll(".giveaway__columns [data-timestamp]")].map((element) => Number(element.dataset.timestamp));
    if (end === void 0 || created === void 0) {
      return null;
    }
    const minutes = (end - created) / 60;
    return minutes > 0 ? minutes : null;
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

  // ../price-lookup/src/index.ts
  var targetPriceColumn = "目標價";
  var priceColumns = [Column.lowestPrice, targetPriceColumn];
  function toPrice(value) {
    if (typeof value === "number") {
      return value;
    }
    const text = String(value ?? "").trim();
    const number = Number(text);
    return text !== "" && Number.isFinite(number) ? number : null;
  }
  function toPrices(values) {
    const historicalLow = values[Column.lowestPrice];
    const historicalLowIsOutdated = typeof historicalLow === "string" && historicalLow.trim().startsWith(unreliableScorePrefix);
    return {
      historicalLow: toPrice(historicalLowIsOutdated ? historicalLow.trim().slice(unreliableScorePrefix.length) : historicalLow),
      historicalLowIsOutdated,
      wanted: toPrice(values[targetPriceColumn])
    };
  }
  async function lookupPrices(api, appId) {
    return toPrices((await api.readRow(appId, priceColumns)).values);
  }
  function formatPrice2(price) {
    return price === null ? "-" : String(Math.round(price));
  }
  function formatHistoricalLow({ historicalLow, historicalLowIsOutdated }) {
    const mark = historicalLowIsOutdated && historicalLow !== null ? unreliableScorePrefix : "";
    return `${mark}${formatPrice2(historicalLow)}`;
  }

  // src/tampermonkey.ts
  var scriptName = "Ekko SteamGifts Helper";
  var withSheetApi = createWithSheetApi(scriptName);
  var itadApiKey = createItadApiKey(scriptName);

  // src/widgets.ts
  var messageLifetimeMs = 6e4;
  function createGlyphButton(glyph2, title) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = glyph2;
    button.title = title;
    Object.assign(button.style, {
      margin: "0 0 0 2px",
      padding: "0",
      border: "none",
      background: "none",
      font: "inherit",
      color: "inherit",
      cursor: "pointer"
    });
    return button;
  }
  var StatusBubble = class {
    constructor() {
      /** Kept apart from the button, so a message outlives a button the annotation took away. */
      this.element = document.createElement("span");
      Object.assign(this.element.style, {
        display: "none",
        marginLeft: "6px",
        padding: "2px 6px",
        whiteSpace: "pre-line",
        verticalAlign: "middle",
        fontSize: "12px",
        fontWeight: "normal",
        lineHeight: "16px",
        color: "#fff",
        background: "rgba(0, 0, 0, 0.7)",
        borderRadius: "3px",
        cursor: "pointer"
      });
      this.element.title = "點一下關閉";
      this.element.addEventListener("click", () => {
        this.show("", false);
      });
    }
    /**
     * @param message `''` hides the bubble.
     * @param persist Keep the message until clicked instead of hiding it after a minute.
     */
    show(message, persist) {
      clearTimeout(this.hideTimer);
      this.element.textContent = message;
      this.element.style.display = message ? "inline-block" : "none";
      if (message && !persist) {
        this.hideTimer = setTimeout(() => {
          this.show("", false);
        }, messageLifetimeMs);
      }
    }
  };

  // src/annotate/priceButton.ts
  var svgNamespace = "http://www.w3.org/2000/svg";
  function createMagnifierIcon() {
    const svg = document.createElementNS(svgNamespace, "svg");
    const attributes = {
      viewBox: "0 0 16 16",
      width: "0.85em",
      height: "0.85em",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round"
    };
    for (const [name, value] of Object.entries(attributes)) {
      svg.setAttribute(name, value);
    }
    svg.style.verticalAlign = "-0.08em";
    const lens = document.createElementNS(svgNamespace, "circle");
    lens.setAttribute("cx", "6.5");
    lens.setAttribute("cy", "6.5");
    lens.setAttribute("r", "4.5");
    const handle = document.createElementNS(svgNamespace, "path");
    handle.setAttribute("d", "M10 10l4.5 4.5");
    svg.append(lens, handle);
    return svg;
  }
  function formatPrices(prices) {
    return `$${formatPrice2(prices.wanted)}, 史$${formatHistoricalLow(prices)}`;
  }
  var PriceButton = class {
    constructor(appIds) {
      this.appIds = appIds;
      this.button = createGlyphButton("", "查 Sheet 裡這款遊戲想要的價格（目標價）與史低價（最低$）");
      this.bubble = new StatusBubble();
      this.status = this.bubble.element;
      this.button.replaceChildren(createMagnifierIcon());
      this.button.addEventListener("click", () => {
        void this.run();
      });
    }
    /** Shows e.g. `$50, 史$90`, one per matched game joined with ` / `. */
    async run() {
      this.button.disabled = true;
      this.button.textContent = "…";
      this.bubble.show("", false);
      try {
        const appIds = this.appIds();
        const prices = await withSheetApi((api) => Promise.all(appIds.map((appId) => lookupPrices(api, appId))));
        this.bubble.show(prices.map(formatPrices).join(" / "), false);
      } catch (error) {
        if (error instanceof SheetApiError && error.code === "not-found") {
          this.bubble.show("Sheet 已經沒有這個遊戲了。", true);
        } else {
          console.error("Ekko SteamGifts Helper:", error);
          this.bubble.show(error instanceof Error ? error.message : String(error), true);
        }
      } finally {
        this.button.disabled = false;
        this.button.replaceChildren(createMagnifierIcon());
      }
    }
  };

  // src/annotate/refresh.ts
  async function refreshRow(appId, today) {
    let name = "";
    const key = itadApiKey.get();
    const result = await withSheetApi((api) => {
      const store = sheetApiRowStore(api);
      const readingName = {
        ...store,
        read: async (id, columns) => {
          const values = await store.read(id, [...columns, Column.name]);
          name = String(values[Column.name] ?? "");
          return values;
        }
      };
      return refreshGame(appId, { fetchText, store: readingName, itadApiKey: key, now: () => today });
    });
    const notes = formatLowestOffNotes(result, {
      action: "refresh",
      hasItadApiKey: key !== void 0,
      isItadApiKeyRefused: itadApiKey.forgetIfRefused(result.itadError),
      hasSteamDb: false
    });
    return { name, changes: result.changes, notes: [...result.tagRuleProblems, ...notes] };
  }

  // src/annotate/refreshButton.ts
  var RefreshButton = class {
    constructor(appId, onRefreshed) {
      this.appId = appId;
      this.onRefreshed = onRefreshed;
      this.button = createGlyphButton("⭳", "用 Steam 的資料刷新 Sheet 的這一列");
      this.bubble = new StatusBubble();
      this.status = this.bubble.element;
      this.button.addEventListener("click", () => {
        void this.refresh();
      });
    }
    async refresh() {
      this.button.disabled = true;
      this.button.textContent = "…";
      this.bubble.show("", false);
      try {
        const today = /* @__PURE__ */ new Date();
        const { name, changes, notes } = await refreshRow(this.appId, today);
        this.onRefreshed(name, today);
        this.bubble.show(["已更新。", ...changes.map(formatChange), ...notes].join("\n"), false);
      } catch (error) {
        if (error instanceof SheetApiError && error.code === "not-found") {
          this.bubble.show("Sheet 沒有這個遊戲，要新增請到 Steam 商店頁。", true);
        } else {
          console.error("Ekko SteamGifts Helper:", error);
          this.bubble.show(error instanceof Error ? error.message : String(error), true);
        }
      } finally {
        this.button.disabled = false;
        this.button.textContent = "⭳";
      }
    }
  };
  function findAppId(heading) {
    for (const link of heading.querySelectorAll('a[href*="store.steampowered.com/"]')) {
      const appId = extractAppId(link.href);
      if (appId !== null) {
        return appId;
      }
    }
    return null;
  }

  // src/annotate/resyncButton.ts
  var glyph = "⟲";
  var ResyncButton = class {
    constructor(resync) {
      this.resync = resync;
      this.button = createGlyphButton(glyph, "重新讀 Sheet 裡這款遊戲，例如在 Sheet 改了期待度或補上這款遊戲之後");
      this.bubble = new StatusBubble();
      this.status = this.bubble.element;
      this.button.addEventListener("click", () => {
        void this.run();
      });
    }
    async run() {
      this.button.disabled = true;
      this.button.textContent = "…";
      this.bubble.show("", false);
      try {
        const reason = await this.resync();
        this.bubble.show(reason ?? "已重新讀取。", false);
      } catch (error) {
        if (error instanceof SheetApiError && error.code === "not-found") {
          this.bubble.show("Sheet 沒有這個遊戲，要新增請到 Steam 商店頁。", false);
        } else {
          console.error("Ekko SteamGifts Helper:", error);
          this.bubble.show(error instanceof Error ? error.message : String(error), true);
        }
      } finally {
        this.button.disabled = false;
        this.button.textContent = glyph;
      }
    }
  };

  // src/annotate/wantLevel.ts
  function wantLevelOf(games) {
    const levels = games.map((game) => Number.parseInt(String(game.K), 10)).filter((level) => Number.isInteger(level));
    return levels.length ? Math.min(...levels) : null;
  }

  // src/annotate/domModifier.ts
  var HeaderDisplayFormatter = class {
    static toWant(games) {
      const want = games.map((game) => game.K).join("/");
      return `${/^(\d|$)/.test(want) ? "W" : "W-"}${want}`;
    }
    /**
     * @returns /Y\d{2}/ | ''
     */
    static toUpdateYear(games) {
      const earliest = games.reduce((min, game) => {
        if (!game.G) {
          return min;
        }
        const date = new Date(game.G);
        return !min || date < min ? date : min;
      }, null);
      if (!earliest) {
        return "Y-";
      }
      const year = earliest.getFullYear();
      return year < this.currentYear - 3 ? `Y${String(year).slice(2)}` : "";
    }
  };
  HeaderDisplayFormatter.currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  function isMostWanted(game) {
    return ["4", "5"].includes(String(game.K).trim());
  }
  function priceAppIdsOf(games) {
    return appIdsOf(games.filter(isMostWanted));
  }
  function appIdsOf(games) {
    return [...new Set(games.flatMap((game) => game.appId === void 0 ? [] : [game.appId]))];
  }
  var annotationClass = "ekko-annotation";
  function headerName(headerElement) {
    return headerElement.innerText.replace(/(\.{3})$/, "");
  }
  function headerAppId(headerElement) {
    return headerElement.parentElement && findAppId(headerElement.parentElement);
  }
  var HeaderModifier = class {
    constructor(sheetData, onRefreshed, onResync) {
      this.onRefreshed = onRefreshed;
      this.onResync = onResync;
      /** Sheet games by the app id their name HYPERLINK links; tried before the name. */
      this.gamesByAppId = /* @__PURE__ */ new Map();
      /** Created the first time a header shows a year mark, then reused so a busy one stays busy. */
      this.refreshButtons = /* @__PURE__ */ new WeakMap();
      /** Created the first time a header is modified, then reused like `refreshButtons`. */
      this.resyncButtons = /* @__PURE__ */ new WeakMap();
      /** Created the first time a header matches a game with an app id, then reused like `refreshButtons`. */
      this.priceButtons = /* @__PURE__ */ new WeakMap();
      this.useSheetData(sheetData);
    }
    /** Match against `sheetData` from now on, e.g. a refetched sheet; the annotations stay until modified again. */
    useSheetData(sheetData) {
      this.matchGames = createNameMatcher(sheetData.games, (game) => game.B);
      this.gamesByAppId = /* @__PURE__ */ new Map();
      for (const game of sheetData.games) {
        if (game.appId !== void 0) {
          this.gamesByAppId.set(game.appId, [...this.gamesByAppId.get(game.appId) ?? [], game]);
        }
      }
    }
    /**
     * The games whose name links the header's app id; without any, the games its name matches
     * (a bundle, a sheet name without a HYPERLINK, or an edition with an app id of its own).
     */
    matchHeader(headerElement) {
      const appId = headerAppId(headerElement);
      return (appId === null ? void 0 : this.gamesByAppId.get(appId)) ?? this.matchGames(headerName(headerElement));
    }
    /**
     * @returns Count of modified giveaways
     */
    modifyGiveaways() {
      const headers = document.querySelectorAll(".giveaway__heading__name");
      let count = 0;
      headers.forEach((header) => {
        if (this.modify(header)) {
          count += 1;
        }
      });
      return count;
    }
    /**
     * @returns Whether the giveaway was modified
     */
    modifyGiveaway() {
      const header = document.querySelector(".featured__heading__medium");
      return this.modify(header);
    }
    /**
     * Match the header with sheet data, see `matchHeader`, and modify DOM.
     * Running it again replaces the annotation, e.g. after a refresh changed the update date.
     *
     * A year mark gets a ⭳ inside it, e.g. `(W4) (Y19⭳)`, when the giveaway's Steam link has an
     * app id (a bundle's `sub/` link has none) and no matched game has 購買/期待度 4 or 5. The
     * refresh drops the mark, and the ⭳ with it.
     *
     * The want level gets a line magnifier inside it, e.g. `(W4🔍)`, when a matched game with an app id
     * has 購買/期待度 4 or 5: it shows those games' 目標價 and 最低$ from the sheet, e.g. `$50, 史$90`.
     *
     * A header matching no game gets `(無)` instead.
     *
     * Every annotation ends with a ⟲, e.g. `(W4) (Y19⭳) ⟲` or `(無) ⟲`: it reads the game from the sheet
     * again (see `resyncAppId`) and runs the match again, for a game just added or edited in the sheet by hand.
     * @returns Whether a game matched
     */
    modify(headerElement) {
      if (!headerElement) return false;
      const pointElement = headerElement.nextElementSibling;
      if (!(pointElement instanceof HTMLElement)) {
        return false;
      }
      let annotation = pointElement.querySelector(`.${annotationClass}`);
      if (!annotation) {
        annotation = document.createElement("span");
        annotation.className = annotationClass;
        pointElement.append(annotation);
      }
      const resync = this.resyncButtonFor(headerElement, annotation);
      const games = this.matchHeader(headerElement);
      if (!games.length) {
        this.setRowWant(headerElement, null);
        annotation.replaceChildren(" (無) ", resync.button);
        return false;
      }
      const want = HeaderDisplayFormatter.toWant(games);
      this.setRowWant(headerElement, {
        level: wantLevelOf(games),
        label: { text: want, tooltip: games.map((game) => `${game.B}: ${game.K}`).join("\n") }
      });
      const year = HeaderDisplayFormatter.toUpdateYear(games);
      const refresh = year ? this.refreshButtonFor(headerElement, annotation) : void 0;
      const price = priceAppIdsOf(games).length ? this.priceButtonFor(headerElement, annotation) : void 0;
      annotation.replaceChildren(
        ` (${want}`,
        ...price ? [price.button] : [],
        ")",
        ...year ? [` (${year}`, ...refresh ? [refresh.button] : [], ")"] : [],
        " ",
        resync.button
      );
      return true;
    }
    /**
     * Puts the want level and its label (the annotation's `W…` and the matched games) on the list row,
     * for the local filter to read; null for a header matching no game.
     * A giveaway page has no list row, so nothing is set there.
     */
    setRowWant(headerElement, want) {
      const row = listRowOf(headerElement);
      if (row) {
        writeWantLevel(row, want?.level ?? null);
        writeWantLabel(row, want?.label ?? null);
      }
    }
    /** The header's ⭳, its status put after `annotation`; undefined without an app id. */
    refreshButtonFor(headerElement, annotation) {
      let refresh = this.refreshButtons.get(headerElement);
      if (!refresh) {
        const appId = headerAppId(headerElement);
        if (!appId) {
          return void 0;
        }
        refresh = new RefreshButton(appId, this.onRefreshed);
        this.refreshButtons.set(headerElement, refresh);
        annotation.after(refresh.status);
      }
      return refresh;
    }
    /** The header's price lookup button, its status put after `annotation`. */
    priceButtonFor(headerElement, annotation) {
      let price = this.priceButtons.get(headerElement);
      if (!price) {
        price = new PriceButton(() => priceAppIdsOf(this.matchHeader(headerElement)));
        this.priceButtons.set(headerElement, price);
        annotation.after(price.status);
      }
      return price;
    }
    /**
     * The app id whose row ⟲ refetches: the header's, unless its games matched by name only, which
     * the row of that app id would not replace; null for those and a header without one, to refetch
     * the whole sheet.
     */
    resyncAppId(headerElement) {
      const appId = headerAppId(headerElement);
      if (appId === null || this.gamesByAppId.has(appId)) {
        return appId;
      }
      return this.matchGames(headerName(headerElement)).length ? null : appId;
    }
    /** The header's ⟲, its status put after `annotation`. */
    resyncButtonFor(headerElement, annotation) {
      let resync = this.resyncButtons.get(headerElement);
      if (!resync) {
        resync = new ResyncButton(async () => {
          const appId = this.resyncAppId(headerElement);
          await this.onResync(appId);
          if (this.matchHeader(headerElement).length) {
            return null;
          }
          return appId === null ? "重抓 Sheet 後還是對不到這款遊戲。" : "Sheet 裡這款遊戲的期待度是空白或 0，不標註。";
        });
        this.resyncButtons.set(headerElement, resync);
        annotation.after(resync.status);
      }
      return resync;
    }
  };
  var Cache = class {
    constructor(key, duration) {
      this.cache = {};
      this.saveTimeout = null;
      this.key = key;
      this.duration = duration;
      this.load();
      this.clearExpired();
    }
    load() {
      try {
        const raw = localStorage.getItem(this.key);
        this.cache = raw ? JSON.parse(raw) : {};
      } catch {
        this.cache = {};
      }
    }
    save() {
      localStorage.setItem(this.key, JSON.stringify(this.cache));
    }
    saveDebounced() {
      if (this.saveTimeout) {
        clearTimeout(this.saveTimeout);
      }
      this.saveTimeout = setTimeout(() => {
        this.save();
        this.saveTimeout = null;
      }, 30 * 1e3);
    }
    clearExpired() {
      const now = Date.now();
      for (const [key, value] of Object.entries(this.cache)) {
        if (!value.time || now - value.time > this.duration) {
          delete this.cache[key];
          this.saveDebounced();
        }
      }
    }
    get(url) {
      const now = Date.now();
      const entry = this.cache[url];
      if (entry && now - entry.time <= this.duration) {
        return entry.value;
      }
      return void 0;
    }
    set(url, value) {
      this.cache[url] = { value, time: Date.now() };
      this.saveDebounced();
    }
  };
  var RegionModifier = class {
    constructor() {
      const cacheDuration = 24 * 60 * 60 * 1e3;
      this.cache = new Cache("ekkoGamesRegions", cacheDuration);
    }
    /**
     * @returns Count of modified giveaways
     */
    async modifyGiveaways() {
      const regions = document.querySelectorAll(".giveaway__column--region-restricted");
      let count = 0;
      for (const region of regions) {
        if (await this.modify(region)) {
          count += 1;
        }
      }
      return count;
    }
    /**
     * @returns Whether the giveaway was modified
     */
    async modifyGiveaway() {
      const region = document.querySelector(".featured__column--region-restricted");
      return await this.modify(region);
    }
    /**
     * @param regionElement form `<a href="/giveaway/xxxxx/griftlands/region-restrictions">`
     * @returns Whether modified successfully
     */
    async modify(regionElement) {
      if (!regionElement?.href) {
        return false;
      }
      try {
        const counts = await this.fetchRegionCounts(regionElement.href);
        regionElement.appendChild(document.createTextNode(`${counts}`));
        const row = listRowOf(regionElement);
        if (row) {
          writeRegionCount(row, counts);
        }
        return true;
      } catch (error) {
        console.error(error);
        return false;
      }
    }
    async fetchRegionCounts(url) {
      const cached = this.cache.get(url);
      if (cached !== void 0) {
        return cached;
      }
      return await new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: "GET",
          url,
          onload: (response) => {
            if (response.status !== 200) {
              return reject(new Error(`Failed to fetch ${url}: ${response.status}`));
            }
            const parser = new DOMParser();
            const doc = parser.parseFromString(response.responseText, "text/html");
            const resultsSelector = ".pagination__results";
            const text = doc.querySelector(resultsSelector)?.innerText;
            if (!text) {
              return reject(new Error(`Results text not found in ${url}`));
            }
            let count;
            try {
              count = this.parseRegionCounts(text);
            } catch (error) {
              return reject(error instanceof Error ? error : new Error(String(error)));
            }
            this.cache.set(url, count);
            resolve(count);
          },
          onerror: (error) => {
            return reject(new Error(`Failed to fetch ${url}: ${error.error}`));
          }
        });
      });
    }
    /**
     * @param text Region results text
     */
    parseRegionCounts(text) {
      if (text.includes("No results")) {
        return 0;
      }
      const total = /(?:\d+) to (?:\d+) of (\d+) result/.exec(text)?.[1];
      if (total === void 0) {
        throw new Error(`Unexpected results text format: ${text}`);
      }
      return parseInt(total, 10);
    }
  };

  // src/annotate/sheetFetcher.ts
  var updateDurationMs = 24 * 60 * 60 * 1e3;
  var storageKey = "ekkoGames";
  function saveData(data) {
    localStorage.setItem(storageKey, JSON.stringify(data));
  }
  async function fetchData() {
    console.log("Ekko SteamGifts Helper: fetchData starting ...");
    const dump = await withSheetApi((api) => api.fetchDump());
    const data = { ...dump, time: Date.now() };
    saveData(data);
    return data;
  }
  async function getOrFetchData() {
    const old = localStorage.getItem(storageKey);
    if (old) {
      const record = JSON.parse(old);
      const diffMs = Date.now() - record.time;
      if (diffMs > updateDurationMs) {
        return await fetchData();
      } else {
        return record;
      }
    } else {
      return await fetchData();
    }
  }
  function markUpdated(data, name, updatedOn) {
    const games = data.games.filter((game) => game.B === name);
    for (const game of games) {
      game.G = updatedOn.toDateString();
    }
    if (games.length) {
      saveData(data);
    }
    return games.length > 0;
  }
  var dumpRowColumns = [Column.name, Column.updatedOn, Column.wantLevel, Column.anyDeal];
  async function refetchGame(data, appId) {
    let values;
    try {
      ({ values } = await withSheetApi((api) => api.readRow(appId, dumpRowColumns)));
    } catch (error) {
      if (error instanceof SheetApiError && error.code === "not-found") {
        data.games = data.games.filter((old) => old.appId !== appId);
        saveData(data);
      }
      throw error;
    }
    const updatedOn = parseSheetDate(values[Column.updatedOn] ?? "");
    const game = toDumpRow({
      name: values[Column.name],
      // Same text the web app dumps.
      updatedOn: updatedOn ? updatedOn.toDateString() : "",
      want: values[Column.wantLevel],
      anyDeal: values[Column.anyDeal],
      appId
    });
    data.games = data.games.filter((old) => old.appId !== appId);
    if (game) {
      data.games.push(game);
    }
    saveData(data);
  }

  // src/filter/effectiveLevel.ts
  var entrantShares = [100, 75, 49, 44, 38, 27, 17, 10, 5, 3, 1.5];
  var durationLevels = [
    { max: 70, level: 5 },
    { max: 3 * 60, level: 3 },
    { max: 12 * 60, level: 1 }
  ];
  var regionLevels = [
    { max: 3, level: 7 },
    { max: 30, level: 5 },
    { max: 90, level: 3 },
    { max: 240, level: 1 }
  ];
  var copiesExponent = 0.75;
  function effectiveLevelOf(row) {
    const factors = [];
    if (row.accountLevel > 0) {
      factors.push({ label: `Lv${row.accountLevel}`, share: shareOf(row.accountLevel) });
    }
    const duration = boundOf(durationLevels, row.durationMinutes);
    if (duration) {
      factors.push({ label: durationLabel(duration.max), share: shareOf(duration.level) });
    }
    const region = boundOf(regionLevels, row.regionCount);
    if (region) {
      factors.push({ label: `Re${region.max}`, share: shareOf(region.level) });
    }
    if (row.copies > 1) {
      factors.push({ label: `${row.copies} Copies`, share: 100 * row.copies ** -copiesExponent });
    }
    const share = factors.reduce((product, factor) => product * factor.share / 100, 100);
    return { level: closestLevel(share), criteria: factors.map((factor) => factor.label).join(", ") };
  }
  function boundOf(bounds, value) {
    return value === null || value <= 0 ? void 0 : bounds.find((bound) => value <= bound.max);
  }
  function shareOf(level) {
    return entrantShares[Math.min(level, entrantShares.length - 1)] ?? 100;
  }
  function closestLevel(share) {
    let closest = 0;
    entrantShares.forEach((candidate, level) => {
      if (Math.abs(candidate - share) < Math.abs(shareOf(closest) - share)) {
        closest = level;
      }
    });
    return closest;
  }
  function durationLabel(minutes) {
    return minutes % 60 === 0 ? `${minutes / 60}H` : `${minutes}min`;
  }

  // src/filter/presets.ts
  var wantLevels = [1, 2, 3, 4, 5];
  var accountLevels = [1, 2, 3, 4, 5];
  var accountLevelsPerWantLevel = 2;
  var noPreset = {
    id: "none",
    label: "—",
    description: "不帶條件，自選時只留條件以上的",
    bound: "atLeast",
    wantLevel: null,
    accountLevel: null,
    keepUnmatched: true,
    showsEntered: false
  };
  var filterPresets = [
    noPreset,
    {
      id: "high",
      label: "高",
      description: "只留條件以上的，對不到 Sheet 的也藏",
      bound: "atLeast",
      wantLevel: 4,
      accountLevel: null,
      keepUnmatched: false,
      showsEntered: false
    },
    {
      id: "middle",
      label: "中",
      description: "只留條件以上的",
      bound: "atLeast",
      wantLevel: 3,
      accountLevel: 2,
      keepUnmatched: true,
      showsEntered: false
    },
    {
      id: "low",
      label: "低",
      description: "只留條件以上的",
      bound: "atLeast",
      wantLevel: 2,
      accountLevel: 1,
      keepUnmatched: true,
      showsEntered: false
    },
    {
      id: "withdraw",
      label: "退",
      description: "只留條件以下的，暫時顯示已入",
      bound: "atMost",
      wantLevel: 2,
      accountLevel: 2,
      keepUnmatched: true,
      showsEntered: true
    }
  ];
  function presetOf(id) {
    return filterPresets.find((preset) => preset.id === id) ?? noPreset;
  }

  // src/filter/hiddenByCriteria.ts
  function isHiddenByCriteria(row, criteria, hasSearchQuery) {
    if (criteria.hideEntered && row.entered && !hasSearchQuery) {
      return true;
    }
    if (row.featured && (criteria.wantLevel !== null || criteria.accountLevel !== null)) {
      return true;
    }
    const preset = presetOf(criteria.preset);
    if (criteria.wantLevel !== null) {
      if (row.wantLevel === null) {
        if (!preset.keepUnmatched) {
          return true;
        }
      } else if (isOutside(row.wantLevel, criteria.wantLevel, preset.bound)) {
        return true;
      }
    }
    if (criteria.accountLevel === null) {
      return false;
    }
    const raise = preset.bound === "atLeast" ? raiseByWantLevel(row.wantLevel, criteria.wantLevel) : 0;
    return isOutside(effectiveLevelOf(row).level + raise, criteria.accountLevel, preset.bound);
  }
  function raiseByWantLevel(wantLevel, picked) {
    return wantLevel === null || picked === null ? 0 : (wantLevel - picked) * accountLevelsPerWantLevel;
  }
  function isOutside(level, bound, direction) {
    return direction === "atLeast" ? level < bound : level > bound;
  }

  // src/filter/applyHiddenState.ts
  var hiddenAttribute = "data-ekko-hidden";
  var styleId = "ekko-filter-style";
  function injectFilterStyle(doc = document) {
    if (doc.getElementById(styleId)) {
      return;
    }
    const style2 = doc.createElement("style");
    style2.id = styleId;
    style2.textContent = `[${hiddenAttribute}] { display: none !important; }`;
    doc.head.append(style2);
  }
  function applyHiddenState(rows, criteria, hasSearchQuery) {
    let hidden = 0;
    let featuredShown = false;
    for (const { element, row } of rows) {
      const isHidden = isHiddenByCriteria(row, criteria, hasSearchQuery);
      element.toggleAttribute(hiddenAttribute, isHidden);
      if (isHidden) {
        hidden++;
      } else if (row.featured) {
        featuredShown = true;
      }
    }
    for (const part of featuredBoxParts(document)) {
      part.toggleAttribute(hiddenAttribute, !featuredShown);
    }
    return { shown: rows.length - hidden, hidden };
  }

  // src/filter/effectiveLevelLabel.ts
  var labelClass = "ekko-effective-level";
  var labelStyle = {
    fontWeight: "700",
    color: "#719a47",
    boxShadow: "none",
    backgroundImage: "linear-gradient(#f0f5eb, #dfe5d8)",
    border: "1.5px dashed #86ac5f"
  };
  function showEffectiveLevels(rows) {
    for (const { element, row } of rows) {
      const existing = element.querySelector(`.${labelClass}`);
      const { level, criteria } = effectiveLevelOf(row);
      if (level === row.accountLevel) {
        existing?.remove();
        continue;
      }
      const label = existing ?? document.createElement("div");
      label.className = labelClass;
      Object.assign(label.style, labelStyle);
      label.textContent = `≈ Level ${level}+`;
      label.title = criteria;
      if (!existing) {
        element.querySelector(".giveaway__columns")?.append(label);
      }
    }
  }

  // src/filter/criteria.ts
  var defaultFilterCriteria = {
    hideEntered: false,
    preset: "none",
    wantLevel: null,
    accountLevel: null,
    hideEnteredBefore: null
  };
  function pickPreset(criteria, preset) {
    if (preset === criteria.preset) {
      return criteria;
    }
    const picked = presetOf(preset);
    let { hideEntered, hideEnteredBefore } = criteria;
    if (hideEnteredBefore !== null && !picked.showsEntered) {
      hideEntered = hideEntered || hideEnteredBefore;
      hideEnteredBefore = null;
    } else if (hideEnteredBefore === null && picked.showsEntered) {
      hideEnteredBefore = hideEntered;
      hideEntered = false;
    }
    return {
      ...criteria,
      hideEntered,
      preset: picked.id,
      wantLevel: picked.wantLevel,
      accountLevel: picked.accountLevel,
      hideEnteredBefore
    };
  }
  function clearPreset(criteria) {
    return { ...pickPreset(criteria, "none"), wantLevel: null, accountLevel: null };
  }

  // src/filter/filterPanel.ts
  var panelStyle = {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    whiteSpace: "nowrap",
    fontWeight: "normal"
  };
  var controlStyle = {
    height: "22px",
    margin: "0",
    padding: "0 2px",
    fontSize: "13px",
    lineHeight: "20px",
    boxSizing: "border-box"
  };
  function createFilterPanel(initial, onChange) {
    let criteria = initial;
    const element = document.createElement("div");
    element.className = "ekko-filter-panel";
    Object.assign(element.style, panelStyle);
    const presetSelect = selectOf(filterPresets.map((preset) => [preset.id, preset.label]));
    presetSelect.title = filterPresets.map((preset) => `${preset.label}：${preset.description}`).join("\n");
    const wantSelect = levelSelectOf(wantLevels, "W");
    wantSelect.title = "期待度";
    const accountSelect = levelSelectOf(accountLevels, "Lv");
    accountSelect.title = "要求的帳號等級概念";
    const clearButton = document.createElement("button");
    clearButton.type = "button";
    clearButton.title = "清除篩選";
    clearButton.innerHTML = '<i class="fa fa-times-circle"></i>';
    Object.assign(clearButton.style, controlStyle, { padding: "0 4px", cursor: "pointer" });
    const presetControls = document.createElement("span");
    Object.assign(presetControls.style, { display: "flex", alignItems: "center", gap: "2px" });
    presetControls.append(presetSelect, wantSelect, accountSelect, clearButton);
    const enteredBox = document.createElement("input");
    enteredBox.type = "checkbox";
    Object.assign(enteredBox.style, { margin: "0 4px 0 0" });
    const enteredLabel = document.createElement("label");
    Object.assign(enteredLabel.style, { display: "flex", alignItems: "center", cursor: "pointer" });
    enteredLabel.append(enteredBox, "隱藏已入");
    const countText = document.createElement("span");
    const render = () => {
      presetSelect.value = criteria.preset;
      wantSelect.value = levelValue(criteria.wantLevel);
      accountSelect.value = levelValue(criteria.accountLevel);
      enteredBox.checked = criteria.hideEntered;
    };
    const update = (next) => {
      criteria = next;
      render();
      onChange(criteria);
    };
    presetSelect.addEventListener("change", () => {
      update(pickPreset(criteria, presetSelect.value));
    });
    wantSelect.addEventListener("change", () => {
      update({ ...criteria, wantLevel: levelOf(wantSelect.value) });
    });
    accountSelect.addEventListener("change", () => {
      update({ ...criteria, accountLevel: levelOf(accountSelect.value) });
    });
    clearButton.addEventListener("click", () => {
      update(clearPreset(criteria));
    });
    enteredBox.addEventListener("change", () => {
      update({ ...criteria, hideEntered: enteredBox.checked });
    });
    render();
    element.append(presetControls, enteredLabel, countText);
    return {
      element,
      showHiddenCount(hidden) {
        countText.textContent = `已篩 ${hidden} 筆`;
      },
      mountAfter(title) {
        title?.after(element);
      }
    };
  }
  function levelSelectOf(levels, prefix) {
    return selectOf([["", "—"], ...levels.map((level) => [String(level), `${prefix}${level}`])]);
  }
  function selectOf(options) {
    const select = document.createElement("select");
    Object.assign(select.style, controlStyle);
    for (const [value, text] of options) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      select.append(option);
    }
    return select;
  }
  function levelValue(level) {
    return level === null ? "" : String(level);
  }
  function levelOf(value) {
    return value === "" ? null : Number(value);
  }

  // src/filter/storage.ts
  var filterCriteriaKey = "filterCriteria";
  function loadFilterCriteria() {
    const value = GM_getValue(filterCriteriaKey, void 0);
    const saved = typeof value === "object" && value !== null ? value : {};
    const picked = pickPreset(
      { ...defaultFilterCriteria, hideEntered: saved.hideEntered === true },
      presetOf(typeof saved.preset === "string" ? saved.preset : defaultFilterCriteria.preset).id
    );
    return {
      ...picked,
      wantLevel: savedLevel(saved.wantLevel, wantLevels, picked.wantLevel),
      accountLevel: savedLevel(saved.accountLevel, accountLevels, picked.accountLevel)
    };
  }
  function saveFilterCriteria(criteria) {
    const { preset, wantLevel, accountLevel } = criteria;
    GM_setValue(filterCriteriaKey, { hideEntered: pickPreset(criteria, "none").hideEntered, preset, wantLevel, accountLevel });
  }
  function savedLevel(saved, offered, fallback) {
    return saved === null || typeof saved === "number" && offered.includes(saved) ? saved : fallback;
  }

  // src/filter/wantLevelLabel.ts
  var labelClass2 = "ekko-want-level";
  var aboveStyle = {
    fontWeight: "700",
    color: "#c0651a",
    boxShadow: "none",
    backgroundImage: "linear-gradient(#fbeadb, #f3d9c2)",
    border: "1px solid #e0a06a"
  };
  var unknownStyle = {
    fontWeight: "700",
    color: "#6b6d70",
    boxShadow: "none",
    backgroundImage: "linear-gradient(#f2f2f2, #e2e2e2)",
    border: "1px solid #a8aaad"
  };
  var unmatchedLabel = { text: "W?", tooltip: "對不到 Sheet" };
  function showWantLevels(rows, pickedWantLevel) {
    for (const { element, row } of rows) {
      const existing = element.querySelector(`.${labelClass2}`);
      const columns = element.querySelector(".giveaway__columns");
      const shown = labelOf(row.wantLevel, readWantLabel(element), pickedWantLevel);
      if (!shown || !columns) {
        existing?.remove();
        continue;
      }
      const label = existing ?? document.createElement("div");
      label.className = labelClass2;
      Object.assign(label.style, shown.style);
      label.textContent = shown.label.text;
      label.title = shown.label.tooltip;
      columns.append(label);
    }
  }
  function labelOf(wantLevel, wantLabel, pickedWantLevel) {
    if (wantLevel === null) {
      return { label: wantLabel ?? unmatchedLabel, style: unknownStyle };
    }
    if (wantLevel <= (pickedWantLevel ?? 0) || !wantLabel) {
      return null;
    }
    return { label: wantLabel, style: aboveStyle };
  }

  // src/page/hideOtherScriptsButtons.ts
  var styleId2 = "ekko-other-scripts-style";
  var hiddenButtonSelectors = ['.page__heading a[title^="Toggle Entered Rows"]'];
  function hideOtherScriptsButtons(doc = document) {
    if (doc.getElementById(styleId2)) {
      return;
    }
    const style2 = doc.createElement("style");
    style2.id = styleId2;
    style2.textContent = `${hiddenButtonSelectors.join(", ")} { display: none !important; }`;
    doc.head.append(style2);
  }

  // src/quickEntry/bulkEntry.ts
  var maxPoints = 400;
  var maxUnconfirmed = 5;
  var actionText = {
    enter: { name: "全加", verb: "參加", stopReason: "點數不夠", title: "依序全部參加" },
    leave: { name: "全退", verb: "退出", stopReason: `會超過 ${maxPoints} 點上限`, title: `依序全部退出` }
  };
  var buttonSelector = {
    enter: ".giveaway__quick-entry-btn--insert",
    leave: ".giveaway__quick-entry-btn--delete"
  };
  var buttonStyle = {
    height: "22px",
    margin: "0",
    padding: "0 4px",
    fontSize: "13px",
    lineHeight: "20px",
    boxSizing: "border-box",
    cursor: "pointer"
  };
  function pointsAfter(points, cost, action) {
    const after = action === "enter" ? points - cost : points + cost;
    return after < 0 || after > maxPoints ? null : after;
  }
  function planBulkEntry(rows, action, points) {
    const candidates = rows.filter((row) => row.entered === (action === "leave"));
    let after = points;
    for (const [index, row] of candidates.entries()) {
      const next = pointsAfter(after, row.cost, action);
      if (next === null) {
        return { picked: candidates.slice(0, index), stoppedAt: row, remaining: candidates.length - index, pointsBefore: points, pointsAfter: after };
      }
      after = next;
    }
    return { picked: candidates, stoppedAt: null, remaining: 0, pointsBefore: points, pointsAfter: after };
  }
  function stopText(row, remaining, action) {
    return `從 ${giveawayName(row.element)} 起${actionText[action].stopReason}，剩下 ${remaining} 筆不處理`;
  }
  function confirmMessage(plan, action) {
    const text = actionText[action];
    const change = plan.pointsAfter - plan.pointsBefore;
    const lines = [
      `${text.name} ${plan.picked.length} 筆抽獎，共 ${change > 0 ? "+" : ""}${change} 點：${plan.pointsBefore} → ${plan.pointsAfter} 點。`
    ];
    if (plan.stoppedAt && action === "leave") {
      lines.push(`${stopText(plan.stoppedAt, plan.remaining, action)}。`);
    }
    lines.push(`確定要${text.verb}？`);
    return lines.join("\n");
  }
  function readPoints(root = document) {
    const text = root.querySelector(".nav__points")?.textContent ?? "";
    const digits = text.replace(/\D/g, "");
    return digits === "" ? null : Number(digits);
  }
  function readCost(row) {
    for (const thin of row.querySelectorAll(".giveaway__heading__thin")) {
      const match = /\((\d+)P\)/.exec(thin.textContent);
      if (match) {
        return Number(match[1]);
      }
    }
    return null;
  }
  function readEntryRows(rows, action) {
    const entryRows = [];
    for (const { element, row } of rows) {
      if (row.featured) {
        continue;
      }
      const cost = readCost(element);
      if (cost !== null && element.querySelector(buttonSelector[action])) {
        entryRows.push({ element, entered: row.entered, cost });
      }
    }
    return entryRows;
  }
  function createBulkEntryButtons(options) {
    const {
      shownRows,
      onDone,
      confirm = (message) => window.confirm(message),
      unconfirmed = maxUnconfirmed,
      gapMs = 300,
      timeoutMs = 15e3
    } = options;
    const element = document.createElement("span");
    element.className = "ekko-bulk-entry";
    Object.assign(element.style, { display: "flex", alignItems: "center", gap: "2px" });
    const bubble = new StatusBubble();
    Object.assign(bubble.element.style, { marginLeft: "4px" });
    const buttons = ["enter", "leave"].map((action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.title = actionText[action].title;
      button.innerHTML = `<i class="fa ${action === "enter" ? "fa-plus-circle" : "fa-minus-circle"}"></i>`;
      Object.assign(button.style, buttonStyle);
      button.addEventListener("click", () => {
        void run(action);
      });
      return button;
    });
    const setRunning = (running) => {
      for (const button of buttons) {
        button.disabled = running;
      }
    };
    const run = async (action) => {
      const text = actionText[action];
      const points = readPoints();
      if (points === null) {
        bubble.show(`${text.name}：讀不到目前點數。`, true);
        return;
      }
      const plan = planBulkEntry(readEntryRows(shownRows(), action), action, points);
      if (plan.picked.length === 0) {
        const reason = plan.stoppedAt ? stopText(plan.stoppedAt, plan.remaining, action) : `顯示中沒有可以${text.verb}的抽獎`;
        bubble.show(`${text.name}：${reason}。`, false);
        return;
      }
      if (plan.picked.length > unconfirmed && !confirm(confirmMessage(plan, action))) {
        return;
      }
      setRunning(true);
      let done = 0;
      let stop = plan.stoppedAt ? stopText(plan.stoppedAt, plan.remaining, action) : "";
      let failure = "";
      for (const [index, row] of plan.picked.entries()) {
        bubble.show(`${text.name}中 ${index + 1}/${plan.picked.length}…`, true);
        const livePoints = readPoints();
        if (livePoints === null || pointsAfter(livePoints, row.cost, action) === null) {
          stop = stopText(row, plan.picked.length - index + plan.remaining, action);
          break;
        }
        if (done > 0 && gapMs > 0) {
          await delay(gapMs);
        }
        const error = await takeGiveaway(row.element, action, timeoutMs);
        if (error !== null) {
          failure = `${giveawayName(row.element)}：${error}`;
          break;
        }
        done++;
      }
      setRunning(false);
      if (done > 0) {
        onDone();
      }
      const summary = `已${text.name} ${done} 筆，現在 ${readPoints() ?? "?"} 點${stop ? `，${stop}` : ""}。`;
      bubble.show(failure ? `${summary}停在 ${failure}` : summary, failure !== "");
    };
    element.append(...buttons, bubble.element);
    return element;
  }
  async function takeGiveaway(row, action, timeoutMs) {
    const button = row.querySelector(buttonSelector[action]);
    if (!button) {
      return "找不到按鈕";
    }
    button.click();
    const answered = await waitUntil(row, () => row.querySelector(".giveaway__quick-entry-loading") === null, timeoutMs);
    if (!answered) {
      return "SteamGifts 沒有回應";
    }
    if (isEntered(row) === (action === "enter")) {
      return null;
    }
    const error = row.querySelector(".giveaway__quick-entry-error")?.textContent.trim() ?? "";
    return error === "" ? "SteamGifts 沒有接受" : error;
  }
  function waitUntil(root, condition, timeoutMs) {
    if (condition()) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const finish = (result) => {
        observer.disconnect();
        clearTimeout(timer);
        resolve(result);
      };
      const observer = new MutationObserver(() => {
        if (condition()) {
          finish(true);
        }
      });
      observer.observe(root, { childList: true, subtree: true });
      const timer = setTimeout(() => {
        finish(false);
      }, timeoutMs);
    });
  }
  function giveawayName(row) {
    return row.querySelector(".giveaway__heading__name")?.textContent.trim() ?? "?";
  }
  function delay(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  // src/quickEntry/quickEntry.ts
  var styleId3 = "ekko-quick-entry-style";
  var style = `
.giveaway__quick-entry-form .giveaway__quick-entry-btn--insert.is-locked {
    color: var(--color-green-3);
    cursor: pointer;
    pointer-events: auto;
}
.giveaway__quick-entry-form .giveaway__quick-entry-btn--insert.is-locked:hover {
    background-image: linear-gradient(#f2faec, #e4f2d8);
    color: var(--color-green-2);
}`;
  function improveQuickEntry(doc = document) {
    if (!doc.getElementById(styleId3)) {
      const element = doc.createElement("style");
      element.id = styleId3;
      element.textContent = style;
      doc.head.append(element);
      doc.addEventListener("click", closeTooltipOfClickedButton);
    }
  }
  function closeTooltipOfClickedButton(event) {
    const button = event.target?.closest?.(".giveaway__quick-entry-btn");
    button?.dispatchEvent(new MouseEvent("mouseout", { bubbles: false, relatedTarget: null }));
  }

  // src/main.ts
  async function main() {
    if (window.location.pathname.startsWith("/giveaways/search")) {
      hideOtherScriptsButtons();
      improveQuickEntry();
    }
    let sheetData = await getOrFetchData();
    console.log("Ekko SteamGifts Helper: updated");
    const pathname = window.location.pathname;
    let isGiveawaysPage;
    if (pathname.startsWith("/giveaways/search")) {
      isGiveawaysPage = true;
    } else if (pathname.startsWith("/giveaway/")) {
      isGiveawaysPage = false;
    } else {
      console.warn(`Ekko SteamGifts Helper: No modification applied. (Unknown page: ${pathname})`);
      return;
    }
    let filterCriteria = loadFilterCriteria();
    let filterPanel;
    const applyFilter = () => {
      injectFilterStyle();
      const hasSearchQuery = new URLSearchParams(window.location.search).has("q");
      const rows = readGiveawayRows(document);
      showEffectiveLevels(rows);
      showWantLevels(rows, filterCriteria.wantLevel);
      const { shown, hidden } = applyHiddenState(rows, filterCriteria, hasSearchQuery);
      filterPanel?.showHiddenCount(hidden);
      console.log(`Ekko SteamGifts Helper: \`giveaways\` ${shown} shown, ${hidden} hidden by the filter`);
    };
    const reannotate = () => {
      if (isGiveawaysPage) {
        headerModifier.modifyGiveaways();
        applyFilter();
      } else {
        headerModifier.modifyGiveaway();
      }
    };
    const onRefreshed = (name, updatedOn) => {
      if (markUpdated(sheetData, name, updatedOn)) {
        reannotate();
      }
    };
    let refetchingAll = null;
    const refetchAll = () => {
      refetchingAll ?? (refetchingAll = fetchData().then((data) => {
        sheetData = data;
      }).finally(() => {
        refetchingAll = null;
      }));
      return refetchingAll;
    };
    const onResync = async (appId) => {
      try {
        await (appId === null ? refetchAll() : refetchGame(sheetData, appId));
      } finally {
        headerModifier.useSheetData(sheetData);
        reannotate();
      }
    };
    const headerModifier = new HeaderModifier(sheetData, onRefreshed, onResync);
    const regionModifier = new RegionModifier();
    if (isGiveawaysPage) {
      const panel = createFilterPanel(filterCriteria, (criteria) => {
        filterCriteria = criteria;
        saveFilterCriteria(criteria);
        applyFilter();
      });
      filterPanel = panel;
      panel.mountAfter(listHeadingTitle(document));
      panel.element.append(createBulkEntryButtons({
        shownRows: () => readGiveawayRows(document).filter(({ element }) => !element.hasAttribute(hiddenAttribute)),
        onDone: applyFilter
      }));
      const count = headerModifier.modifyGiveaways();
      console.log(`Ekko SteamGifts Helper: \`giveaways\` ${count} headers modified`);
      applyFilter();
      const regionCount = await regionModifier.modifyGiveaways();
      console.log(`Ekko SteamGifts Helper: \`giveaways\` ${regionCount} region tags modified`);
      applyFilter();
    } else {
      const done = headerModifier.modifyGiveaway();
      console.log(`Ekko SteamGifts Helper: \`giveaway\` ${done ? "headers modified" : "No headers modification applied."}`);
      const regionDone = await regionModifier.modifyGiveaway();
      console.log(`Ekko SteamGifts Helper: \`giveaway\` ${regionDone ? "region tags modified" : "No region tags modification applied."}`);
    }
  }
  if (!runSetupPage(scriptName, [tokenKey, itadApiKeyKey])) {
    main().catch((error) => {
      console.error("Ekko SteamGifts Helper:", error);
    });
  }
})();
