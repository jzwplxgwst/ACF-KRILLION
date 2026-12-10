# ACF KRILLION FALL 2026: Puffer Party

A turn-based party trivia game for up to 8 teams. A host screen shows the game on a big display, and players join from their phones with a 4-letter room code. Take turns naming answers to a "Name a..." question. If you can't think of one in time, you lose a heart.

No dependencies and nothing to install except Node.js.

## Quick start

1. Install [Node.js](https://nodejs.org) (any recent version).
2. Open a terminal in the project folder (the one containing `server.js`) and run:

   ```
   node server.js
   ```

3. The terminal prints something like:

   ```
   Host screen:  http://localhost/host
   Teams join:   http://192.168.0.101
   ```

4. On the computer connected to the big screen, open the **Host screen** address.
5. Players open the **Teams join** address on their phones, enter the 4-letter room code shown on the host screen, pick a team name, and tap **Dive in**.
6. When everyone has joined, click **Start the party** on the host screen.

The game runs on port 80 so the join link is short. If port 80 is busy or not allowed, it falls back to port 3000 and the addresses will end in `:3000`. You can pick your own port:

```
PORT=8080 node server.js                 # macOS / Linux
$env:PORT=8080; node server.js           # Windows PowerShell
```

Stop the game with `Ctrl+C` in the terminal.

## Who can join

**Everyone on the same wifi or network.** Use the `Teams join` address from the terminal (it starts with `192.168.` or `10.`). It only works for devices on the same network as the computer running the game. Some campus and public wifi networks block devices from talking to each other. If phones can't connect, use a phone hotspot or the tunnel below.

**Players on different networks (or mobile data).** Use a Cloudflare quick tunnel to get a public link, with no router setup:

1. Install cloudflared once. On Windows: `winget install --id Cloudflare.cloudflared`, then reopen the terminal.
2. With the game running, open a second terminal and run (use 3000 if the game started on 3000):

   ```
   cloudflared tunnel --url http://localhost:80
   ```

3. It prints a link like `https://random-words.trycloudflare.com`. This changes every time you start the tunnel.
4. On the host computer, open `https://random-words.trycloudflare.com/host`. The host screen then shows that address as the join link.
5. Players open `https://random-words.trycloudflare.com` (no `/host`) and join as usual.

Keep both terminals open during the game, and close the tunnel with `Ctrl+C` when you're done. There's no login, so anyone with the link can create their own room. Don't post it publicly. Through a tunnel, screens may take a second or two to load at first and then update about every 0.7 seconds.

## How to play
![alt text](image.png)
1. The host opens the host screen. Everyone else opens the join link on their phone, enters the 4-letter room code and picks a team name (names must be unique). Up to 8 teams can play.
2. Each question is a "Name a..." prompt with a hidden list of answers.
3. Teams take turns, one at a time, in the order they joined. On your turn, type an answer from the list that nobody has used yet. A wrong or already-used answer lets you try again, and small typos on longer answers are forgiven.
4. If your timer runs out, you lose a heart.
5. Everyone starts with 3 hearts. Run out and you're eliminated, but you can keep watching.
6. Every turn has the same 15-second timer, on every question.

### Scoring

- Each answer scores by rarity: Plankton 10, Schooler 30, Rare 60, Deep Cut 85, One in a Krillion 100.
- A "One in a Krillion" answer triggers a golden celebration on every screen.
- Every time your score passes another multiple of 500 (500, 1000, 1500, and so on), you earn one extra heart. You can never go above 3 hearts, so if you're already at full hearts when you pass a milestone, that bonus is lost (it is not saved for later). If you've lost a heart by the next milestone, you get one back.

### When a question ends

A question ends when any of these happens:
- every answer has been found (nobody loses anything),
- two hearts have been lost on that question (by anyone), or
- a heart is lost after more than half of the answers have been used.

After a question ends, a 10-second countdown runs and the next question starts by itself.

### Winning

- Scores are hidden on the last question.
- The final screen reveals the places one at a time (3rd, then 2nd, then 1st).
- **Highest score wins.** Ties are broken by (1) most One in a Krillion answers, (2) most Deep Cut answers, (3) most Rare answers, (4) most total correct answers. If that's still level, the player with more hearts left is placed higher. The final screen explains any tie-breaker that was used.
- The game ends early if only one team has hearts left.

## Hosting tips

- **Don't close or refresh the host tab during a game.** The game lives on the server, but the host screen is how you control it. If the tab is closed or refreshed by accident, reopen the same host address **in the same browser** and it picks the same room back up (same code, same scores). The browser also asks "Leave site?" before you close or refresh the tab while a game is running. This only works if the server is still running: restarting the server erases every room.
- **Host buttons:** *Skip wait* starts the next question early, and *Skip question* ends the current question with nobody losing a heart.
- **Removing a player:** in the lobby, each player has a **Remove** button, which frees their seat and name (the removed phone is sent back to the join screen). During a game, open **Host tools** at the bottom of the host screen and press **Remove** (you'll be asked to confirm). A removed player is skipped in the turn order, so the game doesn't wait on someone who has left, but they keep their score and hearts. Their name is free again: anyone who joins with that name (the same person, or the same person on a new phone) steps back into that seat. If everyone has been removed, the game ends.
- **Starting over:** after the final screen, press **Play again**. It goes back to the lobby with the same room code and the same players, with scores and hearts reset, so nobody has to rejoin. Add or remove players, then press **Start the party**. Question changes in `questions.json` are picked up too. **New room (new code)** on the final screen, or **End game & start a new room** in Host tools, makes a completely fresh room instead (everyone has to join again).
- **Names and reconnecting:** if a phone locks or the page refreshes, it remembers its seat and reclaims its own name automatically. A different phone or a cleared browser can't take over an existing name, unless the host has removed that player first (see above), which is how you move a player to a new phone. In a game that has already started, brand-new players can't join.

## Customizing

**Settings** are at the top of `server.js`:

```js
const MAX_TEAMS = 8, START_LIVES = 3, BREAK_SECONDS = 10, MAX_STRIKES = 2, LIFE_BONUS_POINTS = 500, TIE_TIERS = ["krillion", "deepcut", "rare"];
```

| Setting | Meaning |
| --- | --- |
| `MAX_TEAMS` | Seats in the room (the arena is drawn for 8, so keep it at 8 or below) |
| `TIMER_SCHEDULE` | Seconds per turn by question number, as `[first question, seconds]` pairs (just below the settings line). Currently one entry: 15 seconds for every question. Add pairs to make it shrink, e.g. `[[1, 15], [5, 10]]` |
| `START_LIVES` | Hearts each player starts with |
| `BREAK_SECONDS` | Countdown between questions |
| `MAX_STRIKES` | Hearts lost in one question that end that question |
| `TIE_TIERS` | Tier names (from `questions.json`) compared in order when scores tie, before total correct answers |
| `LIFE_BONUS_POINTS` | Every multiple of this score earns an extra life (never above `START_LIVES`) |

The pause between final-screen reveals is `FINAL_STEP_MS` in `public/puffer.js` (4000 = 4 seconds).

**Questions** are in `questions.json`. It's re-read each time you open a new host screen, so you can edit it and just reload the host page without restarting the server.

```json
{
  "tiers": {
    "plankton": { "label": "Plankton", "points": 10 },
    "rare": { "label": "Rare", "points": 60 }
  },
  "questions": [
    {
      "prompt": "Name a book of the Bible",
      "answers": [
        { "text": "John", "tier": "plankton" },
        { "text": "Psalms", "aliases": ["Psalm"], "tier": "rare" }
      ]
    }
  ]
}
```

- `tier` must be one of the names in `tiers`. Rarer answers should go in higher tiers.
- `aliases` are other accepted spellings or names.
- Give each question plenty of answers. With 8 players, a list of 5 or 6 runs out quickly.

## Troubleshooting

- **Players can't open the join link:** they're probably on a different network from the host computer, or the wifi blocks device-to-device traffic. Use a phone hotspot or the tunnel above. On Windows, allow Node.js through the firewall for private networks if prompted.
- **"Port 80" errors or the link ends in `:3000`:** that's normal. Another program is using port 80, so the game switched to 3000.
- **Host screen stuck on "Starting…":** check the terminal for errors. A mistake in `questions.json` shows up as "questions.json is invalid".
- **A new player can't join:** a game that has already started only accepts players already in the room (a phone that was already in the room coming back).
- **The host screen shows a different room than before:** the host page remembers its room in that browser. A different browser, a private window, or a different address (for example a new tunnel link) starts a new room.

## Project layout

```
server.js         game server (rooms, turns, scoring)
questions.json    questions, answers and rarity tiers
public/host.html  big-screen host view
public/play.html  phone view for players
public/puffer.js  shared pufferfish, arena and screens
public/style.css  styling
```

## Credits

Answers provided by Olivier Lew, Mickey Melaku, Michael Wei, Benjamin Ko, James Wong. (Shown at the bottom of the host screen; edit the text in `public/host.html`.)
