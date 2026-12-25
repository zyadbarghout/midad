# رحلة الورّاق: the learning game

A 3D open-world game inside Midad. The player is a وَرّاق, a copyist and bookseller, who gathers the scattered papers of one manuscript by walking a city, entering its houses of learning and finishing missions. Every text comes word for word from the Midad editions, with its book, page and grading.

**Status: draft.** No scholar has reviewed the questions, the grouping or the notes. The game says so on every page, and it is not part of the public website.

Read [the rules](#rules-that-must-not-be-broken) before changing anything. Then go to the [recipe](#recipes) for your change.

## Run it

```sh
npm start
```

Open <http://localhost:4173/reading-room/journey.html>. There is nothing to install or build. It needs Node 22 or newer and a browser with WebGL2.

Progress lives in the browser's `localStorage`, under `midad-journey-v1`. `localhost` and `127.0.0.1` count as two different sites, so each has its own save.

## Where the game lives in git

The game has its own branch, `journey`. It only adds files, so it does not touch any file of the library.

```sh
git switch journey        # work on the game
git switch main           # work on the library: the game's files leave the folder until you switch back
git merge main            # while on journey: bring in newer book texts, then run the tests
```

It is a branch and not a separate repository because it reads the library's own files: `collection.json`, the page texts `<book>.json`, the scans `<book>.pdf`, `naskh.ttf`, `icon.svg`, `room.css`, `search-text.js` (tests only) and `tools/serve.mjs`. A copy of those would go out of date.

The GitHub repository is public. Pushing this branch shows the unreviewed game to everyone, even though the website leaves it out.

## Rules that must not be broken

These come from the owner of the project and from the subject itself. They matter more than any feature.

**People and holy things**
- Never show the Messenger ﷺ, any prophet, a companion, his family or an angel. No figure, silhouette, voice, shadow or stand-in, and no holy places as scenery.
- The only person in the world is the player's own traveller, who has no face. There are no other people and no animals.
- No invented dialogue, and no invented scenes of the seerah. What happened is told only by quoted text and its source.

**Texts**
- Everything quoted is word for word from the cited page of a Midad edition. The tests compare every quotation with the page.
- Never cut a verse of the Quran. Never show an altered hadith or verse, not even as a wrong answer. Wrong choices are always other true texts.
- Every item shows its book and page, and its grading where the book gives one. Fiqh names its school (madhhab), and seerah names its book.
- No text is written by AI while the game runs. Notes and questions are written beforehand and reviewed by a scholar.
- `reviewer` stays `null` and `status` stays `"draft"` in `journey.json` until a named scholar has gone through the review sheet.

**Play**
- No real money, chance, advertising or music.
- Coins are called dirhams. Never call points hasanat or thawab, and never give titles such as «شيخ».
- Coins on the dhikr walk are for remembering the text and for walking, not for the dhikr itself. The free bead counter gives nothing and saves nothing.
- No guilt over missed days, and no countdown next to a sacred text.
- Private homes stay shut, with the hadith on asking permission. Only guest houses are open.
- What the player builds is «عمارة المدينة». Do not call it waqf, and do not sell a mosque.
- Nothing with books in it can be jumped or stood upon, so jumping inside rooms never lands on furniture.

**What the player asked for.** Early versions were too easy and tedious. Keep tasks that need thought, avoid many identical small steps, keep the world wide, calm and smooth, and keep the keyboard enough for everything.

## Files

| File | What it holds |
| --- | --- |
| `reading-room/journey.html`, `journey.css` | The page: the canvas, the buttons and the one dialog, `#folio` |
| `reading-room/journey.js` | The game: saving, missions, papers, coins, keys, walking, camera, signs |
| `reading-room/journey.json` | **All content**: 7 chapters, 70 missions with 201 steps, 25 hidden leaves |
| `reading-room/journey-world.js` | The map: places, roads, water, trees, homes, what is solid, path finding, prices of the market |
| `reading-room/journey-models.js` | The shapes of the land and buildings, made by code. Also runs as a worker |
| `reading-room/journey-3d.js` | Drawing with WebGL2: light, shadows, water, sky, rooms |
| `reading-room/journey-land.js` | The player's own land: what can be built, prices, levels |
| `reading-room/journey-look.js` | The wardrobe and the pieces of the traveller |
| `reading-room/journey-dhikr.js` | The dhikr walk: which texts, where the stands and coins go |
| `reading-room/journey-props.bin` | Plants and the traveller, made by `tools/journey-props.py` in Blender |
| `reading-room/journey-rooms/` | 13 rooms, each a shape (`.bin`) and a lit picture (`.webp`), made by `tools/journey-rooms.py` in Blender |
| `reading-room/journey-review.html`, `.pdf` | The sheet for the scholar, built from `journey.json` |
| `tools/journey-review-pdf.mjs` | Prints that sheet |
| `tests/journey.test.mjs` | Fast tests of the texts and the rules of play |
| `tests/journey-play/` | Checks that play the real game in a hidden browser |

There are no libraries and no build step. The two `.bin` formats are described where they are written, at the end of each Python file, and read by `readProps` and `readRoom` in `journey-models.js`.

## How it works

**Measures.** The map is 6400 × 4600 units. `x` runs east and `y` south. In 3D code the same point is `[x, z]`, and `y` is height. The traveller is about 50 units high and `BODY` = 18 units from middle to side.

**Start.** `journey.js` loads `journey.json` and `collection.json`, repairs the save, then calls `createView`. A worker builds the whole city from code while the greeting is on the screen. After that, `frame()` runs for every picture: `walk` and `stand` move the traveller, `build` lists what to draw, `camera` places the eye, `scene.draw` draws, and `drawLabels` writes the signs.

**What is solid** is measured from the drawn shapes, never written by hand:
1. `outline` in `journey-models.js` cuts every triangle at step height (`LOW` 12), jump height (`HOP` 34) and head height.
2. The result is a grid with the distance to the nearest obstacle in each cell of 8 units (`fieldOf`).
3. `clearance(x, y, height)` reads the distance. `slide` moves in short steps and slides along walls, `settle` pushes out whoever is inside something, and `route` finds a way.
4. Three layers are joined: the city, what the player built (`setBuilt`), and what comes and goes, such as book-rests and gates (`setThings`, filled by `solids()` in `journey.js`).

So a new building is solid as soon as it is drawn. If you add something that appears only during a task, add it to `solids()` as well as to `build()`.

**Rooms** are pictures of light over a simple shape. The door and the lectern are `spots` in the room's file. `scene.room(id)` loads one when the traveller comes within 420 units of its door. While inside, `inside` holds the position in the room, and the save keeps the spot before the door.

**Missions.** Each mission belongs to a chapter (`quire`). A mission with `gate` opens its chapter and asks for cards earned earlier. The one with `bind` closes the chapter. The first two chapters have no gate. `current()` gives the mission, its progress and the step. `openStep` opens a step, and `finishStep` pays and moves on.

**Pay.** `wage` in `journey-world.js`: 10 dirhams for reading, sorting and gathering, 20 for the hands-on steps and for two readings in one, and 10 more without a mistake. A hidden leaf pays 10. A dhikr stand scatters 6 coins, or 3 after a slip, and the last stand twice that, with more coins along the way. A review answer pays 2, plus the level of the land, plus 2 with a school, three times for each passage. A test proves that everything can be bought without one perfect answer.

**The save** (`fresh()` in `journey.js`), version 3:

| Field | Meaning |
| --- | --- |
| `x`, `y`, `hour`, `visited`, `seen` | Where the traveller is, the time of day, places reached, cells of the map uncovered |
| `active`, `progress` | The chosen mission, and for each mission its step and what is laid but not sealed |
| `coins`, `loose`, `own`, `leaves` | Purse, coins on the ground, market goods, hidden leaves found (by position in the list) |
| `land` | What is built: `{k, x, y, r}` for kind, square and quarter turns |
| `look` | The clothes, as positions in the lists of `journey-look.js` |
| `walk`, `heard`, `reviewed` | The dhikr walk under way, and how often each text was used |

People have saves already, so:
- **Add to the end** of `leaves`, `leafSpots`, `inks` and every `of` list. Their positions are saved. Never reorder them.
- **Never rename** a mission `id` or a building `id`.
- Adding or removing steps in a mission moves whoever is in the middle of it. If that matters, raise `save.v` and move the old saves in the start-up code, as was done for versions 2 and 3.

## Recipes

After every recipe run the [tests](#test-it).

### Add or change a mission

Edit `reading-room/journey.json`. Copy a mission of the same kind and change it. A mission has `id`, `quire`, `title`, `at` (a place), `branches`, `intro`, `steps` and `gain`, the card it leaves in the satchel (`title`, `text`, `book`, `page`). Missions of one chapter stand together, and its `bind` mission comes last.

Copy quotations from `reading-room/<book>.json`. Page `n` is entry `n - 1`, field `text`. Do not type them.

| Step `type` | What the player does | Fields that matter |
| --- | --- | --- |
| `read` | Reads a page, folds it, then finds the part that answers | `parts` in the book's order, `ask` ending in `؟`, `answer` (position in `parts`), `note` |
| `sort` | Lays papers on stands, then seals | `stands`, `items` with `stand` (`-1` belongs nowhere). `ordered` follows the book's order. `layout` is `lamps`, `compass` or `kings` |
| `gather` | Finds six leaves in the garden | `items`, always 6 |
| `beads` | Puts a dhikr and its numbers together from memory | `phrases`, `counts`, `rounds` with `when`, `text` and `say` (`phrase`, `n`). Its place is always `dhikr` |
| `gate` | Opens locks with cards from earlier chapters | `asks` with `ask` and `card`, one mission `id` or a list |
| `sun` | Turns the sun to the prayer times | `marks` with `when` from `signs` in `journey-world.js` |
| `pay` | Weighs out zakat | `weights`, `rounds` with `have`, `due`, `unit`, `text` |
| `weigh` | Judges which proof comes first | `rules`, `rounds` with `a`, `b`, `heavy` (0 or 1), `rule` |
| `find` | Finds the odd weight | `count`, `most` weighings, `either` when it may be light or heavy |

Fields for sources, on any quotation:
- `book`, `page`, `by` (the narrator) and `grade` (the grading, word for word from the same page).
- `also`: a second book that carries the text, with the collector it names.
- `umda: true`: the text is from Umdat al-Ahkam, whose condition is agreement of al-Bukhari and Muslim.
- `reveal`: words shown only in the summary.
- `own: true`: a paper that is not a quotation.

Two marks on readings: `with: true` joins a reading to the one before it as two torn, mixed pages. `whole: true` keeps such a page untorn, for texts whose order a reader could not tell.

New rounds of `beads` join the dhikr walk by themselves. New readings join the review by themselves.

Then print the review sheet again, so the scholar sees what is played:

```sh
node tools/journey-review-pdf.mjs
```

### Add a hidden leaf

Add the text at the end of `leaves` in `journey.json` and a spot at the end of `leafSpots` in `journey-world.js`. Both lists must be equally long, and the spot must be reachable. The tests check both.

### Add something to build

1. Add a line to `catalogue` in `journey-land.js`: `id`, `name`, `price`, size `w` × `d` in squares of 60 units, and `level`.
2. Draw it under the same `id` in `things` in `journey-models.js`, about its own middle, with its front to the south.
3. To let the player enter it, add it to `roomOf` in `journey.js` with the room it shows.

### Add clothes or a colour

Add a colour at the end of `inks`, or a piece at the end of an `of` list, in `journey-look.js`. A new piece needs a shape: add a function and a line in `MODELS` in `tools/journey-props.py`, use its name in `figure()`, and run Blender.

### Change the city

- **Position, size, roads, river, landmarks:** `journey-world.js`. Trees, homes and signs arrange themselves around them.
- **The look of a building:** `buildings` in `journey-models.js`. Colours stand at the top of that file.
- **A new house of learning** needs all of these: `places` in `journey-world.js` with a road to its door, `buildings` in `journey-models.js`, `places` in `journey.json`, the height of its sign in `tops` in `journey.js`, and a room in `tools/journey-rooms.py`.

### Change a room or the plants (Blender)

The rooms were made with Blender 4.5.10 LTS. The portable version from <https://download.blender.org/release/Blender4.5/> needs no installation. From the project folder:

```sh
blender --background --factory-startup --python tools/journey-rooms.py -- --fast hadith   # a quick look at one room
blender --background --factory-startup --python tools/journey-rooms.py -- hadith          # the real one
blender --background --factory-startup --python tools/journey-props.py                    # plants and the traveller
```

- `--fast` writes to the same files at half the size. Run the room again without it before you commit.
- Leave out the name to make all 13 rooms. That takes long, so plug a laptop in. `--gpu` uses an Intel graphics chip.
- Each room is one function in `journey-rooms.py`. It needs `r.spots["desk"]` for the lectern. `shell` sets the door. The south side stays open, as in a doll's house.
- The picture of `dhikr` was made with 64 samples, the others with 20. Raise `SAMPLES` if a dark corner looks grainy.
- The numbers of the surfaces at the top of `journey-props.py` must match the list at the top of `journey-models.js`.

### Change keys

Change the `keydown` handler in `journey.js`, and `keyList` above it, which is what the player reads under **H**.

### Publish the game

1. A named scholar goes through `journey-review.pdf`, and every correction is made.
2. Set `reviewer` and `"status": "reviewed"` in `journey.json`. The draft banner then goes.
3. Add the game's files, with the folder `journey-rooms/`, to the allow-list in `tools/build-reading-room.py`.
4. Link to `journey.html` from the reading room. Nothing links to it now.

## Test it

```sh
node --test tests/journey.test.mjs          # seconds: run it after every change
node tests/journey-play/run.mjs             # about six minutes: plays everything
node tests/journey-play/run.mjs doors yard  # only some of it
```

The first compares every quotation with its page, and checks that missions can be solved, every place can be reached, nothing can be walked into and every room can be entered.

The play checks open the real game in a hidden Edge or Chrome with a server and a profile of their own, so they never touch your save. Set `BROWSER` to the program if it is not found. Pictures of failures go to `artifacts/journey-play/`, which git ignores.

| Check | What it proves |
| --- | --- |
| `chapter 0` to `chapter 6` | Every mission can be finished with mistakes on the way, pays what it should, and shows its sources |
| `saves` | Old saves, the market, hidden leaves, the lens, the review, the end of the game |
| `doors` | Going in and out, a reload inside a room, never shut in a wall |
| `touch` | Solid things, jumping, every key |
| `dhikr` | One whole dhikr walk |
| `yard`, `yard phone` | Building, moving, selling, and the same on a small touch screen |
| `smooth` | No stutters. It names the function behind the longest breaks |

Run `touch`, `doors` and `smooth` on a quiet computer, because a busy one makes them fail without a fault. `run.mjs` runs them alone. For one mission use `node tests/journey-play/chapter.mjs 2 salah`, with the number of the chapter and the `id` of the mission.

**Keep it smooth.** Heavy work belongs in the worker or in one-time preparation, never in `frame()`. Walking on a laptop should stay near 60 pictures a second without breaks over 60 ms.

## Decisions so far

| Decision | Why |
| --- | --- |
| Runs in the browser, not in Unreal | Unreal no longer exports to the web. Streaming it needs a paid server for each player. Solid collisions, a camera that stays out of walls and baked light were built here instead |
| Blender for rooms, plants and the traveller | Lit rooms cost almost nothing to draw, because their light is already in a picture |
| Buildings come from code | They stay small, can be changed in one line, and what is solid follows from them |
| Two readings joined into one task (`with`) | Players found many single readings easy and tedious |
| The first seal only tells how many papers are wrong | So that sorting cannot be solved by trying |
| The balance answers in the hardest way that is still true | So that a lucky guess never finds the odd weight |

## Known limits

- **No scholar has reviewed it.** The last section of the review sheet also asks two questions about the game itself: whether coins on a dhikr walk are acceptable, and the use of the hadith on permission.
- Progress stays in one browser and is not part of Midad's notebook backup.
- The sundial uses one even day of twelve hours. It teaches the signs and must never be used for prayer times. The game says so.
- Phones were only tested as a simulated screen, never on a real device.
- The whole game is in Arabic, without a translation.
- Limits left on purpose are marked `shortcut:` in the code: `git grep "shortcut:" -- "reading-room/journey*"`.
