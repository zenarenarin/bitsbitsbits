# The Christmas Gift Room

A shared Bit for Plethora (`plethora-bit@2`, three.js 0.164.1). Wrap a small gift, write what goes inside, then send it to one person or leave it under the tree for a stranger. Each gift can be opened once, by one person.

## Structure

`main.js` is built from `src/` by `node build.js`. Edit the sources, not the output.

| File | Job |
|---|---|
| `src/00_nacl.js` | TweetNaCl 1.0.3 (public domain), for sealed messages |
| `src/01_codec.js` | Gift styles, message and username cleaning, packing, sealing |
| `src/02_store.js` | **The integration layer.** The only file that touches shared memory or the viewer's identity |
| `src/10_paint.js` to `13_scene.js` | Paint shaders, gifts, tree, room, camera, unwrapping |
| `src/20_sound.js` | Five synthesised sounds and the mute setting |
| `src/30_view.js` | Interface: HTML and CSS |
| `src/40_app.js` | Flow between screens, and error handling |
| `dev/` | Local mock and tests. Never part of `main.js` |

## How gifts are stored

| Channel | Holds |
|---|---|
| `world('gifts')` | Community gifts: style, message, sender name (blank if anonymous), status, claim |
| `world('post_0'..'post_5')` | Direct gifts, encrypted. Neither sender nor recipient can be read from a record |
| `world('people_0'..'people_5')` | Username and public key of everyone who has used the room |
| `local('me')` | This account's private key |

**Drafts** live only in the interface until they are sent or placed. A gift's ID is chosen before the first attempt, so repeated taps and retries write the same gift, not another one.

**Opening a community gift.** The platform has no compare-and-swap, so opening takes two steps: write a claim under the gift, then read the shared result. The first claim in the stored order wins, and everyone reads the same order. Only the winner is shown the message, and the gift is then marked opened.

**Direct gifts.** The message is sealed to the recipient's public key. Their room tries each sealed gift and shows the ones that open. Once read, the gift is deleted.

## Platform limits

- **No notifications.** Plethora has no documented way for a Bit to notify another user. A waiting gift appears as "For you" when the recipient opens the room. After sending, "Let @name know" opens the host's share sheet.
- **No user lookup.** A username is accepted only if that person has used the room (their first tap registers them). Otherwise the sender is told, and can invite them.
- **Registered names are not proof of identity.** The host supplies the username, but the directory is ordinary shared memory, so a modified client could write a false entry.
- **Community messages are hidden, not secret.** The interface never shows one before its gift is opened, but the text is in shared memory. Direct messages are encrypted.
- **The one-opener rule relies on Plethora applying writes to a channel in order**, as its documentation describes. The tests cover it against the mock only.
- **Drafts and shared-web play use simulated memory**, separate for each viewer. Gifts pass between people only when the published Bit is played in the app.
- **No moderation inside the Bit.** Strangers can leave each other free text. Decide how to handle this before a public launch.
- **Capacity:** at least 320 unopened community gifts at maximum message length.

## Run and test

`dev/vendor/` is not committed. Fetch it once:

```bash
mkdir -p dev/vendor && cd dev/vendor
curl -fLo three.module.js https://libs.plethora.studio/three/0.164.1/three.module.js
curl -fLo dm-serif-display-400.ttf https://libs.plethora.studio/fonts/dm-serif-display/1.0.0/400.ttf
curl -fLo nunito-sans-400.ttf https://libs.plethora.studio/fonts/nunito-sans/1.0.0/400.ttf
curl -fLo nunito-sans-700.ttf https://libs.plethora.studio/fonts/nunito-sans/1.0.0/700.ttf
```

The tests need Node and Playwright.

```bash
node dev/test_store.js        # storage rules, races, lost answers, size limits
```

```bash
node dev/e2e.js               # real browsers, one per person: direct, community, anonymous, persistence, faults, layout, lifecycle
```

```bash
node dev/shots.js out 360 640 frame   # photographs every screen at a given size (create out/ first)
```

```bash
node dev/server.js            # then open the printed address; change ?user= to be someone else
```

`dev/index.html` is a stand-in for the Plethora host, titled LOCAL MOCK. Nothing sent there reaches a real person.
