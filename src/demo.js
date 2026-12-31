// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
import { JarvisOrb } from "./orb.js";
import { Pill } from "./pill.js";
import { Voice, pretendVoice } from "./voice.js";

const $ = (id) => document.getElementById(id);
const CHOICES = [
  { name: "Rest", state: "idle", awake: false },
  { name: "Called", state: "idle", awake: true },
  { name: "Listening", state: "listening", talks: true },
  { name: "Thinking", state: "thinking", say: ["Thinking", { tone: "thinking" }] },
  { name: "Answering", state: "answered", talks: true },
  { name: "Yes", state: "yes", say: ["Yes", { tone: "yes" }] },
  { name: "No", state: "no", say: ["No", { tone: "no" }] },
  { name: "Failed", state: "failed", say: ["That did not work", { tone: "failed" }] },
];

function run() {
  const pill = new Pill($("pill")), voice = new Voice();
  const orb = new JarvisOrb($("orb"), { diameter: Math.round(Math.min(420, innerWidth * 0.62, innerHeight * 0.5)) });
  let chosen = CHOICES[1];

  const buttons = CHOICES.map((choice) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: choice.name });
    button.addEventListener("click", () => choose(choice));
    return document.querySelector(".states").appendChild(button);
  });
  function choose(choice) {
    chosen = choice;
    orb.motion.fold.patience = 0;          // folds at once here, instead of after six seconds
    orb.awake = choice.awake ?? true;
    orb.state = choice.state;
    if (choice.say) pill.show(...choice.say); else pill.hide();
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(CHOICES[i] === choice)));
  }
  choose(chosen);

  // Loudness reaches him 60 times a second while somebody speaks.
  setInterval(() => { orb.level = !chosen.talks ? 0 : voice.on ? voice.level : pretendVoice(performance.now() / 1000); }, 16);

  $("voice").addEventListener("click", async () => {
    if (voice.on) voice.stop();
    else {
      try { await voice.start(); choose(CHOICES[2]); } catch { pill.show("No microphone", { tone: "failed", detail: "Allow it in the browser, then try again." }); }
    }
    $("voice").setAttribute("aria-pressed", String(voice.on));
    $("voice").textContent = voice.on ? "Using my microphone" : "Use my microphone";
  });
  $("ground").addEventListener("click", () => {
    const light = document.documentElement.classList.toggle("light");
    $("ground").setAttribute("aria-pressed", String(light));
  });
  const resize = (diameter) => { orb.diameter = diameter; document.documentElement.style.setProperty("--reach", `${Math.round(diameter * 0.68 + 4)}px`); };
  $("size").value = orb.diameter;
  $("size").addEventListener("input", () => resize(Number($("size").value)));
  resize(orb.diameter);

  addEventListener("keydown", (e) => { const choice = CHOICES[Number(e.key) - 1]; if (choice && !e.metaKey && !e.ctrlKey && !e.altKey) choose(choice); });
}

try { run(); } catch (problem) {
  document.querySelector(".stage").remove();
  $("trouble").hidden = false;
  $("trouble").textContent = problem.message;
}
