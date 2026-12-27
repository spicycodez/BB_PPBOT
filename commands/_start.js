/*CMD
command: /start
help: Main menu, force-join check and random media delivery
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /start
   --------------------------------------------------------------------------
   This one command renders every screen and runs the whole flow:

     /start          membership check, then the welcome screen
     /start verify   "Verify" button on the Force Join screen
     /start get      "Get Videos" button
     /start about    "About" button
     /start help     "Help" button
     /start back     "Back" button

   The callback commands (/member-result, /copy-ok, /copy-fail) come back
   here through Bot.runCommand("/start") with an action stored in the user
   property "rmb_act". Nothing is ever sent twice: every screen is an edit
   of the message the user is already looking at.
   ========================================================================== */

var DEFAULT_WELCOME =
  "Welcome to {bot}!\n\n" +
  "This bot sends random media from our channel database.\n\n" +
  "Tap Get Videos to receive your random media.";

var DEFAULT_ABOUT =
  "About this bot\n\n" +
  "This bot delivers random media (videos, photos, GIFs, audio, voice " +
  "messages and documents) collected in the owner's channels.\n\n" +
  "Every request picks random posts from all configured source channels " +
  "and sends them to you as copies, so the original channel name is never " +
  "shown.\n\n" +
  "The database grows whenever the owner adds new posts to the sources.";

var DEFAULT_HELP =
  "How to use this bot\n\n" +
  "1. Send /start.\n" +
  "2. If the bot asks you to join channels, tap every Join button and join " +
  "each channel.\n" +
  "3. Tap Verify. The bot checks your membership and unlocks the menu.\n" +
  "4. Tap Get Videos to receive random media.\n" +
  "5. Use About and Help for information; Back returns to the menu.\n\n" +
  "Membership is checked again before every media request.";

var DEFAULT_FORCE_JOIN =
  "To use this bot you must join all required channels.\n\n" +
  "1. Tap each Join button below.\n" +
  "2. Join the channel.\n" +
  "3. Tap Verify.";

/* --------------------------------------------------------------------------
   Helpers
   -------------------------------------------------------------------------- */

function setProp(name, value) {
  try { User.setProperty(name, value, "json"); } catch (e) {}
}

function getProp(name) {
  var value = null;
  try { value = User.getProperty(name); } catch (e) { value = null; }
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch (e2) { return value; }
  }
  return value;
}

function loadCfg() {
  var raw = null;
  try { raw = Bot.getProperty("rmb_cfg"); } catch (e) { raw = null; }
  if (!raw) { return null; }
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch (e2) { return null; }
  }
  return raw;
}

function escHtml(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function quotaValue() {
  var q = parseInt(cfg && cfg.quota, 10);
  if (!q || q < 1) { q = 1; }
  if (q > 10) { q = 10; }
  return q;
}

function fill(text) {
  var out = String(text === null || text === undefined ? "" : text);
  var name = "";
  var botName = "";
  try { name = user.first_name || ""; } catch (e) { name = ""; }
  try { botName = bot.name || ""; } catch (e) { botName = ""; }
  out = out.split("{name}").join(escHtml(name));
  out = out.split("{bot}").join(escHtml(botName));
  out = out.split("{quota}").join(String(quotaValue()));
  return out;
}

function storedMsg() {
  var m = getProp("rmb_msg");
  if (m && m.message_id) { return m; }
  return null;
}

function rememberMsg(messageId) {
  if (!messageId) { return; }
  setProp("rmb_msg", { chat_id: chat.chatid, message_id: messageId });
}

function forgetMsg() {
  setProp("rmb_msg", {});
}

function sendScreen(text, keyboard) {
  Api.sendMessage({
    chat_id: chat.chatid,
    text: text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: keyboard || { inline_keyboard: [] }
  });
}

function editScreen(messageId, text, keyboard) {
  if (!messageId) { sendScreen(text, keyboard); return; }
  Api.editMessageText({
    chat_id: chat.chatid,
    message_id: messageId,
    text: text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: keyboard || { inline_keyboard: [] }
  });
}

function mainKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "Get Videos", callback_data: "/start get" }],
      [
        { text: "About", callback_data: "/start about" },
        { text: "Help", callback_data: "/start help" }
      ]
    ]
  };
}

function backKeyboard() {
  return {
    inline_keyboard: [[{ text: "Back", callback_data: "/start back" }]]
  };
}

function verifyKeyboard() {
  return {
    inline_keyboard: [[{ text: "Verify", callback_data: "/start verify" }]]
  };
}

function joinUrl(item) {
  if (item.url) { return String(item.url); }
  var id = String(item.chat_id || "");
  if (id.charAt(0) === "@") { return "https://t.me/" + id.substring(1); }
  return "";
}

function joinKeyboard() {
  var rows = [];
  var list = (cfg && cfg.force_join) || [];
  for (var i = 0; i < list.length; i++) {
    var item = list[i] || {};
    if (!item.chat_id) { continue; }
    var url = joinUrl(item);
    var label = "Join " + (item.title ? item.title : String(item.chat_id));
    if (url) {
      rows.push([{ text: label, url: url }]);
    } else {
      rows.push([{ text: label, callback_data: "/start join-missing" }]);
    }
  }
  rows.push([{ text: "Verify", callback_data: "/start verify" }]);
  return { inline_keyboard: rows };
}

