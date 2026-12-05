# White Knife Simulator

A browser simulator of the Roaring Knight fight from the Deltarune Chapter 3 mod **Kaizo Roaring Knight v3.0**, ported from the mod's GameMaker code.

Play it at the GitHub Pages link for this repository.

- Normal fight, Side B (the mod's weird-route mode), Single Attack practice and No Hit mode (both on either side)
- Endless mode (not in the mod): the Knight can't be beaten and his attacks loop forever, 10% faster every lap; your best turn count is saved per side
- Touch controls for phones and tablets (d-pad, Z / X / C, ESC, full screen), shown automatically on touch screens
- The mod's game over and the battle side of its ending; Susie's speech bubbles; the scene for fighting with nobody
- Party select, gear and items
- The mod's KAIZO OPTIONS: Sword Color, Solo Music, Custom Music (import your own track), Reduced Flashing, Visible HP, Hit Counter
- Side A SnowGrave (Settings): Noelle's SnowGrave on Side A, as if your save had unlocked it in earlier chapters, for the mod's secret ending
- The mod's hidden modifier menu (enter the Konami code ↑↑↓↓←→←→ on the title screen): Kaizo Marathon, Tension Mode, Speedy Strikes, Shuffled Turns, Shuffled Items
- Controls: arrow keys, Z to confirm, X to cancel, F3 for the FPS counter

This is a fan project. Deltarune is by Toby Fox; the Kaizo mod is by its authors. All game sprites, sounds and music belong to them.

## Running it locally

The page has to be served over HTTP (opening `index.html` directly won't load the game files):

```
python3 -m http.server
```

then open http://localhost:8000.
