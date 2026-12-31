// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
const { contextBridge, ipcRenderer } = require("electron");

const on = (channel) => (act) => { ipcRenderer.on(channel, (_event, value) => act(value)); };
contextBridge.exposeInMainWorld("jarvis", { onPress: on("press"), onPointer: on("pointer"), onIdle: on("idle") });
