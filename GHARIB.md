# بئر الغريب: the story game

*The Stranger's Well.* A third-person 3D adventure inside Midad: six lands, two mysteries told in eight chapters, 25 side stories, and arguments you win with real, cited texts.

It replaces the earlier game «رحلة الورّاق». Nothing of that game's code, art, map or tasks is used here. The old one stays in git at commit `0163a15`.

**Status: draft.** No scholar has reviewed it. The game says so on its title page and in every source view.

## The idea

A village well has been free to every traveller for sixty years. Nobody knows who dug it: the stone says only «غريب». One morning a rich steward arrives with a deed, locks the well, and asks a dirham for every waterskin. A judge will hear the case at the new moon. **Nour**, grandchild of the well's keeper, sets out to find the four people the Stranger trusted, and with them the truth.

What the player learns is never a quiz between two walks. It is the tool that solves the next problem:

- **Evidence.** Each text learned becomes a card with its book, page and grading. In a debate you answer a false claim by laying down the text that answers it.
- **Method.** The rules hadith scholars used to test a chain of narrators (did these two meet? what do the dates say?) are the rules that expose the forged deed.
- **Play that means the same as the text.** Goats scatter if you run at them and follow if you are gentle. Water must be passed down the channel once it reaches the ankles. A ship sinks if nobody stops the hand that drills it.

The second part begins a summer later. The well is losing a hand's width of water every week, and the Stranger once said that it is «a window». Nour climbs down, finds a river under the sand, and follows it to the people at its other end, who shut the gate after a flood and never knew that anyone drank from it.

### The mystery (spoilers)

| Question | Answer | Where it is found |
| --- | --- | --- |
| Who was the Stranger? | واصل, a pearl merchant, and **Nadir's own grandfather** | Chapters 3 to 5 |
| Why «غريب»? | It is not a name. He signed with the hadith «كن في الدنيا كأنك غريب أو عابر سبيل» to hide his charity | Chapter 4, the word lock |
| How is the deed false? | It is dated 545, but its witness died in 543 | Chapter 4, the chain of custody |
| Who writes the unsigned letters? | نوّار, the calligrapher who was made to forge it, and hid the dead witness in it on purpose | Chapter 4 |
| Why does Nadir want the well? | He grew up poor, believing his grandfather gave the family's money to strangers | Chapter 5 |
| And if he is the heir? | An endowment is not sold, given or inherited: the hadith of ʿUmar's land at Khaybar | Chapter 5, the last debate |

| Why is the well drying up? | It is no spring. It opens on an underground river, whose gate in the valley of waterwheels was shut | Chapters 6 to 8 |
| Why is there no bread in the harbour? | شاهين holds the wheat back: as a child he lost a brother to hunger | Chapter 7 |
| Why did the valley shut the gate? | A flood took seven people, among them رشيد's son and سوسن's father. But the shut dam is cracking | Chapter 8 |

### People (all invented)

| | |
| --- | --- |
| **نور** | The player, a girl or a boy. The name can be changed |
| **سعدون** | Nour's brother by nursing, always hungry, always exaggerating. He walks with you |
| **الجدّ سنان** | Keeper of the well, first of the four trustees |
| **العمّة نجمة** | Blind desert guide who knows people by their voices, second trustee |
| **ريّان العطّار** | Spice seller accused of cheating, third trustee |
| **الشيخة بدرة** | Scholar of hadith in the mountain school, fourth trustee |
| **نادر الوكيل** | The steward. Not a monster: a man with an old wound |
| **قفل ومفتاح** | His two guards. Bad at it, and not paid |
| **نوّار** | The calligrapher |
| **عجيب القصّاص** | A storyteller who never says where he heard it |
| **القاضي نجيب** | The judge |
| **شاهين التاجر** | Merchant who hoards wheat out of fear (chapter 7) |
| **الحكيمة رُبى** | The one the valley listens to (chapter 8) |
| **رشيد الطحّان** | Miller who shut the gate, and guards it with his grief |
| **سوسن** | A child who gives names to the sleeping wheels |

## Chapters

