/* Smoke test for the Bots.Business Random Media Bot.
   BJS command files are plain scripts, so each one is compiled with
   new Function(...) (which permits top-level `return`, exactly like the
   Bots.Business command wrapper) and executed against recording stubs. */

const fs = require('fs');
const path = require('path');

const DIR = require('path').join(__dirname, '..');
const FILES = {
  '/start': 'start.bjs',
  '/member-result': 'member-result.bjs',
  '/copy-ok': 'copy-ok.bjs',
  '/copy-fail': 'copy-fail.bjs',
  '/setup': 'setup.bjs',
  '/diag': 'diag.bjs',
  '/diag-result': 'diag-result.bjs'
};

const code = {};
Object.keys(FILES).forEach((cmd) => {
  code[cmd] = fs.readFileSync(path.join(DIR, FILES[cmd]), 'utf8');
});

let failures = 0;
let checks = 0;

function check(name, cond, detail) {
  checks += 1;
  if (cond) {
    console.log('  ok   ' + name);
  } else {
    failures += 1;
    console.log('  FAIL ' + name + (detail ? ' -> ' + detail : ''));
  }
}

function makeCtx(cfg) {
  const ctx = {
    botProps: {},
    userProps: {},
    calls: [],
    sent: [],
    depth: 0,
    user: { telegramid: 555, first_name: 'Alice' },
    chat: { chatid: 555, chat_type: 'private' },
    bot: { name: 'TestBot' },
    request: null,
    params: '',
    options: null
  };
  if (cfg) ctx.botProps.rmb_cfg = JSON.stringify(cfg);

  ctx.Api = {};
  ['sendMessage', 'editMessageText', 'getChatMember', 'copyMessage',
    'deleteMessage', 'answerCallbackQuery'].forEach((m) => {
    ctx.Api[m] = (args) => { ctx.calls.push({ m: m, a: args || {} }); };
  });

  ctx.Bot = {
    getProperty: (k) => ctx.botProps[k],
    setProperty: (k, v) => { ctx.botProps[k] = v; },
    sendMessage: (text) => { ctx.sent.push(String(text)); },
    runCommand: (cmd) => runCmd(cmd, ctx)
  };

  ctx.User = {
    getProperty: (k) => ctx.userProps[k],
    setProperty: (k, v) => { ctx.userProps[k] = v; }
  };

  return ctx;
}

function runCmd(cmd, ctx) {
  if (!code[cmd]) { throw new Error('unknown command ' + cmd); }
  ctx.depth += 1;
  if (ctx.depth > 60) { throw new Error('recursion limit in ' + cmd); }
  const fn = new Function(
    'Bot', 'Api', 'User', 'chat', 'user', 'request', 'params', 'options', 'bot',
    code[cmd]
  );
  fn(ctx.Bot, ctx.Api, ctx.User, ctx.chat, ctx.user, ctx.request, ctx.params, ctx.options, ctx.bot);
  ctx.depth -= 1;
}

function callsOf(ctx, name) {
  return ctx.calls.filter((c) => c.m === name);
}

function lastEdit(ctx) {
  const edits = callsOf(ctx, 'editMessageText');
  return edits.length ? edits[edits.length - 1] : null;
}

function kbRows(kb) {
  return kb && kb.inline_keyboard ? kb.inline_keyboard.length : 0;
}

const BASE_CFG = {
  owner_id: 1,
  quota: 2,
  force_join: [],
  sources: [{ chat_id: -100111, title: 'DB One', max: 500 }]
};

const FJ_CFG = {
  owner_id: 1,
  quota: 2,
  force_join: [
    { chat_id: '@alpha', title: 'Alpha', url: 'https://t.me/alpha' },
    { chat_id: '@beta', title: 'Beta', url: 'https://t.me/beta' }
  ],
  sources: [{ chat_id: -100111, title: 'DB One', max: 500 }]
};

console.log('\n[1] /start with no force-join channels');
{
  const ctx = makeCtx(BASE_CFG);
  runCmd('/start', ctx);
  const sends = callsOf(ctx, 'sendMessage');
  check('sends exactly one message', sends.length === 1, 'got ' + sends.length);
  check('welcome text is used', sends[0] && /Welcome/.test(sends[0].a.text));
  check('three menu buttons', kbRows(sends[0].a.reply_markup) === 2);
  const flat = JSON.stringify(sends[0].a.reply_markup);
  check('has Get Videos / About / Help',
    /Get Videos/.test(flat) && /About/.test(flat) && /Help/.test(flat));
}

