import assert from "node:assert/strict";
import { test } from "node:test";
import { Voice } from "../src/voice.js";

/** A browser whose permission prompt stays up until the test answers it. */
function pretendBrowser() {
  const streams = [], prompts = [];
  globalThis.AudioContext = class {
    createAnalyser() { return { fftSize: 0 }; }
    createMediaStreamSource() { return { connect() {} }; }
    close() {}
  };
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { mediaDevices: { getUserMedia: () => new Promise((allow) => prompts.push(() => {
    const track = { open: true, stop() { this.open = false; } };
    streams.push(track); allow({ getTracks: () => [track] });
  })) } } });
  return { allowAll: () => prompts.splice(0).forEach((allow) => allow()), open: () => streams.filter((track) => track.open).length };
}

test("two quick starts open one microphone, and stop closes it", async () => {
  const browser = pretendBrowser(), voice = new Voice();
  const both = [voice.start(), voice.start()];
  browser.allowAll(); await Promise.all(both);
  assert.equal(browser.open(), 1); assert.ok(voice.on);
  voice.stop(); assert.equal(browser.open(), 0); assert.ok(!voice.on);
});

test("stopped while still being asked, it lets go of the microphone at once", async () => {
  const browser = pretendBrowser(), voice = new Voice(), start = voice.start();
  voice.stop(); browser.allowAll(); await start;
  assert.equal(browser.open(), 0); assert.ok(!voice.on);
});
