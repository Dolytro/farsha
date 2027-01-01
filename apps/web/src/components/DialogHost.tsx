import { Suspense, lazy, useEffect } from "react";
import { useEditor } from "../store";

// Dialogs that are only needed once in a while load their code when they are first opened, which keeps the first download small.
const Presenter = lazy(() => import("./Presenter").then((m) => ({ default: m.Presenter })));
const VersionHistory = lazy(() => import("./VersionHistory").then((m) => ({ default: m.VersionHistory })));
const VariablesDialog = lazy(() => import("./VariablesDialog").then((m) => ({ default: m.VariablesDialog })));
const ExportDialog = lazy(() => import("./ExportDialog").then((m) => ({ default: m.ExportDialog })));
const PreferencesDialog = lazy(() => import("./PreferencesDialog").then((m) => ({ default: m.PreferencesDialog })));
const ShortcutsDialog = lazy(() => import("./ShortcutsDialog").then((m) => ({ default: m.ShortcutsDialog })));
const BatchRenameDialog = lazy(() => import("./BatchRenameDialog").then((m) => ({ default: m.BatchRenameDialog })));

const loaders = [() => import("./Presenter"), () => import("./VersionHistory"), () => import("./VariablesDialog"), () => import("./ExportDialog"), () => import("./PreferencesDialog"), () => import("./ShortcutsDialog"), () => import("./BatchRenameDialog")];

/** Mounts each of those dialogs only while it is open. Once the editor is idle their code is fetched anyway, so it is in the offline cache too. */
export function DialogHost() {
  useEffect(() => {
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 3000));
    idle(() => loaders.forEach((load) => void load().catch(() => {})));
  }, []);
  const presenting = useEditor((s) => s.presenting);
  const versions = useEditor((s) => s.versionsOpen);
  const variables = useEditor((s) => s.variablesOpen);
  const exporting = useEditor((s) => s.exportOpen);
  const prefs = useEditor((s) => s.prefsOpen);
  const shortcuts = useEditor((s) => s.shortcutsOpen);
  const batch = useEditor((s) => s.batchRenameOpen);
  return (
    <Suspense fallback={null}>
      {presenting && <Presenter />}
      {versions && <VersionHistory />}
      {variables && <VariablesDialog />}
      {exporting && <ExportDialog />}
      {prefs && <PreferencesDialog />}
      {shortcuts && <ShortcutsDialog />}
      {batch && <BatchRenameDialog />}
    </Suspense>
  );
}
