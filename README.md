# Telegram Random Media Bot for Bots.Business

A public Telegram bot that sends random media from your own channels.
Owner uploads media into one or more channels; users press **Get Videos**
and receive random items as plain copies, without the source channel name.

Built with BJS (Bots.Business JavaScript). No admin panel, no database,
no indexing: every request reads live from the configured channels.

This repository is in the official **Bots.Business bot repository format**
(`bot.json` + `commands/`), so it can be imported straight into a
Bots.Business bot with **Git Sync**.

---

## 1. What it does

| Requirement | How it is implemented |
| --- | --- |
| Force Join on `/start` | Every entry point checks the user against every configured channel with `Api.getChatMember` before showing the menu |
| Unlimited force-join channels | `force_join` is an array; each entry becomes its own **Join** button, **Verify** is always the last button |
| Self-updating messages | `/start` renders every screen by editing the message the user already has; nothing is sent twice |
| Multiple media sources | `sources` is an array; all sources are treated as one database and picked by weighted random |
| All media types | Media is copied with `Api.copyMessage`, so videos, photos, GIFs, animations, round videos, audio, voice, documents and stickers keep their captions and formatting |
| Truly random | A random message ID is drawn from the full range of each source, not from the latest posts |
| No repeat tracking | The bot stores no history and no per-user media log |
| Owner-defined quantity | `quota` in `/setup` (1-10 per request) |
| Copy, not forward | `copyMessage` never shows the original channel or "forwarded from" |
| About / Help / Back | Screens reached with inline buttons, all rendered as edits of the same message |

---

## 2. Before you start

You need:

