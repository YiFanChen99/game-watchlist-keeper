// ==UserScript==
// @name         Ekko ITAD Waitlist Rule Writer
// @namespace    https://github.com/YiFanChen99/game-watchlist-keeper
// @version      1.5.0
// @description  On an IsThereAnyDeal game page opened from the sheet's link, set the game's Waitlist rule to the price limit and price cut the link carries, in TWD with the default shops, and press Save, adding the game to the Waitlist first when it is not in it, or remove the game from the Waitlist, closing the tab 3 seconds after a change
// @author       YiFanChen99
// @match        https://isthereanydeal.com/game/*
// @grant        window.close
// @icon         https://isthereanydeal.com/public/icons/favicon-96x96-cf2daf2d.png
// @downloadURL  https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/itad/Script.user.js
// ==/UserScript==

"use strict";
(() => {
  // src/messageBox.ts
  var messageLifetimeMs = 6e4;
  var MessageBox = class {
    constructor(document2) {
      this.box = document2.createElement("div");
      this.box.id = "EkkoItadWaitlistRuleWriter";
      Object.assign(this.box.style, {
        position: "fixed",
        right: "16px",
        bottom: "16px",
        zIndex: "10000",
        display: "none",
        maxWidth: "420px",
        padding: "8px 12px",
        whiteSpace: "pre-line",
        fontSize: "14px",
        lineHeight: "20px",
        color: "#fff",
        background: "rgba(0, 0, 0, 0.8)",
        borderRadius: "4px",
        cursor: "pointer"
      });
      this.box.title = "點一下關閉";
      this.box.addEventListener("click", () => {
        this.show("", false);
      });
      document2.body.append(this.box);
    }
    /**
     * @param message `''` hides the box.
     * @param persist Keep the message until clicked instead of hiding it after a minute.
     */
    show(message, persist) {
      clearTimeout(this.hideTimer);
      this.box.textContent = message;
      this.box.style.display = message ? "block" : "none";
      if (message && !persist) {
        this.hideTimer = setTimeout(() => {
          this.show("", false);
        }, messageLifetimeMs);
      }
    }
  };

  // src/pageRequest.ts
  var ruleHashPrefix = "#ekko-rule=";
  var removeHash = "#ekko-remove";
  var PageRequestError = class extends Error {
  };
  function parsePageRequest(hash) {
    if (hash === removeHash) {
      return { kind: "remove" };
    }
    if (!hash.startsWith(ruleHashPrefix)) {
      return null;
    }
    const text2 = decodeURIComponent(hash.slice(ruleHashPrefix.length));
    const match = /^(\d+(?:\.\d+)?),(\d+)$/.exec(text2);
    const price = Number(match?.[1]);
    const cut = Number(match?.[2]);
    if (!match || price <= 0 || cut > 100) {
      throw new PageRequestError(`網址的「${ruleHashPrefix}${text2}」不是「價格,折扣」：價格要大於 0，折扣是 0–100 的整數。`);
    }
    return { kind: "rule", limits: { price, cut } };
  }
  function sameLimits(a, b) {
    return Math.abs(a.price - b.price) < 5e-3 && a.cut === b.cut;
  }
  function formatLimits({ price, cut }, currency = "TWD") {
    const priceText = Number.isInteger(price) ? String(price) : price.toFixed(2);
    return `≤${priceText}${currency === "TWD" ? "" : ` ${currency}`}、${cut}%`;
  }

  // src/rulePage.ts
  var RulePageError = class extends Error {
  };
  var defaultTiming = { pollMs: 100, pageMs: 15e3, clickMs: 2e3, dialogMs: 15e3, saveMs: 1e4 };
  var ruleCurrency = "TWD";
  var delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function waitFor(read, timeoutMs, pollMs) {
    const deadline = Date.now() + timeoutMs;
    for (; ; ) {
      const value = read();
      if (value) {
        return value;
      }
      if (Date.now() >= deadline) {
        return null;
      }
      await delay(pollMs);
    }
  }
  async function clickUntil(target, done, timeoutMs, timing) {
    const deadline = Date.now() + timeoutMs;
    while (!done() && Date.now() < deadline) {
      target.click();
      await waitFor(done, Math.min(timing.clickMs, Math.max(0, deadline - Date.now())), timing.pollMs);
    }
    return done();
  }
  function text(element) {
    return (element?.textContent ?? "").replace(/\s+/g, " ").trim();
  }
  function findWaitButton(document2) {
    return document2.querySelector("button.wait");
  }
  function isInWaitlist(document2) {
    return findWaitButton(document2)?.classList.contains("active") ?? false;
  }
  function parseRuleText(ruleText) {
    const price = /\bprice less than\D*?(\d[\d,]*(?:\.\d+)?)/i.exec(ruleText)?.[1];
    if (price === void 0) {
      throw new RulePageError(`這款的規則不是「Price less than」，沒有改：${ruleText}`);
    }
    const cut = /\bcut at least (\d+)%/i.exec(ruleText)?.[1];
    return { price: Number(price.replace(/,/g, "")), cut: cut === void 0 ? 0 : Number(cut) };
  }
  function findCustomRules(document2) {
    return [...document2.querySelectorAll("button.rule")].filter((button) => /^specific\b/i.test(text(button)));
  }
  function showsLimits(document2, limits) {
    const rule = findCustomRules(document2)[0];
    return !!rule && sameLimits(parseRuleText(text(rule)), limits);
  }
  function findGameRule(document2) {
    const wait = findWaitButton(document2);
    if (!wait) {
      throw new RulePageError("頁面上找不到 Wait 按鈕：可能還沒登入 ITAD，或 ITAD 改版了。");
    }
    if (!wait.classList.contains("active")) {
      throw new RulePageError("這款不在 Waitlist，沒有改。");
    }
    const custom = findCustomRules(document2);
    const [button] = custom;
    if (!button) {
      throw new RulePageError("這款沒有專屬規則（只套用預設規則），沒有改。請先在 ITAD 為它建立規則。");
    }
    if (custom.length > 1) {
      throw new RulePageError(`這款有 ${custom.length} 條專屬規則，不知道要改哪一條，沒有改。`);
    }
    parseRuleText(text(button));
    return button;
  }
  function openDialogs(document2) {
    return [...document2.querySelectorAll("dialog")].filter((dialog) => dialog.open);
  }
  function isClosed(dialog) {
    return !dialog.open || !dialog.isConnected;
  }
  function closeDialog(dialog) {
    dialog.querySelector("button.modal-close")?.click();
  }
  function closeOpenDialogs(document2) {
    openDialogs(document2).reverse().forEach(closeDialog);
  }
  async function openEditor(rule, timing = defaultTiming) {
    const document2 = rule.ownerDocument;
    await clickUntil(rule, () => openDialogs(document2).length > 0, timing.dialogMs, timing);
    const [dialog, ...extras] = openDialogs(document2);
    if (!dialog) {
      throw new RulePageError("點了規則，但編輯框沒有出現。");
    }
    extras.forEach(closeDialog);
    if (!dialog.querySelector(".box.specific")) {
      closeDialog(dialog);
      throw new RulePageError("開出來的編輯框不是這款的專屬規則，沒有改。");
    }
    return dialog;
  }
  function findFields(dialog) {
    const priceLabel = [...dialog.querySelectorAll("label")].find((label) => label.querySelector("input[type=radio]") && /^Price less than\b/i.test(text(label)));
    const priceRadio = priceLabel?.querySelector("input[type=radio]");
    const price = priceLabel?.querySelector("input[type=text]");
    const currency = priceLabel?.querySelector("button");
    const cutHeading = [...dialog.querySelectorAll("h3")].find((heading) => text(heading) === "Price Cut");
    const cutBox = cutHeading?.nextElementSibling;
    const cut = cutBox?.querySelector("input[type=text]");
    const cutSlider = cutBox?.querySelector('[style*="left"]');
    const shops = dialog.querySelector(".shops");
    const defaultShops = [...shops?.querySelectorAll("label") ?? []].find((label) => text(label) === "Use default shop selection")?.querySelector("input[type=checkbox]");
    const save = [...dialog.querySelectorAll("footer button")].find((button) => text(button) === "Save");
    if (!priceRadio || !price || !currency || !cut || !cutSlider || !shops || !defaultShops || !save) {
      throw new RulePageError("編輯框裡找不到價格、折扣、折扣的滑桿、Use default shop selection 或 Save，ITAD 可能改版了，沒有改。");
    }
    return { priceRadio, price, currency, cut, cutSlider, defaultShops, shops, save };
  }
  function readEditor(fields) {
    return {
      limits: { price: Number(fields.price.value || 0), cut: Number(fields.cut.value || 0) },
      currency: text(fields.currency),
      defaultShops: fields.defaultShops.checked
    };
  }
  function takesDefaultShops(fields) {
    return fields.defaultShops.checked && ![...fields.shops.querySelectorAll("button")].some((button) => text(button) === "Select shops");
  }
  async function chooseRuleCurrency(currency, timing) {
    const document2 = currency.ownerDocument;
    const findPicker = () => openDialogs(document2).find((dialog) => text(dialog.querySelector("h2")) === "Currency");
    await clickUntil(currency, () => !!findPicker(), timing.dialogMs, timing);
    const picker = findPicker();
    if (!picker) {
      throw new RulePageError(`規則的幣別是 ${text(currency)}，點了幣別，但幣別選單沒有出現，沒有改。`);
    }
    const item = [...picker.querySelectorAll("button.item")].find((button) => text(button.querySelector(".code")) === ruleCurrency);
    if (!item || !await clickUntil(item, () => item.classList.contains("is-selected"), timing.dialogMs, timing)) {
      throw new RulePageError(`幣別選單裡選不到 ${ruleCurrency}，沒有改。`);
    }
    const select = [...picker.querySelectorAll("footer button")].find((button) => text(button) === "Select");
    if (!select) {
      throw new RulePageError("幣別選單裡找不到 Select，ITAD 可能改版了，沒有改。");
    }
    select.click();
    if (!await waitFor(() => isClosed(picker) && text(currency) === ruleCurrency, timing.dialogMs, timing.pollMs)) {
      throw new RulePageError(`按了 Select，但幣別沒有變成 ${ruleCurrency}，沒有改。`);
    }
  }
  function sliderCut(slider) {
    const left = /\bleft:\s*(\d+(?:\.\d+)?)%/.exec(slider.getAttribute("style") ?? "")?.[1];
    return left === void 0 ? null : Number(left);
  }
  function enter(input, value) {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new Event("blur"));
  }
  async function editRule(dialog, limits, timing, isNew = false) {
    const fields = findFields(dialog);
    if (isNew) {
      await clickUntil(fields.priceRadio, () => fields.priceRadio.checked, timing.dialogMs, timing);
    }
    if (!fields.priceRadio.checked) {
      throw new RulePageError("這款的規則不是「Price less than」，沒有改。");
    }
    const before = readEditor(fields);
    if (sameLimits(before.limits, limits) && before.currency === ruleCurrency && before.defaultShops) {
      closeDialog(dialog);
      if (!await waitFor(() => isClosed(dialog), timing.dialogMs, timing.pollMs)) {
        throw new RulePageError("規則已經是這個值，但編輯框關不掉，請手動關閉（沒有存）。");
      }
      return { before, changed: false };
    }
    if (before.currency !== ruleCurrency) {
      await chooseRuleCurrency(fields.currency, timing);
    }
    enter(fields.price, String(limits.price));
    enter(fields.cut, String(limits.cut));
    if (!fields.defaultShops.checked) {
      fields.defaultShops.click();
    }
    if (!await waitFor(() => takesDefaultShops(fields), timing.dialogMs, timing.pollMs)) {
      throw new RulePageError("勾了 Use default shop selection，但編輯框沒有接受，沒有存。");
    }
    if (!await waitFor(() => sliderCut(fields.cutSlider) === limits.cut, timing.dialogMs, timing.pollMs)) {
      throw new RulePageError(`填了折扣 ${limits.cut}%，但編輯框沒有接受，沒有存。`);
    }
    fields.save.click();
    if (!await waitFor(() => isClosed(dialog), timing.saveMs, timing.pollMs)) {
      throw new RulePageError("按了 Save，但編輯框沒有關閉，請看一下編輯框裡的訊息。");
    }
    return { before, changed: true };
  }
  async function setRule(document2, limits, timing = defaultTiming) {
    await waitFor(() => isInWaitlist(document2) && findCustomRules(document2).length > 0, timing.pageMs, timing.pollMs);
    const dialog = await openEditor(findGameRule(document2), timing);
    let result;
    try {
      result = await editRule(dialog, limits, timing);
    } catch (error) {
      closeOpenDialogs(document2);
      throw error;
    }
    if (result.changed && !await waitFor(() => showsLimits(document2, limits), timing.saveMs, timing.pollMs)) {
      throw new RulePageError("按了 Save，但頁面上的規則沒有變成新的值，請重新整理確認。");
    }
    return result;
  }

  // src/waitlistAddition.ts
  function hasLoadedUserData() {
    return performance.getEntriesByType("resource").some((entry) => new URL(entry.name).pathname === "/user/data/" && entry.responseStatus === 200);
  }
  async function checkInWaitlist(document2, timing = defaultTiming) {
    await waitFor(() => isInWaitlist(document2) || findWaitButton(document2) && hasLoadedUserData(), timing.pageMs, timing.pollMs);
    if (!findWaitButton(document2)) {
      throw new RulePageError("頁面上找不到 Wait 按鈕：可能還沒登入 ITAD，或 ITAD 改版了。");
    }
    if (!isInWaitlist(document2) && !hasLoadedUserData()) {
      throw new RulePageError("ITAD 沒有載入你的 Waitlist：可能還沒登入，或載入失敗，沒有改。");
    }
    return await waitFor(() => isInWaitlist(document2), timing.clickMs, timing.pollMs) ?? false;
  }
  function findButton(dialog, label) {
    return [...dialog.querySelectorAll("button")].find((button) => text(button) === label);
  }
  function findCategoryDialog(document2) {
    return openDialogs(document2).find((dialog) => text(dialog.querySelector("h2")) === "Select category");
  }
  function findCreateButton(document2) {
    return openDialogs(document2).filter((dialog) => text(dialog.querySelector("header .subtitle")) === "Rule Selection").map((dialog) => findButton(dialog, "Create game rule")).find((button) => button !== void 0);
  }
  function findEditors(document2) {
    return openDialogs(document2).filter((dialog) => dialog.querySelector(".box.specific"));
  }
  async function confirmCategory(dialog, timing) {
    const confirm = findButton(dialog, "Confirm");
    if (!confirm || !dialog.querySelector("button.item.is-selected")) {
      throw new RulePageError("「Select category」裡找不到選好的分類或 Confirm，ITAD 可能改版了。");
    }
    if (!await clickUntil(confirm, () => isClosed(dialog), timing.dialogMs, timing)) {
      throw new RulePageError("按了 Confirm，但「Select category」沒有關閉。");
    }
  }
  async function openNewRule(document2, timing) {
    const hasEditor = () => findEditors(document2).length > 0;
    await waitFor(() => hasEditor() || findCreateButton(document2) !== void 0 || isInWaitlist(document2), timing.dialogMs, timing.pollMs);
    const create = findCreateButton(document2);
    if (create) {
      await clickUntil(create, hasEditor, timing.dialogMs, timing);
    }
    const [editor, ...extras] = findEditors(document2);
    if (!editor) {
      throw new RulePageError(create ? "點了 Create game rule，但編輯框沒有出現。" : "「Rule Selection」或裡面的 Create game rule 沒有出現。");
    }
    extras.forEach(closeDialog);
    return editor;
  }
  async function addToWaitlist(document2, limits, timing = defaultTiming) {
    const wait = findWaitButton(document2);
    if (!wait || isInWaitlist(document2)) {
      throw new RulePageError("找不到還沒加入的 Wait 按鈕，沒有加入。");
    }
    try {
      const responds = () => openDialogs(document2).length > 0 || isInWaitlist(document2);
      if (!await clickUntil(wait, responds, timing.dialogMs, timing)) {
        throw new RulePageError("點了 Wait，但 ITAD 沒有反應。");
      }
      const category = findCategoryDialog(document2);
      if (category) {
        await confirmCategory(category, timing);
      }
      await editRule(await openNewRule(document2, timing), limits, timing, true);
      if (!await waitFor(() => isInWaitlist(document2) && findCustomRules(document2).length > 0, timing.saveMs, timing.pollMs)) {
        throw new RulePageError("存了規則，但頁面上沒有出現 Waitlist 和專屬規則。");
      }
    } catch (error) {
      closeOpenDialogs(document2);
      if (!(error instanceof RulePageError)) {
        throw error;
      }
      throw new RulePageError(isInWaitlist(document2) ? `${error.message}這款已加入 Waitlist，但規則沒有設好，請在 ITAD 確認。` : `${error.message}沒有完成加入 Waitlist，請重新整理確認。`);
    }
    if (!await waitFor(() => showsLimits(document2, limits), timing.saveMs, timing.pollMs)) {
      throw new RulePageError("已加入 Waitlist，但頁面上的規則不是要設的值，請重新整理確認。");
    }
  }

  // src/waitlistRemoval.ts
  var confirmTitle = "Remove from Waitlist?";
  function findConfirmDialogs(document2) {
    return openDialogs(document2).filter((dialog) => text(dialog.querySelector("h2")) === confirmTitle);
  }
  function findDialogButton(dialog, className, label) {
    return [...dialog.querySelectorAll(`button.${className}`)].find((button) => text(button) === label);
  }
  function cancel(dialog) {
    findDialogButton(dialog, "cancel", "Cancel")?.click();
  }
  function describeRule(ruleText) {
    try {
      const { price, cut } = parseRuleText(ruleText);
      return `≤$${price}、${cut}%`;
    } catch (error) {
      if (!(error instanceof RulePageError)) {
        throw error;
      }
      return ruleText.replace(/^specific\s*/i, "");
    }
  }
  async function removeFromWaitlist(document2, timing = defaultTiming) {
    const wait = await waitFor(() => isInWaitlist(document2) && findWaitButton(document2), timing.pageMs, timing.pollMs);
    if (!wait) {
      if (!findWaitButton(document2)) {
        throw new RulePageError("頁面上找不到 Wait 按鈕：可能還沒登入 ITAD，或 ITAD 改版了。");
      }
      return { removed: false, rules: [] };
    }
    await clickUntil(wait, () => findConfirmDialogs(document2).length > 0 || !isInWaitlist(document2), timing.dialogMs, timing);
    const [dialog, ...extras] = findConfirmDialogs(document2);
    extras.forEach(cancel);
    if (!dialog) {
      throw new RulePageError(isInWaitlist(document2) ? `點了 Wait，但「${confirmTitle}」沒有出現，沒有移除。` : `點了 Wait，沒有出現「${confirmTitle}」就不在 Waitlist 了，請重新整理確認。`);
    }
    const confirm = findDialogButton(dialog, "primary", "Confirm");
    if (!confirm) {
      cancel(dialog);
      throw new RulePageError(`「${confirmTitle}」裡找不到 Confirm，ITAD 可能改版了，沒有移除。`);
    }
    const rules = findCustomRules(document2).map((rule) => describeRule(text(rule)));
    confirm.click();
    if (!await waitFor(() => isClosed(dialog) && !isInWaitlist(document2), timing.saveMs, timing.pollMs)) {
      throw new RulePageError("按了 Confirm，但頁面上這款還在 Waitlist，請重新整理確認。");
    }
    return { removed: true, rules };
  }

  // src/main.ts
  var closeDelayMs = 3e3;
  function formatRule({ limits, currency, defaultShops }) {
    return `${formatLimits(limits, currency)}${defaultShops ? "" : "、指定商店"}`;
  }
  async function applyRule(limits) {
    if (!await checkInWaitlist(document)) {
      await addToWaitlist(document, limits);
      return { message: `已加入 Waitlist，規則是 ${formatLimits(limits)}。`, changed: true };
    }
    const { before, changed } = await setRule(document, limits);
    return changed ? { message: `已把規則改成 ${formatLimits(limits)}（原本 ${formatRule(before)}）。`, changed } : { message: `規則已經是 ${formatLimits(limits)}，沒有變更。`, changed };
  }
  async function applyRemoval() {
    const { removed, rules } = await removeFromWaitlist(document);
    if (!removed) {
      return { message: "這款不在 Waitlist，沒有移除。", changed: false };
    }
    const before = rules.length > 0 ? `原本規則 ${rules.join("；")}` : "原本沒有專屬規則";
    return { message: `已從 Waitlist 移除（${before}）。`, changed: true };
  }
  async function applyPageRequest(messageBox) {
    let request;
    try {
      request = parsePageRequest(location.hash);
    } catch (error) {
      if (!(error instanceof PageRequestError)) {
        throw error;
      }
      messageBox().show(error.message, true);
      return;
    }
    if (!request) {
      return;
    }
    history.replaceState(history.state, "", location.pathname + location.search);
    messageBox().show(request.kind === "rule" ? `正在把規則改成 ${formatLimits(request.limits)}…` : "正在從 Waitlist 移除…", true);
    try {
      const { message, changed } = request.kind === "rule" ? await applyRule(request.limits) : await applyRemoval();
      messageBox().show(message, false);
      if (changed) {
        setTimeout(() => {
          window.close();
        }, closeDelayMs);
      }
    } catch (error) {
      if (!(error instanceof RulePageError)) {
        console.error(error);
      }
      messageBox().show(error instanceof Error ? error.message : String(error), true);
    }
  }
  function main() {
    let box;
    const messageBox = () => box ?? (box = new MessageBox(document));
    void applyPageRequest(messageBox);
    window.addEventListener("hashchange", () => {
      void applyPageRequest(messageBox);
    });
  }
  main();
})();
