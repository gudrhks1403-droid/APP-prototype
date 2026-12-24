"use strict";

const app = document.querySelector("#prototype");
const screens = new Map(JSON.parse(document.querySelector("#screen-data").textContent)
  .map(screen => [screen.id, screen]));
const nodeId = number => "864:" + number;
const start = nodeId(4531);
const home = nodeId(4596);
const fields = new Map();
const selections = new Map();
const scrollPositions = new Map();
const cart = [{ count: 1 }, { count: 1 }];
const tabDestinations = { HOME: 4596, DISCOVER: 4852, SHOP: 6124, "MY PAGE": 7050 };
const inferredLinks = {
  4599: 6678, 6624: 6723, 6625: 6723,
};
const detailTabs = { 상세정보: 6338, 리뷰: 6401, "배송·교환": 6426 };
const detailScreens = new Set(Object.values(detailTabs).map(nodeId));
const originalProductName = "여우 원포인트 카드케이스";
const productCards = [
  '[data-name="상품 카드"]',
  '[data-name="WF / HOME / Accessory Card"]',
  '[data-name="상품 2열"] > [data-node-id]',
  '[data-name^="상품 행 "] > [data-node-id]',
].join(", ");
const quizRows = new Set([
  "무드 선택 행", "캐릭터 스타일 선택 행", "표현 방식 선택 행", "조건 기반 추천 카드 행",
  "카테고리 선택 행", "키워드 행", "디자인 스타일 카드 행", "컬러 스와치 행",
  "컬러 스와치 행 · 추가", "선택 행 1", "선택 행 2", "선택 옵션",
]);

const isReload = performance.getEntriesByType("navigation")[0]?.type === "reload";
let current = isReload ? start : screenFromUrl();
let overlay;
let timer;
let guest = false;
let search = "";
let optionQuantity = 1;
let paymentMethod = "카드 결제";

function screenFromUrl() {
  const id = location.hash.slice(1);
  return screens.has(id) ? id : start;
}

function findNode(root, id) {
  return root.querySelector('[data-node-id="' + id + '"]');
}

function rememberScroll() {
  scrollPositions.set(current, Array.from(app.querySelectorAll(".prototype-scroll"), element => element.scrollTop));
}

function navigate(target, replace = false, productCard = history.state?.productCard) {
  if (!screens.has(target)) return;
  rememberScroll();
  const step = history.state?.step ?? 0;
  const state = { step: replace ? step : step + 1 };
  if (detailScreens.has(target) && productCard) state.productCard = productCard;
  history[replace ? "replaceState" : "pushState"](state, "", "#" + target);
  render(target);
}

function goBack() {
  if (overlay) return closeOverlay();
  if (history.state?.step > 0) {
    rememberScroll();
    history.back();
  } else if (current !== home) {
    navigate(home, true);
  }
}

function cloneScreen(id) {
  return document.getElementById("screen-" + id).content.cloneNode(true);
}

function render(id, restoreScroll = false) {
  clearTimeout(timer);
  current = id;
  overlay = undefined;
  const screen = screens.get(id);
  app.style.width = screen.width + "px";
  app.style.height = screen.height + "px";
  app.setAttribute("aria-label", screen.name);
  app.replaceChildren(cloneScreen(id));
  const productCard = detailScreens.has(id) ? history.state?.productCard : undefined;
  if (productCard) {
    const template = document.getElementById("screen-" + productCard.screen);
    const card = template && findNode(template.content, productCard.node);
    if (card) renderProduct(app, id, readProduct(card));
  }
  prepare(app, screen);
  if (restoreScroll) {
    const saved = scrollPositions.get(id) ?? [];
    app.querySelectorAll(".prototype-scroll").forEach((element, index) => {
      element.scrollTop = saved[index] ?? 0;
    });
  }
  if (id === start) timer = setTimeout(() => navigate(nodeId(4535), true), 2000);
  if (screen.timer) timer = setTimeout(() => navigate(screen.timer[1], true), screen.timer[0]);
}

function openOverlay(id, source) {
  const screen = screens.get(id);
  const layer = document.createElement("div");
  layer.className = "prototype-overlay";
  const content = document.createElement("section");
  content.className = "prototype-overlay-content";
  content.style.width = screen.width + "px";
  content.style.height = screen.height + "px";
  content.setAttribute("role", "dialog");
  content.setAttribute("aria-modal", "true");
  content.setAttribute("aria-label", screen.name);
  content.append(cloneScreen(id));
  layer.append(content);
  app.firstElementChild.inert = true;
  app.append(layer);
  overlay = { id, layer, source };
  prepare(content, screen);
  content.querySelector("[data-control]")?.focus({ preventScroll: true });
}

