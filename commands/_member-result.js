/*CMD
command: /member-result
help: Internal callback for one force-join membership check
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /member-result
   --------------------------------------------------------------------------
   Receives one Api.getChatMember result from the Force Join check and
   hands control back to /start, which checks the next channel or finishes.
   Internal command: users never type it, but it must exist.
   ========================================================================== */

var state = null;
try { state = User.getProperty("rmb_check"); } catch (e) { state = null; }
if (typeof state === "string") {
  try { state = JSON.parse(state); } catch (e2) { state = null; }
}
if (!state || !state.chats || !state.chats.length) { return; }

/* "member", "administrator", "creator", "restricted" = joined.
   "left", "kicked" = not joined. Anything else (or a missing result) is
   treated as a failed check, so the user is asked to verify again. */
var status = "error";
try {
  if (options && options.result && options.result.status) {
    status = String(options.result.status);
  }
} catch (e) { status = "error"; }

if (!state.statuses) { state.statuses = []; }
state.statuses.push(status);
state.index = (state.index || 0) + 1;

try { User.setProperty("rmb_check", state, "json"); } catch (e) {}

try { User.setProperty("rmb_act", "check-next", "string"); } catch (e) {}
Bot.runCommand("/start");
