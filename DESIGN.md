# Tierdrop design

**Items are stickers.** Every item is a die-cut sticker with a white border and a hard drop shadow, never a small icon in a grey box. Emoji art comes from `/e/`, logos from `/logo/` and uploads from `/i/`. All of them are finished stickers, so clients just show the picture and never frame or crop it. Letter tiles are drawn to match. Names sit on white tags with ink text, so they read on any colour.

**Every game is a place.** The play screen is a full-bleed stage and content fills it. No white pages, no empty lower half. The next stage opens as a circle from where the player last touched.

| Stage | Colours | Scene |
| --- | --- | --- |
| duel | coral `#F0474D` / blue `#2F7DF6` | Diagonal split. After a pick the split slides to the crowd's vote |
| tug | sky `#A9DEFF`, grass `#4CBF6B` | Rope over a mud pit, Drip refereeing |
| best | pink `#FF7FB0`, then slate `#4E5678` | The mood drops when it's time to lose one |
| slot | teal `#0E9F93` | A ladder to climb |
| tier | indigo `#4146D6` | Five shelves |
| king | sunset `#FF9A3D`, hill `#3FA85C` | The champion stands on the hill |
| blitz | yellow `#FFC820` / orange `#FF8A1F` | The VS badge is the countdown |
| blind | violet `#7244DB` | A spotlight, one item at a time |
| final, reveal | night `#15183A`, gold `#FFC53D` | Stars and light rays |

**Playing together** uses the same stages, with a clock and everyone's faces on top. Players are animal stickers, the host wears the crown. After each card the night stage shows who picked what, and the biggest camp turns gold. Drip teases the group, never one person's taste.

**The introduction (Android)** is played, not read: Love & Lose and one This or That rank four foods for real, then the board shows up. It can be skipped, works offline, and never gets in the way of a shared link.

**Colour elsewhere.** Lists get one of eight poster colours from their id. Tier boards are dark (`#1A1D35`) in light and dark mode, with S to D in coral, orange, yellow, green and blue.

**Drip** (the mascot) reacts and referees. Drip never blocks the answer.

**Sound and touch.** Every pick has a sound and a small vibration. Sound can be muted from the play bar and stays muted. Files are in `shared/sounds`, made by `shared/make-sounds.py`.

**Dragging is optional.** Anything that can be dragged can also be tapped. On the web, number keys and arrows work too.

**Words.** Short, spoken, a bit cheeky. Say what happened, never "Oops". Fredoka for display, Nunito for text.

**Uploads become stickers on the player's device** (`web/lib/picture.ts`, `StickerMaker.kt`). The picture decides the look:
- *Transparent background*: cut out along its own shape. White logos go on a dark tile.
- *Anything else*: a print with rounded corners that keeps its shape. Never remove a background.