function closeOverlay() {
  if (!overlay) return;
  const { layer, source } = overlay;
  layer.remove();
  overlay = undefined;
  app.firstElementChild.inert = false;
  source.focus({ preventScroll: true });
}

function markControl(element, label) {
  element.dataset.control = "";
  if (element.tagName !== "BUTTON") {
    element.tabIndex = 0;
    element.setAttribute("role", "button");
  }
  if (label) element.setAttribute("aria-label", label);
}

function readProduct(card) {
  const labels = Array.from(card.querySelectorAll("p"), paragraph => paragraph.textContent.trim())
    .filter(Boolean);
  const priceIndex = labels.findIndex(label => /^[\d,]+\s*원(?:\s*~)?$/.test(label));
  const name = priceIndex > 0 ? labels[priceIndex - 1] : labels[0];
  return {
    name: name || card.dataset.name || "상품",
    price: labels[priceIndex] ?? "가격 정보 없음",
    visual: card.firstElementChild,
  };
}

function replaceProductImage(slot, product) {
  const images = product.visual?.querySelectorAll("img");
  slot.classList.add("prototype-product-visual");
  if (images?.length > 1) {
    const artwork = product.visual.cloneNode(true);
    artwork.querySelectorAll("[data-node-id]").forEach(node => node.removeAttribute("data-node-id"));
    artwork.removeAttribute("data-node-id");
    artwork.setAttribute("role", "img");
    artwork.setAttribute("aria-label", product.name);
    artwork.classList.add("prototype-product-artwork");
    slot.replaceChildren(artwork);
  } else if (images?.length === 1) {
    const image = document.createElement("img");
    image.src = images[0].getAttribute("src");
    image.alt = product.name;
    slot.replaceChildren(image);
  } else {
    slot.textContent = "상품 이미지 준비 중";
  }
}

function renderProduct(root, screen, product) {
  if (product.name === originalProductName) return;
  root.firstElementChild.dataset.sharedProduct = "";
  const node = number => findNode(root, nodeId(number));
  if (screen === nodeId(6338)) {
    replaceProductImage(node(6349), product);
    node(6354).hidden = true;
    node(6355).textContent = product.name;
    node(6356).textContent = product.price;
    node(6357).hidden = true;
    // The original detail blocks describe the fox case and use its extra photos.
    for (const number of [6371, 6376, 6377, 6389, 6390]) node(number).remove();
  } else {
    const review = screen === nodeId(6401);
    const [image, title, option, price] = review ? [6409, 6411, 6412, 6413] : [6434, 6436, 6437, 6438];
    replaceProductImage(node(image), product);
    node(title).textContent = product.name;
    node(option).hidden = true;
    node(price).textContent = product.price;
  }
}

function addInput(label, placeholder, id, initialValue = "") {
  const input = document.createElement("input");
  input.className = placeholder.className + " prototype-field";
  input.type = /비밀번호/.test(label) ? "password" : /이메일/.test(label) ? "email" : "text";
  input.setAttribute("aria-label", label);
  input.autocomplete = "off";
  if (/연락처|휴대폰 번호|인증번호/.test(label)) input.inputMode = "tel";
  input.placeholder = placeholder.textContent.trim();
  input.value = fields.get(id) ?? initialValue;
  if (input.type !== "password") input.addEventListener("input", () => fields.set(id, input.value));
  placeholder.replaceWith(input);
  return input;
}