| | Land and light | Main line | Side stories |
| --- | --- | --- | --- |
| 1 **البئر المقفلة** | Oasis, dawn | Carry water without spilling · the steward's deed · first debate · open the channels · the box with four locks | Goats · palm shoots · two neighbours · lanterns |
| 2 **بحر الرمال** | Dunes, sunset to night | Ride · Najma's fire and the guards' lie · no water: tayammum · find the pole star · surf down the dunes before the storm | What was lost · camel race · archery · lanterns |
| 3 **ميزان الميناء** | Harbour, bright day | The accused scale · search the stalls · sail out · save the ship · debate · climb the lighthouse | The rumour · the debt · lanterns |
| 4 **دار السند** | Snow and cloud | Climb · the storyteller · the chain of custody · the word lock · the slide with Nawwar | The copyist · the shepherd's fire · lanterns |
| 5 **مجلس القضاء** | City of lamps, night | The stolen box, over the rooftops · old friends · the bribe · the hearing in three rounds · what to do with Nadir | Roof lamps · dividing the income · lanterns |
| **عابر سبيل** | The oasis again | The well is open. Rebuild the village with the dirhams you earned | |

| 6 **ماء ينقص** | Oasis, then dunes | A queue where the neediest drinks first · down the well: follow the air · a string of old shafts · clear the mouth together | Kittens in a locked barn · Najma's riddles |
| 7 **سنة الغلاء** | Harbour, then city | The ledger that hides 165 sacks · debate with the hoarder · guide a ship by lighthouse · put a torn water map together | Fishing · three knocks on a door |
| 8 **وادي النواعير** | Valley of waterwheels | Sleeping wheels · over the dam and out on the lake · the council · lift the gate and run ahead of the water · half a waterskin · home | A kite · lanterns |

Also new in older lands: the names of the chains (mountain) and half a mosaic (city).

People helped in side stories come to the hearing, and each one is an extra lamp (a second chance) in the last debate.

## Rules that must not be broken

**People and holy things**
- Never show, voice, name as a character, or stand in for the Messenger ﷺ, any prophet, a companion, his family or an angel. No holy places as scenery.
- Every character is invented and lives centuries later. None carries the name of a famous companion as if it were them.
- What happened in the seerah is told only by quoted text with its source.

**Texts**
- Every card in `texts.json` is word for word from the cited page of a Midad edition. `tests/gharib.test.mjs` compares them.
- No altered or invented hadith appears anywhere, not even in the mouth of a liar. When ʿAjib or Nadir is wrong, he is wrong in his own words, and the script never puts a false saying in quotation marks.
- Each card shows book, page and the grading that stands on that page.
- `meaning` is our own short note, not a text. Fiqh notes stay with what the quoted text says.
- The notice that no scholar has reviewed it stays on the title page and in «عن الحكاية والمصادر» until a named scholar has gone through the cards and the script.

**Play**
- No real money, chance, advertising or music. Sounds are wind, water, steps and birds, made by code.
- Coins are dirhams. Never hasanat or thawab. Nothing is ever paid for doing dhikr, only for knowing which words belong to which moment.
- No clock next to a sacred text. No guilt for missed days. Losing a debate costs a lamp, and running out only means a hint and another try.


## How it looks, sounds and moves

- **View.** Moving the mouse turns the view. No button is held. Q and R turn it from the keyboard.
- **Characters.** Heads, hands, hats and clothes are sculpted by `tools/gharib-folk.mjs` into `folk.bin` and moved by 66 bones (`bones.js`): shoulders, elbows, wrists, fingers, a three-part back, knees, toes, and four panels of robe that follow the thighs. `cast.js` gives each face its own nose, jaw, cheeks and age.
- **Steps.** A foot that stands stays where it is until its next step, and is laid on the slope or stair under it (`tread` in `people.js`). The body is carried by the legs, and the sound of a step plays when a foot lands.
- **Animals.** The camel, donkey, goat, sheep and cat are sculpted too, on 30 bones each, and step by the same rule with gaits of their own. A rider sits on the saddle wherever it goes. After changing any list of bones run `node tools/gharib-folk.mjs`, or the skins hang on the wrong ones.
- **Boats.** The sea is one flat sheet. A cover that is never drawn lies under each boat's rim and keeps the water out of it (`lid` in `kit.js`). Boats ride the same waves the water shows (`swell` in `world.js`).
- **Voices.** In Microsoft Edge each character speaks Arabic with a voice of their own, at the pitch and pace of their age. Edge makes these voices on Microsoft's servers, so the character's line is sent there. The player's name never is. Browsers without Arabic voices, such as Brave, get a voice without words. Verses, hadith and dhikr are never read by the machine. The menu turns voices off.
- **One speaker at a time.** Only one script holds the word (`voice` in `story.js`). Whoever takes it must give it back through `free()`: a word that was kept is what once froze the game.

