# Storyboard reference

A storyboard is an ES module that exports one object. Paths in it are relative to
its own folder. `name` becomes the file name: `<name>-<format>.mp4`.

```js
export default {
  name: "acme-december",
  brand: {
    name: "Acme",                      // shown as the wordmark when there is no logo
    logo: "logo.svg",                  // optional; must be readable on `bg`
    font: "Inter",                     // an installed family, or one that fontCss loads
    fontCss: ["https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800"],
    colors: { bg: "#0b0b0f", fg: "#fafafa", muted: "#a1a1aa", accent: "#4f46e5", accentText: "#a5b4fc" },
  },
  intro: { kicker: "New in Acme", title: "Shared boards", sub: "Plan together, live.", art: "art.png" },
  outro: { title: "Try it today", sub: "acme.com" },
  spoken: {                                   // what `render --voice` says over each caption
    "Invite anyone to a board.": "Working with someone new? Type their email, and they're on your board.",
  },
  hide: [".cookie-banner", "#dev-toolbar"],   // CSS selectors removed from every page
  context: { storageState: "auth.json" },     // Playwright context options for every actor
  colorScheme: "dark",

  async run(s) {
    const p = s.page;                         // an ordinary Playwright page
    await p.goto("https://staging.acme.com/boards/demo");
    await p.getByRole("heading", { name: "Launch plan" }).waitFor();

    await s.scene("Boards", "Invite anyone to a board.", async () => {
      await s.click(p.getByRole("button", { name: "Share" }));
      const dialog = p.getByRole("dialog");
      await s.focus(dialog);
      await s.type(dialog.getByLabel("Email"), "sam@example.com");
      await s.click(dialog.getByRole("button", { name: "Invite" }));
      await s.say("They can edit right away.");
      await s.focus(null);
    });
  },
};
```

`accent` colours shapes. `accentText` is for text on `bg`: pick a tint that
stays readable. `intro`, `outro`, `art`, `hide`, `context` and `colorScheme` are
optional. A card takes `seconds` (default 3.5) and `artFor: { vertical: "tall.png" }`
when formats need different art. `viewport: { landscape: [1440, 810] }` overrides
the filmed page size.

## The voice

`render --voice` speaks a line over every caption and card. `spoken` maps a caption's exact
text to the words said over it, and a card takes its own: `outro: { title: "Try it today",
sub: "acme.com", spoken: "Try it today, at acme dot com." }`. Without words of its own a
caption is read as written, and a card's title is. `spoken: false`, or `false` for a caption,
keeps that one silent.

Each line starts with its caption. When it runs longer, the picture the caption ends on
is held until it is done; cards stay up longer the same way. `spoken` is read at render
time, so only a changed caption needs filming again.

## The camera

The camera is off until a scene starts and off again when it ends, so setup code
between scenes never appears.

| Call | What it does |
| --- | --- |
| `s.scene(chapter, caption, fn)` | Films `fn`. The chapter is a short label shown above or beside the caption. |
| `s.say(caption)` | Replaces the caption, after the previous one has been up long enough to read. |
| `s.offCamera(fn)` | Inside a scene, runs `fn` unfilmed and joins the two sides with a quick dissolve. |
| `s.click(loc)` `s.hover(loc)` `s.type(loc, text)` | Moves the visible cursor there first. `type` clears the field. |
| `s.press(loc, key, times)` | Key presses at a watchable speed: sliders, lists, shortcuts. |
| `s.drag(loc, dx, dy)` | Presses in the middle of `loc`, moves by that much, releases: sliders, maps, 3D viewers. |
| `s.scroll(pixels)` | Smooth scroll under the cursor. |
| `s.scrollTo(loc)` | Brings `loc` to the middle of the page: smoothly in a scene, at once outside one. |
| `s.focus(loc or {x,y,width,height})` | Zooms in, at most 1.7×. `s.focus(null)` zooms out. Each scene starts zoomed out. An element as wide as the page barely zooms, which is most of them in vertical. |
| `s.hold(ms)` | Waits on camera, to linger on a result. It counts towards the caption's reading time, so a short hold may add nothing. |
| `s.actor(name, options)` | A second signed-in user in a separate session. Returns their page. |
| `s.use(name or page)` | Points the camera at another actor, or at a popup page. |
| `s.format` | The current format, for steps that differ on the mobile layout. |

Use the `s.` calls for what the viewer should see and plain Playwright for the
rest. A plain `locator.click()` in a scene works, but the cursor does not move.

## What goes wrong

- **A scene opens empty.** "Loaded" labels often appear before the content does.
  Wait for the content: the canvas drawn, the image complete, the row present.
- **The result appears after the cut.** Wait for it inside the scene, so the
  scene ends on it.
- **A zoom hides the action.** `focus` measures once. Focus after the element has
  settled, and zoom out before clicking something elsewhere.
- **The second run fails.** Records from the first run are in the way. Create
  data with a fresh user or a unique suffix that viewers will not see.
- **3D looks jerky.** Headless Chromium draws WebGL in software, at 5 to 15 frames
  a second for heavy scenes. Use one short drag and let the model load off camera.
- **The header overlaps at 1280 px.** Set a wider `viewport` for that format.