console.log('\n[2] /start with force join, user has not joined');
{
  const ctx = makeCtx(FJ_CFG);
  runCmd('/start', ctx);
  check('checks the first channel', callsOf(ctx, 'getChatMember').length === 1);
  check('no welcome sent yet', callsOf(ctx, 'sendMessage').length === 0);

  ctx.options = { result: { status: 'left' } };
  runCmd('/member-result', ctx);
  check('checks the second channel', callsOf(ctx, 'getChatMember').length === 2);

  runCmd('/member-result', ctx);
  const edit = lastEdit(ctx);
  const fj = callsOf(ctx, 'sendMessage')[0];
  check('force-join screen is sent once', callsOf(ctx, 'sendMessage').length === 1);
  check('force-join text shown', /join all required channels/i.test(fj.a.text));
  check('one Join button per channel plus Verify', kbRows(callsOf(ctx, 'sendMessage')[0].a.reply_markup) === 3);
  check('user is marked as not joined', ctx.userProps.rmb_joined === false);
}

console.log('\n[3] Verify succeeds and the same message becomes the welcome');
{
  const ctx = makeCtx(FJ_CFG);
  runCmd('/start', ctx);
  ctx.options = { result: { status: 'left' } };
  runCmd('/member-result', ctx);
  runCmd('/member-result', ctx);

  ctx.request = { id: 'cb1', message: { message_id: 777 } };
  ctx.params = 'verify';
  ctx.options = null;
  runCmd('/start', ctx);
  check('starts the first re-check', callsOf(ctx, 'getChatMember').length === 3);

  ctx.options = { result: { status: 'member' } };
  runCmd('/member-result', ctx);
  check('continues with the second channel', callsOf(ctx, 'getChatMember').length === 4);
  runCmd('/member-result', ctx);

  const edit = lastEdit(ctx);
  check('welcome is an edit, not a new message', callsOf(ctx, 'sendMessage').length === 1);
  check('edits the message that was clicked', edit && edit.a.message_id === 777);
  check('welcome has the three menu buttons', kbRows(edit.a.reply_markup) === 2);
  check('user is marked as joined', ctx.userProps.rmb_joined === true);
}

console.log('\n[4] Get Videos sends the configured quantity, then reports completion');
{
  const ctx = makeCtx(FJ_CFG);
  ctx.userProps.rmb_joined = true;
  ctx.userProps.rmb_msg = JSON.stringify({ chat_id: 555, message_id: 777 });
  ctx.request = { id: 'cb2', message: { message_id: 777 } };
  ctx.params = 'get';
  runCmd('/start', ctx);
  check('starts the membership re-check', callsOf(ctx, 'getChatMember').length === 1);

  ctx.options = { result: { status: 'member' } };
  runCmd('/member-result', ctx);
  check('checks every force-join channel', callsOf(ctx, 'getChatMember').length === 2);
  runCmd('/member-result', ctx);

  const copies = callsOf(ctx, 'copyMessage');
  check('fires one copy per configured item', copies.length === 2, 'got ' + copies.length);
  check('copies go to the user chat', copies.every((c) => c.a.chat_id === 555));
  check('copy targets are the source channel', copies.every((c) => c.a.from_chat_id === -100111));
  check('message ids are inside the range',
    copies.every((c) => c.a.message_id >= 1 && c.a.message_id <= 500));
  check('no forward attribution method is used', callsOf(ctx, 'forwardMessage').length === 0);
  check('interface shows a processing status', /Searching/.test(lastEdit(ctx).a.text));

  ctx.options = { result: { message_id: 900, chat: { id: 555 }, photo: [{}] } };
  runCmd('/copy-ok', ctx);
  runCmd('/copy-ok', ctx);

  const done = lastEdit(ctx);
  check('completion is an edit of the same message', done && done.a.message_id === 777);
  check('completion reports the quantity', /Sent 2 random media/.test(done.a.text));
  check('menu buttons return after completion', kbRows(done.a.reply_markup) === 2);
  check('request is closed', JSON.parse(ctx.userProps.rmb_req).active === false);
}

