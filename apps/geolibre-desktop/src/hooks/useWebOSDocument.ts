import { BLANK_BASEMAP, createEmptyProject, parseProject, serializeProject, useAppStore } from "@geolibre/core";
import type { MapEngine } from "@geolibre/map";
import { useEffect, type RefObject } from "react";
import { buildCollaborationSnapshot, buildProjectEgressSnapshot } from "../lib/build-project-snapshot";
import { parseGeoJsonText } from "../lib/file-io/vector-text-formats";

export const inWebOS = () => window.parent !== window && new URLSearchParams(location.search).has("webos");
type FileAction = "save" | "save-as" | "open";
let request: FileAction | null = null;

export function requestWebOSFile(action: FileAction) {
  if (!inWebOS()) return false;
  request = action;
  return true;
}

export function useWebOSDocument(controller: RefObject<MapEngine | null>) {
  useEffect(() => {
    if (!inWebOS()) return;
    const state = useAppStore.getState;
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const fingerprint = () => serializeProject(buildProjectEgressSnapshot(controller));
    let savedState = "";
    let serial = 0;
    const importVector = async (name: string, bytes: Uint8Array, replace: boolean) => {
      const data = await parseGeoJsonText(decoder.decode(bytes));
      if (replace) state().loadProject(createEmptyProject(undefined, { basemapStyleUrl: BLANK_BASEMAP }), null, { rememberRecent: false });
      const id = state().addGeoJsonLayer(name.replace(/\.geojson$/i, ""), data);
      const layer = state().layers.find(item => item.id === id);
      if (layer) controller.current?.fitLayer(layer);
      return true;
    };
    const bindings = {
      workspace_ready: () => Boolean(controller.current?.getMap()),
      project_identity: () => state().projectGeneration,
      project_dirty: () => state().isDirty,
      take_file_request() { const next = request; request = null; return next; },
      import_file: (name: string, bytes: Uint8Array) => importVector(name, bytes, false),
      async open_project(name: string, bytes: Uint8Array) {
        if (/\.geojson$/i.test(name)) return importVector(name, bytes, true);
        const project = parseProject(decoder.decode(bytes));
        state().loadProject(project, null, { rememberRecent: false });
        return true;
      },
      async project_snapshot() {
        const before = fingerprint();
        const project = await buildCollaborationSnapshot(controller);
        if (before !== fingerprint()) throw Error("The map changed during save. Save it again.");
        savedState = before;
        return { bytes: new TextEncoder().encode(serializeProject(project)), revision: String(++serial) };
      },
      project_saved(revision: string) {
        if (revision !== String(serial) || savedState !== fingerprint()) return false;
        state().markSaved();
        return true;
      },
    };
    Object.assign(window, { wasmBindings: bindings });
    return () => { Reflect.deleteProperty(window, "wasmBindings"); request = null; };
  }, [controller]);
}
