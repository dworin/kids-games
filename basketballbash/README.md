# Basketball Bash 🏀

A single-player, three-on-three browser basketball game, based on a seven-year-old's idea. No libraries, downloads, accounts, or build tools needed.

## Play

Open `index.html` in a browser. Or run this command from this folder:

```sh
python3 -m http.server 8000
```

Then visit http://localhost:8000.

Choose one of ten imaginary teams and press **Let’s play!** Your team wears orange, and you attack the right basket. The green ring marks the player you control.

- **Arrow keys:** move. Diagonal movement works too.
- **Space:** hold to build shot power, then release. Aim for the green part of the meter. Close shots are easier; far shots earn three points.
- **Enter:** pass and switch to the receiver. Hold an arrow to choose the direction of the pass.
- **P / Pause:** pause or resume.
- **Defense:** move into the opponent carrying the ball to steal it. Control automatically follows your nearest defender.

Touch buttons are available on small screens. Each match has four four-minute quarters. Scores carry over. Between quarters, press P or Start quarter to continue. Rebounds go to the nearest player. There are no fouls or out-of-bounds interruptions in this first version.

## Learn from the source

Read these three files in order:

1. `index.html` describes what is on the page: scoreboard, court, buttons, and team picker.
2. `style.css` describes how the page looks: colors, sizes, spacing, and small-screen layout.
3. `game.js` describes what happens. Its seven numbered sections cover settings, helpers, actions, computer players, drawing, the game loop, and input.

The game draws shapes onto an HTML **canvas**. Imagine graph paper: `x` measures how far right something is, and `y` measures how far down. The court is 1100 by 620 drawing units, scaled to fit your screen.

A **variable** remembers something, such as `timeLeft`. An **array** is a list, such as `TEAMS`. An **object** groups information, such as a player's `x`, `y`, and `team`. A **function** is a named set of instructions, such as `passBall()`.

The `frame()` function repeats while the page is open. It measures elapsed seconds, moves the players, updates the ball, and draws the court again. Multiplying speed by elapsed seconds keeps movement consistent across different computers.

Shooting uses a little randomness: the full green zone gives your best timing, close shots improve your chances, and nearby defenders make shots harder. Both teams use identical shooting odds for the same distance, timing, and defensive pressure. Computer releases vary. Look at `shotChance()` to see the calculation.

## Try changing one thing

Save a file, then refresh the browser to see the result.

- Rename a team in `TEAMS` (keep the quotation marks).
- Change `QUARTER_SECONDS` from `4 * 60` to `3 * 60` for three-minute quarters.
- Change `PLAYER_SPEED` from `235` to `280` for faster movement.
- Change the shirt colors in `drawPlayer()`.
- Find the `+ 90` in the computer ball carrier's target and experiment with how close opponents try to get to the basket.

Change one thing at a time so it is easy to see what it does. This first version keeps everything in plain JavaScript so we can investigate and improve it together.
