/*CMD
command: /diag-result
help: Internal callback for one diagnostic copy
need_reply: false
CMD*/

/* ==========================================================================
   Random Media Bot - command /diag-result
   --------------------------------------------------------------------------
   Receives the result of one diagnostic copy and asks /diag to test the
   next source or to print the report.
   Internal command: users never type it, but it must exist.
   ========================================================================== */

var d = null;
try { d = User.getProperty("rmb_diag"); } catch (e) { d = null; }
if (typeof d === "string") {
  try { d = JSON.parse(d); } catch (e2) { d = null; }
}
if (!d || d.phase !== "copy") { return; }

var result = (options && options.result) || null;
var errorText = (options && options.error) ? String(options.error) : "";

var source = d.sources[d.index] || {};
var label = source.title ? source.title : String(source.chat_id);

if (result) {
  d.lines.push("- " + label + ": OK");
} else {
  d.lines.push(
    "- " + label + ": FAILED" +
    (errorText ? " - " + errorText.slice(0, 160) : "")
  );
}

d.index = d.index + 1;

try { User.setProperty("rmb_diag", d, "json"); } catch (e) {}
try { User.setProperty("rmb_act", "diag-next", "string"); } catch (e) {}
Bot.runCommand("/diag");