/* --------------------------------------------------------------------------
   Entry point: read the requested action
   -------------------------------------------------------------------------- */

var cfg = loadCfg();
var act = "";

/* An internal continuation always wins over button parameters, so a
   callback can safely re-enter this command with Bot.runCommand. */
try {
  act = String(User.getProperty("rmb_act") || "");
  User.setProperty("rmb_act", "", "string");
} catch (e) { act = ""; }

if (act === "" && params !== undefined && params !== null && String(params).trim() !== "") {
  act = String(params).trim();
}
if (act === "") { act = "start"; }

/* Only a real button press (a callback query) counts as a click on the
   interface message. A plain /start text message must not be treated as
   one, so the message the user typed is never remembered as the screen. */
var clickedId = null;
try {
  if (request && request.id && request.message && request.message.message_id) {
    clickedId = request.message.message_id;
  }
} catch (e) { clickedId = null; }

try {
  if (request && request.id && request.data) {
    Api.answerCallbackQuery({ callback_query_id: request.id });
  }
} catch (e) {}

if (!cfg) {
  sendScreen(
    "This bot is not configured yet.\n\n" +
    "The owner must run /setup once and then /diag to test the connection.",
    null
  );
  return;
}

/* Internal continuations (set by the callback commands) */
if (act === "check-next") { checkNext(); return; }
if (act === "verified") { dispatchIntent(); return; }
if (act === "denied") { renderForceJoin(); return; }
if (act === "check-error") { renderCheckError(); return; }
if (act === "media-retry") { fireCopy(); return; }
if (act === "media-done") { renderMediaDone(); return; }
if (act === "media-partial") { renderMediaPartial(); return; }
if (act === "join-missing") { renderJoinMissing(); return; }

/* User actions */
if (act === "start" || act === "verify") {
  if (clickedId) {
    rememberMsg(clickedId);
  } else {
    /* A fresh /start always creates one new message, even if the previous
       interface message was deleted by the user. */
    forgetMsg();
  }
  beginGate("start", act === "verify");
  return;
}

if (act === "get") {
  if (clickedId) { rememberMsg(clickedId); }
  guardMediaRequest();
  return;
}

if (act === "about" || act === "help" || act === "back") {
  if (clickedId) { rememberMsg(clickedId); }
  var joined = false;
  try { joined = User.getProperty("rmb_joined") === true; } catch (e) {}
  if (joined) { renderSection(act); return; }
  beginGate(act === "back" ? "menu" : act, false);
  return;
}

if (clickedId) { rememberMsg(clickedId); }
beginGate("start", false);

/* --------------------------------------------------------------------------
   Membership gate
   -------------------------------------------------------------------------- */

function beginGate(intent, showChecking) {
  try { User.setProperty("rmb_intent", intent, "string"); } catch (e) {}

  var chats = [];
  try {
    chats = (cfg.force_join || []).filter(function (item) {
      return item && item.chat_id;
    });
  } catch (e) { chats = []; }

  if (chats.length === 0) {
    try { User.setProperty("rmb_joined", true, "boolean"); } catch (e) {}
    dispatchIntent();
    return;
  }

  var m = storedMsg();
  if (showChecking && m) {
    editScreen(m.message_id, "Checking your subscription...", null);
  }

  try {
    User.setProperty("rmb_joined", false, "boolean");
    setProp("rmb_check", { chats: chats, index: 0, statuses: [] });
  } catch (e) {}

  checkNext();
}

function checkNext() {
  var state = getProp("rmb_check");
  if (!state || !state.chats || !state.chats.length) { return; }

  if (state.index >= state.chats.length) {
    finishCheck();
    return;
  }

  var target = state.chats[state.index] || {};
  Api.getChatMember({
    chat_id: target.chat_id,
    user_id: user.telegramid,
    on_result: "/member-result",
    on_error: "/member-result"
  });
}

function finishCheck() {
  var state = getProp("rmb_check");
  var statuses = (state && state.statuses) || [];
  var allowed = ["creator", "administrator", "member", "restricted"];
  var allJoined = true;
  var hasError = false;

  for (var i = 0; i < statuses.length; i++) {
    if (statuses[i] === "error") { hasError = true; }
    if (allowed.indexOf(statuses[i]) === -1) { allJoined = false; }
  }

  var next = "denied";
  if (hasError) {
    next = "check-error";
  } else if (allJoined) {
    next = "verified";
  }

  try { User.setProperty("rmb_joined", next === "verified", "boolean"); } catch (e) {}
  try { User.setProperty("rmb_act", next, "string"); } catch (e) {}
  Bot.runCommand("/start");
}

/* --------------------------------------------------------------------------
   Screens
   -------------------------------------------------------------------------- */

function dispatchIntent() {
  var intent = "start";
  try { intent = String(User.getProperty("rmb_intent") || "start"); } catch (e) {}
  if (intent === "get") { startMedia(); return; }
  if (intent === "about") { renderSection("about"); return; }
  if (intent === "help") { renderSection("help"); return; }
  renderSection("menu");
}

