// ==UserScript==
// @name         Ekko ITAD Mail Annotator
// @namespace    https://github.com/YiFanChen99/game-watchlist-keeper
// @version      2.2.2
// @description  In Gmail, show the games of each mail from ITAD with their sheet row's 購買/期待度, prices for those in your Waitlist, and a bundle's cheapest tier price
// @author       YiFanChen99
// @match        https://mail.google.com/*
// @match        https://yifanchen99.github.io/game-watchlist-keeper/setup.html
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_openInTab
// @connect      script.google.com
// @connect      script.googleusercontent.com
// @connect      www.fanatical.com
// @icon         https://mail.google.com/favicon.ico
// @downloadURL  https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/itad-mail/Script.user.js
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

  // ../game-record-writer/src/refresh.ts
  var refreshReadColumns = [
    Column.originalPrice,
    Column.lowestOff,
    Column.releaseDate,
    Column.reviewScore,
    Column.mode,
    Column.special,
    Column.detail
  ];
  var msPerDay = 24 * 60 * 60 * 1e3;
  var unreliableScorePrefix = "!";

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
  function formatPrice2(price) {
    return price === null ? "-" : String(Math.round(price));
  }
  function formatHistoricalLow({ historicalLow, historicalLowIsOutdated }) {
    const mark = historicalLowIsOutdated && historicalLow !== null ? unreliableScorePrefix : "";
    return `${mark}${formatPrice2(historicalLow)}`;
  }

  // src/mail.ts
  var doneAttribute = "data-ekko-itad";
  var itadSender = /@isthereanydeal\.com$/i;
  var senderSelector = ".gD[email]";
  function mailSender(link) {
    for (let element = link.parentElement; element; element = element.parentElement) {
      const sender = element.querySelector(senderSelector);
      if (sender) {
        return itadSender.test(sender.getAttribute("email") ?? "") ? "itad" : "other";
      }
    }
    return null;
  }
  function createAnnotation(after) {
    const annotation = document.createElement("span");
    Object.assign(annotation.style, { fontSize: "12px", color: "#ffb000" });
    after.after(annotation);
    return (content, title = "") => {
      annotation.replaceChildren(" (", ...typeof content === "string" ? [content] : content, ")");
      annotation.title = title;
    };
  }

  // src/annotator.ts
  var waitlistMark = "in Waitlist";
  var maxReadMatches = 3;
  function findGames(root) {
    const games = [];
    let withoutSender = 0;
    for (const link of root.querySelectorAll(`a[href*="isthereanydeal.com/game/"]:not([${doneAttribute}])`)) {
      const sender = mailSender(link);
      if (sender !== "itad") {
        link.setAttribute(doneAttribute, "");
        withoutSender += sender === null ? 1 : 0;
        continue;
      }
      const next = link.nextElementSibling;
      const mark = next instanceof HTMLElement && next.textContent?.trim() === waitlistMark ? next : null;
      games.push({ link, mark });
    }
    if (withoutSender) {
      console.warn(`ITAD Mail Annotator: no sender (${senderSelector}) found for ${withoutSender} ITAD links, skipped; has Gmail changed its page?`);
    }
    return games;
  }
  function formatInfo({ want, prices }) {
    const show = (format) => prices ? format(prices) : "?";
    return `W${want || "-"} $${show((all) => formatPrice2(all.wanted))}, 史$${show(formatHistoricalLow)}`;
  }
  function formatWant(game) {
    const want = String(game.K);
    return `${/^(\d|$)/.test(want) ? "W" : "W-"}${want}`;
  }
  var sheetLinkStyle = { color: "inherit", textDecoration: "underline", cursor: "pointer" };
  function renderInfo(info, sheetName) {
    if (!info.url) {
      const text = document.createElement("span");
      text.textContent = formatInfo(info);
      text.title = sheetName;
      return text;
    }
    const link = document.createElement("a");
    link.href = info.url;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = formatInfo(info);
    link.title = `${sheetName}
點一下開啟 Sheet 的這一列`;
    Object.assign(link.style, sheetLinkStyle);
    return link;
  }
  function renderWant(game, lookup) {
    const want = document.createElement("span");
    want.textContent = formatWant(game);
    want.title = game.B;
    if (game.appId === void 0) {
      return want;
    }
    want.title = `${game.B}
點一下開啟 Sheet 的這一列`;
    want.setAttribute("role", "link");
    Object.assign(want.style, sheetLinkStyle);
    want.addEventListener("click", () => {
      lookup.info(game).then(({ url }) => {
        if (url) {
          GM_openInTab(url, { active: true });
        }
      }).catch((error) => {
        console.error("ITAD Mail Annotator:", error);
        want.title = `${game.B}
讀取失敗：${error instanceof Error ? error.message : String(error)}`;
      });
    });
    return want;
  }
  async function annotateWaitlistGame(link, show, lookup) {
    show("讀取 Sheet…");
    try {
      const games = await lookup.match(link.textContent ?? "");
      if (!games.length) {
        show("Sheet 對不到", "Sheet 沒有這個名稱，或它的購買/期待度是空白或 0");
        return;
      }
      if (games.length > maxReadMatches) {
        show(`Sheet 對到 ${games.length} 筆`, games.map((game) => game.B).join("\n"));
        return;
      }
      const infos = await Promise.all(games.map((game) => lookup.info(game)));
      show(infos.flatMap((info, index) => [
        ...index ? [document.createTextNode(" / ")] : [],
        renderInfo(info, games[index]?.B ?? "")
      ]));
    } catch (error) {
      console.error("ITAD Mail Annotator:", error);
      show("讀取失敗", error instanceof Error ? error.message : String(error));
    }
  }
  async function annotateOtherGame(link, show, lookup) {
    try {
      const games = await lookup.match(link.textContent ?? "");
      if (games.length > maxReadMatches) {
        show(`Sheet 對到 ${games.length} 筆`, games.map((game) => game.B).join("\n"));
      } else if (games.length) {
        show(games.flatMap((game, index) => [
          ...index ? [document.createTextNode(" / ")] : [],
          renderWant(game, lookup)
        ]));
      }
    } catch (error) {
      console.error("ITAD Mail Annotator:", error);
    }
  }
  async function annotate({ link, mark }, lookup) {
    link.setAttribute(doneAttribute, "");
    const show = createAnnotation(mark ?? link);
    await (mark ? annotateWaitlistGame(link, show, lookup) : annotateOtherGame(link, show, lookup));
  }

  // ../bundle-price-scraper/src/fanatical.ts
  var fanaticalOrigin = "https://www.fanatical.com";
  var displayCurrency = "TWD";
  var pickAndMixPath = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?pick-and-mix\/([^/]+)\/?$/i;
  function fanaticalPickAndMixSlug(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    if (!/^(?:www\.)?fanatical\.com$/i.test(parsed.hostname)) {
      return null;
    }
    return pickAndMixPath.exec(parsed.pathname)?.[1] ?? null;
  }
  var fanaticalCatalogUrl = `${fanaticalOrigin}/api/all/en`;
  var fanaticalConversionRateUrl = `${fanaticalOrigin}/api/payment/get-conversion-rate/${displayCurrency}`;
  function parsePickAndMixTiers(catalogJson, slug, rateJson) {
    const { from, to, rate } = JSON.parse(rateJson);
    if (from !== "USD" || to !== displayCurrency || typeof rate !== "number" || !(rate > 0)) {
      throw new Error(`Fanatical 的匯率看不懂：${rateJson}`);
    }
    const bundle = JSON.parse(catalogJson).pickandmix?.find((entry) => entry.slug === slug);
    if (!bundle) {
      throw new Error(`Fanatical 找不到這個 bundle（可能已結束）：${slug}`);
    }
    const parsed = (bundle.tiers ?? []).map(({ quantity, price }) => {
      const totalCents = price.USD;
      if (typeof totalCents !== "number" || !(quantity > 0)) {
        throw new Error(`Fanatical 的 bundle 分級看不懂：${JSON.stringify({ quantity, price })}`);
      }
      const perItemCents = Math.round(totalCents / quantity);
      return { minimumItems: quantity, pricePerItem: Math.round(perItemCents * rate) / 100 };
    }).sort((a, b) => a.minimumItems - b.minimumItems);
    const [first, ...rest] = parsed;
    if (!first) {
      throw new Error("Fanatical 的 bundle 沒有分級");
    }
    return [first, ...rest];
  }
  async function fetchPickAndMixTiers(slug, fetchText2) {
    const [catalogJson, rateJson] = await Promise.all([
      fetchText2(fanaticalCatalogUrl),
      fetchText2(fanaticalConversionRateUrl)
    ]);
    return parsePickAndMixTiers(catalogJson, slug, rateJson);
  }

  // ../bundle-price-scraper/src/tier.ts
  function formatBundleTier({ minimumItems, pricePerItem }) {
    const price = pricePerItem.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${minimumItems}+ 款，每款 NT$${price}`;
  }

  // ../bundle-price-scraper/src/index.ts
  var bundleStoreHosts = ["fanatical.com"];
  function isBundleUrl(url) {
    return fanaticalPickAndMixSlug(url) !== null;
  }
  function fetchBundleTiers(url, fetchText2) {
    const slug = fanaticalPickAndMixSlug(url);
    if (slug === null) {
      return Promise.reject(new Error(`不支援的 bundle 網址：${url}`));
    }
    return fetchPickAndMixTiers(slug, fetchText2);
  }

  // src/bundle.ts
  var affiliateRedirect = { host: /(^|\.)awin1\.com$/i, parameter: "ued" };
  function storeUrlOf(href) {
    try {
      const url = new URL(href);
      if (affiliateRedirect.host.test(url.hostname)) {
        return url.searchParams.get(affiliateRedirect.parameter) ?? href;
      }
    } catch {
    }
    return href;
  }
  function findBundles(root) {
    const selector = bundleStoreHosts.map((host) => `a[href*="${host}"]:not([${doneAttribute}])`).join(", ");
    const bundles = [];
    for (const link of root.querySelectorAll(selector)) {
      const url = storeUrlOf(link.href);
      if (mailSender(link) !== "itad" || !isBundleUrl(url)) {
        link.setAttribute(doneAttribute, "");
        continue;
      }
      bundles.push({ link, url });
    }
    return bundles;
  }
  function createBundleLookup(fetchText2) {
    const bundles = /* @__PURE__ */ new Map();
    return (url) => {
      let tiers = bundles.get(url);
      if (!tiers) {
        tiers = fetchBundleTiers(url, fetchText2);
        tiers.catch(() => bundles.delete(url));
        bundles.set(url, tiers);
      }
      return tiers;
    };
  }
  async function annotateBundle({ link, url }, lookup) {
    link.setAttribute(doneAttribute, "");
    const show = createAnnotation(link);
    show("讀取 bundle…");
    try {
      const [cheapest] = await lookup(url);
      show(formatBundleTier(cheapest));
    } catch (error) {
      console.error("ITAD Mail Annotator:", error);
      show("讀取失敗", error instanceof Error ? error.message : String(error));
    }
  }

  // src/tampermonkey.ts
  var scriptName = "ITAD Mail Annotator";
  var withSheetApi = createWithSheetApi(scriptName);

  // src/sheet.ts
  var dumpKey = "sheetDump";
  var dumpLifetimeMs = 24 * 60 * 60 * 1e3;
  async function fetchGames() {
    const cached = GM_getValue(dumpKey, null);
    if (cached && Date.now() - cached.time <= dumpLifetimeMs) {
      return cached.games;
    }
    console.log("ITAD Mail Annotator: fetching the sheet ...");
    const { games } = await withSheetApi((api) => api.fetchDump());
    GM_setValue(dumpKey, { games, time: Date.now() });
    return games;
  }
  var cellText = (value) => String(value ?? "").trim();
  var SheetLookup = class {
    constructor() {
      this.matcher = null;
      this.rows = /* @__PURE__ */ new Map();
    }
    /**
     * Matches `name` like the SteamGifts annotator: normalized, `/`-separated aliases, a trailing
     * `xxx Edition` dropped; exact matches win, otherwise every partial match. The dump leaves out
     * rows whose 購買/期待度 is blank or 0, so those never match.
     */
    async match(name) {
      this.matcher ?? (this.matcher = fetchGames().then((games) => createNameMatcher(games, (game) => game.B)).catch((error) => {
        this.matcher = null;
        throw error;
      }));
      return (await this.matcher)(name);
    }
    /** The row's 購買/期待度, prices and link; a game without an app id gets the dump's want level only. */
    info(game) {
      const { appId } = game;
      if (appId === void 0) {
        return Promise.resolve({ want: cellText(game.K), prices: null, url: null });
      }
      let row = this.rows.get(appId);
      if (!row) {
        row = withSheetApi((api) => api.readRow(appId, [Column.wantLevel, ...priceColumns])).then(({ values, url }) => ({
          want: cellText(values[Column.wantLevel]),
          prices: toPrices(values),
          url: url ?? null
        }));
        row.catch(() => this.rows.delete(appId));
        this.rows.set(appId, row);
      }
      return row;
    }
  };

  // src/main.ts
  function main() {
    const lookup = new SheetLookup();
    const bundleLookup = createBundleLookup(fetchText);
    const scan = () => {
      for (const game of findGames(document)) {
        void annotate(game, lookup);
      }
      for (const bundle of findBundles(document)) {
        void annotateBundle(bundle, bundleLookup);
      }
    };
    let pending;
    new MutationObserver(() => {
      pending ?? (pending = setTimeout(() => {
        pending = void 0;
        scan();
      }, 300));
    }).observe(document.body, { childList: true, subtree: true });
    scan();
  }
  if (!runSetupPage(scriptName, [tokenKey])) {
    main();
  }
})();
