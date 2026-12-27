/*CMD
command: /copy-fail
help: Internal callback for a failed random media copy
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /copy-fail
   --------------------------------------------------------------------------
   Receives an error from Api.copyMessage. A random message ID may point to
   a deleted post, a service message or a post outside the range, so the
   pick is simply replaced by another random one. After a bounded number of
   failures the interface reports how many items were delivered.
   Internal command: users never type it, but it must exist.
   ========================================================================== */

var req = null;
try { req = User.getProperty("rmb_req"); } catch (e) { req = null; }
if (typeof req === "string") {
  try { req = JSON.parse(req); } catch (e2) { req = null; }
}
if (!req || !req.active) { return; }

req.fails = (req.fails || 0) + 1;
try { User.setProperty("rmb_req", req, "json"); } catch (e) {}

var limit = req.quota * 8 + 8;
var next = (req.fails >= limit) ? "media-partial" : "media-retry";
try { User.setProperty("rmb_act", next, "string"); } catch (e) {}
Bot.runCommand("/start");
