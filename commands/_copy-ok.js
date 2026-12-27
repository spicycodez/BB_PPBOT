/*CMD
command: /copy-ok
help: Internal callback for a successful random media copy
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /copy-ok
   --------------------------------------------------------------------------
   Receives the result of one Api.copyMessage call.
   - A media message counts as delivered; while fewer than the requested
     quantity are delivered, /start fires the next random pick.
   - A text-only post is deleted and replaced by another random pick.
   When the requested quantity is reached, /start shows the completion
   message on the same interface message.
   Internal command: users never type it, but it must exist.
   ========================================================================== */

var req = null;
try { req = User.getProperty("rmb_req"); } catch (e) { req = null; }
if (typeof req === "string") {
  try { req = JSON.parse(req); } catch (e2) { req = null; }
}
if (!req || !req.active) { return; }

var result = (options && options.result) || null;

/* Does the copied message carry media? */
var hasMedia = false;
try {
  hasMedia = !!(
    result &&
    (result.photo ||
      result.video ||
      result.animation ||
      result.audio ||
      result.voice ||
      result.video_note ||
      result.document ||
      result.sticker)
  );
} catch (e) { hasMedia = false; }

if (!hasMedia) {
  /* Text-only post: remove it from the chat and draw another one. */
  try {
    if (result && result.message_id && result.chat && result.chat.id) {
      Api.deleteMessage({
        chat_id: result.chat.id,
        message_id: result.message_id
      });
    }
  } catch (e) {}

  req.fails = (req.fails || 0) + 1;
  try { User.setProperty("rmb_req", req, "json"); } catch (e) {}

  var failLimit = req.quota * 8 + 8;
  var failNext = (req.fails >= failLimit) ? "media-partial" : "media-retry";
  try { User.setProperty("rmb_act", failNext, "string"); } catch (e) {}
  Bot.runCommand("/start");
  return;
}

req.ok = (req.ok || 0) + 1;
try { User.setProperty("rmb_req", req, "json"); } catch (e) {}

if (req.ok >= req.quota) {
  try { User.setProperty("rmb_act", "media-done", "string"); } catch (e) {}
} else {
  try { User.setProperty("rmb_act", "media-retry", "string"); } catch (e) {}
}
Bot.runCommand("/start");
