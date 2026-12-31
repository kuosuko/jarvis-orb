// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
import { FaceLoader } from "./face.js";

const MARKS = {
  yes: "M3.4 9.6 7.3 13.5 14.6 5",
  no: "M4.4 4.4 13.6 13.6M13.6 4.4 4.4 13.6",
  failed: "M9 2.8 16.2 15.2H1.8ZM9 7.4v3.4M9 13v.1",
};

/** The word under the orb: his face while he works, a mark once he has decided. */
export class Pill {
  #box; #text; #face; #faceSvg; #mark;
  constructor(box) {
    this.#box = box;
    const svg = () => box.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
    this.#faceSvg = svg();
    this.#face = new FaceLoader(this.#faceSvg);
    const mark = svg();
    mark.setAttribute("viewBox", "0 0 18 18"); mark.setAttribute("aria-hidden", "true");
    this.#mark = mark.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path"));
    for (const [k, v] of Object.entries({ fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" })) this.#mark.setAttribute(k, v);
    this.#text = box.appendChild(document.createElement("span"));
    this.hide();
  }
  /** `tone` is thinking, yes, no, failed, or nothing for plain words. */
  show(title, { tone = "", detail = "" } = {}) {
    this.#text.replaceChildren(title);
    if (detail) this.#text.append(Object.assign(document.createElement("span"), { className: "detail", textContent: detail }));
    this.#box.dataset.tone = tone;
    this.#faceSvg.style.display = tone === "thinking" ? "" : "none";
    this.#mark.ownerSVGElement.style.display = MARKS[tone] ? "" : "none";
    if (MARKS[tone]) this.#mark.setAttribute("d", MARKS[tone]);
    if (tone === "thinking") this.#face.play(); else this.#face.stop();
    this.#box.classList.remove("gone");
  }
  hide() { this.#box.classList.add("gone"); this.#face.stop(); }
}
