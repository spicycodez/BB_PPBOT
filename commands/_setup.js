/*CMD
command: /setup
help: Save the bot configuration (owner only)
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /setup  (owner only)
   --------------------------------------------------------------------------
   1. Edit the CONFIG object below.
   2. Run /setup once in Telegram. It validates the values and saves them.
   3. Run it again after any change; the new values replace the old ones.

   CONFIG fields
     owner_id        your numeric Telegram ID (the bot prints it if wrong)
     quota           how many media items one "Get Videos" request sends (1-10)
     welcome         welcome text (optional, HTML allowed)
     about           about text (optional, HTML allowed)
     help            help text (optional, HTML allowed)
     force_join_text force-join text (optional, HTML allowed)
     force_join      array of required channels, unlimited length:
                       chat_id  "@username" or "-100xxxxxxxxxx"
                       title    button label, e.g. "Movie Channel"
                       url      join link, e.g. "https://t.me/MovieChannel"
                                (optional when chat_id is "@username")
     sources         array of media database channels, unlimited length:
                       chat_id  numeric "-100xxxxxxxxxx" (or "@username")
                       title    label used by /diag
                       max      message ID of the newest post in the channel
   ========================================================================== */

var CONFIG = {
  owner_id: 8719179609,
  quota: 2,

  welcome: "",
  about: "",
  help: "",
  force_join_text: "",

  force_join: [
    {
      chat_id: "-1006041788757",
      title: "TEST",
      url: "https://t.me/+Y-Fn--ZOoxdiNDZl"
    }
  ],

  sources: [
    {
      chat_id: -1006093897945,
      title: "Media Database",
      max: 1000
    }
  ]
};

/* --------------------------------------------------------------------------
   Owner check
   -------------------------------------------------------------------------- */

var myId = "";
try { myId = String(user.telegramid); } catch (e) { myId = ""; }

if (myId !== String(CONFIG.owner_id)) {
  Bot.sendMessage(
    "This command is for the bot owner only.\n\n" +
    "Your Telegram ID is " + myId + ".\n" +
    "Put that number into owner_id at the top of the /setup command, then " +
    "run /setup again."
  );
  return;
}

/* --------------------------------------------------------------------------
   Validation
   -------------------------------------------------------------------------- */

var errors = [];

if (!CONFIG.owner_id) { errors.push("owner_id is required."); }

var quota = parseInt(CONFIG.quota, 10);
if (!quota || quota < 1 || quota > 10) {
  errors.push("quota must be a whole number from 1 to 10.");
}

var forceJoin = CONFIG.force_join || [];
if (!forceJoin.length) {
  errors.push("force_join is empty: the bot will be public with no joining step.");
}
for (var i = 0; i < forceJoin.length; i++) {
  var item = forceJoin[i] || {};
  var label = "force_join[" + i + "]";
  if (!item.chat_id) {
    errors.push(label + ".chat_id is required.");
    continue;
  }
  if (!item.url && String(item.chat_id).charAt(0) !== "@") {
    errors.push(label + ".url is required for a private channel.");
  }
}

var sources = CONFIG.sources || [];
if (!sources.length) {
  errors.push("sources is empty: add at least one media channel.");
}
for (var j = 0; j < sources.length; j++) {
  var source = sources[j] || {};
  var sourceLabel = "sources[" + j + "]";
  if (!source.chat_id) {
    errors.push(sourceLabel + ".chat_id is required.");
    continue;
  }
  var maxId = parseInt(source.max, 10);
  if (!maxId || maxId < 1) {
    errors.push(sourceLabel + ".max must be the message ID of the newest post.");
  }
}

if (errors.length) {
  Bot.sendMessage(
    "Configuration was not saved.\n\n" +
    "Fix these lines in the /setup command:\n" +
    "- " + errors.join("\n- ")
  );
  return;
}

/* --------------------------------------------------------------------------
   Save
   -------------------------------------------------------------------------- */

try {
  Bot.setProperty("rmb_cfg", CONFIG, "json");
} catch (e) {
  Bot.sendMessage("Could not save the configuration: " + String(e).slice(0, 200));
  return;
}

Bot.sendMessage(
  "Configuration saved.\n\n" +
  "Owner ID: " + CONFIG.owner_id + "\n" +
  "Media per request: " + quota + "\n" +
  "Force-join channels: " + forceJoin.length + "\n" +
  "Media sources: " + sources.length + "\n\n" +
  "Next steps:\n" +
  "1. Add this bot as an administrator in every media source channel.\n" +
  "2. Add this bot as an administrator in every force-join channel.\n" +
  "3. Run /diag to test access to each source.\n" +
  "4. Send /start and try the Get Videos button."
);
