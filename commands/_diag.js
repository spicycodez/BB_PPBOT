/*CMD
command: /diag
help: Test every media source and force-join channel (owner only)
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /diag  (owner only)
   --------------------------------------------------------------------------
   Prints the saved configuration, then:
   1. copies one real message from every media source, and
   2. checks membership access on every force-join channel.
   A source that fails usually means the bot is not an administrator there.
   A force-join channel that fails means the bot cannot read its member
   list, which breaks the Verify check.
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
if (sources.length) {
  lines.push("Copy test, one real message per source will appear in this chat:");
}

try {
  User.setProperty(
    "rmb_diag",
    { phase: "copy", index: 0, lines: lines, sources: sources, fj: forceJoin },
    "json"
  );
} catch (e) {}

Bot.sendMessage("Running " + (sources.length + forceJoin.length) + " test(s)...");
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
    /* Copy phase finished: continue with the force-join channels, if any. */
    if (d.fj && d.fj.length) {
      d.lines.push("");
      d.lines.push("Force-join check test:");
      d.phase = "member";
      d.index = 0;
      try { User.setProperty("rmb_diag", d, "json"); } catch (e) {}
    } else {
      d.phase = "done";
      try { User.setProperty("rmb_diag", d, "json"); } catch (e) {}
    }
  }

  if (d.phase === "member") {
    if (d.index < d.fj.length) {
      var fjItem = d.fj[d.index] || {};
      Api.getChatMember({
        chat_id: fjItem.chat_id,
        user_id: user.telegramid,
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
      "If a test failed: open that channel, add the bot as administrator, " +
      "then run /diag again."
    );
    Bot.sendMessage(d.lines.join("\n"));
    try { User.setProperty("rmb_diag", {}, "json"); } catch (e) {}
  }
}