function prepare(root, screen) {
  for (const [id, direction] of screen.scroll) {
    const element = findNode(root, id);
    if (!element) continue;
    element.classList.add("prototype-scroll");
    if (direction !== "HORIZONTAL") element.style.overflowY = "auto";
    if (direction !== "VERTICAL") element.style.overflowX = "auto";
  }
  for (const [id, action] of Object.entries(screen.controls)) {
    const element = findNode(root, id);
    if (!element) continue;
    const label = element.getAttribute("aria-label") || (action[0] === "back" ? "뒤로가기" : "");
    markControl(element, label);
    const parent = element.parentElement;
    if (/^(CTA|탭 \/|다음$|이전$)/.test(parent.dataset.name ?? "")) parent.dataset.hitTarget = id;
  }
  root.querySelectorAll('[data-name="WF / Input"]').forEach(element => {
    const label = element.firstElementChild?.textContent.trim();
    const placeholder = element.querySelector('[data-name="입력 영역"] p');
    if (!label || !placeholder) return;
    const input = addInput(label, placeholder, element.dataset.nodeId, label === "검색" ? search : "");
    if (label === "검색") {
      input.type = "search";
      input.addEventListener("input", () => filterSearch(root, input.value));
      if (input.value) filterSearch(root, input.value);
    }
  });
  const shopSearch = root.querySelector('[data-name="상품 검색 입력창"] p');
  if (shopSearch) {
    const input = addInput("상품 검색", shopSearch, "shop-search", search);
    input.type = "search";
    input.addEventListener("input", () => { search = input.value; });
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") navigate(nodeId(6212));
    });
  }
  root.querySelectorAll("[data-name]").forEach(element => {
    const name = element.dataset.name;
    const label = element.textContent.trim();
    if (quizRows.has(name)) {
      for (const item of element.children) {
        if (!item.dataset.nodeId || item.dataset.control !== undefined || !item.textContent.trim()) continue;
        item.dataset.toggle = name === "선택 옵션" ? "single" : "multiple";
        const selected = selections.has(item.dataset.nodeId)
          ? selections.get(item.dataset.nodeId)
          : (item.dataset.name ?? "").includes("선택됨") ||
            (screen.id === nodeId(5211) && item.dataset.name === "휴대폰 케이스");
        selections.set(item.dataset.nodeId, selected);
        item.setAttribute("aria-pressed", String(selected));
        const imageChoice = ["무드 선택 행", "캐릭터 스타일 선택 행", "표현 방식 선택 행", "조건 기반 추천 카드 행"]
          .includes(name);
        if (imageChoice) item.classList.add("prototype-image-choice");
        if (selected) item.classList.add(imageChoice ? "prototype-image-selected" : "prototype-selected");
        markControl(item);
      }
    }
    const namedControl = /^(?:Tag \/ |탭 \/ |CTA(?: |$)|WF \/ Button \/|뒤로가기 \/|검색 아이콘$)/.test(name);
    if (namedControl && (label || /뒤로가기|검색/.test(name)) && !element.querySelector("[data-control]")) {
      markControl(element, label || name);
    }
  });
  root.querySelectorAll("p[data-node-id]").forEach(element => {
    const label = element.textContent.trim();
    if (element.closest('[data-name^="GNB"]') && Object.hasOwn(tabDestinations, label) &&
        !element.closest("[data-control]")) markControl(element);
    if (/^(주소 검색|인증번호 (받기|발송)|바로 구매)$/.test(label) &&
        !element.closest("[data-control]")) markControl(element);
  });
  root.querySelectorAll(productCards).forEach(card => {
    card.dataset.productCard = "";
    markControl(card, readProduct(card).name);
    card.querySelectorAll("button, [role=button]").forEach(control => { control.tabIndex = -1; });
  });
  if (screen.id === nodeId(6723)) {
    for (const number of [6755, 6758]) {
      const label = findNode(root, nodeId(number));
      if (!label) continue;
      const control = label.parentElement;
      control.dataset.payment = label.textContent.trim();
      markControl(control, control.dataset.payment);
      control.setAttribute("aria-pressed", String(control.dataset.payment === paymentMethod));
    }
  }
  if (screen.id === nodeId(6628)) prepareCart(root);
  if ([nodeId(6456), nodeId(6541)].includes(screen.id)) {
    const number = screen.id === nodeId(6456) ? 6534 : 6619;
    addQuantity(findNode(root, nodeId(number)), () => optionQuantity, change => {
      optionQuantity = Math.max(1, optionQuantity + change);
      const price = findNode(root, nodeId(number + 1));
      if (price) price.textContent = "총 상품 금액  " + formatWon(optionQuantity * 12900);
    });
  }
}

function searchCards(root) {
  const grid = findNode(root, nodeId(6231))?.parentElement?.parentElement;
  return grid ? [...grid.children].flatMap(row => [...row.children]) : [];
}

function filterSearch(root, value) {
  search = value;
  const cards = searchCards(root);
  const query = value.trim().toLowerCase();
  cards.forEach(card => { card.hidden = !card.textContent.toLowerCase().includes(query); });
  const counter = findNode(root, nodeId(6221));
  if (counter) counter.textContent = "검색 결과 " + cards.filter(card => !card.hidden).length + "개";
}

function formatWon(value) {
  return value.toLocaleString("ko-KR") + "원";
}

function addQuantity(element, value, update) {
  if (!element) return;
  const label = document.createElement("span");
  function button(text, name, change) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = text;
    control.setAttribute("aria-label", name);
    control.addEventListener("click", () => {
      update(change);
      label.textContent = value();
    });
    return control;
  }
  label.textContent = value();
  element.classList.add("prototype-quantity");
  element.replaceChildren(button("−", "수량 줄이기", -1), label, button("+", "수량 늘리기", 1));
}