## Open questions for a scholar

- Nour can be a girl who travels for days. The story makes سعدون her brother by nursing (a mahram). Is that enough, given both are young?
- The notes on the number of strikes in tayammum, on shortening the prayer, on the endowment and on surplus well water.
- Chapter 7: a merchant who holds back wheat answers to the market inspector. Is the short note on hoarding (`ihtikar`) fair to the scholars' conditions?
- Chapter 8: sharing a river between those upstream and downstream, and the note beside the text on belief in the decree (`qadar`).
- The names of the chains (الغريب، العزيز، المرسل، المعضل، المعلّق) are in our own words after «نخبة الفكر», pages 1 and 2.
- The lantern groups: does each moment have one clear set of words among those shown?

## Run it and look after it

`npm start`, then open <http://localhost:4173/reading-room/gharib/index.html>. Progress is kept in the browser under `midad-gharib-v1`.

| Files in `reading-room/gharib/` | What they hold |
| --- | --- |
| `tale-a.js`, `tale-b.js`, `tale-c.js` | Chapters 1 to 3, then 4, 5 and the ending of the first part, then 6 to 8: every line, debate and step |
| `sides.js`, `sides-b.js` | Side stories, and the pages and sums used in their puzzles |
| `chapters.js` | Order of chapters, passers-by and their small talk, items, hidden pages, things to build |
| `cast.js` | How each person looks and sounds |
| `story.js` | The stage directions the tales are written in (`go`, `talk`, `lines`, `duel`, `learn`), the notebook, map and menu |
| `games.js`, `games2.js` | The playable tasks: water, goats, lanterns, stars, slide, race, sailing, rooftops, puzzles. Then: cave, shafts, pulling, ledgers, lighthouse, water maps, flood, fishing, kite, mosaic |
| `folk.bin`, `bones.js` | The sculpted people and animals (built file) and their skeletons |
| `voice.js` | Who speaks with which voice, and the voice without words |
| `lands.js`, `kit.js`, `shape.js`, `people.js` | The six lands and the parts they are built from |
| `world.js`, `gfx.js`, `play.js`, `sound.js`, `ui.js`, `main.js` | Ground and walls, light and water, moving and camera, sounds, screen, start-up |
| `texts.json` | Built file. Never edit it by hand |

**Change or add a text:** edit the lists in `tools/gharib-texts.mjs` (book, page, first words, last words, who told it, grading), run `node tools/gharib-texts.mjs`, then use it with `S.learn('id')`.

**Write for both players:** `{boy form|girl form}` inside any line. Goals, labels and hints turn ordinary commands into the girl's form by themselves (`command` in `ui.js`).

**Check a change:**

| Command | What it proves |
| --- | --- |
| `node --test tests/gharib.test.mjs` | Texts and gradings match the pages, answers exist, sums come out, every skin hangs on bones that exist |
| `node tests/gharib-play.mjs` | A bot plays every chapter and side story in hidden Edge (0 is chapter 1, 5 is the ending of the first part, 6 to 8 are chapters 6 to 8). Add numbers or side story ids to play only some, `--girl`, or `--clumsy` to answer wrongly first |
| `node tests/gharib-walk.mjs` | Every place the bot was sent to, and every hidden page, can be reached on foot. Run the bot first: it writes the places down |
| `node tests/gharib-stand.mjs` | In every land and at the opening of every mission, people and animals stand on the ground, clear of walls and of each other |
| `node tests/gharib-freeze.mjs` | The cases that once froze a conversation, then a careless player who presses anything at any time |
| `node tests/gharib-voice.mjs` | Every character has a voice of their own, the mouth moves, and no quoted text is read aloud |

The bot jumps from goal to goal, so after moving a building or a goal run the first three browser checks.

Three.js r170 is included as `three.module.min.js` under its MIT licence (`three.LICENSE`). Everything else, models and sounds included, is made by the code here.