1. A Bots.Business account and a bot created with [@BotFather](https://t.me/BotFather).
2. One or more channels that will act as the media database. The bot must be
   **administrator** in each of them.
3. One or more channels for Force Join (optional). The bot must be
   **administrator** in each of them, otherwise membership cannot be checked.
4. Your numeric Telegram ID. Run `/setup` once with any value and the bot
   prints your ID if it does not match.

---

## 3. Repository layout

```
bot.json              Bots.Business repository manifest
commands/
  _start.js           /start         welcome menu, force join, media delivery
  _member-result.js   /member-result receives each membership answer
  _copy-ok.js         /copy-ok       receives each successful media copy
  _copy-fail.js       /copy-fail     replaces a random pick that failed
  _setup.js           /setup         owner configuration (run once)
  _diag.js            /diag          owner diagnostics
  _diag-result.js     /diag-result   receives each diagnostic result
```

`/member-result`, `/copy-ok`, `/copy-fail` and `/diag-result` are internal:
users never type them, but they must exist because the bot calls them
through `on_result` and `on_error`.

---

## 4. Install on Bots.Business

### Option A: Git Sync (recommended)

1. Fork, clone or use this repository as it is. Make sure the repository
   contains `bot.json` and the `commands/` folder at its root.
2. Open your bot in the Bots.Business mobile app:
   **Tools → Git Sync → Configure Git**.
3. Enter the repository URL
   (`https://github.com/spicycodez/BB_PPBOT`).
   For a **private** repository, use **Copy key** to copy the bot's public
   SSH key and add it to the repository as a deploy key first.
4. Tap **Import from Git** and confirm.
   **Git import replaces all commands** in the destination bot, so test
   against a disposable bot first if this bot already has commands.
5. Continue with section 5 (Configuration) below.

### Option B: paste the commands manually

Open your bot in Bots.Business, go to **Commands**, tap **+** and create
these seven commands. For every command leave the **Answer** field empty and
paste the matching file into the **BJS** field. The `/*CMD ... */` block at
the top of each file is a comment; you can paste the file as it is.

| # | Command name | Paste this file | Purpose |
| --- | --- | --- | --- |
| 1 | `/start` | `commands/_start.js` | Welcome menu, Force Join, About, Help, Get Videos |
| 2 | `/member-result` | `commands/_member-result.js` | Receives each membership answer |
| 3 | `/copy-ok` | `commands/_copy-ok.js` | Receives each successful media copy |
| 4 | `/copy-fail` | `commands/_copy-fail.js` | Replaces a random pick that could not be copied |
| 5 | `/setup` | `commands/_setup.js` | Owner configuration (run once) |
| 6 | `/diag` | `commands/_diag.js` | Owner diagnostics (sources + force-join channels) |
| 7 | `/diag-result` | `commands/_diag-result.js` | Receives each diagnostic result |

Command names must match exactly, including the leading slash and the
hyphens.

Then:

1. Open `/setup`, edit the `CONFIG` object at the top (see section 5).
2. Save the command and send `/setup` in Telegram. The bot validates the
   values, stores them and confirms.
3. Send `/diag`. The bot copies one real message from every source into your
   chat and reports `OK` or `FAILED` for each.
4. Send `/start` and press **Get Videos**.

---

## 5. Configuration

Everything lives in the `CONFIG` object at the top of the `/setup` command
(`commands/_setup.js`).
Edit it and run `/setup` again; the new values replace the old ones.

```js
var CONFIG = {
  owner_id: 1234567890,   // your numeric Telegram ID
  quota: 2,               // media items per Get Videos request (1-10)

  welcome: "",            // optional, HTML allowed
  about: "",              // optional, HTML allowed
  help: "",               // optional, HTML allowed
  force_join_text: "",    // optional, HTML allowed

  force_join: [
    {
      chat_id: "@YourChannel",          // "@username" or "-100xxxxxxxxxx"
      title: "Your Channel",            // button label
      url: "https://t.me/YourChannel"   // join link
    }
  ],

  sources: [
    {
      chat_id: -1001234567890,  // channel ID
      title: "Media Database",  // label used by /diag
      max: 1000                 // message ID of the newest post
    }
  ]
};
```

| Field | Meaning |
| --- | --- |
| `owner_id` | Only this Telegram ID can run `/setup` and `/diag` |
| `quota` | How many media items one request sends. 1 to 10. |
| `welcome`, `about`, `help`, `force_join_text` | Optional text. Empty string = built-in default. `{name}`, `{bot}` and `{quota}` are replaced. |
| `force_join` | Array of required channels. Add or remove entries at any time. |
| `force_join[].chat_id` | `@username` for a public channel, `-100xxxxxxxxxx` for a private one |
| `force_join[].url` | Join link. Required for private channels; optional for `@username` |
| `sources` | Array of media channels. Add or remove entries at any time. |
| `sources[].chat_id` | Channel ID. The bot must be an administrator there. |
| `sources[].max` | Message ID of the newest post in that channel. See section 6. |

Notes:

- `quota` above 10 is reduced to 10, because Telegram limits how fast a bot
  may send messages to one chat.
- An empty `force_join` array makes the bot public: `/start` goes straight to
  the menu.
- The bot never needs a pre-indexed database, so adding a new source is only a
  matter of adding one entry and running `/setup` again.

---

## 6. How the media database works

Telegram's Bot API has no method that lists the messages of a channel, so the
bot picks a random message ID inside a range you declare. That is why every
source needs `max`: the message ID of the newest post in that channel.

**How to find `max`:** open the channel, tap the newest post, choose
**Copy link**. The link looks like `https://t.me/c/1234567890/987` or
`https://t.me/MyChannel/987`. The last number, `987`, is the message ID.

**Keeping it current:** when you add new media, raise `max` and run `/setup`
again. Picks above the newest post simply fail and are replaced by another
random pick, so a value that is too high only wastes requests; a value that is
too low hides your newest posts.

If the newest post was deleted, point `max` at an existing message ID, because
`/diag` tests exactly that ID.

---

## 7. How the flow works

```
/start
  |
  +-- no force-join channels --------------------------> welcome screen
  |
  +-- force-join channels
        |
        +-- getChatMember (channel 1) -> /member-result
        +-- getChatMember (channel 2) -> /member-result   (one at a time)
        |
        +-- all joined --------------------------------> welcome screen
        +-- not joined ---------------------------------> Join buttons + Verify
        +-- check failed -------------------------------> Verify again
```

- The welcome screen has **Get Videos**, **About** and **Help**.
- **About** and **Help** have a **Back** button; all three screens are edits of
  the same message.
- **Get Videos** re-checks membership, edits the message to
  "Searching for random media...", sends the copies, then edits the same
  message to "Done. Sent N random media items."
- Media is delivered one item at a time; each landed copy triggers the next
  pick until the configured quantity is reached.
- A random pick that points at a deleted post or a text-only post is replaced
  automatically. Text-only posts are deleted from the chat so the user only
  sees media.
- If too many picks fail, the bot reports "Sent X of Y" instead of hanging.

---

## 8. Testing checklist

1. `/setup` answers "Configuration saved."
2. `/diag` reports `OK` for every source and every force-join channel.
3. `/start` shows either the Join buttons or the welcome menu.
4. After joining every channel, **Verify** turns the same message into the menu.
5. **Get Videos** sends exactly `quota` media items and finishes with
   "Done. Sent N random media items."
6. Press **Get Videos** again: new random items, no duplicate menus.

---

## 9. Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Git Sync import fails | The repository root must contain `bot.json` with `"bb_sync_version": "1.0"` and a `commands/` folder. For a private repository, add the bot's SSH key (Tools → Git Sync → Copy key) as a deploy key. Remember that import replaces all commands of the destination bot. |
| `/diag` says `FAILED` for a source | The bot is not an administrator in that channel, or the channel ID is wrong. Add the bot as admin and run `/diag` again. |
| `/diag` reports that the method is not available | This Bots.Business backend does not expose `copyMessage`. The media flow depends on it, because only a copy hides the original channel. Ask Bots.Business support to enable the method for your bot. |
| `/diag` says `message to copy not found` | `max` points at a deleted post. Point it at an existing message ID. |
| Verify always shows the Join buttons | The bot is not an administrator in a force-join channel, so `getChatMember` cannot read the member list. |
| After joining and tapping Verify, the bot says "could not check your subscription" | The membership check (`getChatMember`) returned an error for at least one force-join channel. Joining as a user is not enough: **the bot itself must be an administrator** in every force-join channel, otherwise it cannot read the member list. Run `/diag`; its force-join test names the failing channel and the exact Telegram error. |
| `/diag` says `FAILED` for a force-join channel | Add the bot as **administrator** in that channel and run `/diag` again. Also check the `chat_id`: `@username` for public channels, `-100xxxxxxxxxx` for private ones. |
| Nothing happens after `/start` | The command must be named exactly `/start`, the Answer field must be empty, and `/setup` must have been run at least once. |
| Media is missing captions | `copyMessage` keeps captions. If a caption disappears, the source post had none, or the text was longer than Telegram allows for that media type. |
| Two menus appear instead of one | The interface message was deleted manually. Send `/start` again; the bot creates one message and edits it from then on. |

---

## 10. Files

| File | Command |
| --- | --- |
| `bot.json` | Bots.Business repository manifest |
| `commands/_start.js` | `/start` |
| `commands/_member-result.js` | `/member-result` |
| `commands/_copy-ok.js` | `/copy-ok` |
| `commands/_copy-fail.js` | `/copy-fail` |
| `commands/_setup.js` | `/setup` |
| `commands/_diag.js` | `/diag` |
| `commands/_diag-result.js` | `/diag-result` |