function renderSection(which) {
  var m = storedMsg();
  var id = m ? m.message_id : null;

  if (which === "about") {
    editScreen(id, fill(cfg.about || DEFAULT_ABOUT), backKeyboard());
    return;
  }
  if (which === "help") {
    editScreen(id, fill(cfg.help || DEFAULT_HELP), backKeyboard());
    return;
  }
  editScreen(id, fill(cfg.welcome || DEFAULT_WELCOME), mainKeyboard());
}

function renderForceJoin() {
  var m = storedMsg();
  editScreen(
    m ? m.message_id : null,
    fill(cfg.force_join_text || DEFAULT_FORCE_JOIN),
    joinKeyboard()
  );
}

function renderCheckError() {
  var m = storedMsg();
  editScreen(
    m ? m.message_id : null,
    "The bot could not check your subscription.\n\n" +
    "Make sure you are still a member of every required channel, then tap " +
    "Verify again.",
    verifyKeyboard()
  );
}

function renderJoinMissing() {
  var m = storedMsg();
  editScreen(
    m ? m.message_id : null,
    "A required channel has no join link.\n\n" +
    "The owner must add a url for every force-join channel in /setup.",
    mainKeyboard()
  );
}

/* --------------------------------------------------------------------------
   Media delivery
   -------------------------------------------------------------------------- */

function guardMediaRequest() {
  var current = getProp("rmb_req");
  if (current && current.active && Date.now() - (current.started_at || 0) < 60000) {
    var busy = storedMsg();
    editScreen(
      busy ? busy.message_id : null,
      "Your previous request is still being sent. Please wait a moment, " +
      "then tap Get Videos again.",
      mainKeyboard()
    );
    return;
  }

  var sources = [];
  try {
    sources = (cfg.sources || []).filter(function (item) {
      return item && item.chat_id;
    });
  } catch (e) { sources = []; }

  if (sources.length === 0) {
    var empty = storedMsg();
    editScreen(
      empty ? empty.message_id : null,
      "The media database has no source yet.\n\n" +
      "The owner must add at least one source channel in /setup.",
      mainKeyboard()
    );
    return;
  }

  beginGate("get", false);
}

function startMedia() {
  var m = storedMsg();
  var quota = quotaValue();
  setProp("rmb_req", {
    active: true,
    id: Date.now(),
    quota: quota,
    ok: 0,
    fails: 0,
    started_at: Date.now()
  });

  if (m) {
    editScreen(m.message_id, "Searching for random media...", null);
  }

  /* One copy at a time: /copy-ok and /copy-fail trigger the next pick. */
  fireCopy();
}

function pickSource() {
  var sources = (cfg && cfg.sources) || [];
  if (!sources.length) { return null; }

  var total = 0;
  var i;
  for (i = 0; i < sources.length; i++) {
    total += Math.max(1, parseInt(sources[i].max, 10) || 1);
  }

  var roll = Math.random() * total;
  for (i = 0; i < sources.length; i++) {
    var weight = Math.max(1, parseInt(sources[i].max, 10) || 1);
    if (roll < weight) { return sources[i]; }
    roll -= weight;
  }
  return sources[sources.length - 1];
}

function fireCopy() {
  var req = getProp("rmb_req");
  if (!req || !req.active) { return; }
  if (req.ok >= req.quota) {
    try { User.setProperty("rmb_act", "media-done", "string"); } catch (e) {}
    Bot.runCommand("/start");
    return;
  }

  var source = pickSource();
  if (!source) {
    try { User.setProperty("rmb_act", "media-partial", "string"); } catch (e) {}
    Bot.runCommand("/start");
    return;
  }

  var maxId = Math.max(1, parseInt(source.max, 10) || 1);
  var messageId = 1 + Math.floor(Math.random() * maxId);

  Api.copyMessage({
    chat_id: chat.chatid,
    from_chat_id: source.chat_id,
    message_id: messageId,
    on_result: "/copy-ok",
    on_error: "/copy-fail"
  });
}

function renderMediaDone() {
  var req = getProp("rmb_req");
  var sent = req && req.ok ? req.ok : 0;

  if (req) {
    req.active = false;
    setProp("rmb_req", req);
  }

  var m = storedMsg();
  editScreen(
    m ? m.message_id : null,
    "Done. Sent " + sent + " random media item" + (sent === 1 ? "" : "s") +
    ".\n\nTap Get Videos to receive more.",
    mainKeyboard()
  );
}

function renderMediaPartial() {
  var req = getProp("rmb_req");
  var sent = req && req.ok ? req.ok : 0;
  var quota = req && req.quota ? req.quota : 1;

  if (req) {
    req.active = false;
    setProp("rmb_req", req);
  }

  var m = storedMsg();
  editScreen(
    m ? m.message_id : null,
    "Sent " + sent + " of " + quota + " media items.\n\n" +
    "Some random picks could not be copied. This usually means the bot is " +
    "not an administrator in a source channel, or the channel is empty. " +
    "The owner can run /diag to test every source.",
    mainKeyboard()
  );
}
