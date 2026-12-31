// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
import { join } from "node:path";
import { app, BrowserWindow, globalShortcut, Menu, powerMonitor, screen, session, Tray } from "electron";

/** Press once to speak, again when you have finished, and while he thinks to send him away. */
const SHORTCUT = "Control+Alt+J";
const SIZE = { width: 760, height: 480 };
const here = import.meta.dirname;
let window, tray;

/** A see-through window at the top of the screen that never takes a click or the keyboard. */
function open() {
  const area = screen.getPrimaryDisplay().workArea;
  window = new BrowserWindow({
    ...SIZE, x: Math.round(area.x + (area.width - SIZE.width) / 2), y: area.y,
    transparent: true, frame: false, hasShadow: false, resizable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, show: false,
    webPreferences: { preload: join(here, "preload.cjs"), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  window.setAlwaysOnTop(true, "screen-saver");
  window.setIgnoreMouseEvents(true);
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.once("ready-to-show", () => window.showInactive());
  window.loadFile(join(here, "overlay.html"));
}

const tell = (channel, value) => { if (window && !window.isDestroyed()) window.webContents.send(channel, value); };

/** The window sees no pointer, so the system is asked where it is. Only when it has moved. */
function watchPointer() {
  let before = "";
  setInterval(() => {
    const at = screen.getCursorScreenPoint(), key = `${at.x},${at.y}`;
    if (key === before || !window || window.isDestroyed()) return;
    before = key;
    const box = window.getBounds();
    tell("pointer", [at.x - box.x, at.y - box.y]);
  }, 33);
  setInterval(() => tell("idle", powerMonitor.getSystemIdleTime()), 3000);
}

if (!app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  app.dock?.hide();
  // The microphone is all he may ask for.
  session.defaultSession.setPermissionRequestHandler((_contents, permission, answer, details) =>
    answer(permission === "media" && Boolean(details.mediaTypes?.length) && details.mediaTypes.every((type) => type === "audio")));
  session.defaultSession.setPermissionCheckHandler((_contents, permission) => permission === "media");
  open();
  watchPointer();
  const heard = globalShortcut.register(SHORTCUT, () => tell("press"));
  tray = new Tray(join(here, "tray.png"));
  tray.setToolTip("Jarvis");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: heard ? `Call Jarvis (${SHORTCUT})` : `Call Jarvis (${SHORTCUT} is taken)`, click: () => tell("press") },
    { type: "separator" },
    { label: "Quit", click: () => app.quit() },
  ]));
});
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => globalShortcut.unregisterAll());