function prepareCart(root) {
  function refresh() {
    cart.forEach((item, index) => {
      const card = findNode(root, nodeId(index ? 6650 : 6640));
      const price = findNode(root, nodeId(index ? 6655 : 6645));
      if (card) card.hidden = item.count === 0;
      if (price) price.textContent = formatWon(12900 * item.count) + " · " + item.count + "개";
    });
    const sum = findNode(root, nodeId(6663));
    if (sum) sum.textContent = formatWon(cart.reduce((total, item) => total + item.count * 12900, 0));
  }
  cart.forEach((item, index) => {
    addQuantity(findNode(root, nodeId(index ? 6657 : 6647)), () => item.count, change => {
      item.count = Math.max(1, item.count + change);
      refresh();
    });
    const remove = findNode(root, nodeId(index ? 6658 : 6648));
    if (remove) {
      markControl(remove);
      remove.addEventListener("click", () => {
        item.count = 0;
        if (cart.every(entry => !entry.count)) navigate(nodeId(6666), true);
        else refresh();
      });
    }
  });
  refresh();
}

function toggleControl(root, element) {
  const active = element.getAttribute("aria-pressed") !== "true";
  if (element.dataset.toggle === "single") {
    for (const sibling of element.parentElement.querySelectorAll('[data-toggle="single"]')) {
      sibling.classList.remove("prototype-selected");
      sibling.setAttribute("aria-pressed", "false");
      selections.set(sibling.dataset.nodeId, false);
    }
  }
  const selectedClass = element.classList.contains("prototype-image-choice")
    ? "prototype-image-selected"
    : "prototype-selected";
  element.classList.toggle(selectedClass, active);
  element.setAttribute("aria-pressed", String(active));
  selections.set(element.dataset.nodeId, active);
  if (current === nodeId(6212)) filterSearch(root, active && element.textContent.trim() !== "전체" ? element.textContent.trim() : "");
}

function activate(element) {
  const root = overlay?.layer ?? app;
  const screen = screens.get(overlay?.id ?? current);
  const id = element.dataset.hitTarget ?? element.dataset.nodeId;
  const label = element.textContent.trim();
  const action = screen.controls[id];
  if (element.dataset.productCard !== undefined) {
    return navigate(nodeId(6338), false, { screen: screen.id, node: element.dataset.nodeId });
  }
  if (id === nodeId(4589) || id === nodeId(7434)) guest = true;
  if (id === nodeId(7429)) {
    const credentials = root.querySelectorAll("input");
    if ([...credentials].some(input => !input.value.trim())) return navigate(nodeId(7436));
    guest = false;
  }
  if (id === nodeId(6623)) cart[0].count = optionQuantity;
  if (element.dataset.payment) {
    paymentMethod = element.dataset.payment;
    root.querySelectorAll("[data-payment]").forEach(control => {
      const selected = control.dataset.payment === paymentMethod;
      control.setAttribute("aria-pressed", String(selected));
      control.classList.toggle("prototype-selected", selected);
    });
    return;
  }
  if (id === nodeId(6771) && paymentMethod === "간편결제") {
    paymentMethod = "카드 결제";
    return navigate(nodeId(6790));
  }
  if (guest && (id === nodeId(6665) || (current === nodeId(6541) && label === "바로 구매"))) {
    return navigate(nodeId(6871));
  }
  const unavailableProductAction = root.firstElementChild.hasAttribute("data-shared-product") &&
    action?.[0] === "navigate" && [nodeId(6456), nodeId(7071)].includes(action[1]);
  if (action?.[0] === "navigate" && !unavailableProductAction) return navigate(action[1]);
  if (action?.[0] === "overlay") return openOverlay(action[1], element);
  if (action?.[0] === "back") return goBack();
  if (action?.[0] === "close") return closeOverlay();
  if (element.dataset.toggle) return toggleControl(root, element);
  const number = id?.split(":")[1];
  const detailTab = element.dataset.name?.startsWith("탭 /") ? detailTabs[label] : undefined;
  const target = inferredLinks[number] ?? detailTab ?? tabDestinations[label] ??
    (label === "비회원 주문 조회" ? 6949 : undefined);
  if (target && nodeId(target) !== current) return navigate(nodeId(target));
  root.querySelector(".prototype-active")?.classList.remove("prototype-active");
  element.classList.add("prototype-active");
}

app.addEventListener("click", event => {
  if (event.target === overlay?.layer) return closeOverlay();
  const control = event.target.closest("[data-product-card]") ??
    event.target.closest("[data-control], [data-hit-target]");
  if (control && app.contains(control)) activate(control);
});
app.addEventListener("keydown", event => {
  if (event.key === "Escape" && overlay) {
    event.preventDefault();
    closeOverlay();
  }
  if ((event.key === "Enter" || event.key === " ") && event.target.matches('[role="button"]')) {
    event.preventDefault();
    activate(event.target);
  }
});
window.addEventListener("popstate", () => render(screenFromUrl(), true));
if (isReload) {
  history.replaceState({ step: 0 }, "", "#" + start);
} else {
  history.replaceState(history.state ?? { step: 0 }, "", location.href);
}
render(current);
