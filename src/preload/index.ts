import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { LibraryApi } from "../shared/types.ts";

const api: LibraryApi = {
  setLang: (lang) => ipcRenderer.invoke("setLang", lang),
  list: () => ipcRenderer.invoke("list"),
  pick: () => ipcRenderer.invoke("pick"),
  pathOf: (file) => webUtils.getPathForFile(file),
  begin: (path, series) => ipcRenderer.invoke("begin", path, series),
  finish: (id, info, cover) => ipcRenderer.invoke("finish", id, info, cover),
  discard: (id) => ipcRenderer.invoke("discard", id),
  saveProgress: (id, page) => ipcRenderer.invoke("saveProgress", id, page),
  update: (id, patch) => ipcRenderer.invoke("update", id, patch),
  remove: (id) => ipcRenderer.invoke("remove", id),
  size: (id) => ipcRenderer.invoke("size", id),
  read: (id, begin, end) => ipcRenderer.invoke("read", id, begin, end),
};

contextBridge.exposeInMainWorld("library", api);
