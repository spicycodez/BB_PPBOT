/*CMD
command: /diag
help: Test every media source (owner only)
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /diag  (owner only)
   --------------------------------------------------------------------------
   Prints the saved configuration and then copies one real message from
   every media source, one after another, so every source is tested.
   A source that fails usually means the bot is not an administrator there.
   ========================================================================== */

function diagCfg() {
  var raw = null;
  try { raw = Bot.getProperty("rmb_cfg"); } catch (e) { raw = null; }
  if (!raw) { return null; }
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch (e2) { return null; }
  }
  return raw;
}

function diagProp(name) {
  var value = null;
  try { value = User.getProperty(name); } catch (e) { value = null; }
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch (e2) { return value; }
  }
  return value;
}

var cfg = diagCfg();
var act = "";
try {
  act = String(User.getProperty("rmb_act") || "");
  User.setProperty("rmb_act", "", "string");
} catch (e) { act = ""; }

if (act === "diag-next") { diagNext(); return; }

if (!cfg) {
  Bot.sendMessage("No configuration found. Run /setup first.");
  return;
}

var myId = "";
try { myId = String(user.telegramid); } catch (e) { myId = ""; }
if (myId !== String(cfg.owner_id)) {
  Bot.sendMessage("This command is for the bot owner only.");
  return;
}

var sources = [];
try {
  sources = (cfg.sources || []).filter(function (item) {
    return item && item.chat_id;
  });
} catch (e) { sources = []; }

var forceJoin = [];
try {
  forceJoin = (cfg.force_join || []).filter(function (item) {
    return item && item.chat_id;
  });
} catch (e) { forceJoin = []; }

var lines = [];
lines.push("Random Media Bot diagnostics");
lines.push("");
lines.push("Owner ID: " + cfg.owner_id);
lines.push("Media per request: " + cfg.quota);
lines.push("Force-join channels: " + forceJoin.length);
lines.push("Media sources: " + sources.length);
lines.push("");
lines.push("Copy test, one real message per source will appear in this chat:");

try {
  User.setProperty(
    "rmb_diag",
    { phase: "copy", index: 0, lines: lines, sources: sources },
    "json"
  );
} catch (e) {}

Bot.sendMessage("Testing " + sources.length + " source(s)...");
diagNext();

function diagNext() {
  var d = diagProp("rmb_diag");
  if (!d) { return; }

  if (d.phase === "copy") {
    if (d.index < d.sources.length) {
      var source = d.sources[d.index] || {};
      var maxId = parseInt(source.max, 10);
      if (!maxId || maxId < 1) { maxId = 1; }
      Api.copyMessage({
        chat_id: chat.chatid,
        from_chat_id: source.chat_id,
        message_id: maxId,
        on_result: "/diag-result",
        on_error: "/diag-result"
      });
      return;
    }
    d.phase = "done";
    try { User.setProperty("rmb_diag", d, "json"); } catch (e) {}
  }

  if (d.phase === "done") {
    d.lines.push("");
    d.lines.push(
      "If a source failed: open that channel, add the bot as administrator, " +
      "then run /diag again."
    );
    Bot.sendMessage(d.lines.join("\n"));
    try { User.setProperty("rmb_diag", {}, "json"); } catch (e) {}
  }
}