console.log('\n[5] A text-only post is removed and replaced');
{
  const ctx = makeCtx(BASE_CFG);
  ctx.userProps.rmb_joined = true;
  ctx.userProps.rmb_msg = JSON.stringify({ chat_id: 555, message_id: 10 });
  ctx.request = { id: 'cb3', message: { message_id: 10 } };
  ctx.params = 'get';
  runCmd('/start', ctx);
  const before = callsOf(ctx, 'copyMessage').length;

  ctx.options = { result: { message_id: 900, chat: { id: 555 }, text: 'hello' } };
  runCmd('/copy-ok', ctx);

  check('deletes the text-only copy', callsOf(ctx, 'deleteMessage').length === 1);
  check('draws a replacement', callsOf(ctx, 'copyMessage').length === before + 1);
}

console.log('\n[6] Failed picks stop after a bounded number of attempts');
{
  const ctx = makeCtx({ owner_id: 1, quota: 1, force_join: [], sources: [{ chat_id: -100111, max: 5 }] });
  ctx.userProps.rmb_joined = true;
  ctx.userProps.rmb_msg = JSON.stringify({ chat_id: 555, message_id: 10 });
  ctx.request = { id: 'cb4', message: { message_id: 10 } };
  ctx.params = 'get';
  runCmd('/start', ctx);

  for (let i = 0; i < 20; i++) { runCmd('/copy-fail', ctx); }

  const partial = lastEdit(ctx);
  check('stops retrying', callsOf(ctx, 'copyMessage').length < 30,
    'copies ' + callsOf(ctx, 'copyMessage').length);
  check('reports a partial delivery', /Sent 0 of 1/.test(partial.a.text));
  check('request is closed', JSON.parse(ctx.userProps.rmb_req).active === false);
}

console.log('\n[7] /setup rejects a non-owner');
{
  const ctx = makeCtx(null);
  ctx.user.telegramid = 999;
  runCmd('/setup', ctx);
  check('explains the owner restriction', /owner only/i.test(ctx.sent.join(' ')));
  check('nothing is saved', ctx.botProps.rmb_cfg === undefined);
}

console.log('\n[8] /setup saves a valid configuration');
{
  const ctx = makeCtx(null);
  ctx.user.telegramid = 1234567890;
  runCmd('/setup', ctx);
  check('confirms the save', /Configuration saved/.test(ctx.sent.join(' ')));
  check('stores the config', !!ctx.botProps.rmb_cfg);
}

console.log('\n[9] /diag tests every source');
{
  const ctx = makeCtx({
    owner_id: 555,
    quota: 2,
    force_join: [],
    sources: [
      { chat_id: -100111, title: 'DB One', max: 500 },
      { chat_id: -100222, title: 'DB Two', max: 900 }
    ]
  });
  runCmd('/diag', ctx);
  check('starts with the first source', callsOf(ctx, 'copyMessage').length === 1);

  ctx.options = { result: { message_id: 1, chat: { id: 555 } } };
  runCmd('/diag-result', ctx);
  check('moves to the second source', callsOf(ctx, 'copyMessage').length === 2);

  ctx.options = { error: 'Bad Request: message to copy not found' };
  runCmd('/diag-result', ctx);
  const report = ctx.sent.join('\n');
  check('reports the successful source', /DB One: OK/.test(report));
  check('reports the failing source', /DB Two: FAILED/.test(report));
  check('explains the admin fix', /administrator/i.test(report));
}

console.log('\n[11] A fresh /start does not reuse a deleted interface message');
{
  const ctx = makeCtx(BASE_CFG);
  ctx.userProps.rmb_msg = JSON.stringify({ chat_id: 555, message_id: 999 });
  runCmd('/start', ctx);
  check('sends a new message', callsOf(ctx, 'sendMessage').length === 1);
  check('does not edit the stale message', callsOf(ctx, 'editMessageText').length === 0);
}

console.log('\n[10] Missing configuration is explained');
{
  const ctx = makeCtx(null);
  runCmd('/start', ctx);
  const msg = callsOf(ctx, 'sendMessage')[0];
  check('asks the owner to run /setup', msg && /not configured/i.test(msg.a.text));
}

console.log('\n' + checks + ' checks, ' + failures + ' failure(s)');
process.exit(failures ? 1 : 0);
